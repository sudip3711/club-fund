"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useWorkspace } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { PageTitle } from "@/components/PageTitle";
import { referenceScreens } from "@/lib/screen-catalog";
import { canAccessScreen } from "@/lib/screen-access";
import { useLanguage, translateFeatureScreen } from "@/lib/i18n";

const secondaryScreenHrefs = new Set([
  "/commitments", "/festivals", "/members", "/vendors", "/agreements", "/budgets", "/categories", "/reports",
  "/reconciliation", "/submissions", "/refunds", "/closing", "/roles", "/settings",
  "/security", "/backups", "/confirmations",
]);

function MoreMenu() {
  const { t } = useLanguage();
  const { member } = useWorkspace();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const value = query.trim().toLowerCase();
    const allowed = referenceScreens.filter((screen) => secondaryScreenHrefs.has(screen.href)
      && canAccessScreen(screen.href.split("/").filter(Boolean)[0] ?? "", member.permissions));
    return Array.from(new Set(allowed.map((screen) => screen.group))).map((group) => ({
      group,
      screens: allowed.filter((screen) => screen.group === group && (!value
        || screen.title.toLowerCase().includes(value)
        || screen.description.toLowerCase().includes(value))),
    })).filter((item) => item.screens.length > 0);
  }, [query, member.permissions]);
  const visibleCount = groups.reduce((total, item) => total + item.screens.length, 0);

  return <>
    <PageTitle title="More" subtitle="Additional tools for your festival workspace." />
    <section className="card screen-directory-search">
      <div className="section-title"><div><h2>{t("Explore more tools")}</h2><p className="muted">{t("Showing tools available for your role.")}</p></div><span className="screen-count">{visibleCount} {t("tools")}</span></div>
      <div className="field search-wrap"><Icon name="search" /><label className="sr-only" htmlFor="screen-search">{t("Search more tools")}</label><input id="screen-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search commitments, budgets, vendors…")} /></div>
    </section>
    <div className="screen-directory-grid">
      {groups.map(({ group, screens }) => <section className="card screen-directory-group" key={group}>
        <div className="section-title"><h2>{t(group)}</h2><span className="muted">{screens.length}</span></div>
        <div className="row-list">{screens.map((rawScreen) => { const screen = translateFeatureScreen(rawScreen, t); return <Link href={screen.href} className="data-row screen-directory-row" key={screen.href}>
          <span className="quick-action-icon"><Icon name={screen.icon} /></span>
          <span className="row-main"><strong>{screen.title}</strong><small>{screen.description}</small></span>
          <Icon name="chevron" />
        </Link>; })}</div>
      </section>)}
      {!groups.length && <section className="card empty-state"><strong>{t("No matching tools")}</strong>{t("Try a different tool name.")}</section>}
    </div>
  </>;
}

export default function MorePage() { return <MoreMenu />; }
