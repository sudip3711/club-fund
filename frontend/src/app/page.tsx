"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { CollectionsChart, useWeeklyCollections } from "@/components/CollectionsChart";
import { PageTitle } from "@/components/PageTitle";
import { StatusPill } from "@/components/StatusPill";
import { api, ApiError, formatRupees } from "@/lib/api";
import type { DashboardSummary } from "@/lib/types";
import { canCreateExpense, canReviewWorkflows } from "@/lib/screen-access";
import { useLanguage } from "@/lib/i18n";

function Dashboard() {
  const { t, locale } = useLanguage();
  const { member, festival, festivalId } = useWorkspace();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!festivalId) { setSummary(null); return; }
    setLoading(true);
    api<DashboardSummary>(`/festivals/${festivalId}/dashboard`)
      .then((value) => { if (alive) { setSummary(value); setError(""); } })
      .catch((cause) => { if (alive) setError(cause instanceof ApiError ? cause.message : "Could not load festival totals."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [festivalId]);

  const canCollect = member.permissions.includes("DONATION_CREATE");
  const canReview = member.permissions.includes("MEMBERSHIP_REVIEW") || canReviewWorkflows(member.permissions);
  const weeklyCollections = useWeeklyCollections(festivalId, summary?.weeklyCollections, Boolean(summary && member.permissions.includes("REPORT_VIEW")));
  return <>
    <PageTitle title={`${t("Namaskar")}, ${member.fullName.split(" ")[0]}`} subtitle={festival ? `${festival.name} · ${festival.year}` : "Your club’s festival funds, together."} />
    {error && <Feedback tone="error">{error}</Feedback>}
    {!festivalId ? <section className="card empty-state"><strong>{t("No festival selected yet")}</strong>{t("Create a festival from the Committee workspace, then choose it here.")}</section> : loading && !summary ? <div className="card"><Spinner label="Loading festival totals" /></div> : summary && <>
      <div className="dashboard-overview">
        <section className="card hero-card">
          <span className="eyebrow">{t(member.permissions.includes("DONATION_VIEW_ALL") ? "Approved donations" : "My approved collections")}</span>
          <h2>{formatRupees(summary.approvedDonations, locale)}</h2>
          <p>{t(member.permissions.includes("DONATION_VIEW_ALL") ? "Approved contributions from every collector" : "Your approved contributions")}</p>
          <div className="hero-foot"><span>{summary.approvedDonationCount} {t("approved entries")}</span>{canCollect && <Link href="/collect">{t("Record a collection")} <Icon name="arrow" size={16} /></Link>}</div>
          <div className="hero-visual" aria-hidden="true"><span><Icon name="flower" size={106} /></span><i /><i /></div>
        </section>
        <section className="card dashboard-quick-actions">
          <div className="section-title"><h2>{t("Quick actions")}</h2></div>
          <div className="quick-actions">
            {canCollect && <Link className="quick-action" href="/collect"><span className="quick-action-icon"><Icon name="collect" /></span>{t("Collect")}</Link>}
            {canReview && <Link className="quick-action" href="/approvals"><span className="quick-action-icon"><Icon name="approvals" /></span>{t("Review")}</Link>}
            <Link className="quick-action" href="/donors"><span className="quick-action-icon"><Icon name="donors" /></span>{t("Donors")}</Link>
            <Link className="quick-action" href="/records"><span className="quick-action-icon"><Icon name="records" /></span>{t("Records")}</Link>
            {canCreateExpense(member.permissions, member.roles) && <Link className="quick-action" href="/expense"><span className="quick-action-icon"><Icon name="records" /></span>{t("New expense")}</Link>}
            {member.permissions.includes("MEMBER_MANAGE") && <Link className="quick-action" href="/members"><span className="quick-action-icon"><Icon name="user" /></span>{t("Members")}</Link>}
            {member.permissions.includes("BUDGET_MANAGE") && <Link className="quick-action" href="/budgets"><span className="quick-action-icon"><Icon name="records" /></span>{t("Budgets")}</Link>}
            {member.permissions.includes("REPORT_VIEW") && <Link className="quick-action" href="/report/transaction-ledger"><span className="quick-action-icon"><Icon name="records" /></span>{t("Ledger")}</Link>}
          </div>
        </section>
      </div>
      <div className="metrics section-title dashboard-finance-metrics">
        {member.permissions.includes("REPORT_VIEW") && <div className="card metric-card metric-green"><span className="metric-label">{t("Available balance")}<i><Icon name="records" size={17} /></i></span><strong className="metric-value">{formatRupees(summary.availableBalance, locale)}</strong><small>{t("Credits less approved debits")}</small></div>}
        {member.permissions.includes("REPORT_VIEW") && <div className="card metric-card"><span className="metric-label">{t("Total expenses")}<i><Icon name="records" size={17} /></i></span><strong className="metric-value">{formatRupees(summary.totalExpenses, locale)}</strong><small>{t("Approved expenses, payments and refunds")}</small></div>}
        <div className="card metric-card"><span className="metric-label">{t("Approved entries")}<i><Icon name="approvals" size={17} /></i></span><strong className="metric-value">{summary.approvedDonationCount}</strong></div>
        <div className="card metric-card"><span className="metric-label">{t("Awaiting review")}<i><Icon name="calendar" size={17} /></i></span><strong className="metric-value">{summary.pendingDonations}</strong></div>
      </div>
      {member.permissions.includes("REPORT_VIEW") && <p className="field-hint financial-summary-note">Balance includes approved donations and opening or other income, less approved expenses, vendor payments and refunds. It excludes pending requests, cash counts and account reconciliation.</p>}
      <div className="grid-two section-title">
        <section className="card">
          <div className="section-title"><h2>{t("Recent activity")}</h2><Link href="/records" className="text-link">{t("See all")}</Link></div>
          {summary.recentDonations.length ? <div className="row-list">{summary.recentDonations.slice(0, 5).map((entry) => <div className="data-row" key={entry.id}>
            <span className="avatar">{entry.donorName.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{entry.donorName}</strong><small>{t("Collected by")} {entry.collectedByName} · {new Date(entry.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} · {t(entry.method.replaceAll("_", " "))}</small></div><div className="row-end"><strong>{formatRupees(entry.amount, locale)}</strong><StatusPill status={entry.status} /></div>
          </div>)}</div> : <div className="empty-state"><strong>{t("No collections yet")}</strong>{t("Approved and pending entries will appear here.")}</div>}
        </section>
        {weeklyCollections && <CollectionsChart data={weeklyCollections} />}
      </div>
    </>}
    <p className="footer-note">{t("Utsav · Festival funds")}</p>
  </>;
}

export default function HomePage() {
  return <Dashboard />;
}
