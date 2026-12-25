"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { CollectionsChart, useWeeklyCollections } from "@/components/CollectionsChart";
import { PageTitle } from "@/components/PageTitle";
import { StatusPill } from "@/components/StatusPill";
import { api, apiAllPages, ApiError, clearStableOperationKey, formatRupees, stableOperationKey, withFestival } from "@/lib/api";
import { featureScreens, referenceScreens, type FeatureScreen as FeatureScreenDefinition, type ScreenField } from "@/lib/screen-catalog";
import type { AdminUser, DashboardSummary, Donor } from "@/lib/types";
import { canAccessScreen, canCreateExpense, getWorkflowCreatePermission } from "@/lib/screen-access";
import { translateFeatureScreen, useLanguage } from "@/lib/i18n";

const reportTypes = [
  ["financial-summary", "Financial summary", "Festival income, spending, available balance and surplus or deficit."],
  ["daily-collections", "Daily collections", "Donation totals grouped by collection date."],
  ["cash-bank", "Cash and bank requests", "Approved fund request amounts grouped by account."],
  ["collector-dues", "Collector dues", "Cash handovers that are still outstanding."],
  ["locality-totals", "Locality totals", "Approved contributions grouped by donor locality."],
  ["budget-actual", "Budget vs actual", "Spending progress by category."],
  ["vendor-dues", "Vendor dues", "Agreement amounts and payments due."],
  ["donor-history", "Donor history", "Approved contribution history for each donor."],
  ["refunds-reversals", "Refunds & reversals", "Refund requests and transaction reversals."],
  ["annual-summary", "Annual summary", "Festival balances across the selected year."],
  ["transaction-ledger", "Debit & credit ledger", "View donation, expense, payment and fund movements."],
] as const;
type ReportData = { type: string; title: string; columns: string[]; rows: string[][]; note: string };

function FormField({ field }: { field: ScreenField }) {
  const { t } = useLanguage();
  const id = `feature-${field.name}`;
  return <div className="field">
    <label htmlFor={id}>{field.label}{field.required ? " *" : ""}</label>
    {field.type === "select" ? <select id={id} name={field.name} required={field.required} defaultValue="">
      <option value="" disabled>{t("Select an option")}</option>
      {field.options?.map((option) => <option key={option}>{option}</option>)}
    </select> : field.type === "textarea" ? <textarea id={id} name={field.name} required={field.required} placeholder={field.placeholder} />
      : <input id={id} name={field.name} type={field.type ?? "text"} step={field.type === "number" ? "0.01" : undefined} required={field.required} placeholder={field.placeholder} />}
    {field.hint && <span className="field-hint">{field.hint}</span>}
  </div>;
}

function RelatedScreens({ slugs }: { slugs?: string[] }) {
  const { t } = useLanguage();
  const { member } = useWorkspace();
  if (!slugs?.length) return null;
  const items = slugs.map((slug) => featureScreens[slug] ?? referenceScreens.find((screen) => screen.href === `/${slug}`))
    .filter((item): item is FeatureScreenDefinition => Boolean(item)
      && canAccessScreen(item.href.slice(1), member.permissions)
      && (item.href !== "/expense" || canCreateExpense(member.permissions, member.roles)));
  if (!items.length) return null;
  return <section className="card section-title-card">
    <div className="section-title"><div><h2>{t("Related screens")}</h2><p className="muted">{t("Continue with a connected workflow.")}</p></div></div>
    <div className="screen-related-grid">{items.map((rawItem) => { const item = translateFeatureScreen(rawItem, t); return <Link className="screen-related-link" href={item.href} key={item.href}>
      <span className="quick-action-icon"><Icon name={item.icon} /></span><span className="row-main"><strong>{item.title}</strong><small>{item.description}</small></span><Icon name="chevron" />
    </Link>; })}</div>
  </section>;
}

function UnconnectedNotice({ message, title = "Data and actions are not connected yet." }: { message?: string; title?: string }) {
  return <div className="soft-notice screen-backend-note"><strong>{title}</strong><span>{message ?? "This screen is part of the supplied design set, but the current backend does not provide this workflow."}</span></div>;
}

type WorkflowCategory = "EXPENSE" | "HANDOVER" | "PAYMENT" | "AGREEMENT" | "ONLINE" | "FUNDS" | "BUDGET" | "CLOSING" | "REVERSAL" | "ROLES" | "BATCH" | "IN_KIND";
type WorkflowRecord = {
  id: string;
  festivalId: string;
  category: WorkflowCategory;
  subject: string;
  amount: string;
  details: Record<string, string>;
  status: string;
  createdBy: string;
  createdByName: string;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
  canDecide: boolean;
};
type VendorRecord = { id: string; name: string; phone: string | null; locality: string | null; notes: string | null; status: string; createdAt: string };
type AgreementPaymentOption = { agreementId: string; vendor: string; scope: string; agreedAmount: string; approvedPayments: string; pendingPayments: string; availableAmount: string };
type DonorHistoryItem = { id: string; number: string; festival: string; year: number; amount: string; method: string; status: string; collectedBy: string; collectionDate: string; createdAt: string };
type DonorYearSummary = { year: number; approvedTotal: string; donationCount: number };
type DonorSummary = { lifetimeApprovedTotal: string; years: DonorYearSummary[] };
type CommitmentRecord = { id: string; donorId: string; donorName: string; expectedAmount: string; approvedAmount: string; pendingAmount: string; remainingAmount: string; remainingIfPendingApprovedAmount: string; excessAmount: string; status: string };
type AuditEntry = { id: string; actorName: string; action: string; entityType: string; entityId: string | null; beforeValues: string | null; afterValues: string | null; reason: string | null; viaAdminPanel: boolean; occurredAt: string };
type SecurityAccount = { id: string; fullName: string; phone: string; status: string; roles: string[]; failedLoginCount: number; lockedUntil: string | null; lastLoginAt: string | null };
type ClubSettings = { clubName: string; verificationThreshold: string; backdatingDays: number; receiptPrefix: string };

const workflowCategoryByForm: Record<string, WorkflowCategory> = {
  expense: "EXPENSE", handover: "HANDOVER", payment: "PAYMENT", addagreement: "AGREEMENT",
  opening: "FUNDS", other: "FUNDS", transfer: "FUNDS", refunds: "FUNDS", gift: "IN_KIND",
  reversal: "REVERSAL", count: "CLOSING", newbudget: "BUDGET", batch: "BATCH",
};

const workflowCategoryByList: Record<string, WorkflowCategory> = {
  expenses: "EXPENSE", submissions: "BATCH", handover: "HANDOVER", reconciliation: "HANDOVER",
  payment: "PAYMENT", agreements: "AGREEMENT", verify: "ONLINE", confirmations: "ROLES",
  refunds: "FUNDS", funds: "FUNDS", closing: "CLOSING", registercash: "CLOSING",
  reversal: "REVERSAL", budgets: "BUDGET", categories: "BUDGET",
};

