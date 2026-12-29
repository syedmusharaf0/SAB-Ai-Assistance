import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAB Assistant — Saudi Awwal Bank RAG (Demo)",
  description:
    "Independent demonstration Advanced RAG assistant answering Saudi Awwal Bank (SAB) questions from official public sources with citations. English and Arabic.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#06283d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body className="min-h-dvh bg-white font-sans antialiased">{children}</body>
    </html>
  );
}
