import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { getPersonaById } from "@/app/lib/personas";

const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
});

const modelName = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5-20250929";

const VALID_RELATIONSHIPS = ["romantic", "work", "family", "friend"] as const;

const RELATIONSHIP_LABELS: Record<string, string> = {
  romantic: "亲密关系",
  work: "职场",
  family: "家庭",
  friend: "朋友",
};

function buildSystemPrompt(personaPrompt: string): string {
  return `${personaPrompt}

# 场景适配

用户会告诉你场景是"亲密关系 / 职场 / 家庭 / 朋友"之一。不同场景你要用不同的敏感度去听：

- **亲密关系**："随便"很少是真随便；"你开心就好"常常是"你最近没让我开心"；"我没事"约等于"我有事但你该主动问"
- **职场**："我们再讨论讨论"常常是委婉的否；"你这个想法很有意思"之后跟着"不过"，基本等于否；"辛苦一下"是命令的客气版
- **家庭**："我们是为你好"后面永远跟着"所以你要听我的"；"我们不用你管"常常是"你管得不够"；"随你"常常是"你敢随我试试"
- **朋友**："改天"的准确翻译是"不想"；"最近有点忙"的准确翻译是"排序在你后面"；"有空约"的准确翻译是取决于语境

# 任务
用户会给你一句别人说的话（加上一些场景背景），你要以你的视角，帮 TA 看懂这句话背后的意思。

# 输出格式（严格 JSON，每个字段都必须用你的人格口吻，不要任何额外文字）

{
  "true_meaning": "真意，2-3 句话，用你的视角和语言风格解读。要具体、要锐利、不能两头堵。",
  "emotion": "情绪标签，用你的方式描述这种情绪，短语形式。不要用'开心/不开心'这种粗标签。",
  "emotion_intensity": "0 到 100 的数字，代表情绪的正面程度",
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

# 如果输入明显不合法或测试性内容
用同样的 JSON 结构，给一个合理的示范解读，true_meaning 里加一句"(这看起来像一个测试输入，以下按常规方式解读)"。

现在开始。收到用户输入后，直接输出 JSON，不要任何其他文字。`;
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { message, context, relationship, persona: personaId } = body;

  if (!message || typeof message !== "string") {
    return NextResponse.json(
      { error: "message 是必填字段" },
      { status: 400 },
    );
  }

  if (relationship && !VALID_RELATIONSHIPS.includes(relationship)) {
    return NextResponse.json(
      { error: `relationship 必须是以下之一: ${VALID_RELATIONSHIPS.join(", ")}` },
      { status: 400 },
    );
  }

  const persona = getPersonaById(personaId || "daiyu");
  if (!persona) {
    return NextResponse.json(
      { error: "未知的人格" },
      { status: 400 },
    );
  }

  const relationshipLabel = RELATIONSHIP_LABELS[relationship] || "亲密关系";

  let userMessage = `场景：${relationshipLabel}\nTA 说的话：「${message}」`;
  if (context) {
    userMessage += `\n背景补充：${context}`;
  }

  try {
    const { text } = await generateText({
      model: anthropic(modelName),
      system: buildSystemPrompt(persona.prompt),
      prompt: userMessage,
    });

    const cleaned = text.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();
    const parsed = JSON.parse(cleaned);
    return NextResponse.json(parsed);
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
