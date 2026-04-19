import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "这句话什么意思",
  description: "AI 潜台词分析工具 —— 帮你读懂话外之音",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-gray-50 text-gray-900 antialiased">
        {children}
      </body>
    </html>
  );
}
