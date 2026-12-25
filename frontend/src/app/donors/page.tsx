"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Feedback, Spinner } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { PageTitle } from "@/components/PageTitle";
import { api, ApiError, formatRupees, withFestival } from "@/lib/api";
import { useWorkspace } from "@/components/AppShell";
import { useLanguage } from "@/lib/i18n";
import type { Donor, PageResponse } from "@/lib/types";

const PAGE_SIZE = 10;

function DonorDirectory() {
  const { t, locale } = useLanguage();
  const { member, festivalId } = useWorkspace();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [directory, setDirectory] = useState<PageResponse<Donor> | null>(null);
  const [searchResults, setSearchResults] = useState<Donor[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [linkExisting, setLinkExisting] = useState(false);
  const [linkingId, setLinkingId] = useState("");

  const trimmedQuery = query.trim();
  const searching = trimmedQuery.length >= 2;

  useEffect(() => {
    let alive = true;
    setDirectoryLoading(true);
    setDirectoryError("");
    if (!festivalId) {
      setDirectory(null);
      setDirectoryLoading(false);
      return () => { alive = false; };
    }
    setDirectory(null);
    api<PageResponse<Donor>>(withFestival(`/donors?page=${page}&size=${PAGE_SIZE}`, festivalId))
      .then((result) => { if (alive) setDirectory(result); })
      .catch((cause) => {
        if (alive) setDirectoryError(cause instanceof ApiError ? cause.message : "Could not load donors.");
      })
      .finally(() => { if (alive) setDirectoryLoading(false); });
    return () => { alive = false; };
  }, [festivalId, page]);

  useEffect(() => {
    let alive = true;
    if (!searching || !festivalId) {
      setSearchResults([]);
      setSearchError("");
      setSearchLoading(false);
      return () => { alive = false; };
    }

    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);
    const timer = window.setTimeout(() => {
      api<Donor[]>(withFestival(`/donors/${linkExisting ? "unlinked" : "search"}?q=${encodeURIComponent(trimmedQuery)}`, festivalId))
        .then((donors) => { if (alive) setSearchResults(donors); })
        .catch((cause) => { if (alive) setSearchError(cause instanceof ApiError ? cause.message : "Donor search failed."); })
        .finally(() => { if (alive) setSearchLoading(false); });
    }, 300);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [festivalId, linkExisting, searching, trimmedQuery]);

  async function linkDonor(donor: Donor) {
    if (!festivalId) return;
    setLinkingId(donor.id);
    setSearchError("");
    try {
      await api(withFestival(`/donors/${donor.id}/festivals`, festivalId), { method: "POST" });
      setSearchResults((current) => current.filter((item) => item.id !== donor.id));
    } catch (cause) {
      setSearchError(cause instanceof ApiError ? cause.message : "Could not link this donor to the festival.");
    } finally {
      setLinkingId("");
    }
  }

  const loading = linkExisting || searching ? searchLoading : directoryLoading;
  const error = linkExisting || searching ? searchError : directoryError;
  const visibleDonors = linkExisting || searching ? searchResults : directory?.items ?? [];
  return <>
    <PageTitle title="Donor directory" subtitle={t("Find donors linked to the selected festival.")} action={<div className="button-row">{member.permissions.includes("DONOR_MERGE") && <Link className="button button-small button-secondary" href="/merge">{t("Merge duplicates")}</Link>}{member.permissions.includes("DONOR_CREATE") && <Link className="button button-small" href="/adddonor"><Icon name="userPlus" size={17} /> {t("Add donor")}</Link>}</div>} />
    {error && <Feedback tone="error">{error}</Feedback>}
    <section className="card">
      <div className="field donor-directory-search"><label htmlFor="donor-directory-search">{t("Search donors")}</label><div className="donor-directory-search-control"><Icon name="search" size={18} /><input id="donor-directory-search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder={t("Name, locality or phone")} autoComplete="off" /></div></div>
      {member.permissions.includes("DONOR_CREATE") && <button className="button button-secondary button-small" type="button" onClick={() => { setLinkExisting((value) => !value); setSearchResults([]); setSearchError(""); }}>{t(linkExisting ? "Search festival donors" : "Link an existing shared donor")}</button>}
      {linkExisting && <p className="field-hint">{t("Search by at least 2 characters, then link a shared donor to this festival.")}</p>}
      {!linkExisting && !searching && directory && <p className="muted">{t(`${directory.totalElements} active donors · page ${directory.page + 1} of ${directory.totalPages}`)}</p>}
      {trimmedQuery.length === 1 && <p className="field-hint">{t("Type at least 2 characters to search by name, locality or phone.")}</p>}
      {!festivalId && <div className="empty-state"><strong>{t("Choose a festival")}</strong>{t("Select a festival from the top bar to view its donors.")}</div>}
      {loading ? <Spinner label={linkExisting || searching ? "Searching donors" : "Loading donors"} /> : visibleDonors.length ? <div className="row-list">{visibleDonors.map((donor) => linkExisting
        ? <article className="data-row donor-directory-row" key={donor.id}><span className="avatar">{donor.name.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{donor.name}</strong><small>{[donor.locality, donor.phoneMasked].filter(Boolean).join(" · ") || t("Contact details not added")}</small></div><button className="button button-secondary button-small" type="button" disabled={linkingId === donor.id} onClick={() => void linkDonor(donor)}>{t(linkingId === donor.id ? "Linking…" : "Link to this festival")}</button></article>
        : <Link href={`/donor/${donor.id}`} className="data-row donor-directory-row" key={donor.id}><span className="avatar">{donor.name.slice(0, 1).toUpperCase()}</span><div className="row-main"><strong>{donor.name}</strong><small>{[donor.locality, donor.phoneMasked].filter(Boolean).join(" · ") || t("Contact details not added")}</small></div><div className="row-end"><strong>{donor.lastContributionYear ?? "—"}</strong><small>{donor.lastContributionAmount ? formatRupees(donor.lastContributionAmount, locale) : t("Last contribution")}</small></div><Icon name="chevron" /></Link>)}</div> : error ? null : searching ? <div className="empty-state"><strong>{t(linkExisting ? "No unlinked donors found" : "No matching donors")}</strong>{t(linkExisting ? "Try another name or phone number." : "Try another name, locality or phone number.")}</div> : <div className="empty-state"><strong>{t(linkExisting ? "Search for a shared donor" : "No donors have been added yet")}</strong>{t(linkExisting ? "Type at least 2 characters to find an existing donor." : "Donors added from Collect will appear here.")}</div>}
      {!linkExisting && !searching && directory && directory.totalPages > 1 && <nav className="pagination-bar" aria-label={t("Donor directory pages")}><span className="muted">{t(`Page ${directory.page + 1} of ${directory.totalPages}`)}</span><div className="button-row"><button className="button button-secondary button-small" type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={directory.page === 0 || directoryLoading}>{t("Previous")}</button><button className="button button-secondary button-small" type="button" onClick={() => setPage((current) => Math.min(directory.totalPages - 1, current + 1))} disabled={directory.page >= directory.totalPages - 1 || directoryLoading}>{t("Next")}</button></div></nav>}
    </section>
  </>;
}

export default function DonorsPage() { return <DonorDirectory />; }
