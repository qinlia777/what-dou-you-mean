import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "这句话什么意思",
  description: "借一双眼睛，听懂那些没说出口的话",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-cream text-coffee antialiased">
        {children}
      </body>
    </html>
  );
}
