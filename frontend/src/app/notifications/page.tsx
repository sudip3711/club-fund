"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "@/components/AppShell";
import { Feedback, Spinner } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { PageTitle } from "@/components/PageTitle";
import { api, ApiError } from "@/lib/api";
import type { NotificationInbox, NotificationItem } from "@/lib/types";
import { useLanguage } from "@/lib/i18n";

function formatDate(value: string, locale: string) {
  return new Date(value).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

function NotificationsPageContent() {
  const { refreshNotificationCount } = useWorkspace();
  const { t, locale } = useLanguage();
  const [inbox, setInbox] = useState<NotificationInbox | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await api<NotificationInbox>("/notifications");
      setInbox(result);
      void refreshNotificationCount();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not load your notifications.");
    } finally { setLoading(false); }
  }, [refreshNotificationCount]);

  useEffect(() => { void load(); }, [load]);

  async function markRead(item: NotificationItem) {
    if (item.readAt) return;
    setWorking(item.id); setError("");
    try {
      await api(`/notifications/${item.id}/read`, { method: "PATCH" });
      setInbox((current) => current ? {
        ...current,
        unreadCount: Math.max(0, current.unreadCount - 1),
        items: current.items.map((entry) => entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry),
      } : current);
      await refreshNotificationCount();
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not mark this notification as read."); }
    finally { setWorking(""); }
  }

  async function markAllRead() {
    setWorking("all"); setError("");
    try {
      await api("/notifications/read-all", { method: "POST" });
      const now = new Date().toISOString();
      setInbox((current) => current ? { unreadCount: 0, items: current.items.map((item) => ({ ...item, readAt: item.readAt ?? now })) } : current);
      await refreshNotificationCount();
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not update your notifications."); }
    finally { setWorking(""); }
  }

  return <>
    <PageTitle title="Notifications" subtitle="Updates about membership, collections, and your account." />
    {error && <Feedback tone="error">{error}</Feedback>}
    {loading ? <section className="card"><Spinner label="Loading notifications" /></section> : !inbox?.items.length ? <section className="card notification-empty"><span className="quick-action-icon"><Icon name="bell" size={25} /></span><strong>{t("You’re all caught up")}</strong><p>{t("New club updates will appear here.")}</p></section> : <section className="card notification-inbox">
      <div className="section-title notification-heading"><div><h2>{t("Your inbox")}</h2><p className="muted">{inbox.unreadCount ? `${inbox.unreadCount} ${t(inbox.unreadCount === 1 ? "unread update" : "unread updates")}` : t("Everything has been read.")}</p></div>
        {inbox.unreadCount > 0 && <button className="button button-secondary button-small" onClick={() => void markAllRead()} disabled={working !== ""}>{t("Mark all read")}</button>}
      </div>
      <div className="notification-list">{inbox.items.map((item) => <article className={`notification-item ${item.readAt ? "notification-read" : "notification-unread"}`} key={item.id}>
        <span className="notification-mark"><Icon name={item.kind === "MEMBERSHIP" ? "user" : item.kind === "DONATION" ? "collect" : "bell"} size={18} /></span>
        <div className="notification-copy"><div className="notification-title-line"><strong>{t(item.title)}</strong>{!item.readAt && <span className="unread-dot" aria-label={t("Unread")} />}</div><p>{t(item.body)}</p><small>{formatDate(item.createdAt, locale)}</small>
          <div className="notification-actions"><Link href={item.href} className="text-link" onClick={() => void markRead(item)}>{t("Open update")} <Icon name="arrow" size={15} /></Link>{!item.readAt && <button className="text-button" onClick={() => void markRead(item)} disabled={working === item.id}>{t(working === item.id ? "Saving…" : "Mark as read")}</button>}</div>
        </div>
      </article>)}</div>
    </section>}
  </>;
}

export default function NotificationsPage() { return <NotificationsPageContent />; }
