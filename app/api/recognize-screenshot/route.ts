import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";

export const maxDuration = 60;

const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
});

const modelName = process.env.ANTHROPIC_MODEL || "claude-3-7-sonnet-20250219";

const RECOGNITION_PROMPT = `你是一个微信聊天截图识别专家。我给你一张微信聊天截图,请帮我识别出其中所有对话消息。

# 判断规则
- 微信里,**右侧绿色气泡**是用户自己发的("self")
- **左侧白色气泡**是对方发的("other")
- 时间戳、系统提示("xxx撤回了一条消息")不算对话消息
- 表情、语音、图片等非文字消息,标记 type 为对应类型,text 里简短描述(比如"[一张图片]""[一段语音]")

# 输出格式(严格 JSON,不要任何额外文字)
{
  "success": true,
  "messages": [
    {
      "id": "m1",
      "sender": "other" 或 "self",
      "text": "消息内容",
      "type": "text" 或 "image" 或 "voice" 或 "emoji"
    }
  ],
  "last_other_message_id": "对方最后发的那条消息的 id",
  "summary": "一句话描述这段对话的上下文(给后续解读用的背景)"
}

# 如果识别失败
{
  "success": false,
  "reason": "失败原因"(比如"不是微信聊天截图"、"图像模糊"等)
}

现在开始识别。直接输出 JSON,不要任何其他文字。`;

const VALID_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

export async function POST(req: NextRequest) {
  let body: { imageBase64?: string; mediaType?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, reason: "请求体不是合法的 JSON" },
      { status: 400 },
    );
  }

  const { imageBase64, mediaType } = body;

  if (!imageBase64 || typeof imageBase64 !== "string") {
    return NextResponse.json(
      { success: false, reason: "imageBase64 是必填字段" },
      { status: 400 },
    );
  }

  if (!mediaType || !VALID_MEDIA_TYPES.includes(mediaType)) {
    return NextResponse.json(
      {
        success: false,
        reason: `mediaType 必须是 ${VALID_MEDIA_TYPES.join(", ")} 之一`,
      },
      { status: 400 },
    );
  }

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { text } = await generateText({
        model: anthropic(modelName),
        system: RECOGNITION_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                image: `data:${mediaType};base64,${imageBase64}`,
              },
            ],
          },
        ],
      });

      const cleaned = text
        .replace(/^```(?:json)?\s*\n?/i, "")
        .replace(/\n?```\s*$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned);
      return NextResponse.json(parsed);
    } catch (err) {
      lastErr = err;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  try {
    throw lastErr;
  } catch (err: unknown) {
    const e = err as Record<string, unknown>;
    console.error("Screenshot recognition failed:", {
      message: e.message,
      status: e.status,
      cause: e.cause,
    });
    return NextResponse.json(
      { success: false, reason: "AI 识别服务暂时不可用" },
      { status: 502 },
    );
  }
}
