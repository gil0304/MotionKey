import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Motion Key Login",
  description: "iPhone を物理鍵にする Web ログイン",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
