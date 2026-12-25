import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { RouteShell } from "@/components/RouteShell";
import { LanguageProvider } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Utsav · Festival funds",
  description: "Phone-first festival fund management for your club.",
  applicationName: "Utsav",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6fb" },
    { media: "(prefers-color-scheme: dark)", color: "#11121d" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="bn-IN">
      <body><LanguageProvider><RouteShell>{children}</RouteShell></LanguageProvider></body>
    </html>
  );
}
