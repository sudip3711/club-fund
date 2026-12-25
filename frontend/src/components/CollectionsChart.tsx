"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { WeeklyCollections } from "@/lib/types";
import { useLanguage } from "@/lib/i18n";

type DailyCollectionsReport = { rows: string[][] };

function weeklyCollectionsFromReport(rows: string[][]): WeeklyCollections {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => dateParts.find((item) => item.type === type)?.value ?? "00";
  const today = `${part("year")}-${part("month")}-${part("day")}`;
  const start = new Date(`${today}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const weekStart = start.toISOString().slice(0, 10);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    return { date: date.toISOString().slice(0, 10), amount: 0, entries: 0 };
  });
  const byDate = new Map(days.map((day) => [day.date, day]));
  for (const [date, entries, collected] of rows) {
    const day = byDate.get(date);
    if (!day) continue;
    day.amount += Number(collected) || 0;
    day.entries += Number(entries) || 0;
  }
  const total = days.reduce((sum, day) => sum + day.amount, 0);
  return {
    weekStart,
    weekEnd: days[6].date,
    asOfDate: today,
    total: total.toFixed(2),
    days: days.map((day) => ({ ...day, amount: day.amount.toFixed(2) })),
  };
}

export function useWeeklyCollections(
  festivalId: string | null,
  current: WeeklyCollections | undefined,
  canUseDailyReport: boolean,
): WeeklyCollections | null {
  const [weeklyCollections, setWeeklyCollections] = useState<WeeklyCollections | null>(current ?? null);

  useEffect(() => {
    let active = true;
    if (current) {
      setWeeklyCollections(current);
      return () => { active = false; };
    }
    setWeeklyCollections(null);
    if (!festivalId || !canUseDailyReport) return () => { active = false; };
    api<DailyCollectionsReport>(`/festivals/${festivalId}/reports/daily-collections`)
      .then((report) => { if (active) setWeeklyCollections(weeklyCollectionsFromReport(report.rows)); })
      .catch(() => { if (active) setWeeklyCollections(null); });
    return () => { active = false; };
  }, [festivalId, current, canUseDailyReport]);

  return weeklyCollections;
}

function shortRupees(amount: string, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

export function CollectionsChart({ data }: { data: WeeklyCollections }) {
  const { t, locale } = useLanguage();
  const highestAmount = Math.max(0, ...data.days.map((day) => Number(day.amount) || 0));
  const latestCollectionDate = [...data.days]
    .reverse()
    .find((day) => day.date <= data.asOfDate && Number(day.amount) > 0)?.date;

  return <section className="card collection-chart-card" aria-labelledby="collection-chart-title">
      <div className="section-title collection-chart-heading">
      <div>
        <h2 id="collection-chart-title">{t("Collections")}</h2>
        <p className="muted">{t("Approved donations · Mon to Sun")}</p>
      </div>
      <span className="text-link">{t("This week")}</span>
    </div>
    <strong className="collection-chart-total">{shortRupees(data.total, locale)}</strong>
    <div className="collection-chart-plot" role="img" aria-label={`${t("Approved collections")} ${data.weekStart} – ${data.weekEnd}: ${data.days.map((day) => `${day.date}, ${shortRupees(day.amount, locale)}`).join("; ")}. ${t("Total")} ${shortRupees(data.total, locale)}`}>
      <ol className="collection-chart-bars">
        {data.days.map((day) => {
          const amount = Number(day.amount) || 0;
          const height = highestAmount ? Math.max(4, (amount / highestAmount) * 100) : 0;
          const label = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" })
            .format(new Date(`${day.date}T12:00:00Z`));
          return <li className="collection-chart-day" key={day.date}>
            <div className="collection-chart-track">
              <span
                className={`collection-chart-bar${day.date === latestCollectionDate ? " collection-chart-bar-latest" : ""}`}
                style={{ height: `${height}%` }}
                title={`${label}, ${day.entries} ${t(day.entries === 1 ? "entry" : "entries")}: ${shortRupees(day.amount, locale)}`}
              />
            </div>
            <span className="collection-chart-label" aria-hidden="true">{label.slice(0, 1)}</span>
          </li>;
        })}
      </ol>
    </div>
    {highestAmount === 0 && <p className="collection-chart-empty">{t("No approved collections this week yet.")}</p>}
  </section>;
}