function WorkflowForm({ definition }: { definition: FeatureScreenDefinition }) {
  const { festivalId, festival, member } = useWorkspace();
  const router = useRouter();
  const slug = definition.href.slice(1);
  const category = workflowCategoryByForm[slug];
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [paymentOptions, setPaymentOptions] = useState<AgreementPaymentOption[]>([]);
  const [paymentOptionsLoading, setPaymentOptionsLoading] = useState(false);
  const [paymentOptionsError, setPaymentOptionsError] = useState("");
  const [selectedPaymentAgreement, setSelectedPaymentAgreement] = useState("");
  const [paymentVendor, setPaymentVendor] = useState("");
  const canSubmit = slug === "newfestival" ? member.permissions.includes("FESTIVAL_MANAGE")
    : slug === "newmember" ? member.permissions.includes("USER_CREATE")
    : Boolean(getWorkflowCreatePermission(slug) && member.permissions.includes(getWorkflowCreatePermission(slug)!))
      && (slug !== "expense" || canCreateExpense(member.permissions, member.roles));

  useEffect(() => {
    if (slug !== "payment" || !festivalId || !canSubmit) return;
    let active = true;
    setPaymentOptionsLoading(true);
    setPaymentOptionsError("");
    api<AgreementPaymentOption[]>(`/festivals/${festivalId}/workflows/payment-options`)
      .then((options) => {
        if (!active) return;
        setPaymentOptions(options);
        const search = new URLSearchParams(window.location.search);
        const requestedAgreementId = search.get("agreementId")?.trim();
        if (requestedAgreementId) {
          const matchingAgreement = options.find((option) => option.agreementId === requestedAgreementId && Number(option.availableAmount) > 0);
          if (matchingAgreement) {
            setSelectedPaymentAgreement(matchingAgreement.agreementId);
            setPaymentVendor(matchingAgreement.vendor);
          }
        }
        const requestedVendor = search.get("vendor")?.trim();
        if (requestedVendor) {
          setPaymentVendor(requestedVendor);
          const matchingAgreement = options.find((option) => option.vendor.toLocaleLowerCase() === requestedVendor.toLocaleLowerCase() && Number(option.availableAmount) > 0);
          setSelectedPaymentAgreement(matchingAgreement?.agreementId ?? "__standalone__");
        }
      })
      .catch((cause) => {
        if (active) setPaymentOptionsError(cause instanceof ApiError ? cause.message : "Could not load approved agreements.");
      })
      .finally(() => { if (active) setPaymentOptionsLoading(false); });
    return () => { active = false; };
  }, [canSubmit, festivalId, slug]);

  const selectedAgreement = paymentOptions.find((option) => option.agreementId === selectedPaymentAgreement);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setMessage(""); setError("");
    const form = new FormData(event.currentTarget);
    const values: Record<string, string> = {};
    for (const [key, value] of form.entries()) {
      if (value instanceof File) {
        if (value.name) values[`${key}FileName`] = value.name;
      } else if (String(value).trim()) values[key] = String(value).trim();
    }
    try {
      if (slug === "payment") {
        if (!selectedPaymentAgreement) throw new Error("Choose an approved agreement or select a one-time payment.");
        if (selectedPaymentAgreement === "__standalone__") {
          delete values.agreementId;
          if (!values.vendor) throw new Error("Enter the vendor name for a one-time payment.");
        } else {
          const agreement = paymentOptions.find((option) => option.agreementId === selectedPaymentAgreement);
          if (!agreement || Number(agreement.availableAmount) <= 0) throw new Error("This agreement has no remaining amount available for payment.");
          values.agreementId = agreement.agreementId;
          delete values.vendor;
        }
      }
      if (slug === "newfestival") {
        const startDate = values.startDate ?? values.start;
        const endDate = values.endDate ?? values.end;
        if (!startDate || !endDate) throw new Error("Enter the start and end dates.");
        await api("/festivals", { method: "POST", body: JSON.stringify({ name: values.name, startDate, endDate, year: Number(startDate.slice(0, 4)) }) });
        setMessage("Festival created. Refreshing the festival list…");
        window.sessionStorage.removeItem("club-fund-festival");
        window.setTimeout(() => router.push("/festivals"), 500);
        return;
      }
      if (slug === "newmember") {
        await api("/admin/users", { method: "POST", body: JSON.stringify({
          fullName: values.fullName ?? values.name, phone: values.phone ?? values.mobile,
          temporaryPassword: values.temporaryPassword, role: values.role, address: values.address ?? null,
        }) });
        setMessage("Member account created. The user must change the temporary password at first sign in.");
        window.setTimeout(() => router.push("/members"), 700);
        return;
      }
      if (slug === "addvendor") {
        if (!festivalId) throw new Error("Choose a festival before adding a vendor.");
        await api<VendorRecord>(withFestival("/vendors", festivalId), { method: "POST", body: JSON.stringify({ name: values.name, phone: values.phone ?? null, locality: values.locality ?? null, notes: values.notes ?? null }) });
        setMessage("Vendor saved and linked to this festival.");
        window.setTimeout(() => router.push("/vendors"), 500);
        return;
      }
      if (!category || !festivalId) throw new Error("Choose a festival before submitting this request.");
      const amount = values.amount ?? values.budget ?? values.countedCash ?? values.openingAmount ?? "";
      const subject = slug === "newbudget"
        ? [values.category, values.vendor].filter(Boolean).join(" · ") || definition.title
        : slug === "payment" ? selectedAgreement?.vendor ?? values.vendor ?? definition.title
          : values.description ?? values.name ?? values.scope ?? values.transactionNumber ?? values.receiptNumber ?? values.vendor ?? definition.title;
      const details: Record<string, string> = { ...values, formType: slug };
      delete details.amount; delete details.budget; delete details.countedCash; delete details.openingAmount;
      await api<WorkflowRecord>(`/festivals/${festivalId}/workflows`, { method: "POST", body: JSON.stringify({ category, subject, amount, details }) });
      setMessage("Request saved and sent for independent review.");
      const destination = slug === "refunds" ? "/refunds" : category === "BUDGET" ? "/budgets" : category === "EXPENSE" ? "/expenses" : category === "HANDOVER" ? "/handover" : category === "REVERSAL" ? "/reversal" : category === "BATCH" ? "/submissions" : category === "AGREEMENT" ? "/agreements" : "/approvals";
      window.setTimeout(() => router.push(destination), 650);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : cause instanceof Error ? cause.message : "Could not save this request.");
    } finally { setSaving(false); }
  }

  return <>
    {error && <Feedback tone="error">{error}</Feedback>}
    {message && <Feedback tone="success">{message}</Feedback>}
    <div className="grid-two"><section className="card">
      <h2>{definition.title} details</h2><p className="muted screen-intro">{festival ? `${festival.name} · ${festival.year}` : definition.description}</p>
      <form onSubmit={(event) => void submit(event)}>
        {slug === "payment" && <div className="field">
          <label htmlFor="feature-agreementId">Approved agreement or payment type *</label>
          <select id="feature-agreementId" name="agreementId" value={selectedPaymentAgreement} onChange={(event) => setSelectedPaymentAgreement(event.target.value)} required>
            <option value="">{paymentOptionsLoading ? "Loading approved agreements…" : "Choose an agreement or payment type"}</option>
            {paymentOptions.map((option) => <option key={option.agreementId} value={option.agreementId} disabled={Number(option.availableAmount) <= 0}>
              {option.vendor} · {option.scope} · {Number(option.availableAmount) > 0 ? `${formatRupees(option.availableAmount)} available` : "Fully allocated"}
            </option>)}
            <option value="__standalone__">One-time vendor payment (no agreement)</option>
          </select>
          {selectedAgreement && <div className="soft-notice screen-backend-note">
            <strong>{selectedAgreement.vendor} · {selectedAgreement.scope}</strong>
            <span>Agreed {formatRupees(selectedAgreement.agreedAmount)} · paid {formatRupees(selectedAgreement.approvedPayments)} · awaiting review {formatRupees(selectedAgreement.pendingPayments)} · available {formatRupees(selectedAgreement.availableAmount)}</span>
          </div>}
          {paymentOptionsError && <span className="field-hint">{paymentOptionsError}</span>}
          <span className="field-hint">Pending payments reserve part of the agreement so multiple requests cannot exceed its approved amount.</span>
        </div>}
        {definition.fields?.filter((field) => slug !== "payment" || field.name !== "vendor").map((field) => <FormField field={field} key={field.name} />)}
        {slug === "payment" && selectedPaymentAgreement === "__standalone__" && <div className="field">
          <label htmlFor="feature-vendor">Vendor *</label>
          <input id="feature-vendor" name="vendor" value={paymentVendor} onChange={(event) => setPaymentVendor(event.target.value)} required placeholder="Vendor or service provider" />
        </div>}
        {slug === "newmember" && <div className="field"><label htmlFor="feature-temporaryPassword">Temporary password *</label><input id="feature-temporaryPassword" name="temporaryPassword" type="password" minLength={8} maxLength={64} required autoComplete="new-password" /></div>}
        <button type="submit" className="button button-full" disabled={!canSubmit || saving || (slug === "payment" && paymentOptionsLoading) || (!festivalId && slug !== "newfestival" && slug !== "newmember")}>
        {saving ? "Saving…" : slug === "newfestival" ? "Create festival" : slug === "newmember" ? "Create member account" : slug === "addagreement" ? "Submit agreement for approval" : "Submit for review"}
        </button>
        {!canSubmit && <p className="field-hint">Your role can view this screen, but does not have permission to submit this request.</p>}
        {definition.fields?.some((field) => field.type === "file") && <p className="field-hint">File selection is captured by the browser, but secure attachment storage is not configured yet. Submit the request details without sensitive files.</p>}
      </form>
    </section><section className="card"><h2>Review checklist</h2><ul className="screen-checklist"><li>Confirm the active festival and account.</li><li>Check names, amounts and references before submission.</li><li>Requests remain pending until an eligible independent reviewer decides.</li><li>Rejections include a reason in the decision history.</li></ul>{!festivalId && slug !== "newfestival" && slug !== "newmember" && <Feedback>Choose a festival in the top bar before submitting.</Feedback>}</section></div>
    <RelatedScreens slugs={definition.related} />
  </>;
}

