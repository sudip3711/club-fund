"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/AppShell";
import { useLanguage } from "@/lib/i18n";
import { Feedback, Spinner } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { PageTitle } from "@/components/PageTitle";
import { api, ApiError, formatRupees, newOperationKey, withFestival } from "@/lib/api";
import type { Donor, PageResponse } from "@/lib/types";

type SavedDonation = { id: string; number: string; donorId: string; status: string; amount: string; donorName: string; collectionDate?: string };
type CommitmentSummary = { commitmentId: string; expectedAmount: string; approvedAmount: string; pendingAmount: string; remainingAmount: string; remainingIfPendingApprovedAmount: string; excessAmount: string; status: string };
type CollectionPolicy = { clubName: string; verificationThreshold: string; backdatingDays: number };

function clubDate(offsetDays = 0) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10);
}

function CollectForm() {
  const { festivalId, festival, member } = useWorkspace();
  const { t, locale } = useLanguage();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Donor[]>([]);
  const [donorPage, setDonorPage] = useState<PageResponse<Donor> | null>(null);
  const [donorPageNumber, setDonorPageNumber] = useState(0);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState("");
  const [selected, setSelected] = useState<Donor | null>(null);
  const [commitment, setCommitment] = useState<CommitmentSummary | null>(null);
  const [countTowardCommitment, setCountTowardCommitment] = useState(true);
  const [amount, setAmount] = useState("");
  const [collectionDate, setCollectionDate] = useState(() => clubDate());
  const [collectionPolicy, setCollectionPolicy] = useState<CollectionPolicy>({ clubName: "Utsav", verificationThreshold: "10000.00", backdatingDays: 7 });
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<SavedDonation | null>(null);
  const [addDonor, setAddDonor] = useState(false);
  const [addError, setAddError] = useState("");
  const [confirmSimilarMatch, setConfirmSimilarMatch] = useState(false);
  const [editContact, setEditContact] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [contactMessage, setContactMessage] = useState("");
  const [contactError, setContactError] = useState("");
  const [operationKey, setOperationKey] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [needsReconciliation, setNeedsReconciliation] = useState(false);

  useEffect(() => {
    setSelected(null);
    setQuery("");
    setResults([]);
    setDonorPage(null);
    setDonorPageNumber(0);
  }, [festivalId]);

  useEffect(() => {
    let active = true;
    api<CollectionPolicy>("/settings/collection-policy").then((policy) => { if (active) setCollectionPolicy(policy); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setDirectoryLoading(true);
    setDirectoryError("");
    if (!festivalId) {
      setDonorPage(null);
      setDirectoryLoading(false);
      return () => { active = false; };
    }
    api<PageResponse<Donor>>(withFestival(`/donors?page=${donorPageNumber}&size=10`, festivalId))
      .then((page) => { if (active) setDonorPage(page); })
      .catch((cause) => { if (active) setDirectoryError(cause instanceof ApiError ? cause.message : "Could not load the donor list."); })
      .finally(() => { if (active) setDirectoryLoading(false); });
    return () => { active = false; };
  }, [donorPageNumber, festivalId]);

  useEffect(() => {
    const stored = sessionStorage.getItem("club-fund-operation");
    if (stored) {
      try {
        const operation = JSON.parse(stored) as { key?: string; type?: string; sent?: boolean };
        if (operation.type === "donation" && operation.key) {
          setOperationKey(operation.key);
          if (operation.sent) {
            setRecovering(true);
            api<{ state: string; resource?: SavedDonation }>(`/operations/${encodeURIComponent(operation.key)}?festivalId=${encodeURIComponent(festivalId)}`)
              .then((result) => {
                if (result.state === "COMPLETED" && result.resource) setSaved(result.resource);
                else { setNeedsReconciliation(true); setError("We could not confirm the result. Check My records before starting another payment."); }
              })
              .catch(() => { setNeedsReconciliation(true); setError("We could not check this payment. Sign in again and review My records before starting another one."); })
              .finally(() => setRecovering(false));
          }
          return;
        }
      } catch { /* Ignore an unreadable, opaque recovery marker. */ }
    }
    const key = newOperationKey();
    sessionStorage.setItem("club-fund-operation", JSON.stringify({ key, type: "donation", sent: false }));
    setOperationKey(key);
  }, []);

  useEffect(() => {
    let alive = true;
    const trimmed = query.trim();
    if (trimmed.length < 2 || selected || !festivalId) { setResults([]); setSearching(false); return; }
    setResults([]);
    setError("");
    setSearching(true);
    const timeout = window.setTimeout(() => {
      api<Donor[]>(withFestival(`/donors/search?q=${encodeURIComponent(trimmed)}`, festivalId))
        .then((items) => { if (alive) setResults(items); })
        .catch((cause) => { if (alive) setError(cause instanceof ApiError ? cause.message : "Donor search failed."); })
        .finally(() => { if (alive) setSearching(false); });
    }, 300);
    return () => { alive = false; window.clearTimeout(timeout); };
  }, [festivalId, query, selected]);

  useEffect(() => {
    let alive = true;
    setCommitment(null);
    setCountTowardCommitment(true);
    if (!selected || !festivalId) return;
    api<CommitmentSummary>(`/festivals/${festivalId}/donors/${selected.id}/commitment`)
      .then((value) => { if (alive) { setCommitment(value); setCountTowardCommitment(Boolean(value.commitmentId)); } })
      .catch((cause) => { if (alive && (!(cause instanceof ApiError) || cause.status !== 404)) setError(cause instanceof ApiError ? cause.message : "Could not load this donor’s commitment."); });
    return () => { alive = false; };
  }, [selected, festivalId]);

  async function createDonor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAddError("");
    const form = new FormData(event.currentTarget);
    try {
      if (!festivalId) throw new Error("Choose a festival before adding a donor.");
      const donor = await api<Donor>(withFestival("/donors", festivalId), { method: "POST", body: JSON.stringify({ name: form.get("name"), phone: form.get("phone") || null, locality: form.get("locality") || null, notes: form.get("notes") || null, confirmSimilarMatch }) });
      setSelected(donor); setQuery(donor.name); setResults([]); setAddDonor(false); setEditContact(false);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409 && cause.message.startsWith("Possible duplicate donor:")) setConfirmSimilarMatch(true);
      setAddError(cause instanceof ApiError ? cause.message : "Could not add this donor.");
    }
  }

  async function updateDonorContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setSavingContact(true); setContactError(""); setContactMessage("");
    const form = new FormData(event.currentTarget);
    try {
      if (!festivalId) throw new Error("Choose a festival before editing a donor.");
      const updated = await api<Donor>(withFestival(`/donors/${selected.id}`, festivalId), { method: "PATCH", body: JSON.stringify({
        phone: form.get("phone") || null,
        locality: form.get("locality") || null,
        notes: form.get("notes") || null,
      }) });
      setSelected(updated);
      setContactMessage("Donor contact details saved.");
      setEditContact(false);
    } catch (cause) { setContactError(cause instanceof ApiError ? cause.message : "Could not update donor details."); }
    finally { setSavingContact(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaved(null);
    if (!festivalId) { setError("Choose an active festival before recording a payment."); return; }
    if (!selected) { setError("Choose a donor first."); return; }
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount) || /^0*(?:\.0*)?$/.test(amount)) { setError("Enter an amount greater than zero with up to two decimal places."); return; }
    if (method !== "CASH" && !reference.trim()) { setError("Add the transaction reference for an online payment."); return; }
    if (!operationKey) { setError("Preparing a safe submission key. Try again in a moment."); return; }
    setSubmitting(true);
    sessionStorage.setItem("club-fund-operation", JSON.stringify({ key: operationKey, type: "donation", sent: true }));
    try {
      const result = await api<SavedDonation>(`/festivals/${festivalId}/donations`, {
        method: "POST",
        headers: { "Idempotency-Key": operationKey },
        body: JSON.stringify({ donorId: selected.id, commitmentId: commitment && countTowardCommitment ? commitment.commitmentId : null, amount: amount.trim(), collectionDate, method, onlineReference: method === "CASH" ? null : reference.trim(), note: note.trim() || null }),
      });
      setSaved(result); setAmount(""); setReference(""); setNote("");
      const nextKey = newOperationKey();
      sessionStorage.setItem("club-fund-operation", JSON.stringify({ key: nextKey, type: "donation", sent: false }));
      setOperationKey(nextKey);
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "The result is not confirmed. Check your records before trying again."); }
    finally { setSubmitting(false); }
  }

  function startNext() { const nextKey = newOperationKey(); setSaved(null); setSelected(null); setQuery(""); setResults([]); setError(""); setEditContact(false); setContactMessage(""); setCountTowardCommitment(true); setCollectionDate(clubDate()); setNeedsReconciliation(false); setOperationKey(nextKey); sessionStorage.setItem("club-fund-operation", JSON.stringify({ key: nextKey, type: "donation", sent: false })); }

  const searchingDonors = query.trim().length >= 2;
  const visibleDonors = searchingDonors ? results : donorPage?.items ?? [];

  return <>
    <PageTitle title="Collect donation" subtitle={festival ? `${festival.name} · ${festival.year}` : "Choose a festival to begin."} />
    {error && <Feedback tone="error">{error}</Feedback>}
    {recovering && <section className="card"><Spinner label="Checking whether your payment was saved" /></section>}
    {!festivalId ? <section className="card empty-state"><strong>{t("No festival selected")}</strong>{t("Choose an active festival in the top bar before recording a donation.")}</section> : saved ? <section className="card stack">
      <Feedback tone="success">{saved.status === "APPROVED" ? `${t("Approved donation")} · ${t("receipt")} ${saved.number}` : t("Acknowledgement — not a receipt. This entry is waiting for an independent review.")}</Feedback>
      <div className="detail-lines"><div className="detail-line"><span>{t("Donor")}</span><strong>{saved.donorName}</strong></div><div className="detail-line"><span>{t("Amount")}</span><strong>{formatRupees(saved.amount, locale)}</strong></div>{saved.collectionDate && <div className="detail-line"><span>{t("Collection date")}</span><strong>{saved.collectionDate}</strong></div>}<div className="detail-line"><span>{t("Entry")}</span><strong>{saved.number}</strong></div><div className="detail-line"><span>{t("Status")}</span><strong>{t(saved.status)}</strong></div></div>
      <Link className="button button-secondary button-full" href={`/festivals/${festivalId}/receipt/${saved.id}`}>{saved.status === "APPROVED" ? t("Open receipt") : t("Open acknowledgement")}</Link>
      <button className="button button-full" onClick={startNext}>{t("Collect next")}</button>
    </section> : needsReconciliation ? <section className="card stack"><Feedback tone="error">We could not confirm the earlier submission. Do not create another entry until you have checked your records or reconciled with the Cashier.</Feedback><Link className="button button-secondary" href="/records">Open My records</Link><button className="button" onClick={startNext}>I checked My records — start a new entry</button>    </section> : <div className="grid-two collect-layout">
      <section className="card">
        <h2>{t("Who gave?")}</h2><p className="muted" style={{ marginTop: 4 }}>{t("Browse all active donors 10 per page, or search by name, locality or phone.")}</p>
        {selected ? <>
          <div className="data-row collect-selected-donor" style={{ marginTop: 11 }}><span className="avatar">{selected.name.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{selected.name}</strong><small>{[selected.locality, selected.phoneMasked].filter(Boolean).join(" · ") || t("No contact details added")}</small></div>{member.permissions.includes("DONOR_EDIT_DETAILS") && <button className="button button-secondary button-small" type="button" onClick={() => { setEditContact((value) => !value); setContactError(""); setContactMessage(""); }}>{t(editContact ? "Cancel edit" : "Edit details")}</button>}<button className="button button-secondary button-small" type="button" onClick={() => { setSelected(null); setQuery(""); setEditContact(false); setContactMessage(""); }}>{t("Change")}</button></div>
          {contactMessage && <Feedback tone="success">{contactMessage}</Feedback>}
          {editContact && <form className="stack" onSubmit={(event) => void updateDonorContact(event)}>
            {contactError && <Feedback tone="error">{contactError}</Feedback>}
            <div className="field"><label htmlFor="collect-donor-phone">{t("Mobile number")}</label><input id="collect-donor-phone" name="phone" type="tel" inputMode="tel" placeholder={selected.phoneMasked ?? t("Add mobile number")} /></div>
            <div className="field"><label htmlFor="collect-donor-locality">{t("Locality or address")}</label><input id="collect-donor-locality" name="locality" maxLength={120} defaultValue={selected.locality ?? ""} /></div>
            <div className="field"><label htmlFor="collect-donor-notes">{t("Notes")}</label><textarea id="collect-donor-notes" name="notes" maxLength={500} placeholder={t("Add a helpful note (optional)")} /></div>
            <button className="button button-secondary" type="submit" disabled={savingContact}>{t(savingContact ? "Saving details…" : "Save donor details")}</button>
          </form>}
        </> : <>
          <div className="field search-wrap"><label htmlFor="donorSearch">{t("Donor name, locality or phone")}</label><Icon name="search" /><input id="donorSearch" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" placeholder={t("Start typing a name")} /></div>
          {searchingDonors ? searching && <div className="loading"><Spinner label="Searching donors" /></div> : <>
            {directoryError && <Feedback tone="error">{directoryError}</Feedback>}
            {!directoryError && <p className="muted">{donorPage ? t(`${donorPage.totalElements} active donors · page ${donorPage.page + 1} of ${Math.max(donorPage.totalPages, 1)}`) : t("Browse all active donors 10 at a time, or search by typing at least 2 characters.")}</p>}
            {directoryLoading ? <div className="loading"><Spinner label="Loading donors" /></div> : null}
          </>}
          {searchingDonors && !searching && results.length === 0 && <div className="empty-state">{t("No matching donors found yet.")}</div>}
          {visibleDonors.length > 0 && <div className="search-results">{visibleDonors.map((donor) => <button className="search-result" type="button" key={donor.id} onClick={() => { setSelected(donor); setQuery(donor.name); setResults([]); setContactMessage(""); }}><span className="avatar">{donor.name.slice(0, 1).toUpperCase()}</span><span className="row-main"><strong>{donor.name}</strong><small>{[donor.locality, donor.phoneMasked].filter(Boolean).join(" · ") || t("Contact details not added")}</small></span><Icon name="chevron" /></button>)}</div>}
          {!searchingDonors && !directoryLoading && !directoryError && visibleDonors.length === 0 && <div className="empty-state"><strong>{t("No donors have been added yet")}</strong>{t("Add a donor to make them available for every collection.")}</div>}
          {!searchingDonors && donorPage && donorPage.totalPages > 1 && <nav className="pagination-bar" aria-label={t("Donor pages")}><span className="muted">{t(`Page ${donorPage.page + 1} of ${donorPage.totalPages}`)}</span><div className="button-row"><button className="button button-secondary button-small" type="button" onClick={() => setDonorPageNumber((current) => Math.max(0, current - 1))} disabled={donorPage.page === 0 || directoryLoading}>{t("Previous")}</button><button className="button button-secondary button-small" type="button" onClick={() => setDonorPageNumber((current) => Math.min(donorPage.totalPages - 1, current + 1))} disabled={donorPage.page >= donorPage.totalPages - 1 || directoryLoading}>{t("Next")}</button></div></nav>}
          {member.permissions.includes("DONOR_CREATE") && <button className="button button-secondary button-full" style={{ marginTop: 12 }} type="button" onClick={() => setAddDonor((value) => !value)}>{t(addDonor ? "Cancel" : "+ Add a new donor")}</button>}
          {addDonor && member.permissions.includes("DONOR_CREATE") && <form onSubmit={createDonor}>
          {addError && <Feedback tone={confirmSimilarMatch ? "info" : "error"}>{addError}</Feedback>}
            <div className="field"><label htmlFor="newDonorName">{t("Full name")}</label><input id="newDonorName" name="name" autoComplete="off" required maxLength={150} onChange={() => { if (confirmSimilarMatch) { setConfirmSimilarMatch(false); setAddError(""); } }} /></div>
            <div className="field"><label htmlFor="newDonorPhone">{t("Mobile number")} <span className="muted">{t("(optional)")}</span></label><input id="newDonorPhone" name="phone" type="tel" inputMode="tel" /></div>
            <div className="field"><label htmlFor="newDonorLocality">{t("Locality")} <span className="muted">{t("(optional)")}</span></label><input id="newDonorLocality" name="locality" autoComplete="off" /></div>
            <div className="field"><label htmlFor="newDonorNotes">{t("Notes")} <span className="muted">{t("(optional)")}</span></label><textarea id="newDonorNotes" name="notes" maxLength={500} /></div>
            <button className="button button-full">{t(confirmSimilarMatch ? "Confirm and add another donor" : "Save donor")}</button>
          </form>}
        </>}
        {selected?.lastContributionYear && <Feedback>{t("Last recorded contribution:")} {selected.lastContributionYear} · {formatRupees(selected.lastContributionAmount, locale)}</Feedback>}
        {commitment && <div className="detail-lines" style={{ marginTop: 10 }}><div className="detail-line"><span>{t("Expected")}</span><strong>{formatRupees(commitment.expectedAmount, locale)}</strong></div><div className="detail-line"><span>{t("Approved · pending")}</span><strong>{formatRupees(commitment.approvedAmount, locale)} · {formatRupees(commitment.pendingAmount, locale)}</strong></div><div className="detail-line"><span>{t("Remaining")}</span><strong>{formatRupees(commitment.remainingAmount, locale)}</strong></div><div className="detail-line"><span>{t("Remaining if pending is approved")}</span><strong>{formatRupees(commitment.remainingIfPendingApprovedAmount, locale)}</strong></div>{commitment.status === "OVERPAID" && <Feedback>{t("Overpaid by")} {formatRupees(commitment.excessAmount, locale)}. {t("You can still record this installment.")}</Feedback>}<label className="checkbox-row"><input type="checkbox" checked={countTowardCommitment} onChange={(event) => setCountTowardCommitment(event.target.checked)} /><span>{t("Count this payment toward the current commitment")}</span></label>{!countTowardCommitment && <p className="field-hint">{t("This payment will be recorded as an open donation and will not change the commitment balance.")}</p>}</div>}
      </section>
      <form className="card collect-payment-form" onSubmit={submit}>
        <h2>{t("Payment details")}</h2><p className="muted" style={{ marginTop: 4 }}>{t("The server records the amount as an exact decimal.")}</p>
        <div className="field"><label htmlFor="collection-date">{t("Collection date")}</label><input id="collection-date" type="date" value={collectionDate} min={clubDate(-collectionPolicy.backdatingDays)} max={clubDate()} onChange={(event) => setCollectionDate(event.target.value)} required /><span className="field-hint">{t("You can backdate up to")} {collectionPolicy.backdatingDays} {t("days, according to club policy.")}</span></div>
        <div className="field"><label htmlFor="amount">{t("Amount in rupees")}</label><input className="amount-input" id="amount" name="amount" type="text" inputMode="decimal" autoComplete="off" placeholder="₹ 0.00" value={amount} onChange={(event) => setAmount(event.target.value)} required /><span className="field-hint">{t("Overpayment is allowed. The commitment is an expectation, not a cap.")}</span></div>
        <div className="quick-actions amount-shortcuts">{["100", "200", "500", "1000"].map((value) => <button className="button button-soft button-small" type="button" key={value} onClick={() => setAmount(value)}>₹{value}</button>)}</div>
        <div className="field"><label htmlFor="method">{t("Payment method")}</label><select id="method" value={method} onChange={(event) => setMethod(event.target.value)}><option value="CASH">{t("Cash")}</option><option value="UPI">{t("UPI")}</option><option value="BANK_TRANSFER">{t("Bank transfer")}</option></select></div>
        {method !== "CASH" && <p className="field-hint">Online payments of {formatRupees(collectionPolicy.verificationThreshold)} or more need an independent payment check before donation approval.</p>}
        {method !== "CASH" && <div className="field"><label htmlFor="reference">{t("Transaction reference")}</label><input id="reference" value={reference} onChange={(event) => setReference(event.target.value)} required maxLength={160} /></div>}
        <div className="field"><label htmlFor="note">{t("Note")} <span className="muted">{t("(optional)")}</span></label><input id="note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} /></div>
        <button className="button button-full collect-submit-button" disabled={submitting || recovering || !selected}>{submitting ? t("Saving securely…") : selected ? `${t("Submit")} ${formatRupees(amount || "0", locale)} ${t("for")} ${selected.name}` : t("Choose a donor to continue")}</button>
      </form>
    </div>}
  </>;
}

export default function CollectPage() { return <CollectForm />; }
