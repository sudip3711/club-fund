"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { PageTitle } from "@/components/PageTitle";
import { StatusPill } from "@/components/StatusPill";
import { api, ApiError, formatRupees } from "@/lib/api";
import type { Donation } from "@/lib/types";
import { useLanguage } from "@/lib/i18n";

function Records() {
  const { festivalId, festival, member } = useWorkspace();
  const { t, locale } = useLanguage();
  const [items, setItems] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    if (!festivalId) { setItems([]); return; }
    setLoading(true);
    const path = member.permissions.includes("DONATION_VIEW_ALL") ? "all" : "mine?page=0&size=30";
    api<Donation[]>(`/festivals/${festivalId}/donations/${path}`)
      .then((records) => { if (alive) { setItems(records); setError(""); } })
      .catch((cause) => { if (alive) setError(cause instanceof ApiError ? cause.message : "Could not load your records."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [festivalId, member.permissions]);
  return <>
    <PageTitle title={member.permissions.includes("DONATION_VIEW_ALL") ? "Collection records" : "My records"} subtitle={festival ? `${festival.name} · ${festival.year}` : "Your collection history"} />
    {error && <Feedback tone="error">{error}</Feedback>}
    {!festivalId ? <section className="card empty-state"><strong>{t("Choose a festival")}</strong>{t("Your records are grouped by festival.")}</section> : <section className="card">
      <div className="section-title"><h2>{t(member.permissions.includes("DONATION_VIEW_ALL") ? "Festival entries" : "Recent entries")}</h2><span className="muted">{items.length} {t("shown")}</span></div>
      {loading ? <Spinner label="Loading your records" /> : items.length ? <div className="row-list">{items.map((entry) => <div className="data-row" key={entry.id}>
        <span className="avatar">{entry.donorName.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{entry.donorName}</strong><small>{t("Collected by")} {entry.collectedByName} · {entry.collectionDate ? `${entry.collectionDate} · ` : ""}{t(entry.method.replaceAll("_", " "))} · {new Date(entry.createdAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</small>{entry.status === "PENDING" && <small>{t("Acknowledgement — not a receipt")}</small>}</div><div className="row-end"><strong>{formatRupees(entry.amount, locale)}</strong><StatusPill status={entry.status} />{entry.status === "APPROVED" && <small>{t("Receipt")} {entry.number}</small>}</div><Link className="button button-secondary button-small" href={`/festivals/${festivalId}/receipt/${entry.id}`}>{t(entry.status === "APPROVED" ? "Receipt" : "View")}</Link>
      </div>)}</div> : <div className="empty-state"><strong>{t("No entries in this festival yet")}</strong>{t("Payments you record will appear here for follow-up and receipts.")}</div>}
    </section>}
  </>;
}

export default function RecordsPage() { return <Records />; }
