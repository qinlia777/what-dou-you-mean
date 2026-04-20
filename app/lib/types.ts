export interface SignatureBlock {
  key: string;
  title: string;
  content: string;
}

export interface AnalysisResult {
  true_meaning: string;
  emotion: string;
  emotion_intensity: number;
  signature_block: SignatureBlock;
  warnings: string[];
  need_reply: boolean;
  no_reply_guidance: string;
  replies: { style: string; text: string }[];
}
