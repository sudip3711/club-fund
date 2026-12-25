"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Brand } from "@/components/Brand";
import { Feedback } from "@/components/Feedback";
import { GoogleMark } from "@/components/GoogleMark";
import { api, ApiError } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";

type GoogleStatus = { enabled: boolean };
type GoogleRegistrationStatus = { enabled: boolean; verified: boolean; email: string | null; fullName: string | null };

export default function RegisterPage() {
  const { t } = useLanguage();
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleRegistration, setGoogleRegistration] = useState<GoogleRegistrationStatus | null>(null);
  const [googleName, setGoogleName] = useState("");
  const [googlePhone, setGooglePhone] = useState("");
  const [googleAddress, setGoogleAddress] = useState("");
  const [googlePending, setGooglePending] = useState(false);
  const [googleCheckPending, setGoogleCheckPending] = useState(true);
  const [googleError, setGoogleError] = useState("");

  useEffect(() => {
    let active = true;
    const reason = new URLSearchParams(window.location.search).get("google");
    if (reason === "failed") setGoogleError("Google registration could not be completed. Try again.");
    else if (reason === "unverified") setGoogleError("Use a Google account with a verified email address.");
    Promise.all([
      api<GoogleStatus>("/auth/google/status"),
      api<GoogleRegistrationStatus>("/auth/google/register/status"),
    ]).then(([status, registration]) => {
      if (!active) return;
      setGoogleEnabled(status.enabled);
      setGoogleRegistration(registration);
      if (registration.verified) setGoogleName(registration.fullName ?? "");
    }).catch((cause) => {
      if (active) setGoogleError(cause instanceof ApiError ? cause.message : "Google registration status could not be checked.");
    }).finally(() => {
      if (active) setGoogleCheckPending(false);
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirmPassword") ?? "")) {
      setError("The passwords do not match."); setPending(false); return;
    }
    try {
      await api("/auth/register", { method: "POST", body: JSON.stringify({ fullName: form.get("fullName"), phone: form.get("phone"), address: form.get("address") || null, password }) });
      setSent(true);
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not send your request. Try again."); }
    finally { setPending(false); }
  }

  async function beginGoogleRegistration() {
    setGooglePending(true);
    setGoogleError("");
    try {
      await api<void>("/auth/google/register/start", { method: "POST" });
      window.location.assign("/api/v1/oauth2/authorization/google");
    } catch (cause) {
      setGoogleError(cause instanceof ApiError ? cause.message : "Google registration could not be started. Try again.");
      setGooglePending(false);
    }
  }

  async function submitGoogleRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGooglePending(true);
    setGoogleError("");
    try {
      await api("/auth/google/register", {
        method: "POST",
        body: JSON.stringify({ fullName: googleName, phone: googlePhone, address: googleAddress || null }),
      });
      setSent(true);
      setGoogleRegistration(null);
    } catch (cause) {
      setGoogleError(cause instanceof ApiError ? cause.message : "Could not send your request. Try again.");
    } finally {
      setGooglePending(false);
    }
  }

  return <main className="auth-screen"><section className="auth-card">
    <div className="auth-brand"><Brand /></div>
    {sent ? <><h1>{t("Request received")}</h1><p className="subtitle">{t("The Committee will review your membership request. You can sign in after it is approved.")}</p><div style={{ marginTop: 20 }}><Feedback tone="success">{t("Your account is pending approval.")}</Feedback></div><p className="auth-footer"><Link className="text-link" href="/login">{t("Back to sign in")}</Link></p></> : <>
      <h1>{t("Join your club")}</h1><p className="subtitle">{t(googleRegistration?.verified ? "Complete your membership request with a verified Google account." : "Share your details with the Committee. No email or verification code is needed.")}</p>
      {error && <div style={{ marginTop: 15 }}><Feedback tone="error">{error}</Feedback></div>}
      {googleError && <div style={{ marginTop: 15 }}><Feedback tone="error">{t(googleError)}</Feedback></div>}
      {googleCheckPending
        ? <p className="auth-provider-note">{t("Checking Google registration…")}</p>
        : googleRegistration?.verified
          ? <>
            <div className="google-verified-note"><GoogleMark /><span><strong>{t("Google account verified")}</strong><small>{googleRegistration.email}</small></span></div>
            <form className="auth-form" onSubmit={(event) => void submitGoogleRegistration(event)}>
              <div className="field"><label htmlFor="google-fullName">{t("Full name")}</label><input id="google-fullName" name="fullName" autoComplete="name" value={googleName} onChange={(event) => setGoogleName(event.target.value)} required maxLength={120} /></div>
              <div className="field"><label htmlFor="google-phone">{t("Mobile number")}</label><input id="google-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" value={googlePhone} onChange={(event) => setGooglePhone(event.target.value)} required maxLength={40} /></div>
              <div className="field"><label htmlFor="google-address">{t("Address")} <span className="muted">{t("(optional)")}</span></label><input id="google-address" name="address" autoComplete="street-address" maxLength={300} value={googleAddress} onChange={(event) => setGoogleAddress(event.target.value)} /></div>
              <button className="button button-full" disabled={googlePending}>{t(googlePending ? "Sending request…" : "Request membership")}</button>
            </form>
            <p className="auth-provider-note">{t("Your membership remains pending until the Committee approves it.")}</p>
          </>
          : <>
            <button className="google-signin-button register-google-button" type="button" disabled={!googleEnabled || googlePending} onClick={() => void beginGoogleRegistration()}>
              <GoogleMark />{t(googlePending ? "Opening Google…" : "Register with Google")}
            </button>
            {!googleEnabled && <p className="auth-provider-note">{t("Google registration is not configured yet.")}</p>}
            <div className="auth-divider"><span>{t("or register with mobile and password")}</span></div>
            <form className="auth-form" onSubmit={submit}>
              <div className="field"><label htmlFor="fullName">{t("Full name")}</label><input id="fullName" name="fullName" autoComplete="name" required maxLength={120} /></div>
              <div className="field"><label htmlFor="phone">{t("Mobile number")}</label><input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" required /></div>
              <div className="field"><label htmlFor="address">{t("Address")} <span className="muted">{t("(optional)")}</span></label><input id="address" name="address" autoComplete="street-address" maxLength={300} /></div>
              <div className="field"><label htmlFor="password">{t("Password")}</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={64} required /></div>
              <div className="field"><label htmlFor="confirmPassword">{t("Confirm password")}</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={64} required /></div>
              <button className="button button-full" disabled={pending}>{t(pending ? "Sending request…" : "Request membership")}</button>
            </form>
          </>}
      <p className="auth-footer">{t("Already a member?")} <Link className="text-link" href="/login">{t("Sign in")}</Link></p>
    </>}
  </section></main>;
}
