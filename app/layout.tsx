import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "亲子口语 · Runtime Agent",
  description: "把真实亲子场景里的英语卡点，变成自然开口的日常表达。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}