function WorkflowRecords({ category, definition }: { category: WorkflowCategory; definition: FeatureScreenDefinition }) {
  const { festivalId, member } = useWorkspace();
  const [items, setItems] = useState<WorkflowRecord[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [agreementPayments, setAgreementPayments] = useState<AgreementPaymentOption[]>([]);
  const [agreementPaymentsLoading, setAgreementPaymentsLoading] = useState(false);
  useEffect(() => {
    let active = true;
    if (!festivalId) { setItems([]); return; }
    setLoading(true);
    api<WorkflowRecord[]>(`/festivals/${festivalId}/workflows/records?category=${category}`)
      .then((records) => { if (active) { setItems(records); setError(""); } })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load these requests."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [category, festivalId]);
  useEffect(() => {
    let active = true;
    if (category !== "AGREEMENT" || !festivalId) { setAgreementPayments([]); return; }
    setAgreementPaymentsLoading(true);
    api<AgreementPaymentOption[]>(`/festivals/${festivalId}/workflows/payment-options`)
      .then((options) => { if (active) setAgreementPayments(options); })
      .catch(() => { if (active) setAgreementPayments([]); })
      .finally(() => { if (active) setAgreementPaymentsLoading(false); });
    return () => { active = false; };
  }, [category, festivalId]);
  const scopedItems = definition.href === "/refunds" ? items.filter((item) => item.details.formType === "refunds") : items;
  const visible = scopedItems.filter((item) => (status === "ALL" || item.status === status)
    && `${item.subject} ${item.createdByName} ${Object.values(item.details).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()));
  const nextForm = definition.related?.map((slug) => featureScreens[slug]).find((screen) => screen?.mode === "form");
  const nextFormHref = definition.href === "/refunds" ? "/refunds/new" : category === "HANDOVER" ? "/handover/new" : category === "CLOSING" ? "/count" : nextForm?.href;
  const nextFormSlug = definition.href === "/refunds" ? "refunds" : category === "HANDOVER" ? "handover" : category === "CLOSING" ? "count" : nextForm?.href.slice(1);
  const createPermission = nextFormSlug ? getWorkflowCreatePermission(nextFormSlug) : undefined;
  return <>
    {error && <Feedback tone="error">{error}</Feedback>}
    <section className="card">
      <div className="section-title"><div><h2>{definition.title} records</h2><p className="muted">{scopedItems.length} saved requests</p></div>{nextFormHref && createPermission && member.permissions.includes(createPermission) && <Link className="button button-small" href={nextFormHref}>{definition.href === "/refunds" ? "Request refund" : category === "HANDOVER" ? "New handover" : category === "CLOSING" ? "Record cash count" : category === "AGREEMENT" ? "New agreement" : "New request"}</Link>}</div>
      <div className="screen-filter-row"><label className="field search-wrap"><Icon name="search" /><span className="sr-only">Search records</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search requests" /></label><label className="field"><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status"><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></label></div>
      {loading ? <Spinner label={`Loading ${definition.title.toLowerCase()}`} /> : visible.length ? <div className="row-list">{visible.map((item) => <article className={`data-row ${category === "AGREEMENT" ? "workflow-agreement-row" : ""}`} key={item.id}>
        <span className="quick-action-icon"><Icon name={definition.icon} /></span><div className="row-main"><strong>{item.subject}</strong><small>Submitted by {item.createdByName} · {new Date(item.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</small>
          <details className="workflow-details"><summary>Request details</summary><dl>{Object.entries(item.details).filter(([key]) => key !== "formType").map(([key, value]) => <div key={key}><dt>{key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt><dd>{value}</dd></div>)}{item.reviewedByName && <div><dt>Reviewed by</dt><dd>{item.reviewedByName}</dd></div>}{item.rejectionReason && <div><dt>Reason</dt><dd>{item.rejectionReason}</dd></div>}</dl></details>
        </div><div className="row-end">{Number(item.amount) > 0 && <strong>{formatRupees(item.amount)}</strong>}<StatusPill status={item.status} />{category === "EXPENSE" && <Link className="button button-secondary button-small" href={`/voucher/${item.id}`}>Voucher</Link>}</div>
        {category === "AGREEMENT" && item.status === "APPROVED" && (() => {
          const progress = agreementPayments.find((agreement) => agreement.agreementId === item.id);
          if (!progress) return <div className="workflow-agreement-progress"><small>{agreementPaymentsLoading ? "Loading installment totals…" : "Payment balance is unavailable."}</small></div>;
          const paymentPermission = member.permissions.includes("EXPENSE_PAYMENT_RECORD");
          return <div className="workflow-agreement-progress">
            <div><small>Paid</small><strong>{formatRupees(progress.approvedPayments)}</strong></div>
            <div><small>Awaiting review</small><strong>{formatRupees(progress.pendingPayments)}</strong></div>
            <div><small>Still due</small><strong>{formatRupees(String(Math.max(0, Number(progress.agreedAmount) - Number(progress.approvedPayments))))}</strong></div>
            <div><small>Available to pay now</small><strong>{formatRupees(progress.availableAmount)}</strong></div>
            {paymentPermission && Number(progress.availableAmount) > 0 && <Link className="button button-secondary button-small" href={`/payment?agreementId=${encodeURIComponent(progress.agreementId)}`}>Record installment</Link>}
          </div>;
        })()}
      </article>)}</div> : <div className="empty-state screen-table-empty"><strong>{scopedItems.length ? "No matching requests" : "No requests yet"}</strong>{scopedItems.length ? "Change the search or status filter." : definition.empty ?? "New requests will appear here."}</div>}
    </section>
  </>;
}

function WorkflowDetail({ requestId, title, backHref }: { requestId: string; title: string; backHref: string }) {
  const { festivalId, festival } = useWorkspace();
  const [item, setItem] = useState<WorkflowRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!festivalId || !requestId) { setLoading(false); setItem(null); return; }
    setLoading(true); setError("");
    api<WorkflowRecord>(`/festivals/${festivalId}/workflows/${requestId}`)
      .then((value) => { if (active) setItem(value); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load this request."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [festivalId, requestId]);
  return <>
    <PageTitle title={title} subtitle={festival ? `${festival.name} · ${festival.year}` : "Choose a festival to view this request."} />
    {error && <Feedback tone="error">{error}</Feedback>}
    {!festivalId ? <section className="card empty-state"><strong>Choose a festival</strong>Requests are grouped by festival.</section> : loading ? <section className="card"><Spinner label={`Loading ${title.toLowerCase()}`} /></section> : item ? <section className="card stack">
      <div className="section-title"><div><h2>{item.subject}</h2><p className="muted">Submitted by {item.createdByName} · {new Date(item.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</p></div><div className="row-end">{Number(item.amount) > 0 && <strong>{formatRupees(item.amount)}</strong>}<StatusPill status={item.status} /></div></div>
      <dl className="workflow-detail-list">{Object.entries(item.details).filter(([key]) => key !== "formType").map(([key, value]) => <div key={key}><dt>{key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt><dd>{value}</dd></div>)}{item.reviewedByName && <div><dt>Reviewed by</dt><dd>{item.reviewedByName}</dd></div>}{item.rejectionReason && <div><dt>Decision reason</dt><dd>{item.rejectionReason}</dd></div>}</dl>
      <div className="button-row"><Link className="button button-secondary" href={backHref}>Back to list</Link><Link className="button" href="/approvals">Open approvals</Link></div>
    </section> : <section className="card empty-state"><strong>Request not found</strong>This request may have changed or may not be visible to your role.<Link className="button button-secondary" href={backHref} style={{ marginTop: 15 }}>Back to list</Link></section>}
  </>;
}

function RoleManagementScreen() {
  const { festivalId, member } = useWorkspace();
  const [members, setMembers] = useState<AdminUser[]>([]);
  const [targetUserId, setTargetUserId] = useState("");
  const [role, setRole] = useState("CASHIER");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const canPropose = member.permissions.includes("ROLE_ASSIGN");
  useEffect(() => {
    let active = true;
    if (!canPropose) { setLoading(false); return; }
    api<AdminUser[]>("/admin/users?status=ACTIVE")
      .then((items) => { if (active) setMembers(items.filter((item) => item.id !== member.id)); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load active members."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canPropose, member.id]);

  async function propose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    if (!festivalId) { setError("Choose a festival before proposing a role change."); setSaving(false); return; }
    const target = members.find((item) => item.id === targetUserId);
    try {
      await api(`/festivals/${festivalId}/workflows`, { method: "POST", body: JSON.stringify({
        category: "ROLES", subject: `Assign ${role.replaceAll("_", " ")} to ${target?.fullName ?? "member"}`,
        amount: "0", details: { targetUserId, role },
      }) });
      setMessage("Role change sent for independent confirmation."); setTargetUserId("");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not submit the role proposal."); }
    finally { setSaving(false); }
  }

  return <>
    {error && <Feedback tone="error">{error}</Feedback>}{message && <Feedback tone="success">{message}</Feedback>}
    <section className="card"><div className="section-title"><div><h2>Role access</h2><p className="muted">The server checks each permission on every request.</p></div></div>
      <div className="screen-table-wrap"><table className="screen-table"><thead><tr><th>Role</th><th>Collections</th><th>Review work</th><th>Administration</th></tr></thead><tbody>
        <tr><th>Member</th><td>Record donations, search donors, view own entries</td><td>No review decisions</td><td>Own profile</td></tr>
        <tr><th>Cashier</th><td>Collections, expenses and funds</td><td>Donations, expenses, handovers, payments, online, funds and closing</td><td>Cash and bank reconciliation</td></tr>
        <tr><th>Committee</th><td>Collections, planning and budgets</td><td>Membership, payments, reversals and role proposals</td><td>Members, festivals, donors and reports</td></tr>
        <tr><th>Super Admin</th><td>All enabled actions</td><td>All review categories, excluding own submissions</td><td>Create users, manage status and system access</td></tr>
      </tbody></table></div>
      {canPropose && <form className="role-proposal-form" onSubmit={(event) => void propose(event)}><h3>Propose a role change</h3><div className="screen-filter-row"><label className="field"><span>Active member</span><select value={targetUserId} onChange={(event) => setTargetUserId(event.target.value)} required><option value="">Choose member</option>{members.map((item) => <option key={item.id} value={item.id}>{item.fullName} · {item.roles.join(", ")}</option>)}</select></label><label className="field"><span>New role</span><select value={role} onChange={(event) => setRole(event.target.value)}><option value="MEMBER">Member</option><option value="COMMITTEE">Committee</option><option value="CASHIER">Cashier</option></select></label><button className="button" type="submit" disabled={saving || loading || !members.length}>{saving ? "Submitting…" : "Send for confirmation"}</button></div><p className="field-hint">Role changes require another eligible reviewer. Super Admin assignment remains restricted to the Super Admin account tools.</p></form>}
    </section>
    {festivalId && <WorkflowRecords category="ROLES" definition={featureScreens.confirmations} />}
  </>;
}

function VendorDirectory() {
  const { member, festivalId } = useWorkspace();
  const { t } = useLanguage();
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [query, setQuery] = useState("");
  const [linkMode, setLinkMode] = useState(false);
  const [linkingId, setLinkingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setVendors([]);
    setLoading(true);
    if (!festivalId) {
      setVendors([]);
      setLoading(false);
      return () => { active = false; };
    }
    const search = query.trim();
    if (linkMode && search.length < 2) {
      setVendors([]);
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      const path = linkMode ? `/vendors/unlinked?q=${encodeURIComponent(search)}` : "/vendors";
      api<VendorRecord[]>(withFestival(path, festivalId))
        .then((items) => { if (active) setVendors(items); })
        .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load vendors."); })
        .finally(() => { if (active) setLoading(false); });
    }, linkMode ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [festivalId, linkMode, query]);

  async function linkVendor(vendor: VendorRecord) {
    if (!festivalId) return;
    setLinkingId(vendor.id);
    setError("");
    try {
      await api(withFestival(`/vendors/${vendor.id}/festivals`, festivalId), { method: "POST" });
      setVendors((current) => current.filter((item) => item.id !== vendor.id));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not link this vendor to the festival.");
    } finally {
      setLinkingId("");
    }
  }

  const visible = linkMode ? vendors : vendors.filter((vendor) => `${vendor.name} ${vendor.phone ?? ""} ${vendor.locality ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <PageTitle title={t("Vendors")} subtitle={t("Vendor contacts linked to the selected festival.")} action={member.permissions.includes("VENDOR_MANAGE") ? <Link className="button button-small" href="/addvendor">{t("Add vendor")}</Link> : undefined} />
    {error && <Feedback tone="error">{error}</Feedback>}
    <section className="card"><div className="section-title"><div><h2>{t("Vendor directory")}</h2><p className="muted">{vendors.length} {t("active vendors")}</p></div></div>
      <div className="field search-wrap"><Icon name="search" /><label className="sr-only" htmlFor="vendor-search">{t("Search vendors")}</label><input id="vendor-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search by vendor or locality")} /></div>
      {member.permissions.includes("VENDOR_MANAGE") && <button className="button button-secondary button-small" type="button" onClick={() => { setLinkMode((value) => !value); setVendors([]); setError(""); }}>{t(linkMode ? "Show festival vendors" : "Link an existing shared vendor")}</button>}
      {linkMode && <p className="field-hint">{t("Type at least 2 characters to find an existing vendor profile.")}</p>}
      {!festivalId ? <div className="empty-state"><strong>{t("Choose a festival")}</strong>{t("Select a festival from the top bar to view its vendors.")}</div>
        : loading ? <Spinner label={t(linkMode ? "Searching vendors" : "Loading vendors")} /> : visible.length ? <div className="row-list">{visible.map((vendor) => <article className="data-row" key={vendor.id}><span className="avatar">{vendor.name.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{vendor.name}</strong><small>{vendor.locality || t("Not provided")}{vendor.phone ? ` · ${vendor.phone}` : ""}</small>{vendor.notes && <small>{vendor.notes}</small>}</div>{linkMode ? <button className="button button-secondary button-small" type="button" disabled={linkingId === vendor.id} onClick={() => void linkVendor(vendor)}>{t(linkingId === vendor.id ? "Linking…" : "Link to this festival")}</button> : <Link className="button button-secondary button-small" href={`/payment?vendor=${encodeURIComponent(vendor.name)}`}>{t("Record payment")}</Link>}</article>)}</div>
          : <div className="empty-state"><strong>{t(linkMode ? query.trim().length < 2 ? "Search for a shared vendor" : "No unlinked vendors found" : vendors.length ? "No matching vendors" : "No vendors linked to this festival")}</strong>{t(linkMode ? "Search by vendor name or locality." : vendors.length ? "Try a different name or locality." : "Add a vendor or link an existing profile to this festival.")}</div>}
    </section>
  </>;
}

function CommitmentsDirectory() {
  const { festivalId, festival, member } = useWorkspace();
  const [items, setItems] = useState<CommitmentRecord[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!festivalId) { setItems([]); return; }
    setLoading(true);
    api<CommitmentRecord[]>(`/festivals/${festivalId}/commitments`)
      .then((values) => { if (active) setItems(values); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load commitments."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [festivalId]);
  const visible = items.filter((item) => item.donorName.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <PageTitle title="Commitments" subtitle={festival ? `${festival.name} · ${festival.year} · donor targets and collected amounts` : "Donor targets and collected amounts"} action={member.permissions.includes("COMMITMENT_MANAGE") ? <Link className="button button-small" href="/newtarget">Set commitment</Link> : undefined} />
    {error && <Feedback tone="error">{error}</Feedback>}
    <section className="card"><div className="section-title"><div><h2>Donor targets</h2><p className="muted">{items.length} active commitments</p></div></div>
      <div className="field search-wrap"><Icon name="search" /><label htmlFor="commitment-search" className="sr-only">Search commitments</label><input id="commitment-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search donor name" /></div>
      {loading ? <Spinner label="Loading commitments" /> : visible.length ? <div className="row-list">{visible.map((item) => <article className="data-row" key={item.id}><span className="avatar">{item.donorName.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{item.donorName}</strong><small>Received {formatRupees(item.approvedAmount)} · Pending {formatRupees(item.pendingAmount)}</small><small>Remaining {formatRupees(item.remainingAmount)} · after pending {formatRupees(item.remainingIfPendingApprovedAmount)}</small>{item.status === "OVERPAID" && <small>Excess {formatRupees(item.excessAmount)}</small>}</div><div className="row-end"><strong>{formatRupees(item.expectedAmount)}</strong><StatusPill status={item.status} /></div>{member.permissions.includes("COMMITMENT_MANAGE") && <Link className="button button-secondary button-small" href={`/newtarget?donor=${item.donorId}`}>Revise</Link>}</article>)}</div> : <div className="empty-state"><strong>{items.length ? "No matching donors" : "No active commitments"}</strong>{items.length ? "Try another donor name." : "Set a target to track expected contributions for this festival."}</div>}
    </section>
  </>;
}

function TargetForm() {
  const { festivalId, festival } = useWorkspace();
  const router = useRouter();
  const [donors, setDonors] = useState<Donor[]>([]);
  const [commitments, setCommitments] = useState<CommitmentRecord[]>([]);
  const [donorId, setDonorId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setDonors([]);
    setCommitments([]);
    setDonorId("");
    setAmount("");
    setReason("");
    setLoading(true);
    if (!festivalId) { setLoading(false); return; }
    Promise.all([apiAllPages<Donor>(withFestival("/donors", festivalId)), api<CommitmentRecord[]>(`/festivals/${festivalId}/commitments`)]).then(([donorValues, commitmentValues]) => {
      if (!active) return;
      setDonors(donorValues); setCommitments(commitmentValues);
      const requestedDonor = new URLSearchParams(window.location.search).get("donor") ?? "";
      if (requestedDonor && donorValues.some((donor) => donor.id === requestedDonor)) setDonorId(requestedDonor);
    }).catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load donor options."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [festivalId]);
  const selected = commitments.find((item) => item.donorId === donorId);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    if (!festivalId) { setError("Choose a festival first."); setSaving(false); return; }
    if (selected && !reason.trim()) { setError("Add a reason before changing an existing commitment."); setSaving(false); return; }
    const scope = `commitment:${festivalId}:${donorId}:${amount}:${selected?.id ?? "new"}`;
    try {
      if (selected) await api(`/festivals/${festivalId}/commitments/${selected.id}`, { method: "PATCH", headers: { "Idempotency-Key": stableOperationKey(scope) }, body: JSON.stringify({ expectedAmount: amount, reason }) });
      else await api(`/festivals/${festivalId}/commitments`, { method: "POST", headers: { "Idempotency-Key": stableOperationKey(scope) }, body: JSON.stringify({ donorId, expectedAmount: amount }) });
      clearStableOperationKey(scope); router.push("/commitments");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not save this commitment."); }
    finally { setSaving(false); }
  }
  return <>
    <PageTitle title="Set donor commitment" subtitle={festival ? `${festival.name} · ${festival.year}` : "Choose a festival first."} />
    {error && <Feedback tone="error">{error}</Feedback>}
    <section className="card"><form className="stack" onSubmit={(event) => void save(event)}><div className="field"><label htmlFor="target-donor">Donor *</label><select id="target-donor" value={donorId} onChange={(event) => { setDonorId(event.target.value); setAmount(""); setReason(""); }} required><option value="">Choose a donor</option>{donors.map((donor) => <option key={donor.id} value={donor.id}>{donor.name}{donor.locality ? ` · ${donor.locality}` : ""}</option>)}</select></div>
      {selected && <Feedback tone="info">Current target: {formatRupees(selected.expectedAmount)} · Approved: {formatRupees(selected.approvedAmount)} · Pending: {formatRupees(selected.pendingAmount)}</Feedback>}
      <div className="field"><label htmlFor="target-amount">Expected amount (₹) *</label><input id="target-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></div>
      {selected && <div className="field"><label htmlFor="target-reason">Reason for revising *</label><textarea id="target-reason" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} required /></div>}
      <div className="button-row"><button className="button" type="submit" disabled={saving || loading || !donorId || !festivalId}>{saving ? "Saving…" : selected ? "Revise commitment" : "Save commitment"}</button><Link className="button button-secondary" href="/commitments">Cancel</Link></div>
    </form></section>
  </>;
}

function AuditLogScreen() {
  const { member } = useWorkspace();
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true; setLoading(true);
    api<AuditEntry[]>(`/audit?query=${encodeURIComponent(query)}`)
      .then((values) => { if (active) setItems(values); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load the audit log."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query]);
  function exportCsv() {
    const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const rows = [
      ["Time", "Actor", "Action", "Record type", "Record id", "Reason", "Before", "After"],
      ...items.map((item) => [item.occurredAt, item.actorName, item.action, item.entityType, item.entityId ?? "", item.reason ?? "", item.beforeValues ?? "", item.afterValues ?? ""]),
    ];
    const blob = new Blob([`\uFEFF${rows.map((row) => row.map(quote).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "utsav-audit-log.csv"; anchor.click(); URL.revokeObjectURL(url);
  }
  return <>
    <PageTitle title="Audit log" subtitle="Append-only record of account, role and financial actions." action={member.permissions.includes("AUDIT_EXPORT") ? <button className="button button-small button-secondary" onClick={exportCsv} disabled={!items.length}>Export CSV</button> : undefined} />
    {error && <Feedback tone="error">{error}</Feedback>}
    <section className="card"><div className="field search-wrap"><Icon name="search" /><label htmlFor="audit-search" className="sr-only">Search audit history</label><input id="audit-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search person, action or record" /></div>
      {loading ? <Spinner label="Loading audit history" /> : items.length ? <div className="row-list">{items.map((item) => <article className="data-row audit-row" key={item.id}><span className="quick-action-icon"><Icon name="records" /></span><div className="row-main"><strong>{item.action.replaceAll("_", " ")}</strong><small>{item.actorName} · {item.entityType}{item.entityId ? ` · ${item.entityId.slice(0, 8)}` : ""} · {new Date(item.occurredAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</small>{item.reason && <small>Reason: {item.reason}</small>}<details className="workflow-details"><summary>Change details</summary><dl>{item.beforeValues && <div><dt>Before</dt><dd><code>{item.beforeValues}</code></dd></div>}{item.afterValues && <div><dt>After</dt><dd><code>{item.afterValues}</code></dd></div>}</dl></details></div><span className="role-tag">{item.viaAdminPanel ? "Admin panel" : "Workspace"}</span></article>)}</div> : <div className="empty-state"><strong>No matching actions</strong>New audited changes will appear here.</div>}
    </section>
  </>;
}

function SettingsScreen() {
  const [settings, setSettings] = useState<ClubSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    api<ClubSettings>("/settings").then((values) => { if (active) setSettings(values); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load club settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!settings) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const updated = await api<ClubSettings>("/settings", { method: "PUT", body: JSON.stringify(settings) });
      setSettings(updated); setMessage("Club settings saved.");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not save club settings."); }
    finally { setSaving(false); }
  }
  return <>
    <PageTitle title="Club settings" subtitle="Configure the club identity and rules used by financial workflows." />
    {error && <Feedback tone="error">{error}</Feedback>}{message && <Feedback tone="success">{message}</Feedback>}
    {loading ? <section className="card"><Spinner label="Loading settings" /></section> : settings && <section className="card"><form className="stack" onSubmit={(event) => void save(event)}>
      <div className="field"><label htmlFor="settings-name">Club name</label><input id="settings-name" maxLength={120} value={settings.clubName} onChange={(event) => setSettings({ ...settings, clubName: event.target.value })} required /></div>
      <div className="field"><label htmlFor="settings-threshold">Online verification threshold (₹)</label><input id="settings-threshold" type="number" min="0.01" step="0.01" value={settings.verificationThreshold} onChange={(event) => setSettings({ ...settings, verificationThreshold: event.target.value })} required /><span className="field-hint">Online donations at or above this amount need a separate check before approval.</span></div>
      <div className="field"><label htmlFor="settings-backdating">Backdating limit</label><select id="settings-backdating" value={settings.backdatingDays} onChange={(event) => setSettings({ ...settings, backdatingDays: Number(event.target.value) })}><option value={0}>No backdating</option><option value={3}>3 days</option><option value={7}>7 days</option></select></div>
      <div className="field"><label htmlFor="settings-prefix">Receipt prefix</label><input id="settings-prefix" maxLength={12} pattern="[A-Za-z0-9-]{1,12}" value={settings.receiptPrefix} onChange={(event) => setSettings({ ...settings, receiptPrefix: event.target.value })} required /></div>
      <button className="button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save settings"}</button>
    </form></section>}
  </>;
}

function SecurityScreen() {
  const { member } = useWorkspace();
  const [items, setItems] = useState<SecurityAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const canRevoke = member.permissions.includes("TOKEN_REVOKE");
  const canUnlock = member.permissions.includes("ACCOUNT_UNLOCK");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setItems(await api<SecurityAccount[]>("/admin/users/security")); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not load account security status."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function unlock(userId: string) {
    setWorking(userId); setError(""); setMessage("");
    try { await api(`/admin/users/${userId}/unlock`, { method: "POST" }); setMessage("Sign-in lock cleared."); await load(); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not unlock the account."); }
    finally { setWorking(""); }
  }
  async function revokeAll() {
    if (!window.confirm("End every other active club session now? They will need to sign in again.")) return;
    setWorking("all"); setError(""); setMessage("");
    try { await api("/admin/users/sessions/revoke-all", { method: "POST" }); setMessage("All other active sessions were revoked."); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not revoke active sessions."); }
    finally { setWorking(""); }
  }
  return <>
    <PageTitle title="Security" subtitle="Review locked sign-ins and active account access." action={canRevoke ? <button className="button button-small button-secondary" onClick={() => void revokeAll()} disabled={working === "all"}>{working === "all" ? "Ending sessions…" : "Sign everyone out"}</button> : undefined} />
    {error && <Feedback tone="error">{error}</Feedback>}{message && <Feedback tone="success">{message}</Feedback>}
    <section className="card"><div className="section-title"><div><h2>Accounts needing attention</h2><p className="muted">Locked sign-in attempts and blocked accounts.</p></div></div>
      {loading ? <Spinner label="Loading security status" /> : items.length ? <div className="row-list">{items.map((item) => <article className="data-row" key={item.id}><span className="avatar">{item.fullName.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{item.fullName}</strong><small>{item.phone} · {item.roles.join(", ") || "No role"} · {item.status}</small><small>{item.failedLoginCount} failed attempts{item.lockedUntil ? ` · Locked until ${new Date(item.lockedUntil).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}` : ""}</small></div>{canUnlock && (item.failedLoginCount > 0 || item.lockedUntil) && <button className="button button-small" onClick={() => void unlock(item.id)} disabled={working === item.id}>{working === item.id ? "Unlocking…" : "Unlock sign-in"}</button>}</article>)}</div> : <div className="empty-state"><strong>No locked accounts</strong>New sign-in locks will appear here.</div>}
      <p className="field-hint">Account blocking is managed in the Admin panel. Clearing a sign-in lock does not unblock a blocked user.</p>
    </section>
  </>;
}

function BackupsScreen() {
  const [summary, setSummary] = useState<{ database: string; appVersion: string; applicationName: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<{ database: string; appVersion: string; applicationName: string }>("/admin/summary")
    .then(setSummary).catch((cause) => setError(cause instanceof ApiError ? cause.message : "Could not load database status.")); }, []);
  return <><PageTitle title="Backups" subtitle="Review database health and recovery status." />{error && <Feedback tone="error">{error}</Feedback>}<div className="grid-two"><section className="card"><h2>Database status</h2>{summary ? <><StatusPill status={summary.database} /><div className="detail-lines"><div className="detail-line"><span>Application</span><strong>{summary.applicationName}</strong></div><div className="detail-line"><span>Version</span><strong>{summary.appVersion}</strong></div></div></> : <Spinner label="Checking database status" />}</section><section className="card"><h2>Recovery readiness</h2><p className="muted">Backup scheduling, encrypted storage, download, and restore drills are not configured in this deployment.</p><p className="field-hint">Set up and verify a database backup policy in the hosting environment before relying on this system for production records.</p></section></div></>;
}

function MemberDetail({ segments }: { segments: string[] }) {
  const { member } = useWorkspace();
  const userId = segments[1];
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [working, setWorking] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    api<AdminUser[]>("/admin/users?status=ALL")
      .then((items) => { if (active) setUsers(items); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load this member."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);
  const user = users.find((item) => item.id === userId);
  async function setBlocked(blocked: boolean) {
    if (!user) return;
    setWorking(true); setError(""); setMessage("");
    try {
      const updated = await api<AdminUser>(`/admin/users/${user.id}/status`, { method: "PATCH", body: JSON.stringify({ blocked, reason: reason.trim() || null }) });
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item)); setReason("");
      setMessage(blocked ? "Account blocked and active sessions revoked." : "Account unblocked.");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not update account status."); }
    finally { setWorking(false); }
  }
  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return;
    setWorking(true); setError(""); setMessage("");
    try {
      await api(`/admin/users/${user.id}/password/reset`, { method: "POST", body: JSON.stringify({ temporaryPassword }) });
      setTemporaryPassword(""); setMessage("Temporary password set. Share it with the user using your usual secure channel.");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not reset the password."); }
    finally { setWorking(false); }
  }
  async function revokeSessions() {
    if (!user) return;
    setWorking(true); setError(""); setMessage("");
    try { await api(`/admin/users/${user.id}/sessions/revoke`, { method: "POST" }); setMessage("The member’s active sessions were revoked."); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not revoke sessions."); }
    finally { setWorking(false); }
  }
  if (!userId) return <><PageTitle title="Member details" subtitle="Choose an account from the member directory." /><Link className="button button-secondary" href="/members">Open members</Link></>;
  return <>
    <PageTitle title={user?.fullName ?? "Member details"} subtitle="Review account status, role and access controls." />
    {error && <Feedback tone="error">{error}</Feedback>}{message && <Feedback tone="success">{message}</Feedback>}
    {loading ? <section className="card"><Spinner label="Loading member details" /></section> : user ? <div className="grid-two">
      <section className="card"><div className="profile-summary"><span className="avatar profile-large-avatar">{user.fullName.slice(0, 1).toUpperCase()}</span><div><h2>{user.fullName}</h2><p className="muted">{user.phone}</p></div></div><div className="detail-lines"><div className="detail-line"><span>Status</span><StatusPill status={user.status} /></div><div className="detail-line"><span>Role</span><strong>{user.roles.map((role) => role.replaceAll("_", " ")).join(", ") || "No assigned role"}</strong></div><div className="detail-line"><span>Added</span><strong>{new Date(user.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</strong></div><div className="detail-line"><span>Last active</span><strong>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "Never signed in"}</strong></div></div><Link className="button button-secondary button-small" href="/roles">View role permissions</Link></section>
      <section className="card"><h2>Account controls</h2>{user.id === member.id && <Feedback>You cannot block or reset your own account from this screen.</Feedback>}
        <div className="field"><label htmlFor="member-control-reason">Reason for status change <span className="muted">(optional)</span></label><textarea id="member-control-reason" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></div>
        <div className="button-row"><button className={user.status === "BLOCKED" ? "button" : "button button-danger"} onClick={() => void setBlocked(user.status !== "BLOCKED")} disabled={working || user.id === member.id}>{user.status === "BLOCKED" ? "Unblock account" : "Block account"}</button>{member.permissions.includes("TOKEN_REVOKE") && <button className="button button-secondary" onClick={() => void revokeSessions()} disabled={working || user.id === member.id}>Force sign out</button>}</div>
        {member.permissions.includes("PASSWORD_RESET") && <form className="stack" onSubmit={(event) => void resetPassword(event)} style={{ marginTop: 24 }}><div className="field"><label htmlFor="member-temp-password">New temporary password</label><input id="member-temp-password" type="password" minLength={8} maxLength={64} autoComplete="new-password" value={temporaryPassword} onChange={(event) => setTemporaryPassword(event.target.value)} required /></div><button className="button button-secondary" type="submit" disabled={working || user.id === member.id}>Reset password and require change</button><p className="field-hint">The temporary password expires after 24 hours.</p></form>}
      </section>
    </div> : <section className="card empty-state"><strong>Member not found</strong>The account may have changed or may not be visible to your role.<Link className="button button-secondary" href="/members" style={{ marginTop: 15 }}>Back to members</Link></section>}
  </>;
}

function ReportsGallery() {
  const { festivalId, festival } = useWorkspace();
  const { t, locale } = useLanguage();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!festivalId) { setSummary(null); return; }
    setLoading(true);
    api<DashboardSummary>(`/festivals/${festivalId}/dashboard`)
      .then((value) => { if (active) { setSummary(value); setError(""); } })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load the financial summary."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [festivalId]);
  const weeklyCollections = useWeeklyCollections(festivalId, summary?.weeklyCollections, Boolean(summary));
  return <section className="card">
    <div className="section-title"><div><h2>{festival ? `${festival.name} · ${festival.year}` : t("Festival summary")}</h2><p className="muted">{t("A quick donation snapshot. Open a report below for expenses, budgets, vendor dues, refunds and collections.")}</p></div></div>
    {error && <Feedback tone="error">{error}</Feedback>}
    {!festivalId ? <div className="empty-state"><strong>{t("Choose a festival")}</strong>{t("Select a festival from the top bar to view its totals.")}</div> : loading ? <Spinner label="Loading report totals" /> : summary ? <div className="metrics screen-report-summary">
      <div className="card metric-card metric-green"><span className="metric-label">{t("Approved donations")}</span><strong className="metric-value">{formatRupees(summary.approvedDonations, locale)}</strong></div>
      <div className="card metric-card"><span className="metric-label">{t("Approved entries")}</span><strong className="metric-value">{summary.approvedDonationCount}</strong></div>
      <div className="card metric-card"><span className="metric-label">{t("Awaiting review")}</span><strong className="metric-value">{summary.pendingDonations}</strong></div>
    </div> : null}
    {weeklyCollections && <div className="section-title"><CollectionsChart data={weeklyCollections} /></div>}
    <div className="section-title"><div><h2>{t("Available report types")}</h2><p className="muted">{t("Choose the view you need for the selected festival.")}</p></div></div>
    <div className="screen-report-grid">{reportTypes.map(([slug, title, description]) => <Link className="screen-report-card" href={`/report/${slug}`} key={slug}>
      <span className="quick-action-icon"><Icon name="records" /></span><strong>{t(title)}</strong><small>{t(description)}</small><span className="text-link">{t("Open report")} <Icon name="arrow" size={15} /></span>
    </Link>)}</div>
  </section>;
}

function ReportDetail({ type }: { type: string }) {
  const { festivalId, festival } = useWorkspace();
  const { locale, t } = useLanguage();
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const pageSize = type === "transaction-ledger" ? 10 : 25;
  useEffect(() => {
    let active = true;
    if (!festivalId) { setReport(null); return; }
    setLoading(true); setError("");
    api<ReportData>(`/festivals/${festivalId}/reports/${type}`)
      .then((value) => { if (active) setReport(value); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load this report."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [festivalId, type]);
  useEffect(() => setPage(0), [type, festivalId]);
  const pageCount = report ? Math.max(1, Math.ceil(report.rows.length / pageSize)) : 1;
  const visibleRows = report?.rows.slice(page * pageSize, (page + 1) * pageSize) ?? [];
  function ledgerAmountClass(column: string, value: string) {
    if (type !== "transaction-ledger" || (column !== "Debit" && column !== "Credit")) return undefined;
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount === 0) return undefined;
    if (column === "Debit") return "ledger-expense";
    if (column === "Credit") return "ledger-income";
    return undefined;
  }
  function localizeReportCell(value: string, column: string) {
    if (type === "financial-summary") return t(value);
    if (column === "Status") {
      const label = value.toLowerCase().split("_").map((part) => part ? `${part[0].toUpperCase()}${part.slice(1)}` : part).join(" ");
      return t(label);
    }
    if (type === "transaction-ledger" && column === "Entry") return t(value);
    if (type === "budget-actual" && column === "Category") return t(value);
    if (type === "refunds-reversals" && column === "Request") return t(value);
    if (type === "cash-bank" && column === "Account" && ["Cash", "Bank", "UPI"].includes(value)) return t(value);
    return value;
  }
  function downloadCsv() {
    if (!report) return;
    const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const metadata: string[][] = type === "financial-summary" ? [
      [t("Report"), t(report.title)],
      [t("Festival"), festival?.name ?? t("Festival")],
      [t("Festival year"), String(festival?.year ?? "")],
      [t("Generated at"), new Date().toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })],
      [t("Calculation basis"), t(report.note)],
      [],
    ] : [];
    const content = [
      ...metadata.map((row) => row.map(quote).join(",")),
      report.columns.map((column) => quote(t(column))).join(","),
      ...report.rows.map((row) => row.map((value, index) => quote(localizeReportCell(value, report.columns[index]))).join(",")),
    ].join("\r\n");
    const blob = new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    const festivalName = festival?.name.trim().replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, "-") || "festival";
    anchor.href = url;
    anchor.download = type === "financial-summary"
      ? `utsav-financial-summary-${festivalName}-${festival?.year ?? "report"}.csv`
      : `utsav-${report.type}-${festival?.year ?? "report"}.csv`;
    anchor.click(); URL.revokeObjectURL(url);
  }
  return <section className="card screen-report-detail"><span className="eyebrow">{festival ? `${festival.name} · ${festival.year}` : "Festival report"}</span>
    {error && <Feedback tone="error">{t(error)}</Feedback>}
    {loading ? <Spinner label={t("Loading report")} /> : report ? <>
      <div className="section-title"><div><h2>{t(report.title)}</h2><p className="muted">{t(report.note)}</p></div><div className="button-row"><button className="button button-secondary button-small" onClick={downloadCsv}>{t("Download CSV")}</button><button className="button button-secondary button-small" onClick={() => window.print()}>{t("Save PDF")}</button></div></div>
      {report.rows.length ? <><div className="screen-table-wrap"><table className="screen-table"><thead><tr>{report.columns.map((column) => <th key={column}>{t(column)}</th>)}</tr></thead><tbody>{visibleRows.map((row, index) => {
        const rowClass = type === "financial-summary"
          ? row[0] === "Total income" || row[0] === "Total spending"
            ? "financial-summary-total"
            : row[0] === "Available balance"
              ? `financial-summary-balance ${Number(row[1]) < 0 ? "financial-summary-deficit" : "financial-summary-surplus"}`
              : row[0] === "Financial position" ? "financial-summary-position" : undefined
          : undefined;
        return <tr className={rowClass} key={`${page}-${index}-${row[0]}`}>{row.map((cell, cellIndex) => {
        const column = report.columns[cellIndex];
        const value = type === "financial-summary" && column === "Amount / count"
          && !["Financial position", "Pending workflow requests (not counted)", "Pending donations (not counted)"].includes(row[0])
          ? formatRupees(cell, locale)
          : type === "transaction-ledger" && (column === "Debit" || column === "Credit")
          ? formatRupees(cell)
          : type === "transaction-ledger" && column === "Date"
            ? new Date(`${cell}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
            : localizeReportCell(cell, column);
        return <td className={ledgerAmountClass(column, cell)} key={`${index}-${cellIndex}`}>{value}</td>;
      })}</tr>;
      })}</tbody></table></div><div className="pagination-bar"><span>{t(`Showing ${page * pageSize + 1}–${Math.min((page + 1) * pageSize, report.rows.length)} of ${report.rows.length}`)}</span><div className="button-row"><button className="button button-secondary button-small" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0}>{t("Previous")}</button><span className="muted">{t(`Page ${page + 1} of ${pageCount}`)}</span><button className="button button-secondary button-small" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={page + 1 >= pageCount}>{t("Next")}</button></div></div></> : <div className="empty-state"><strong>{t("No report rows yet")}</strong>{t("Saved records will appear here as they are entered and reviewed.")}</div>}
    </> : !festivalId ? <div className="empty-state"><strong>{t("Choose a festival")}</strong>{t("Reports are grouped by festival.")}</div> : null}
  </section>;
}

function DesignGallery() {
  const { member } = useWorkspace();
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const screens = useMemo(() => {
    const value = query.trim().toLowerCase();
    const memberOnly = member.roles.includes("MEMBER")
      && !member.roles.some((role) => ["COMMITTEE", "CASHIER", "SUPER_ADMIN", "FESTIVAL_COMMITTEE", "FESTIVAL_CASHIER"].includes(role));
    const keyScreenHrefs = new Set([
      "/", "/collect", "/records", "/donors", "/commitments", "/approvals",
      "/expenses", "/handover", "/agreements", "/vendors", "/budgets", "/funds",
      "/reconciliation", "/submissions", "/refunds", "/closing",
      "/reports", "/audit", "/admin", "/members", "/roles", "/settings",
      "/profile", "/notifications",
    ]);
    return referenceScreens.filter((screen) => keyScreenHrefs.has(screen.href)
      && !(memberOnly && screen.href === "/expenses")
      && canAccessScreen(screen.href.split("/").filter(Boolean)[0] ?? "", member.permissions)
      && (!value || `${screen.title} ${screen.group} ${screen.description}`.toLowerCase().includes(value)));
  }, [member.permissions, member.roles, query]);
  const groups = Array.from(new Set(screens.map((screen) => screen.group)));
  return <>
    <section className="card screen-directory-search">
      <div className="section-title"><div><h2>{t("Key workflows")}</h2><p className="muted">{t("Main pages for collections, festival finance, reports, and account management. Supporting forms are linked from these pages.")}</p></div><span className="screen-count">{screens.length} {t("shown")}</span></div>
      <div className="field search-wrap"><Icon name="search" /><label htmlFor="gallery-search" className="sr-only">{t("Search screen gallery")}</label><input id="gallery-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search by page or topic")} /></div>
    </section>
    <div className="screen-directory-grid">{groups.map((group) => <section className="card screen-directory-group" key={group}>
      <div className="section-title"><h2>{t(group)}</h2><span className="muted">{screens.filter((screen) => screen.group === group).length}</span></div>
      <div className="row-list">{screens.filter((screen) => screen.group === group).map((rawScreen) => { const screen = translateFeatureScreen(rawScreen, t); return <Link className="data-row screen-directory-row" href={screen.href} key={screen.href}>
        <span className="quick-action-icon"><Icon name={screen.icon} /></span><span className="row-main"><strong>{screen.title}</strong><small>{screen.description}</small></span><Icon name="chevron" />
      </Link>; })}</div>
    </section>)}</div>
  </>;
}

function AddDonorScreen() {
  const { t } = useLanguage();
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Donor | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmSimilar, setConfirmSimilar] = useState(false);
  const { member, festivalId } = useWorkspace();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const formElement = event.currentTarget;
    const data = new FormData(formElement);
    try {
      if (!festivalId) throw new Error("Choose a festival before adding a donor.");
      const donor = await api<Donor>(withFestival("/donors", festivalId), { method: "POST", body: JSON.stringify({
        name: data.get("name"), phone: data.get("phone") || null, locality: data.get("locality") || null,
        notes: data.get("notes") || null, confirmSimilarMatch: confirmSimilar,
      }) });
      setCreated(donor);
      setConfirmSimilar(false);
      formElement.reset();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409 && cause.message.startsWith("Possible duplicate donor:")) setConfirmSimilar(true);
      setError(cause instanceof ApiError ? cause.message : "Could not save this donor.");
    } finally { setSaving(false); }
  }

  return <>
    <PageTitle title="Add donor" subtitle={t("Save a shared donor profile and link it to the selected festival.")} />
    {!festivalId && <Feedback>{t("Choose a festival in the top bar before adding a donor.")}</Feedback>}
    {!member.permissions.includes("DONOR_CREATE") ? <UnconnectedNotice message="Your role does not include permission to create donor records." /> : created ? <section className="card stack">
      <Feedback tone="success">{created.name} was added to the donor directory.</Feedback>
      <div className="detail-lines"><div className="detail-line"><span>Donor</span><strong>{created.name}</strong></div><div className="detail-line"><span>Locality</span><strong>{created.locality || "Not provided"}</strong></div><div className="detail-line"><span>Mobile</span><strong>{created.phoneMasked || "Not provided"}</strong></div></div>
      <div className="button-row"><Link className="button" href={`/donor/${created.id}`}>View donor</Link><Link className="button button-secondary" href="/donors">Open directory</Link><button className="button button-soft" onClick={() => setCreated(null)}>Add another</button></div>
    </section> : <div className="grid-two">
      <form className="card" onSubmit={(event) => void save(event)}>
        <h2>Donor details</h2><p className="muted" style={{ marginTop: 5 }}>Check the directory first to avoid creating a duplicate.</p>
        {error && <Feedback tone={confirmSimilar ? "info" : "error"}>{error}</Feedback>}
        <div className="field"><label htmlFor="add-donor-name">Full name *</label><input id="add-donor-name" name="name" autoComplete="off" required maxLength={150} onChange={() => { setError(""); setConfirmSimilar(false); }} /></div>
        <div className="field"><label htmlFor="add-donor-phone">Mobile number <span className="muted">(optional)</span></label><input id="add-donor-phone" name="phone" type="tel" inputMode="tel" maxLength={32} /></div>
        <div className="field"><label htmlFor="add-donor-locality">Locality <span className="muted">(optional)</span></label><input id="add-donor-locality" name="locality" maxLength={120} /></div>
        <div className="field"><label htmlFor="add-donor-notes">Notes <span className="muted">(optional)</span></label><textarea id="add-donor-notes" name="notes" maxLength={500} /></div>
        <button className="button button-full" disabled={saving || !festivalId}>{saving ? "Saving donor…" : confirmSimilar ? "Confirm and add separate donor" : "Save donor"}</button>
      </form>
      <section className="card"><h2>After saving</h2><p className="muted screen-intro">The donor becomes available in Collect and the directory. Phone numbers are masked in the directory.</p><Link className="account-link-row" href="/donors"><span className="quick-action-icon"><Icon name="donors" /></span><span className="row-main"><strong>Donor directory</strong><small>Search all active donor records.</small></span><Icon name="chevron" /></Link><Link className="account-link-row" href="/collect"><span className="quick-action-icon"><Icon name="collect" /></span><span className="row-main"><strong>Record a collection</strong><small>Choose the donor and enter a payment.</small></span><Icon name="chevron" /></Link></section>
    </div>}
  </>;
}

