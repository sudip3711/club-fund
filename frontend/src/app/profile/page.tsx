"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { GoogleMark } from "@/components/GoogleMark";
import { Icon } from "@/components/Icon";
import { PageTitle } from "@/components/PageTitle";
import { api, ApiError } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { useLanguage } from "@/lib/i18n";

type GoogleStatus = { enabled: boolean; linkedEmail: string | null };

function ProfilePageContent() {
  const { member, reloadMember, theme, toggleTheme } = useWorkspace();
  const { t, locale } = useLanguage();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [googleStatus, setGoogleStatus] = useState<GoogleStatus | null>(null);
  const [googlePending, setGooglePending] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [googleNotice, setGoogleNotice] = useState("");

  useEffect(() => {
    let active = true;
    const googleResult = new URLSearchParams(window.location.search).get("google");
    if (googleResult === "linked") setGoogleNotice("Google account linked successfully.");
    else if (googleResult === "failed") setGoogleError("Google account could not be linked. Sign in again and retry.");
    else if (googleResult === "unverified") setGoogleError("Use a Google account with a verified email address.");
    api<Profile>("/auth/profile").then((value) => {
      if (!active) return;
      setProfile(value);
      setFullName(value.fullName);
      setAddress(value.address ?? "");
    }).catch((cause) => {
      if (active) setError(cause instanceof ApiError ? cause.message : "Could not load your profile.");
    }).finally(() => { if (active) setLoading(false); });
    api<GoogleStatus>("/auth/google/status").then((value) => {
      if (active) setGoogleStatus(value);
    }).catch((cause) => {
      if (active) setGoogleError(cause instanceof ApiError ? cause.message : "Google account status could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  async function linkGoogleAccount() {
    setGooglePending(true);
    setGoogleError("");
    try {
      await api<void>("/auth/google/link/start", { method: "POST" });
      window.location.assign("/api/v1/oauth2/authorization/google");
    } catch (cause) {
      setGoogleError(cause instanceof ApiError ? cause.message : "Google account could not be linked. Try again.");
      setGooglePending(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setSaved(false);
    try {
      const updated = await api<Profile>("/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName, address }),
      });
      setProfile(updated);
      setFullName(updated.fullName);
      setAddress(updated.address ?? "");
      await reloadMember();
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Your profile could not be saved.");
    } finally { setSaving(false); }
  }

  const roleNames: Record<string, string> = { SUPER_ADMIN: "Super Admin", COMMITTEE: "Committee", CASHIER: "Cashier", MEMBER: "Member", FESTIVAL_COMMITTEE: "Festival Committee", FESTIVAL_CASHIER: "Festival Cashier", FESTIVAL_MEMBER: "Festival Member" };
  const roles = member.roles.map((role) => t(roleNames[role] ?? role.replaceAll("_", " "))).join(" · ") || t("Member");
  return <>
    <PageTitle title="Your profile" subtitle="Keep your club account details current." />
    {error && <Feedback tone="error">{error}</Feedback>}
    {saved && <Feedback tone="success">{t("Profile details saved.")}</Feedback>}
    {googleNotice && <Feedback tone="success">{t(googleNotice)}</Feedback>}
    {googleError && <Feedback tone="error">{t(googleError)}</Feedback>}
    {loading ? <section className="card"><Spinner label="Loading profile" /></section> : profile && <div className="profile-layout">
      <section className="card profile-summary">
        <span className="avatar profile-large-avatar">{profile.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
        <div><h2>{profile.fullName}</h2><p className="muted">{roles}</p></div>
        <span className={`status-pill status-${profile.status.toLowerCase()}`}>{t(profile.status.toLowerCase().split("_").map((part) => `${part[0]?.toUpperCase()}${part.slice(1)}`).join(" "))}</span>
        <div className="detail-lines profile-facts">
          <div className="detail-line"><span>{t("Mobile number")}</span><strong>{profile.phone}</strong></div>
          <div className="detail-line"><span>{t("Member since")}</span><strong>{new Date(profile.createdAt).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</strong></div>
          <div className="detail-line"><span>{t("Last sign in")}</span><strong>{profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Kolkata" }) : t("Not available")}</strong></div>
        </div>
        <p className="field-hint">{t("To change your mobile number, ask a Super Admin to verify the new number first.")}</p>
      </section>
      <section className="card">
        <h2>{t("Personal details")}</h2>
        <p className="muted profile-intro">{t("Your name appears on collection records and club activity.")}</p>
        <form onSubmit={(event) => void save(event)}>
          <div className="field"><label htmlFor="profile-name">{t("Full name")}</label><input id="profile-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} autoComplete="name" required /></div>
          <div className="field"><label htmlFor="profile-address">{t("Address")}</label><textarea id="profile-address" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={300} autoComplete="street-address" placeholder={t("Add your address (optional)")} /></div>
          <button className="button" type="submit" disabled={saving || !fullName.trim()}>{t(saving ? "Saving…" : "Save profile")}</button>
        </form>
        <hr className="field-divider" />
        <Link className="account-link-row" href="/password"><span className="quick-action-icon"><Icon name="lock" /></span><span className="row-main"><strong>{t("Change password")}</strong><small>{t("Update the password for this account.")}</small></span><Icon name="chevron" /></Link>
        <Link className="account-link-row" href="/notifications"><span className="quick-action-icon"><Icon name="bell" /></span><span className="row-main"><strong>{t("Notifications")}</strong><small>{t("See club updates and account activity.")}</small></span><Icon name="chevron" /></Link>
        {googleStatus && <section className="google-account-section">
          <div className="section-title"><div><h2>{t("Google sign-in")}</h2><p className="muted">{t("Connect Google to sign in to this existing club account.")}</p></div></div>
          {googleStatus.linkedEmail
            ? <div className="google-connected"><span className="google-connected-dot" /><span><strong>{t("Connected")}</strong><small>{googleStatus.linkedEmail}</small></span></div>
            : <button className="google-signin-button google-link-button" type="button" disabled={!googleStatus.enabled || googlePending} onClick={() => void linkGoogleAccount()}>
              <GoogleMark />
              {t(googlePending ? "Connecting…" : "Link Google account")}
            </button>}
          {!googleStatus.enabled && <p className="field-hint">{t("Google sign-in is not configured yet.")}</p>}
          <p className="field-hint">{t("Google sign-in is only available after linking while signed in. It never creates a new club account.")}</p>
        </section>}
        <button className="account-link-row theme-toggle-row" type="button" onClick={toggleTheme}><span className="quick-action-icon"><Icon name={theme === "dark" ? "sun" : "moon"} /></span><span className="row-main"><strong>{t(theme === "dark" ? "Light theme" : "Dark theme")}</strong><small>{t("Switch the workspace appearance on this device.")}</small></span><Icon name="chevron" /></button>
      </section>
    </div>}
    <span className="sr-only">Signed in as {member.fullName}</span>
  </>;
}

export default function ProfilePage() { return <ProfilePageContent />; }
