"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/AppShell";
import { Feedback } from "@/components/Feedback";
import { PageTitle } from "@/components/PageTitle";
import { StatusPill } from "@/components/StatusPill";
import { api, ApiError } from "@/lib/api";
import type { Festival } from "@/lib/types";
import { useLanguage } from "@/lib/i18n";

type FestivalRole = "MEMBER" | "COMMITTEE" | "CASHIER";
type FestivalTeamMember = {
  id: string;
  fullName: string;
  phone: string;
  role: FestivalRole;
  status: string;
  assignedAt: string;
};
type PersonOption = { id: string; fullName: string; phone: string; status: string };

function isFestivalRole(value: string): value is FestivalRole {
  return value === "MEMBER" || value === "COMMITTEE" || value === "CASHIER";
}

function FestivalManager() {
  const { member, festivals, festivalId, setFestivalId } = useWorkspace();
  const { t } = useLanguage();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [teamFestivalId, setTeamFestivalId] = useState("");
  const [team, setTeam] = useState<FestivalTeamMember[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamPending, setTeamPending] = useState(false);
  const [teamError, setTeamError] = useState("");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<PersonOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<PersonOption | null>(null);
  const [role, setRole] = useState<FestivalRole>("MEMBER");
  const [showCreate, setShowCreate] = useState(false);
  const canManageTeam = member.roles.includes("SUPER_ADMIN") || member.roles.includes("COMMITTEE");
  const selectedTeamFestival = festivals.find((festival) => festival.id === teamFestivalId);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      const created = await api<Festival>("/festivals", { method: "POST", body: JSON.stringify({ name: form.get("name"), year: Number(form.get("year")), startDate: form.get("startDate"), endDate: form.get("endDate") }) });
      setFestivalId(created.id); router.replace("/");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not create the festival."); }
    finally { setPending(false); }
  }

  const loadTeam = useCallback(async () => {
    if (!teamFestivalId) return;
    setTeamLoading(true);
    setTeamError("");
    try {
      const current = await api<FestivalTeamMember[]>(`/festivals/${encodeURIComponent(teamFestivalId)}/team`);
      setTeam(current);
    } catch (cause) {
      setTeamError(cause instanceof ApiError ? cause.message : "Could not load this festival team.");
    } finally {
      setTeamLoading(false);
    }
  }, [teamFestivalId]);

  useEffect(() => {
    setTeam([]);
    setSelectedPerson(null);
    setMatches([]);
    setQuery("");
    setShowCreate(false);
    if (teamFestivalId && canManageTeam) void loadTeam();
  }, [teamFestivalId, canManageTeam, loadTeam]);

  useEffect(() => {
    if (!teamFestivalId || !canManageTeam || query.trim().length < 2 || selectedPerson) {
      setMatches([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timeout = window.setTimeout(() => {
      void api<PersonOption[]>(`/festivals/${encodeURIComponent(teamFestivalId)}/team/search?query=${encodeURIComponent(query.trim())}`)
        .then((results) => { if (active) setMatches(results); })
        .catch((cause) => { if (active) setTeamError(cause instanceof ApiError ? cause.message : "Could not search accounts."); })
        .finally(() => { if (active) setSearching(false); });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [teamFestivalId, canManageTeam, query, selectedPerson]);

  async function assignExisting() {
    if (!selectedPerson || !teamFestivalId) return;
    setTeamPending(true);
    setTeamError("");
    try {
      await api(`/festivals/${encodeURIComponent(teamFestivalId)}/team`, {
        method: "POST",
        body: JSON.stringify({ userId: selectedPerson.id, role }),
      });
      setSelectedPerson(null);
      setQuery("");
      await loadTeam();
    } catch (cause) {
      setTeamError(cause instanceof ApiError ? cause.message : "Could not assign this account.");
    } finally {
      setTeamPending(false);
    }
  }

  async function createAndAssign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!teamFestivalId) return;
    const formElement = event.currentTarget;
    setTeamPending(true);
    setTeamError("");
    const form = new FormData(formElement);
    try {
      await api(`/festivals/${encodeURIComponent(teamFestivalId)}/team/new`, {
        method: "POST",
        body: JSON.stringify({
          fullName: form.get("fullName"),
          phone: form.get("phone"),
          temporaryPassword: form.get("temporaryPassword"),
          address: form.get("address"),
          role,
        }),
      });
      formElement.reset();
      setShowCreate(false);
      setQuery("");
      setSelectedPerson(null);
      await loadTeam();
    } catch (cause) {
      setTeamError(cause instanceof ApiError ? cause.message : "Could not create this account.");
    } finally {
      setTeamPending(false);
    }
  }

  async function removeMember(userId: string) {
    if (!teamFestivalId) return;
    setTeamPending(true);
    setTeamError("");
    try {
      await api(`/festivals/${encodeURIComponent(teamFestivalId)}/team/${encodeURIComponent(userId)}`, { method: "DELETE" });
      await loadTeam();
    } catch (cause) {
      setTeamError(cause instanceof ApiError ? cause.message : "Could not remove this team assignment.");
    } finally {
      setTeamPending(false);
    }
  }

  return <>
    <PageTitle title="Festivals" subtitle="Keep each celebration and year’s activity in its own record." />
    {error && <Feedback tone="error">{error}</Feedback>}
    <div className="grid-two">
      <section className="card"><div className="section-title"><h2>{t("Festival list")}</h2><span className="muted">{festivals.length}</span></div>
        {festivals.length ? <div className="row-list">{festivals.map((festival) => <div className="data-row" key={festival.id}><span className="quick-action-icon"><span>{festival.year}</span></span><div className="row-main"><strong>{festival.name}</strong><small>{festival.year}</small></div><StatusPill status={festival.status} /><button className="button button-secondary button-small" onClick={() => { setFestivalId(festival.id); router.push("/"); }}>{t("Open")}</button>{canManageTeam && <button className="button button-secondary button-small" aria-expanded={teamFestivalId === festival.id} onClick={() => setTeamFestivalId((current) => current === festival.id ? "" : festival.id)}>{t(teamFestivalId === festival.id ? "Close team" : "Manage team")}</button>}</div>)}</div> : <div className="empty-state"><strong>{t("No festivals created")}</strong>{t("Create the first festival to begin collecting.")}</div>}
      </section>
      {member.permissions.includes("FESTIVAL_MANAGE") && <form className="card" onSubmit={create}><h2>{t("Create a festival")}</h2><p className="muted" style={{ marginTop: 5 }}>{t("The festival becomes the active collection period.")}</p>
        <div className="field"><label htmlFor="festivalName">{t("Festival name")}</label><input id="festivalName" name="name" placeholder="দুর্গাপুজো" required maxLength={120} /></div>
        <div className="field"><label htmlFor="festivalYear">{t("Year")}</label><input id="festivalYear" name="year" type="number" min="2000" max="2200" defaultValue={new Date().getFullYear()} required /></div>
        <div className="field"><label htmlFor="startDate">{t("Start date")}</label><input id="startDate" name="startDate" type="date" required /></div>
        <div className="field"><label htmlFor="endDate">{t("End date")}</label><input id="endDate" name="endDate" type="date" required /></div>
        <button className="button button-full" disabled={pending}>{t(pending ? "Creating…" : "Create festival")}</button>
      </form>}
    </div>
    {teamFestivalId && canManageTeam && <section className="card admin-users-card">
      <div className="section-title admin-users-heading">
        <div><h2>{t("Festival team")}{selectedTeamFestival ? ` · ${selectedTeamFestival.name} ${selectedTeamFestival.year}` : ""}</h2><p className="muted">{t("Each assignment applies only to this festival.")}</p></div>
        <span className="muted">{team.length}</span>
      </div>
      {teamError && <Feedback tone="error">{teamError}</Feedback>}
      <div className="admin-user-list">
        {teamLoading ? <p className="muted">{t("Loading team")}</p> : team.length ? team.map((person) => <div className="admin-user-row" key={person.id}>
          <span className="admin-user-avatar quick-action-icon">{person.fullName.slice(0, 1).toUpperCase()}</span>
          <div className="admin-user-main"><strong>{person.fullName}</strong><small>{person.phone}</small><div className="admin-user-meta"><span className="role-tag">{t(`Festival ${person.role[0]}${person.role.slice(1).toLowerCase()}`)}</span></div></div>
          <StatusPill status={person.status} />
          <button className="button button-secondary button-small" disabled={teamPending} onClick={() => void removeMember(person.id)}>{t("Remove")}</button>
        </div>) : <p className="muted">{t("No one is assigned to this festival yet.")}</p>}
      </div>
      <div className="field" style={{ marginTop: 18 }}>
        <label htmlFor="team-search">{t("Search existing accounts")}</label>
        <input id="team-search" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedPerson(null); setShowCreate(false); }} placeholder={t("Search by name or mobile number")} autoComplete="off" />
        <small className="field-hint">{t("Select an existing account if the person is already registered.")}</small>
      </div>
      {searching && <p className="muted">{t("Searching accounts")}</p>}
      {matches.length > 0 && <div className="admin-user-list">{matches.map((person) => <div className="admin-user-row" key={person.id}>
        <div className="admin-user-main"><strong>{person.fullName}</strong><small>{person.phone}</small></div>
        <button className="button button-secondary button-small" onClick={() => { setSelectedPerson(person); setMatches([]); }}>{t("Select")}</button>
      </div>)}</div>}
      {selectedPerson && <div className="data-row" style={{ marginBottom: 12 }}>
        <div className="row-main"><strong>{selectedPerson.fullName}</strong><small>{selectedPerson.phone}</small></div>
        <button className="button button-secondary button-small" onClick={() => setSelectedPerson(null)}>{t("Change")}</button>
      </div>}
      <div className="field">
        <label htmlFor="team-role">{t("Festival role")}</label>
        <select id="team-role" value={role} onChange={(event) => { const value = event.target.value; if (isFestivalRole(value)) setRole(value); }}>
          <option value="MEMBER">{t("Festival Member")}</option>
          <option value="COMMITTEE">{t("Festival Committee")}</option>
          <option value="CASHIER">{t("Festival Cashier")}</option>
        </select>
      </div>
      {selectedPerson && <button className="button" disabled={teamPending} onClick={() => void assignExisting()}>{t(teamPending ? "Assigning…" : "Assign existing account")}</button>}
      {query.trim().length >= 2 && !searching && matches.length === 0 && !selectedPerson && <div style={{ marginTop: 16 }}>
        <button className="button button-secondary" aria-expanded={showCreate} onClick={() => setShowCreate((visible) => !visible)}>{t(showCreate ? "Cancel" : "Create new app account")}</button>
      </div>}
      {showCreate && <form className="card" style={{ marginTop: 14 }} onSubmit={createAndAssign}>
        <h3>{t("Create and assign")}</h3>
        <p className="muted">{t("This account can access only its assigned festival. The person must change the temporary password on first sign-in.")}</p>
        <div className="field"><label htmlFor="team-full-name">{t("Full name")}</label><input id="team-full-name" name="fullName" required maxLength={120} autoComplete="name" /></div>
        <div className="field"><label htmlFor="team-phone">{t("Mobile number")}</label><input id="team-phone" name="phone" required maxLength={40} autoComplete="tel" /></div>
        <div className="field"><label htmlFor="team-password">{t("Temporary password")}</label><input id="team-password" name="temporaryPassword" type="password" required minLength={8} maxLength={64} autoComplete="new-password" /></div>
        <div className="field"><label htmlFor="team-address">{t("Address")}</label><input id="team-address" name="address" maxLength={300} autoComplete="street-address" /></div>
        <button className="button" disabled={teamPending}>{t(teamPending ? "Creating account…" : "Create and assign")}</button>
      </form>}
    </section>}
    <p className="footer-note">{festivalId ? t("The selected festival is shown in the top bar.") : <Link className="text-link" href="/">{t("Return to Home")}</Link>}</p>
  </>;
}

export default function FestivalsPage() { return <FestivalManager />; }