function DonorMergeScreen() {
  const { member, festivalId } = useWorkspace();
  const [donors, setDonors] = useState<Donor[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [merged, setMerged] = useState<Donor | null>(null);
  const canMerge = member.permissions.includes("DONOR_MERGE");

  useEffect(() => {
    let active = true;
    setDonors([]);
    setMerged(null);
    setSourceId("");
    setTargetId("");
    setLoading(true);
    if (!festivalId) { setDonors([]); setLoading(false); return () => { active = false; }; }
    apiAllPages<Donor>(withFestival("/donors", festivalId))
      .then((items) => { if (active) setDonors(items); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load active donors."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [festivalId]);

  const source = donors.find((donor) => donor.id === sourceId);
  const target = donors.find((donor) => donor.id === targetId);

  async function mergeDonors(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!source || !target || !canMerge || !reason.trim() || !festivalId) return;
    const confirmed = window.confirm(`Link ${source.name} to ${target.name}? Original donations and receipts stay unchanged while history is grouped under the retained donor. This cannot be undone.`);
    if (!confirmed) return;
    setSaving(true); setError("");
    const scope = `donor-merge:${festivalId}:${source.id}:${target.id}:${reason.trim()}`;
    try {
      const result = await api<Donor>(withFestival("/donors/merge", festivalId), {
        method: "POST",
        headers: { "Idempotency-Key": stableOperationKey(scope) },
        body: JSON.stringify({ sourceDonorId: source.id, targetDonorId: target.id, reason: reason.trim() }),
      });
      clearStableOperationKey(scope);
      setMerged(result);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not merge these donor records.");
    } finally { setSaving(false); }
  }

  return <>
    <PageTitle title="Merge duplicate donors" subtitle="Link duplicate records while preserving original donations and receipts." />
    {error && <Feedback tone="error">{error}</Feedback>}
    {merged ? <section className="card stack"><Feedback tone="success">Donor records linked. Original donation entries and receipts are preserved under {merged.name}’s combined history.</Feedback><div className="button-row"><Link className="button" href={`/donor/${merged.id}`}>View retained donor</Link><Link className="button button-secondary" href="/donors">Open donor directory</Link></div></section>
      : <div className="grid-two"><form className="card stack" onSubmit={(event) => void mergeDonors(event)}>
        <h2>Choose the records</h2>
        {loading ? <Spinner label="Loading active donors" /> : <>
          <div className="field"><label htmlFor="donor-merge-source">Duplicate record to merge *</label><select id="donor-merge-source" value={sourceId} onChange={(event) => { const selected = event.target.value; setSourceId(selected); if (selected === targetId) setTargetId(""); }} required><option value="">Select donor to merge</option>{donors.map((donor) => <option key={donor.id} value={donor.id}>{donor.name}{donor.locality ? ` · ${donor.locality}` : ""}</option>)}</select></div>
          <div className="field"><label htmlFor="donor-merge-target">Record to keep *</label><select id="donor-merge-target" value={targetId} onChange={(event) => setTargetId(event.target.value)} required><option value="">Select donor to keep</option>{donors.filter((donor) => donor.id !== sourceId).map((donor) => <option key={donor.id} value={donor.id}>{donor.name}{donor.locality ? ` · ${donor.locality}` : ""}</option>)}</select></div>
          {source && <div className="soft-notice"><strong>Will be merged</strong><span>{source.name} · {source.phoneMasked || "No mobile"} · {source.locality || "No locality"}</span></div>}
          {target && <div className="soft-notice"><strong>Will be retained</strong><span>{target.name} · {target.phoneMasked || "No mobile"} · {target.locality || "No locality"}</span></div>}
          <div className="field"><label htmlFor="donor-merge-reason">Reason for merge *</label><textarea id="donor-merge-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required placeholder="Explain how you confirmed these are the same person." /></div>
          <button className="button button-danger" type="submit" disabled={!canMerge || saving || !source || !target || source.id === target.id || !reason.trim()}>{saving ? "Merging records…" : "Merge donor records"}</button>
          {!canMerge && <p className="field-hint">Your role does not have permission to merge donor records.</p>}
        </>}
      </form><section className="card"><h2>What changes</h2><ul className="screen-checklist"><li>Original donations, receipt numbers and donor name snapshots stay unchanged.</li><li>Both donor histories appear under the retained donor after the merge.</li><li>Active commitments are combined for open festivals; published historical targets remain intact.</li><li>The duplicate donor stays linked to the retained record, with the reason in the audit history.</li></ul></section></div>}
    <RelatedScreens slugs={["donors", "donor", "audit"]} />
  </>;
}

function DonorProfile({ segments, edit = false }: { segments: string[]; edit?: boolean }) {
  const { member, festival, festivalId } = useWorkspace();
  const { t } = useLanguage();
  const donorId = segments[1];
  const [donors, setDonors] = useState<Donor[]>([]);
  const [history, setHistory] = useState<DonorHistoryItem[]>([]);
  const [summary, setSummary] = useState<DonorSummary | null>(null);
  const [loading, setLoading] = useState(Boolean(donorId));
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState("");
  const [nameError, setNameError] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    setDonors([]);
    setLoading(Boolean(donorId && festivalId));
    if (!donorId || !festivalId) { setLoading(false); return; }
    let active = true;
    api<Donor>(withFestival(`/donors/${donorId}`, festivalId)).then((donor) => { if (active) setDonors([donor]); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load this donor."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [donorId, festivalId]);
  useEffect(() => {
    if (!donorId || !festivalId || !member.permissions.includes("DONOR_VIEW_FULL")) { setHistory([]); setSummary(null); return; }
    let active = true;
    setHistory([]);
    setHistoryLoading(true);
    api<DonorHistoryItem[]>(withFestival(`/donors/${donorId}/history`, festivalId))
      .then((items) => { if (active) setHistory(items); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load donation history."); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [donorId, festivalId, member.permissions]);
  useEffect(() => {
    if (!donorId || !festivalId || !member.permissions.includes("DONOR_VIEW_FULL")) { setSummary(null); return; }
    let active = true;
    setSummary(null);
    api<DonorSummary>(withFestival(`/donors/${donorId}/summary`, festivalId))
      .then((value) => { if (active) setSummary(value); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load donor totals."); });
    return () => { active = false; };
  }, [donorId, festivalId, member.permissions]);
  const donor = donors.find((item) => item.id === donorId);
  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!donor) return;
    setSaving(true); setError(""); setSavedMessage("");
    const form = new FormData(event.currentTarget);
    try {
      if (!festivalId) throw new Error("Choose a festival before editing donor details.");
      const updated = await api<Donor>(withFestival(`/donors/${donor.id}`, festivalId), { method: "PATCH", body: JSON.stringify({
        phone: form.get("phone") || null, locality: form.get("locality") || null, notes: form.get("notes") || null,
      }) });
      setDonors((current) => current.map((item) => item.id === updated.id ? updated : item));
      setSavedMessage("Donor contact details saved.");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not save donor details."); }
    finally { setSaving(false); }
  }
  async function renameDonor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!donor || !member.permissions.includes("DONOR_RENAME")) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const reason = String(form.get("reason") ?? "").trim();
    if (!name || !reason) return;
    setSavingName(true); setNameError(""); setNameMessage("");
    const scope = `donor-rename:${donor.id}:${name}:${reason}`;
    try {
      if (!festivalId) throw new Error("Choose a festival before renaming this donor.");
      const updated = await api<Donor>(withFestival(`/donors/${donor.id}/name`, festivalId), {
        method: "PATCH",
        headers: { "Idempotency-Key": stableOperationKey(scope) },
        body: JSON.stringify({ name, reason }),
      });
      clearStableOperationKey(scope);
      setDonors((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNameMessage("Donor name updated and recorded in the audit history.");
      setRenaming(false);
    } catch (cause) { setNameError(cause instanceof ApiError ? cause.message : "Could not rename this donor."); }
    finally { setSavingName(false); }
  }
  if (!donorId) return <><PageTitle title={edit ? "Edit donor" : "Donor profile"} subtitle="Choose a donor from the directory to continue." /><section className="card empty-state"><strong>Select a donor first</strong>Open the donor directory, then choose a record to view or edit its details.<Link className="button button-secondary" href="/donors" style={{ marginTop: 16 }}>Open donor directory</Link></section></>;
  return <>
    <PageTitle title={edit ? t("Edit donor details") : t("Donor profile")} subtitle={`${festival ? `${festival.name} · ${festival.year} · ` : ""}${t("Donor contact information and this festival’s contribution summary.")}`} />
    {error && <Feedback tone="error">{error}</Feedback>}
    {loading ? <section className="card"><Spinner label="Loading donor details" /></section> : donor ? <div className="profile-layout" hidden={edit}>
      <section className="card profile-summary"><span className="avatar profile-large-avatar">{donor.name.slice(0, 1).toUpperCase()}</span><div><h2>{donor.name}</h2><p className="muted">{donor.locality || "Locality not provided"}</p></div><div className="detail-lines profile-facts"><div className="detail-line"><span>Mobile</span><strong>{donor.phoneMasked || "Not provided"}</strong></div><div className="detail-line"><span>Last contribution</span><strong>{donor.lastContributionYear ? `${donor.lastContributionYear} · ${formatRupees(donor.lastContributionAmount)}` : "No approved contribution"}</strong></div></div>{member.permissions.includes("DONOR_EDIT_DETAILS") && <Link className="button button-secondary button-small" href={`/editdonor/${donor.id}`}>Edit contact details</Link>}{!edit && member.permissions.includes("DONOR_RENAME") && <button className="button button-secondary button-small" type="button" onClick={() => { setRenaming((value) => !value); setNameError(""); }}>{renaming ? "Cancel rename" : "Rename donor"}</button>}</section>
      <section className="card"><div className="section-title"><div><h2>{t("Contribution history")}</h2><p className="muted">{t("This festival only, including pending and rejected entries.")}</p></div></div>
        {member.permissions.includes("DONOR_VIEW_FULL") && summary && <><div className="detail-line"><span>{t("Festival approved total")}</span><strong>{formatRupees(summary.lifetimeApprovedTotal)}</strong></div>{summary.years.length > 0 && <div className="row-list" style={{ marginTop: 8 }}>{summary.years.map((year) => <div className="data-row" key={year.year}><div className="row-main"><strong>{year.year}</strong><small>{year.donationCount} {t(year.donationCount === 1 ? "approved payment" : "approved payments")}</small></div><strong>{formatRupees(year.approvedTotal)}</strong></div>)}</div>}</>}
        {!member.permissions.includes("DONOR_VIEW_FULL") ? <p className="muted">Ask the Committee or Cashier to view the full giving history.</p> : historyLoading ? <Spinner label="Loading donor history" /> : history.length ? <div className="row-list">{history.map((entry) => <div className="data-row" key={entry.id}><span className="quick-action-icon"><Icon name="records" /></span><div className="row-main"><strong>{entry.festival} · {entry.year}</strong><small>{entry.number} · {entry.method.replaceAll("_", " ")} · Collected by {entry.collectedBy}</small><small>{new Date(`${entry.collectionDate}T12:00:00`).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</small></div><div className="row-end"><strong>{formatRupees(entry.amount)}</strong><StatusPill status={entry.status} /></div></div>)}</div> : <div className="empty-state"><strong>No contributions recorded</strong>Entries will appear here when they are submitted.</div>}
        <div className="button-row"><Link className="button" href="/collect">Record a collection</Link><Link className="button button-secondary" href="/donors">Back to directory</Link></div></section>
    </div> : <section className="card empty-state"><strong>Donor not found</strong>This donor may have been removed or may not be visible to your role.<Link className="button button-secondary" href="/donors" style={{ marginTop: 16 }}>Return to directory</Link></section>}
    {!edit && donor && renaming && <section className="card stack" style={{ marginTop: 14 }}><h2>Rename {donor.name}</h2><p className="muted">Earlier receipts keep the donor name printed when each donation was recorded.</p>{nameError && <Feedback tone="error">{nameError}</Feedback>}<form className="stack" onSubmit={(event) => void renameDonor(event)}><div className="field"><label htmlFor="donor-new-name">New donor name</label><input id="donor-new-name" name="name" maxLength={150} defaultValue={donor.name} required /></div><div className="field"><label htmlFor="donor-rename-reason">Reason for this change</label><textarea id="donor-rename-reason" name="reason" maxLength={500} required /></div><button className="button" type="submit" disabled={savingName}>{savingName ? "Saving name…" : "Save audited name change"}</button></form></section>}
    {nameMessage && <Feedback tone="success">{nameMessage}</Feedback>}
    {edit && donor && <section className="card stack" style={{ marginTop: 14 }}><h2>Edit {donor.name}</h2><p className="muted">Leave the mobile field blank to keep the existing number.</p>{savedMessage && <Feedback tone="success">{savedMessage}</Feedback>}<form className="stack" onSubmit={(event) => void saveContact(event)}><div className="field"><label htmlFor="donor-edit-phone">New mobile number</label><input id="donor-edit-phone" name="phone" type="tel" maxLength={32} placeholder={donor.phoneMasked ?? "Not provided"} /></div><div className="field"><label htmlFor="donor-edit-locality">Locality</label><input id="donor-edit-locality" name="locality" maxLength={120} defaultValue={donor.locality ?? ""} /></div><div className="field"><label htmlFor="donor-edit-notes">Notes</label><textarea id="donor-edit-notes" name="notes" maxLength={500} /></div><div className="button-row"><button className="button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save details"}</button><Link className="button button-secondary" href={`/donor/${donor.id}`}>Return to donor profile</Link></div></form></section>}
  </>;
}

function MembersDirectory() {
  const { member } = useWorkspace();
  const [members, setMembers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const canView = member.permissions.includes("MEMBER_MANAGE") || member.permissions.includes("ADMIN_PANEL_ACCESS");
  useEffect(() => {
    if (!canView) { setLoading(false); return; }
    let active = true;
    api<AdminUser[]>("/admin/users?status=ALL&role=ALL")
      .then((items) => { if (active) setMembers(items); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load club members."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canView]);
  const visible = members.filter((item) => `${item.fullName} ${item.phone} ${item.roles.join(" ")} ${item.status}`.toLowerCase().includes(query.trim().toLowerCase()));
  if (!canView) return <><PageTitle title="Members" subtitle="The club member directory is limited to authorized administrators." /><section className="card empty-state"><strong>You don’t have permission to view this directory</strong>Use the screens available for your role, or ask a Super Admin for access.</section></>;
  return <>
    <PageTitle title="Club members" subtitle="Search user accounts, roles and current access status." action={<Link href="/admin" className="button button-small"><Icon name="shield" size={17} /> Manage users</Link>} />
    {error && <Feedback tone="error">{error}</Feedback>}
    <section className="card">
      <div className="section-title"><div><h2>Member directory</h2><p className="muted">{members.length} accounts across club roles</p></div></div>
      <div className="field search-wrap"><Icon name="search" /><label htmlFor="members-search" className="sr-only">Search club members</label><input id="members-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, mobile or role" /></div>
      {loading ? <Spinner label="Loading member directory" /> : visible.length ? <div className="admin-user-list">{visible.map((item) => <article className="admin-user-row" key={item.id}>
        <span className="avatar admin-user-avatar">{item.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
        <div className="admin-user-main"><strong>{item.fullName}</strong><small>{item.phone} · Added {new Date(item.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</small><div className="admin-user-meta">{item.roles.map((role) => <span className="role-tag" key={role}>{role.replaceAll("_", " ")}</span>)}</div></div>
        <StatusPill status={item.status} /><Link className="button button-secondary button-small" href={`/member/${item.id}`}>Details</Link>
      </article>)}</div> : <div className="empty-state"><strong>{members.length ? "No matching members" : "No club accounts found"}</strong>{members.length ? "Try a different name, mobile number or role." : "New accounts created by a Super Admin will appear here."}</div>}
    </section>
  </>;
}

function FundsOverview() {
  const { festival, member } = useWorkspace();
  const fundActions = ["opening", "transfer", "other", "gift", "refunds", "registercash", "closing"]
    .map((slug) => featureScreens[slug])
    .filter((screen): screen is FeatureScreenDefinition => Boolean(screen)
      && canAccessScreen(screen.href.slice(1), member.permissions));
  const actionHref = (href: string) => href === "/refunds" ? "/refunds/new" : href;

  return <>
    <PageTitle title="Funds" subtitle={festival ? `${festival.name} · ${festival.year}` : "Cash and bank activity"} />
    <div className="grid-equal funds-summary">
      <section className="card fund-balance-card"><span>Cash box</span><strong>Needs reconciliation</strong><small>A verified cash balance is not available yet.</small></section>
      <section className="card fund-balance-card"><span>Bank</span><strong>Needs reconciliation</strong><small>A verified bank balance is not available yet.</small></section>
    </div>
    <section className="card funds-actions-card">
      <div className="section-title"><div><h2>Fund activity</h2><p className="muted">Choose a task to record or review.</p></div></div>
      <div className="fund-action-list">{fundActions.map((screen) => <Link className="fund-action-row" href={actionHref(screen.href)} key={screen.href}>
        <span className="quick-action-icon"><Icon name={screen.icon} /></span>
        <span className="row-main"><strong>{screen.title}</strong><small>{screen.description}</small></span>
        <Icon name="chevron" />
      </Link>)}</div>
      {!fundActions.length && <div className="empty-state"><strong>No fund actions available</strong>Your role does not have access to fund tasks.</div>}
    </section>
    <p className="funds-note">Balances will show after cash counts, handovers, and account movements are independently confirmed.</p>
  </>;
}

function FeaturePage({ definition: rawDefinition, segments }: { definition: FeatureScreenDefinition; segments: string[] }) {
  const { t } = useLanguage();
  const definition = translateFeatureScreen(rawDefinition, t);
  const { festival } = useWorkspace();
  const itemId = segments[1];
  const report = definition.href === "/report" && itemId ? reportTypes.find(([slug]) => slug === itemId) ?? reportTypes[Number(itemId)] : undefined;
  const title = report ? report[1] : definition.title;

  if (definition.href === "/donor") return <DonorProfile segments={segments} />;
  if (definition.href === "/editdonor") return <DonorProfile segments={segments} edit />;
  if (definition.href === "/commitments") return <CommitmentsDirectory />;
  if (definition.href === "/newtarget") return <TargetForm />;
  if (definition.href === "/member") return <MemberDetail segments={segments} />;
  if (definition.href === "/audit") return <AuditLogScreen />;
  if (definition.href === "/funds") return <FundsOverview />;
  if (definition.href === "/settings") return <SettingsScreen />;
  if (definition.href === "/security") return <SecurityScreen />;
  if (definition.href === "/backups") return <BackupsScreen />;
  if (definition.href === "/merge") return <DonorMergeScreen />;
  if (definition.href === "/handover" && itemId === "new") return <><PageTitle title="New cash handover" subtitle={festival ? `${festival.name} · ${festival.year}` : definition.description} /><WorkflowForm definition={definition} /></>;
  if (definition.href === "/refunds" && itemId === "new") return <><PageTitle title="Request a refund" subtitle={festival ? `${festival.name} · ${festival.year}` : definition.description} /><WorkflowForm definition={definition} /></>;
  if (definition.href === "/voucher" && itemId) return <WorkflowDetail requestId={itemId} title="Expense voucher" backHref="/expenses" />;

  if (definition.mode === "shortcut" && definition.target) {
    return <><PageTitle title={definition.title} subtitle={festival ? `${festival.name} · ${festival.year}` : definition.description} /><section className="card shortcut-card"><span className="quick-action-icon shortcut-symbol"><Icon name={definition.icon} size={25} /></span><h2>{definition.title} screen</h2><p className="muted screen-intro">{definition.info}</p><Link href={definition.target} className="button">{definition.targetLabel ?? "Open workspace"}<Icon name="arrow" size={17} /></Link></section><RelatedScreens slugs={definition.related} /></>;
  }

  if (definition.mode === "gallery") return <><PageTitle title={definition.title} subtitle={definition.description} />{definition.href === "/reports" ? <ReportsGallery /> : <DesignGallery />}</>;

  if (definition.href === "/vendors") return <VendorDirectory />;

  if (definition.mode === "form") return <><PageTitle title={definition.title} subtitle={festival ? `${festival.name} · ${festival.year} · ${definition.description}` : definition.description} /><WorkflowForm definition={definition} /></>;

  if (definition.href === "/members") return <MembersDirectory />;

  if (definition.mode === "table") return <>
    <PageTitle title={title} subtitle={`${festival ? `${festival.name} · ${festival.year} · ` : ""}${definition.description}`} />
    {!workflowCategoryByList[definition.href.slice(1)] && definition.href !== "/roles" && <UnconnectedNotice message={definition.info} />}
    {definition.href === "/roles" ? <RoleManagementScreen /> : workflowCategoryByList[definition.href.slice(1)]
      ? <WorkflowRecords category={workflowCategoryByList[definition.href.slice(1)]} definition={definition} />
      : <section className="card">
      <div className="section-title"><div><h2>{t(`${definition.title} list`)}</h2><p className="muted">{t("Filter and review entries for the selected festival.")}</p></div></div>
      <div className="screen-filter-row"><label className="field search-wrap"><Icon name="search" /><span className="sr-only">{t(`Search ${definition.title.toLowerCase()}`)}</span><input placeholder={t("Search records")} disabled /></label><label className="field"><span className="sr-only">{t("Filter by status")}</span><select aria-label={t("Filter by status")} disabled><option>{t("All statuses")}</option><option>{t("Pending")}</option><option>{t("Approved")}</option><option>{t("Rejected")}</option></select></label></div>
      {definition.columns?.length ? <div className="screen-table-wrap"><table className="screen-table"><thead><tr>{definition.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead></table></div> : null}
      <div className="empty-state screen-table-empty"><strong>{t("No records to show")}</strong>{definition.empty ?? t("There are no records for this festival yet.")}</div>
    </section>}
    <RelatedScreens slugs={definition.related} />
  </>;

  if (definition.mode === "overview") return <>
    <PageTitle title={title} subtitle={`${festival ? `${festival.name} · ${festival.year} · ` : ""}${definition.description}`} />
    {workflowCategoryByList[definition.href.slice(1)] ? <WorkflowRecords category={workflowCategoryByList[definition.href.slice(1)]} definition={definition} /> : <UnconnectedNotice message={definition.info} />}
    <div className="grid-two"><section className="card">
      <div className="section-title"><div><h2>Current overview</h2><p className="muted">Verified values only</p></div></div>
      <div className="empty-state"><strong>No verified totals available</strong>The current API does not provide the balances needed for this summary.</div>
    </section><section className="card"><h2>Next steps</h2><ul className="screen-checklist"><li>Complete donation and expense reviews.</li><li>Record handovers with an independent cash count.</li><li>Resolve outstanding differences before closing.</li></ul></section></div>
    <RelatedScreens slugs={definition.related} />
  </>;

  if (definition.mode === "status") return <>
    <PageTitle title={title} subtitle={definition.description} />
    <section className="card screen-status-card"><span className="quick-action-icon"><Icon name={definition.icon} /></span><h2>{definition.title}</h2><p className="muted screen-intro">{definition.info}</p><div className="button-row"><Link className="button button-secondary" href={definition.href === "/error" ? "/records" : "/login"}>{definition.href === "/error" ? "Check records" : "Back to sign in"}</Link><Link className="button button-soft" href="/notifications">Notifications</Link></div></section>
    <RelatedScreens slugs={definition.related} />
  </>;

  return <>
    <PageTitle title={title} subtitle={`${festival ? `${festival.name} · ${festival.year} · ` : ""}${definition.description}`} />
    {definition.href === "/report" && itemId && report ? <><ReportDetail type={report[0]} /><Link className="button button-secondary" href="/reports" style={{ marginTop: 15 }}>{t("Back to reports")}</Link></> : <section className="card screen-detail-card"><span className="quick-action-icon"><Icon name={definition.icon} /></span><h2>{itemId ? `${definition.title} · ${itemId}` : definition.title}</h2><p className="muted screen-intro">{definition.info ?? "Open a record from its list to see the full details here."}</p>{definition.href === "/receipt" || definition.href === "/voucher" ? <Link className="button button-secondary" href="/records">Open My records</Link> : definition.href === "/review" ? <Link className="button" href="/approvals">Open review queue</Link> : definition.href === "/report" ? <Link className="button button-secondary" href="/reports">{t("Back to reports")}</Link> : null}</section>}
    <RelatedScreens slugs={definition.related} />
  </>;
}

export default function FeatureScreen({ segments }: { segments: string[] }) {
  const slug = segments[0] ?? "";
  const { member } = useWorkspace();
  const definition = featureScreens[slug];
  if (!canAccessScreen(slug, member.permissions)) return <><PageTitle title="Access restricted" subtitle="Your role does not have access to this screen." /><section className="card empty-state"><strong>Ask a club administrator for access</strong>This screen checks the permissions assigned to your account.<Link className="button button-secondary" href="/" style={{ marginTop: 15 }}>Back to Home</Link></section></>;
  if (slug === "adddonor") return <AddDonorScreen />;
  if (!definition) return <><PageTitle title="Page not found" subtitle="This screen is not part of the current workspace." /><section className="card empty-state"><strong>Page not found</strong>Return to the screen directory to choose a page.<Link className="button button-secondary" href="/more" style={{ marginTop: 15 }}>Browse all screens</Link></section></>;
  return <FeaturePage definition={definition} segments={segments} />;
}
