import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { getPersonaById } from "@/app/lib/personas";

export const maxDuration = 60;

const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
});

const modelName = process.env.ANTHROPIC_MODEL || "claude-3-7-sonnet-20250219";

function buildSystemPrompt(personaPrompt: string): string {
  return `${personaPrompt}

# 任务
用户会给你一句别人说的话（可能附带背景信息），你要以你的视角，帮 TA 看懂这句话背后的意思。

# 输出格式（严格 JSON，每个字段都必须用你的人格口吻，不要任何额外文字）

{
  "true_meaning": "真意，2-3 句话，用你的视角和语言风格解读。要具体、要锐利、不能两头堵。",
  "emotion": "情绪标签，用你的方式描述这种情绪，短语形式。不要用'开心/不开心'这种粗标签。",
  "emotion_intensity": "0 到 100 的数字，代表情绪的正面程度",
  "signature_block": {
    "key": "你的 prompt 里指定的字段名",
    "title": "你的 prompt 里指定的中文标题",
    "content": "这个人格独有视角的内容，2-4 句话。这是你区别于所有其他人格的灵魂输出。"
  },
  "warnings": [
    "0-2 条高危雷区，用你的口吻提醒'千万别这么做'。"
  ],
  "need_reply": "true 或 false，判断是否该回应",
  "no_reply_guidance": "如果不需要回复，用你的口吻解释为什么不该回以及更好的做法。如果 need_reply 为 true 则为空字符串。",
  "replies": [
    {"style": "温柔", "text": "温柔得体的回复，完整的、可以直接发出去的句子。"},
    {"style": "直接", "text": "直截了当的回复。"},
    {"style": "俏皮", "text": "机智有趣的回复。"}
  ]
}

# 必须遵守的规则
1. **每一个字段**都要用你的人格口吻写，不能有一个字段掉回通用 AI 分析口吻
2. 不要说"从语气来看""通过分析""根据我的分析"这种元语言
3. 语言要让现代人读得懂，不要为了人设而牺牲可读性
4. 对方的话如果明显是拒绝/敷衍/冷处理，你要看穿，不要粉饰
5. replies 里的回复必须是完整的、可以直接复制粘贴发出去的句子
6. 如果 need_reply 为 false，replies 返回空数组 []
7. \`signature_block\` 是你这个人格独有的视角输出，**不能和 \`true_meaning\` 重复说同样的事**。\`true_meaning\` 是基础解读，\`signature_block\` 是只有你才会说的那段话——是你区别于其他所有人格的灵魂。

# 如果输入明显不合法或测试性内容
用同样的 JSON 结构，给一个合理的示范解读，true_meaning 里加一句"(这看起来像一个测试输入，以下按常规方式解读)"。

现在开始。收到用户输入后，直接输出 JSON，不要任何其他文字。`;
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { message, context, persona: personaId, conversationHistory, customPrompt } = body;

  if (!message || typeof message !== "string") {
    return NextResponse.json(
      { error: "message 是必填字段" },
      { status: 400 },
    );
  }

  // Custom persona: use customPrompt directly; built-in: look up by ID
  let personaPrompt: string;
  if (customPrompt && typeof customPrompt === "string") {
    personaPrompt = customPrompt;
  } else {
    const persona = getPersonaById(personaId || "daiyu");
    if (!persona) {
      return NextResponse.json(
        { error: "未知的人格" },
        { status: 400 },
      );
    }
    personaPrompt = persona.prompt;
  }

  let userMessage = "";

  // Prepend conversation history if available
  if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
    const formatted = conversationHistory
      .map((m: { sender: string; text: string }) =>
        m.sender === "self" ? `你：${m.text}` : `TA：${m.text}`,
      )
      .join("\n");
    userMessage += `# 对话上下文\n这句话不是孤立的，它出现在一段对话里。以下是完整对话流：\n${formatted}\n\n`;
  }

  userMessage += `TA 说的话：「${message}」`;
  if (context) {
    userMessage += `\n背景补充：${context}`;
  }

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { text } = await generateText({
        model: anthropic(modelName),
        system: buildSystemPrompt(personaPrompt),
        prompt: userMessage,
      });
      const cleaned = text.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();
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
    console.error("API call failed:", {
      message: e.message,
      status: e.status,
      statusText: e.statusText,
      response: e.response,
      cause: e.cause,
    });
    return NextResponse.json(
      { error: "AI 服务暂时不可用" },
      { status: 502 },
    );
  }
}
