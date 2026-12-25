"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { Brand } from "@/components/Brand";
import { PageTitle } from "@/components/PageTitle";
import { StatusPill } from "@/components/StatusPill";
import { api, ApiError, formatRupees } from "@/lib/api";
import type { Donation } from "@/lib/types";

function ReceiptPage() {
  const params = useParams<{ festivalId: string; donationId: string }>();
  const { festivals, clubName } = useWorkspace();
  const receiptFestival = festivals.find((festival) => festival.id === params.festivalId);
  const [donation, setDonation] = useState<Donation | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Donation>(`/festivals/${params.festivalId}/donations/${params.donationId}`)
      .then(setDonation)
      .catch((cause) => setError(cause instanceof ApiError ? cause.message : "Could not load this record."));
  }, [params.festivalId, params.donationId]);

  async function share() {
    if (!donation || !navigator.share) return;
    await navigator.share({ title: donation.status === "APPROVED" ? "Donation receipt" : "Donation acknowledgement", text: `${donation.donorName} · ${formatRupees(donation.amount)} · ${donation.number}` });
  }

  return <>
    <PageTitle title={donation?.status === "APPROVED" ? "Donation receipt" : "Collection acknowledgement"} subtitle="A private record for this festival." />
    {error && <Feedback tone="error">{error}</Feedback>}
    {!donation && !error ? <section className="card"><Spinner label="Loading receipt" /></section> : donation && <section className="card receipt-card">
      <div className="receipt-brand"><Brand name={clubName} /></div>
      <StatusPill status={donation.status} />
      <p className="receipt-amount">{formatRupees(donation.amount)}</p>
      <h2>{donation.status === "APPROVED" ? "Donation receipt" : "Acknowledgement — not a receipt"}</h2>
      <p className="muted">{donation.number}</p>
      <div className="detail-lines receipt-lines">
        <div className="detail-line"><span>Festival</span><strong>{receiptFestival ? `${receiptFestival.name} · ${receiptFestival.year}` : "Festival"}</strong></div>
        <div className="detail-line"><span>Donor</span><strong>{donation.donorName}</strong></div>
        <div className="detail-line"><span>Payment method</span><strong>{donation.method.replaceAll("_", " ")}</strong></div>
        <div className="detail-line"><span>Collected by</span><strong>{donation.collectedByName}</strong></div>
        <div className="detail-line"><span>Collection date</span><strong>{donation.collectionDate ?? new Date(donation.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</strong></div>
        <div className="detail-line"><span>Recorded at</span><strong>{new Date(donation.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</strong></div>
        <div className="detail-line"><span>Status</span><strong>{donation.status}</strong></div>
      </div>
      {donation.status === "PENDING" && <Feedback>This confirms that the entry was recorded. It does not confirm receipt of funds.</Feedback>}
      <div className="button-row receipt-actions">
        {donation.status === "APPROVED" && <button className="button" onClick={() => window.print()}>Print / Save PDF</button>}
        {typeof navigator !== "undefined" && "share" in navigator && <button className="button button-secondary" onClick={() => void share()}>Share</button>}
        <Link className="button button-secondary" href="/records">Back to records</Link>
      </div>
    </section>}
  </>;
}

export default function ReceiptRoutePage() { return <ReceiptPage />; }
