import { Icon } from "@/components/Icon";

export function Brand({ compact = false, name = "Utsav" }: { compact?: boolean; name?: string }) {
  return (
    <span className={`brand ${compact ? "brand-compact" : ""}`}>
      <Icon name="flower" size={34} />
      {!compact && <span>{name}</span>}
    </span>
  );
}
