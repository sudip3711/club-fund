import type { ReactNode } from "react";
import { useLanguage } from "@/lib/i18n";

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  const { t } = useLanguage();
  return <div className="page-title">
    <div className="page-title-copy">
      <span className="page-title-eyebrow"><i />{t("Club workspace")}</span>
      <h1>{t(title)}</h1>
      {subtitle && <p className="muted">{t(subtitle)}</p>}
    </div>
    {action && <div className="page-title-action">{action}</div>}
  </div>;
}
