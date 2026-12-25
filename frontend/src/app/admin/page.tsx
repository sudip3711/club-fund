"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { PageTitle } from "@/components/PageTitle";
import { StatusPill } from "@/components/StatusPill";
import { api, ApiError } from "@/lib/api";
import type { AdminUser } from "@/lib/types";
import { useLanguage } from "@/lib/i18n";

type AdminSummary = {
  members: number;
  pendingMemberships: number;
  lockedAccounts: number;
  activeSuperAdmins: number;
  activeCashiers: number;
  database: "UP" | "DOWN";
  appVersion: string;
  applicationName: string;
};

const roles = ["MEMBER", "COMMITTEE", "CASHIER", "SUPER_ADMIN"];
const statuses = ["ALL", "ACTIVE", "BLOCKED", "PENDING_APPROVAL", "INACTIVE", "REJECTED", "REMOVED"];
const adminLinks = [
  ["/members", "Members", "Browse club accounts by name, role and status.", "user"],
  ["/roles", "Roles & permissions", "Review role access boundaries.", "shield"],
  ["/festivals", "Festivals", "Create and switch collection periods.", "calendar"],
  ["/categories", "Expense categories", "Organize spending categories.", "records"],
  ["/vendors", "Vendors & agreements", "Review vendor and agreement screens.", "records"],
  ["/settings", "Club settings", "Review club configuration screens.", "records"],
  ["/audit", "Audit log", "Review the audit history screen.", "records"],
  ["/security", "Security", "Review access and account safety screens.", "shield"],
  ["/backups", "Backups", "Review backup and restore readiness.", "records"],
  ["/reports", "Reports", "Open festival report summaries.", "records"],
] as const;
const dateLabel = (date: string, locale: string) => new Date(date).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" });

