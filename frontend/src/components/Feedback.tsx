import type { ReactNode } from "react";
import { useLanguage } from "@/lib/i18n";

export function Feedback({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" | "success" }) {
  const { t } = useLanguage();
  return <div role={tone === "error" ? "alert" : "status"} className={`feedback feedback-${tone}`}>{typeof children === "string" ? t(children) : children}</div>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  const { t } = useLanguage();
  return <div className="loading" role="status"><span className="spinner" />{t(label)}</div>;
}
