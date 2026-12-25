"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Brand } from "@/components/Brand";
import { Feedback, Spinner } from "@/components/Feedback";
import { Icon } from "@/components/Icon";
import { api, ApiError } from "@/lib/api";
import type { Festival, Member } from "@/lib/types";
import { canAccessScreen, canCreateExpense, canReviewWorkflows } from "@/lib/screen-access";
import { useLanguage } from "@/lib/i18n";

type Workspace = {
  member: Member;
  clubName: string;
  festivals: Festival[];
  festivalId: string;
  festival?: Festival;
  setFestivalId: (id: string) => void;
  reloadMember: () => Promise<void>;
  unreadNotificationCount: number;
  refreshNotificationCount: () => Promise<void>;
  theme: "light" | "dark";
  toggleTheme: () => void;
};
type NavigationItem = { href: string; label: string; icon: string };

const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside AppShell");
  return value;
}

const primaryNavigation: NavigationItem[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/collect", label: "Collect", icon: "collect" },
  { href: "/records", label: "Records", icon: "records" },
  { href: "/approvals", label: "Approvals", icon: "approvals" },
  { href: "/handover", label: "Handover", icon: "records" },
  { href: "/reports", label: "Reports", icon: "records" },
  { href: "/report/transaction-ledger", label: "Ledger", icon: "records" },
  { href: "/admin", label: "Admin panel", icon: "shield" },
];

const workspaceNavigation: NavigationItem[] = [
  { href: "/donors", label: "Donors", icon: "donors" },
  { href: "/expenses", label: "Expenses", icon: "records" },
  { href: "/agreements", label: "Agreements to Pay", icon: "records" },
  { href: "/funds", label: "Funds", icon: "records" },
  { href: "/more", label: "More", icon: "more" },
  { href: "/screens", label: "Design gallery", icon: "records" },
];

