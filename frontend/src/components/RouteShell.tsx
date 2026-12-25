"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useLanguage } from "@/lib/i18n";

const publicRoutes = new Set(["/login", "/register", "/password", "/denied"]);

export function RouteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { language, setLanguage, t } = useLanguage();
  return publicRoutes.has(pathname) ? <>
    <label className="public-language-picker"><span className="sr-only">{t("Language")}</span><select value={language} aria-label={t("Language")} onChange={(event) => setLanguage(event.target.value as "en-IN" | "bn-IN")}><option value="en-IN">English</option><option value="bn-IN">বাংলা (ভারত)</option></select></label>
    {children}
  </> : <AppShell>{children}</AppShell>;
}
