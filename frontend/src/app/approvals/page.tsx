"use client";

import { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { PageTitle } from "@/components/PageTitle";
import { StatusPill } from "@/components/StatusPill";
import { api, ApiError, clearStableOperationKey, formatRupees, stableOperationKey } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";

type ReviewItem = {
  id: string;
  donorName: string;
  amount: string;
  method: string;
  collectedByName: string;
  createdAt: string;
  onlineReference?: string;
  status: string;
  canDecide: boolean;
};

type MembershipItem = { id: string; fullName: string; phone: string; status: string };
type WorkflowCategory = "EXPENSE" | "HANDOVER" | "PAYMENT" | "AGREEMENT" | "ONLINE" | "FUNDS" | "BUDGET" | "CLOSING" | "REVERSAL" | "ROLES" | "BATCH" | "IN_KIND";
type WorkflowItem = { id: string; category: WorkflowCategory; subject: string; amount: string; details: Record<string, string>; status: string; createdByName: string; createdAt: string; rejectionReason?: string | null; canDecide: boolean };
type QueueTab = "donations" | "membership" | WorkflowCategory;

const categoryTabs: Array<[WorkflowCategory, string, string]> = [
  ["EXPENSE", "Expenses", "EXPENSE_APPROVE"], ["HANDOVER", "Handovers", "HANDOVER_RECORD"],
  ["PAYMENT", "Payments", "EXPENSE_PAYMENT_VERIFY"], ["AGREEMENT", "Agreements", "EXPENSE_PAYMENT_VERIFY"],
  ["ONLINE", "Online", "ONLINE_VERIFY"], ["FUNDS", "Funds", "FUND_CONFIRM"],
  ["BUDGET", "Budgets", "BUDGET_MANAGE"], ["CLOSING", "Closing", "CLOSE_CONFIRM"],
  ["REVERSAL", "Reversals", "REVERSAL_APPROVE"], ["ROLES", "Roles", "ROLE_ASSIGN"],
  ["BATCH", "Submissions", "HANDOVER_RECORD"], ["IN_KIND", "In-kind", "DONATION_APPROVE"],
];

function ApprovalsQueue() {
  const { festivalId, festival, member } = useWorkspace();
  const { t, locale } = useLanguage();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [memberships, setMemberships] = useState<MembershipItem[]>([]);
  const [workflowItems, setWorkflowItems] = useState<WorkflowItem[]>([]);
  const availableTabs: QueueTab[] = [
    ...(member.permissions.includes("DONATION_APPROVE") ? ["donations" as const] : []),
    ...(member.permissions.includes("MEMBERSHIP_REVIEW") ? ["membership" as const] : []),
    ...categoryTabs.filter(([, , permission]) => member.permissions.includes(permission)).map(([category]) => category),
  ];
  const [tab, setTab] = useState<QueueTab>(availableTabs[0] ?? "donations");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      if (tab === "membership") {
        setMemberships(await api<MembershipItem[]>("/membership/requests"));
      } else if (tab === "donations") {
        if (!festivalId) { setItems([]); return; }
        setItems(await api<ReviewItem[]>(`/festivals/${festivalId}/reviews/donations`));
      } else {
        if (!festivalId) { setWorkflowItems([]); return; }
        setWorkflowItems(await api<WorkflowItem[]>(`/festivals/${festivalId}/workflows?category=${tab}`));
      }
    }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not load the review queue."); }
    finally { setLoading(false); }
  }, [festivalId, tab]);
  useEffect(() => { void load(); }, [load]);

  async function decide(item: ReviewItem, decision: "APPROVE" | "REJECT") {
    if (decision === "REJECT" && !reason.trim()) { setReasonId(item.id); setError("Add a reason before rejecting this entry."); return; }
    setWorking(item.id); setError("");
    const scope = `donation-decision:${festivalId}:${item.id}:${decision}`;
    try {
      await api(`/festivals/${festivalId}/donations/${item.id}/decision`, { method: "POST", headers: { "Idempotency-Key": stableOperationKey(scope) }, body: JSON.stringify({ decision, reason: decision === "REJECT" ? reason.trim() : null }) });
      clearStableOperationKey(scope);
      setReasonId(""); setReason(""); await load();
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "The review could not be saved."); }
    finally { setWorking(""); }
  }

  async function decideMembership(item: MembershipItem, decision: "APPROVE" | "REJECT") {
    if (decision === "REJECT" && !reason.trim()) { setReasonId(item.id); setError("Add a reason before rejecting this request."); return; }
    setWorking(item.id); setError("");
    const scope = `membership-decision:${item.id}:${decision}`;
    try {
      await api(`/membership/requests/${item.id}/decision`, { method: "POST", headers: { "Idempotency-Key": stableOperationKey(scope) }, body: JSON.stringify({ decision, reason: decision === "REJECT" ? reason.trim() : null }) });
      clearStableOperationKey(scope);
      setReasonId(""); setReason(""); await load();
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "The membership decision could not be saved."); }
    finally { setWorking(""); }
  }

  async function decideWorkflow(item: WorkflowItem, decision: "APPROVE" | "REJECT") {
    if (decision === "REJECT" && !reason.trim()) { setReasonId(item.id); setError("Add a reason before rejecting this request."); return; }
    setWorking(item.id); setError("");
    const scope = `workflow-decision:${festivalId}:${item.id}:${decision}`;
    try {
      await api(`/festivals/${festivalId}/workflows/${item.id}/decision`, { method: "POST", headers: { "Idempotency-Key": stableOperationKey(scope) }, body: JSON.stringify({ decision, reason: decision === "REJECT" ? reason.trim() : null }) });
      clearStableOperationKey(scope); setReasonId(""); setReason(""); await load();
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "The request decision could not be saved."); }
    finally { setWorking(""); }
  }

  return <>
    <PageTitle title="Pending approvals" subtitle={tab === "membership" ? "Review membership requests independently." : festival ? `${festival.name} · ${festival.year} · oldest entries first` : "Review financial entries independently."} />
    {availableTabs.length > 1 && <div className="approval-tabs" role="tablist" aria-label="Review categories">{availableTabs.map((item) => {
      const label = item === "donations" ? "Donations" : item === "membership" ? "Membership" : categoryTabs.find(([category]) => category === item)?.[1] ?? item;
      return <button key={item} role="tab" aria-selected={tab === item} className={`button button-small ${tab === item ? "" : "button-secondary"}`} onClick={() => { setTab(item); setError(""); setReasonId(""); setReason(""); }}>{t(label)}</button>;
    })}</div>}
    {error && <Feedback tone="error">{error}</Feedback>}
    {tab === "membership" ? loading ? <section className="card"><Spinner label="Loading membership requests" /></section> : memberships.length ? <div className="stack">{memberships.map((item) => <article className="card approval-card" key={item.id}>
      <div className="data-row" style={{ paddingTop: 0 }}><span className="avatar">{item.fullName.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{item.fullName}</strong><small>{item.phone} · {t("Request received")}</small></div><StatusPill status={item.status} /></div>
      <Feedback>{t("Phone number was not verified by code. Confirm you know this person before approving.")}</Feedback>
      {reasonId === item.id && <div className="field"><label htmlFor={`reason-${item.id}`}>Reason for rejection</label><textarea id={`reason-${item.id}`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required /></div>}
      <div className="approval-actions"><button className="button button-small" onClick={() => void decideMembership(item, "APPROVE")} disabled={working === item.id || item.id === member.id}>{working === item.id ? t("Saving…") : t("Approve member")}</button><button className="button button-secondary button-small" onClick={() => { setReasonId(item.id); setReason(""); }} disabled={working === item.id || item.id === member.id}>{t("Reject")}</button>{reasonId === item.id && <button className="button button-danger button-small" onClick={() => void decideMembership(item, "REJECT")} disabled={working === item.id || item.id === member.id}>{t("Confirm rejection")}</button>}</div>
      {item.id === member.id && <p className="field-hint">{t("You cannot approve your own request.")}</p>}
    </article>)}</div> : <section className="card empty-state"><strong>{t("No pending membership requests")}</strong>{t("New applicants will appear here.")}</section> : tab !== "donations" ? !festivalId ? <section className="card empty-state"><strong>{t("Choose a festival")}</strong>{t("Requests are grouped by festival.")}</section> : loading ? <section className="card"><Spinner label="Loading requests" /></section> : workflowItems.length ? <div className="stack">{workflowItems.map((item) => <article className="card approval-card" key={item.id}>
      <div className="data-row" style={{ paddingTop: 0 }}><span className="avatar">{item.subject.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{item.subject}</strong><small>{t(item.category.replaceAll("_", " "))} · {t("Submitted by")} {item.createdByName} · {new Date(item.createdAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</small></div><div className="row-end">{Number(item.amount) > 0 && <strong>{formatRupees(item.amount, locale)}</strong>}<StatusPill status={item.status} /></div></div>
      <details className="workflow-details"><summary>{t("Review request details")}</summary><dl>{Object.entries(item.details).map(([key, value]) => <div key={key}><dt>{t(key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " "))}</dt><dd>{value}</dd></div>)}</dl></details>
      {reasonId === item.id && <div className="field"><label htmlFor={`reason-${item.id}`}>Reason for rejection</label><textarea id={`reason-${item.id}`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required /></div>}
      <div className="approval-actions"><button className="button button-small" onClick={() => void decideWorkflow(item, "APPROVE")} disabled={working === item.id || !item.canDecide}>{working === item.id ? t("Saving…") : t("Approve")}</button><button className="button button-secondary button-small" onClick={() => { setReasonId(item.id); setReason(""); }} disabled={working === item.id || !item.canDecide}>{t("Reject")}</button>{reasonId === item.id && <button className="button button-danger button-small" onClick={() => void decideWorkflow(item, "REJECT")} disabled={working === item.id || !item.canDecide}>{t("Confirm rejection")}</button>}</div>
    </article>)}</div> : <section className="card empty-state"><strong>{t("Nothing waiting for review")}</strong>{t("Your queue is caught up for this category.")}</section> : !festivalId ? <section className="card empty-state"><strong>{t("Choose a festival")}</strong>{t("Donation reviews are grouped by festival.")}</section> : loading ? <section className="card"><Spinner label="Loading approvals" /></section> : items.length ? <div className="stack">{items.map((item) => <article className="card approval-card" key={item.id}>
      <div className="data-row" style={{ paddingTop: 0 }}><span className="avatar">{item.donorName.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{item.donorName}</strong><small>{t("Collected by")} {item.collectedByName} · {new Date(item.createdAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</small></div><div className="row-end"><strong>{formatRupees(item.amount, locale)}</strong><StatusPill status={item.status} /></div></div>
      <div className="detail-lines"><div className="detail-line"><span>{t("Payment method")}</span><strong>{t(item.method.replaceAll("_", " "))}</strong></div>{item.onlineReference && <div className="detail-line"><span>{t("Transaction reference")}</span><strong>{item.onlineReference}</strong></div>}</div>
      {reasonId === item.id && <div className="field"><label htmlFor={`reason-${item.id}`}>Reason for rejection</label><textarea id={`reason-${item.id}`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required /></div>}
      <div className="approval-actions"><button className="button button-small" onClick={() => void decide(item, "APPROVE")} disabled={working === item.id || !item.canDecide}>{working === item.id ? t("Saving…") : t("Approve")}</button><button className="button button-secondary button-small" onClick={() => { setReasonId(item.id); setReason(""); }} disabled={working === item.id || !item.canDecide}>{t("Reject")}</button>{reasonId === item.id && <button className="button button-danger button-small" onClick={() => void decide(item, "REJECT")} disabled={working === item.id || !item.canDecide}>{t("Confirm rejection")}</button>}</div>
      {!item.canDecide && <p className="field-hint">{t("You cannot review a payment you recorded or collected.")}</p>}
      <p className="field-hint">{t("Approval creates the receipt.")}</p>
    </article>)}</div> : <section className="card empty-state"><strong>{t("All caught up")}</strong>{t("There are no donation entries waiting for review.")}</section>}
  </>;
}

export default function ApprovalsPage() { return <ApprovalsQueue />; }
