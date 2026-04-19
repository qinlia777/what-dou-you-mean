import { NextRequest, NextResponse } from "next/server";

const VALID_RELATIONSHIPS = ["romantic", "work", "family", "friend"] as const;

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { message, context, relationship } = body;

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

  // TODO: 接入 Claude API，当前返回假数据
  const mockResult = {
    literal_meaning: `"${message}" 的字面意思是对方在陈述一个事实或表达一个观点。`,
    real_meaning:
      "对方可能并不只是在说字面上的内容，而是在试探你的态度，或者希望你能主动回应。",
    emotion: {
      label: "期待",
      positive_ratio: 30,
      temperature: "cool",
    },
    warnings: [
      "对方可能在等你的回应，沉默可能被解读为冷漠",
      "注意对方的语气，可能比文字表达的更在意",
    ],
    suggested_replies: [
      { tone: "温柔", text: "我明白你的意思，我们可以好好聊聊" },
      { tone: "直接", text: "你是不是想说……？直接告诉我就好" },
      { tone: "俏皮", text: "哈哈，我猜你真正想说的是～" },
    ],
  };

  return NextResponse.json(mockResult);
}