function canNavigate(item: NavigationItem, member: Member) {
  const permissions = member.permissions;
  const memberOnly = member.roles.includes("MEMBER")
    && !member.roles.some((role) => ["COMMITTEE", "CASHIER", "SUPER_ADMIN", "FESTIVAL_COMMITTEE", "FESTIVAL_CASHIER"].includes(role));
  if (item.href === "/expenses" && memberOnly) return false;
  if (item.href === "/expense" && !canCreateExpense(permissions, member.roles)) return false;
  if (item.href === "/records") return permissions.includes("DONATION_VIEW_OWN") && !permissions.includes("DONATION_VIEW_ALL");
  if (item.href === "/approvals") return canReviewWorkflows(permissions);
  if (item.href === "/handover" && permissions.includes("ADMIN_PANEL_ACCESS")) return false;
  const slug = item.href.split("/").filter(Boolean)[0] ?? "";
  return canAccessScreen(slug, permissions);
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function titleFromPath(pathname: string) {
  const segment = pathname.split("/").filter(Boolean)[0];
  return segment ? segment.split("-").map((part) => `${part[0]?.toUpperCase()}${part.slice(1)}`).join(" ") : "Home";
}

export function AppShell({ children }: { children: ReactNode }) {
  const { language, setLanguage, t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const [member, setMember] = useState<Member | null>(null);
  const [festivals, setFestivals] = useState<Festival[]>([]);
  const [clubName, setClubName] = useState("Utsav");
  const [festivalId, setFestivalId] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const permissionRequest = useRef(0);

  const reloadMember = useCallback(async () => {
    const request = ++permissionRequest.current;
    const query = festivalId ? `?festivalId=${encodeURIComponent(festivalId)}` : "";
    const current = await api<Member>(`/auth/me${query}`);
    if (request === permissionRequest.current) setMember(current);
  }, [festivalId]);

  const refreshNotificationCount = useCallback(async () => {
    try {
      const result = await api<{ unreadCount: number }>("/notifications/unread-count");
      setUnreadNotificationCount(result.unreadCount);
    } catch {
      // Keep the last known count if the inbox is temporarily unavailable.
    }
  }, []);

  useEffect(() => {
    const stored = window.localStorage.getItem("club-fund-theme");
    const selected = stored === "dark" ? "dark" : "light";
    setTheme(selected);
    document.documentElement.dataset.theme = selected;
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const selected = current === "dark" ? "light" : "dark";
      window.localStorage.setItem("club-fund-theme", selected);
      document.documentElement.dataset.theme = selected;
      return selected;
    });
  }, []);

  const updateFestivalId = useCallback((id: string) => {
    setFestivalId(id);
    if (typeof window !== "undefined") sessionStorage.setItem("club-fund-festival", id);
    const request = ++permissionRequest.current;
    const query = id ? `?festivalId=${encodeURIComponent(id)}` : "";
    void api<Member>(`/auth/me${query}`).then((current) => {
      if (request === permissionRequest.current) setMember(current);
    }).catch((cause) => {
      if (request === permissionRequest.current) setError(cause instanceof Error ? cause.message : "Unable to load festival permissions.");
    });
  }, []);

  async function logout() {
    setLogoutError("");
    setLogoutPending(true);
    try {
      await api<void>("/auth/logout", { method: "POST" });
      sessionStorage.removeItem("club-fund-festival");
      router.replace("/login");
      router.refresh();
    } catch (cause) {
      setLogoutError(cause instanceof ApiError ? cause.message : "Could not sign out. Please try again.");
      setLogoutPending(false);
    }
  }

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const account = await api<Member>("/auth/me");
        if (!alive) return;
        void refreshNotificationCount();
        if (account.mustChangePassword) {
          setMember(account);
          router.replace("/password");
          return;
        }

        const [available, policy] = await Promise.all([
          api<Festival[]>("/festivals"),
          api<{ clubName: string }>("/settings/collection-policy").catch(() => null),
        ]);
        if (!alive) return;
        if (policy?.clubName) setClubName(policy.clubName);
        setFestivals(available);
        const storedId = sessionStorage.getItem("club-fund-festival");
        const preferred = available.find((festival) => festival.id === storedId && festival.status !== "ARCHIVED")
          ?? available.find((festival) => festival.status === "ACTIVE")
          ?? available.find((festival) => festival.status !== "ARCHIVED");
        setFestivalId(preferred?.id ?? "");
        if (preferred) {
          sessionStorage.setItem("club-fund-festival", preferred.id);
          const scopedMember = await api<Member>(`/auth/me?festivalId=${encodeURIComponent(preferred.id)}`);
          if (!alive) return;
          setMember(scopedMember);
          if (scopedMember.mustChangePassword) router.replace("/password");
        } else {
          setMember(account);
          if (account.mustChangePassword) router.replace("/password");
        }
      } catch (cause) {
        if (!alive) return;
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login");
        else setError(cause instanceof Error ? cause.message : "Unable to load your workspace.");
      } finally {
        if (alive) setReady(true);
      }
    };
    void load();
    return () => { alive = false; };
  }, [router, refreshNotificationCount]);

  useEffect(() => {
    if (!member) return;
    const refresh = () => { if (document.visibilityState === "visible") void refreshNotificationCount(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(interval);
    };
  }, [member, pathname, refreshNotificationCount]);

  useEffect(() => {
    if (!member) return;
    if (member.mustChangePassword && pathname !== "/password") router.replace("/password");
    else {
      const slug = pathname.split("/").filter(Boolean)[0] ?? "";
      const memberOnlyFinancePath = (slug === "expense" || slug === "expenses")
        && member.roles.includes("MEMBER")
        && !member.roles.some((role) => ["COMMITTEE", "CASHIER", "SUPER_ADMIN", "FESTIVAL_COMMITTEE", "FESTIVAL_CASHIER"].includes(role));
      if (pathname !== "/denied" && (memberOnlyFinancePath || !canAccessScreen(slug, member.permissions))) router.replace("/denied");
    }
  }, [member, pathname, router]);

  const context = useMemo<Workspace | null>(() => member ? {
    member,
    clubName,
    festivals,
    festivalId,
    festival: festivals.find((festival) => festival.id === festivalId),
    setFestivalId: updateFestivalId,
    reloadMember,
    unreadNotificationCount,
    refreshNotificationCount,
    theme,
    toggleTheme,
  } : null, [member, clubName, festivals, festivalId, reloadMember, updateFestivalId, unreadNotificationCount, refreshNotificationCount, theme, toggleTheme]);

  if (!ready || !member) return <main className="startup-state">{error ? <Feedback tone="error">{error}</Feedback> : <Spinner label="Opening your club workspace" />}</main>;
  if (member.mustChangePassword && pathname !== "/password") return <main className="startup-state"><Spinner label="Opening password setup" /></main>;

  const visiblePrimaryNavigation = primaryNavigation.filter((item) => canNavigate(item, member));
  const visibleWorkspaceNavigation = workspaceNavigation.filter((item) => canNavigate(item, member));
  const visibleNavigation = [...visiblePrimaryNavigation, ...visibleWorkspaceNavigation];
  const activeFestival = festivals.find((festival) => festival.id === festivalId);
  const currentNavigationItem = visibleNavigation.find((item) => pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)));
  const routeTitles: Record<string, string> = {
    "/profile": "Profile",
    "/notifications": "Notifications",
    "/festivals": "Festivals",
    "/denied": "Access restricted",
  };
  const currentPageTitle = currentNavigationItem?.label
    ?? routeTitles[pathname]
    ?? titleFromPath(pathname);
  const navigationSections = [
    { label: "Overview", items: visiblePrimaryNavigation.filter((item) => item.href === "/") },
    { label: "Operations", items: visiblePrimaryNavigation.filter((item) => item.href !== "/" && item.href !== "/admin") },
    { label: "Administration", items: visiblePrimaryNavigation.filter((item) => item.href === "/admin") },
    { label: "Workspace", items: visibleWorkspaceNavigation },
  ].filter((section) => section.items.length > 0);
  const canReview = visiblePrimaryNavigation.some((item) => item.href === "/approvals");
  const mobileCandidates = [
    "/",
    member.permissions.includes("DONATION_CREATE") ? "/collect" : "/donors",
    canReview ? "/approvals" : "/records",
    member.permissions.includes("REPORT_VIEW") ? "/report/transaction-ledger" : member.permissions.includes("HANDOVER_REQUEST") ? "/handover" : "/donors",
    "/more",
  ];
  const mobileItems = [...new Set(mobileCandidates)].map((href) => visibleNavigation.find((item) => item.href === href)).filter((item): item is NavigationItem => Boolean(item));
  const roleNames: Record<string, string> = { SUPER_ADMIN: "Super Admin", COMMITTEE: "Committee", CASHIER: "Cashier", MEMBER: "Member", FESTIVAL_COMMITTEE: "Festival Committee", FESTIVAL_CASHIER: "Festival Cashier", FESTIVAL_MEMBER: "Festival Member" };
  const roles = member.roles.map((role) => t(roleNames[role] ?? role.replaceAll("_", " "))).join(" · ") || t("Member");
  const navLink = (item: NavigationItem, compact = false) => {
    const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
    return (
        <Link key={item.href} href={item.href} className={`nav-link ${active ? "nav-active" : ""} ${compact ? "nav-compact" : ""}`} aria-current={active ? "page" : undefined}>
        <Icon name={item.icon} size={20} /><span>{t(item.label)}</span>
      </Link>
    );
  };

  return (
    <WorkspaceContext.Provider value={context}>
      <aside className="sidebar">
        <Link href="/" className="brand-link">
          <Brand name={clubName} />
          <span className="sidebar-brand-caption">{t("Community fund management")}</span>
        </Link>
        <div className="sidebar-festival-card">
          <span className="sidebar-festival-label"><i />{t("Active festival")}</span>
          <strong>{activeFestival?.name ?? t("Choose festival")}</strong>
          <small>{activeFestival ? activeFestival.year : t("Select a festival from the top bar")}</small>
        </div>
        <nav className="side-nav" aria-label={t("Main navigation")}>
          {navigationSections.map((section) => <div className="nav-section" key={section.label}>
            <p className="nav-section-label">{t(section.label)}</p>
            {section.items.map((item) => navLink(item))}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <Link href="/profile" className="profile-chip"><span className="avatar">{initials(member.fullName)}</span><span className="profile-name"><strong>{member.fullName}</strong><small>{roles}</small></span><Icon name="chevron" size={16} /></Link>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-brand"><Brand compact /></div>
          <div className="topbar-context">
            <span>{t("Club workspace")}</span>
            <strong>{t(currentPageTitle)}</strong>
          </div>
          <label className="festival-picker"><Icon name="calendar" size={18} /><span className="sr-only">{t("Festival")}</span>
            <select aria-label={t("Current festival")} value={festivalId} onChange={(event) => updateFestivalId(event.target.value)}>
              <option value="">{t("Choose festival")}</option>
              {festivals.map((festival) => <option key={festival.id} value={festival.id}>{festival.name} · {festival.year}</option>)}
            </select>
          </label>
          <span className="topbar-spacer" />
          <label className="language-picker"><span className="sr-only">{t("Language")}</span><select value={language} aria-label={t("Language")} onChange={(event) => setLanguage(event.target.value as "en-IN" | "bn-IN")}><option value="en-IN">English</option><option value="bn-IN">বাংলা (ভারত)</option></select></label>
          <Link href="/notifications" className="icon-button topbar-bell notification-button" aria-label={`${t("Notifications")}${unreadNotificationCount ? `, ${unreadNotificationCount} ${t("unread")}` : ""}`}><Icon name="bell" />{unreadNotificationCount > 0 && <span className="notification-badge">{unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}</span>}</Link>
          <Link href="/profile" className="avatar topbar-avatar" aria-label={`${t("Profile for")} ${member.fullName}`}>{initials(member.fullName)}</Link>
          <button className="icon-button" type="button" onClick={() => void logout()} disabled={logoutPending} aria-label={t("Sign out")} title={t("Sign out")}><Icon name="logout" size={18} /></button>
        </header>
        <main className="page-content">{logoutError && <Feedback tone="error">{logoutError}</Feedback>}{children}</main>
        <nav className="bottom-nav" aria-label="Main navigation">{mobileItems.map((item) => navLink(item, true))}</nav>
      </div>
    </WorkspaceContext.Provider>
  );
}
