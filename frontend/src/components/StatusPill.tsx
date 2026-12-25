import { useLanguage } from "@/lib/i18n";

export function StatusPill({ status }: { status: string }) {
  const { t } = useLanguage();
  const label = status.toLowerCase().split("_").map((part) => part ? `${part[0].toUpperCase()}${part.slice(1)}` : part).join(" ");
  return <span className={`status-pill status-${status.toLowerCase().replaceAll("_", "-")}`}>{t(label)}</span>;
}