function AdminPanel() {
  const { member } = useWorkspace();
  const { t, locale } = useLanguage();
  const roleLabel = (roleName: string) => t(({ SUPER_ADMIN: "Super Admin", COMMITTEE: "Committee", CASHIER: "Cashier", MEMBER: "Member" } as Record<string, string>)[roleName] ?? roleName.replaceAll("_", " "));
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [role, setRole] = useState("ALL");
  const [showCreate, setShowCreate] = useState(false);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [newRole, setNewRole] = useState("MEMBER");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [workingId, setWorkingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canCreate = member.permissions.includes("USER_CREATE");
  const canManage = member.permissions.includes("MEMBER_MANAGE");
  const canChangeRoles = member.roles.includes("SUPER_ADMIN");

  const loadUsers = useCallback(async (filters: { query: string; status: string; role: string }) => {
    const params = new URLSearchParams(filters);
    setLoading(true);
    try {
      const result = await api<AdminUser[]>(`/admin/users?${params.toString()}`);
      setUsers(result);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not load users.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    api<AdminSummary>("/admin/summary").then(setSummary)
      .catch((cause) => setError(cause instanceof ApiError ? cause.message : "Could not load admin status."));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadUsers({ query, status, role }); }, 240);
    return () => window.clearTimeout(timer);
  }, [loadUsers, query, status, role]);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const created = await api<AdminUser>("/admin/users", {
        method: "POST",
        body: JSON.stringify({ fullName, phone, temporaryPassword, role: newRole, address }),
      });
      setNotice(`${created.fullName} was added as ${newRole.replaceAll("_", " ")}. They must change the temporary password at first sign in.`);
      setFullName(""); setPhone(""); setTemporaryPassword(""); setAddress(""); setNewRole("MEMBER"); setShowCreate(false);
      await loadUsers({ query, status, role });
      api<AdminSummary>("/admin/summary").then(setSummary).catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not create this user.");
    } finally { setSaving(false); }
  }

  async function toggleBlocked(user: AdminUser) {
    if (user.id === member.id && user.status !== "BLOCKED") return;
    const blocked = user.status !== "BLOCKED";
    if (blocked && !window.confirm(`Block ${user.fullName}? They will be signed out immediately and will not be able to sign in.`)) return;
    const reason = blocked ? window.prompt("Optional reason for the audit history:", "") : "";
    if (reason === null) return;
    setWorkingId(user.id); setError(""); setNotice("");
    try {
      const updated = await api<AdminUser>(`/admin/users/${user.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ blocked, reason }),
      });
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(blocked ? `${user.fullName} has been blocked.` : `${user.fullName} has been unblocked.`);
      api<AdminSummary>("/admin/summary").then(setSummary).catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not update this account.");
    } finally { setWorkingId(""); }
  }

  async function changeRole(user: AdminUser) {
    const nextRole = roleDrafts[user.id] ?? user.roles[0] ?? "MEMBER";
    if (user.roles.length === 1 && user.roles[0] === nextRole) return;
    const currentRole = user.roles.map(roleLabel).join(", ") || t("No assigned role");
    if (!window.confirm(t(`Change ${user.fullName} from ${currentRole} to ${roleLabel(nextRole)}? Festival-specific roles stay unchanged.`))) return;
    setWorkingId(user.id); setError(""); setNotice("");
    try {
      const updated = await api<AdminUser>(`/admin/users/${user.id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setRoleDrafts((current) => ({ ...current, [user.id]: nextRole }));
      await loadUsers({ query, status, role });
      setNotice(`${user.fullName}: ${t("Club-wide role")} ${t("updated to")} ${roleLabel(nextRole)}.`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not change this user's role.");
    } finally { setWorkingId(""); }
  }

  return <>
    <PageTitle title="Admin panel" subtitle="Manage club accounts and review system access." />
    {error && <Feedback tone="error">{error}</Feedback>}
    {notice && <Feedback tone="success">{notice}</Feedback>}
    {summary ? <>
      <div className="admin-summary-grid">
        <div className="card metric-card"><span className="metric-label">{t("Active users")}</span><strong className="metric-value">{summary.members}</strong></div>
        <div className="card metric-card"><span className="metric-label">{t("Membership requests")}</span><strong className="metric-value">{summary.pendingMemberships}</strong></div>
        <div className="card metric-card"><span className="metric-label">{t("Locked sign-ins")}</span><strong className="metric-value">{summary.lockedAccounts}</strong></div>
        <div className="card metric-card"><span className="metric-label">{t("Database")}</span><strong className="metric-value"><span className={`status-pill status-${summary.database.toLowerCase()}`}>{t(summary.database)}</span></strong></div>
      </div>
      <section className="admin-staffing card">
        <div><span className="eyebrow">{t("Access overview")}</span><h2>{t("Staffing checks")}</h2></div>
        <div className="staffing-check"><span>{t("Active Super Admins")}</span><strong>{summary.activeSuperAdmins}</strong></div>
        <div className="staffing-check"><span>{t("Active Cashiers")}</span><strong>{summary.activeCashiers}</strong></div>
        {summary.activeSuperAdmins < 2 && <p className="admin-staffing-note">{t("Keep at least one Super Admin active. The last active account cannot be blocked.")}</p>}
      </section>
    </> : <section className="card"><Spinner label="Loading system status" /></section>}

    <section className="card admin-users-card">
      <div className="section-title admin-users-heading"><div><span className="eyebrow">{t("People & access")}</span><h2>{t("Club users")}</h2><p className="muted">{t("Create accounts, review roles, and block access when needed.")}</p></div>
        {canCreate && <button className="button" onClick={() => { setShowCreate((value) => !value); setError(""); }}><Icon name={showCreate ? "close" : "userPlus"} />{t(showCreate ? "Close" : "Add user")}</button>}
      </div>
      {canChangeRoles && <p className="field-hint">{t("Club role changes apply across the club; festival roles are managed separately.")}</p>}

      {showCreate && canCreate && <form className="admin-create-form" onSubmit={(event) => void createUser(event)}>
        <div className="admin-form-intro"><span className="quick-action-icon"><Icon name="userPlus" /></span><div><h3>{t("Create a club account")}</h3><p className="muted">{t("The new user signs in with the temporary password and sets a personal password.")}</p></div></div>
        <div className="admin-form-grid">
          <div className="field"><label htmlFor="new-user-name">{t("Full name")}</label><input id="new-user-name" autoComplete="name" maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} required /></div>
          <div className="field"><label htmlFor="new-user-phone">{t("Mobile number")}</label><input id="new-user-phone" type="tel" autoComplete="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder={t("10-digit number")} required /></div>
          <div className="field"><label htmlFor="new-user-role">{t("Role")}</label><select id="new-user-role" value={newRole} onChange={(event) => setNewRole(event.target.value)}>{roles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}</select></div>
          <div className="field"><label htmlFor="new-user-password">{t("Temporary password")}</label><input id="new-user-password" type="password" autoComplete="new-password" minLength={8} maxLength={64} value={temporaryPassword} onChange={(event) => setTemporaryPassword(event.target.value)} required /><span className="field-hint">{t("8–64 characters. The user must change it at first sign in.")}</span></div>
          <div className="field admin-address-field"><label htmlFor="new-user-address">{t("Address")} <span className="muted">{t("(optional)")}</span></label><input id="new-user-address" autoComplete="street-address" maxLength={300} value={address} onChange={(event) => setAddress(event.target.value)} /></div>
        </div>
        <div className="button-row"><button className="button" type="submit" disabled={saving}>{t(saving ? "Creating account…" : "Create account")}</button><button className="button button-secondary" type="button" onClick={() => setShowCreate(false)} disabled={saving}>{t("Cancel")}</button></div>
      </form>}

      {canManage ? <>
        <div className="admin-filters">
          <label className="field admin-search-field"><span className="sr-only">{t("Search club users")}</span><span className="search-wrap"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search name or mobile")} /></span></label>
          <label className="field"><span className="sr-only">{t("Filter by status")}</span><select aria-label={t("Filter by status")} value={status} onChange={(event) => setStatus(event.target.value)}>{statuses.map((item) => <option key={item} value={item}>{t(item === "ALL" ? "All statuses" : item.toLowerCase().split("_").map((part) => `${part[0].toUpperCase()}${part.slice(1)}`).join(" "))}</option>)}</select></label>
          <label className="field"><span className="sr-only">{t("Filter by role")}</span><select aria-label={t("Filter by role")} value={role} onChange={(event) => setRole(event.target.value)}><option value="ALL">{t("All roles")}</option>{roles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}</select></label>
        </div>
        {loading ? <div className="admin-loading"><Spinner label="Loading club users" /></div> : users.length ? <div className="admin-user-list">{users.map((user) => {
          const isBlocked = user.status === "BLOCKED";
          const self = user.id === member.id;
          return <article className="admin-user-row" key={user.id}>
            <span className="avatar admin-user-avatar">{user.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
            <div className="admin-user-main"><strong>{user.fullName}{self && <span className="you-tag">{t("You")}</span>}</strong><small>{user.phone} · {t("Added")} {dateLabel(user.createdAt, locale)}</small><div className="admin-user-meta">{user.roles.map((item) => <span className="role-tag" key={item}>{roleLabel(item)}</span>)}{user.mustChangePassword && <span className="field-hint">{t("Password setup required")}</span>}</div>
              {canChangeRoles && <div className="admin-role-controls">
                <label className="field"><span className="sr-only">{t("Club-wide role")} · {user.fullName}</span><select value={roleDrafts[user.id] ?? user.roles[0] ?? "MEMBER"} onChange={(event) => setRoleDrafts((current) => ({ ...current, [user.id]: event.target.value }))} disabled={workingId === user.id}>{roles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}</select></label>
                <button className="button button-secondary button-small" type="button" onClick={() => void changeRole(user)} disabled={workingId === user.id}>{t(workingId === user.id ? "Saving…" : "Update role")}</button>
              </div>}
            </div>
            <StatusPill status={user.status} />
            <button className={`button button-small ${isBlocked ? "button-soft" : "button-secondary"}`} onClick={() => void toggleBlocked(user)} disabled={workingId === user.id || (self && !isBlocked)} title={self && !isBlocked ? t("You cannot block your own account") : undefined}>{t(workingId === user.id ? "Saving…" : isBlocked ? "Unblock" : "Block")}</button>
          </article>;
        })}</div> : <div className="empty-state"><strong>{t("No matching accounts")}</strong>{t("Try a different search or filter.")}</div>}
      </> : <div className="soft-notice">{t("Your account can view the admin overview, but does not have permission to manage user accounts.")}</div>}
    </section>
    <section className="card admin-users-card">
      <div className="section-title"><div><span className="eyebrow">{t("Workspace administration")}</span><h2>{t("Club management")}</h2><p className="muted">{t("Open the related people, festival and control screens.")}</p></div></div>
      <div className="admin-grid">{adminLinks.map(([href, label, detail, icon]) => <Link href={href} className="admin-module-link" key={href}><span className="quick-action-icon"><Icon name={icon} /></span><span className="row-main"><strong>{t(label)}</strong><small>{t(detail)}</small></span><Icon name="chevron" /></Link>)}</div>
    </section>
    <p className="footer-note">{summary?.applicationName ?? "Utsav"} · {t("Version")} {summary?.appVersion ?? "—"}</p>
  </>;
}

export default function AdminPage() { return <AdminPanel />; }
