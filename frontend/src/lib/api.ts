import type { ApiProblem, PageResponse } from "@/lib/types";

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;

  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const entry = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : undefined;
}

async function csrfToken(): Promise<string | undefined> {
  let token = readCookie("XSRF-TOKEN");
  if (!token && typeof window !== "undefined") {
    await fetch("/api/v1/auth/csrf", { credentials: "same-origin", cache: "no-store" });
    token = readCookie("XSRF-TOKEN");
  }
  return token;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const token = await csrfToken();
    if (token) headers.set("X-XSRF-TOKEN", token);
    if (!headers.has("Idempotency-Key")) headers.set("Idempotency-Key", crypto.randomUUID());
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      method,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "Could not reach the club fund server. Check your connection and try again.");
  }

  if (response.status === 204) return undefined as T;
  const payload = (await response.json().catch(() => ({}))) as ApiProblem;
  if (!response.ok) {
    const message = payload.detail ?? payload.message ?? payload.title ?? "The request could not be completed.";
    if (response.status === 401 && typeof window !== "undefined" && !["/login", "/register"].includes(window.location.pathname)) {
      window.location.replace("/login");
    }
    throw new ApiError(response.status, message, payload.errors);
  }
  return payload as T;
}

export function withFestival(path: string, festivalId: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}festivalId=${encodeURIComponent(festivalId)}`;
}

export async function apiAllPages<T>(path: string, pageSize = 100): Promise<T[]> {
  const pagePath = (page: number) => `${path}${path.includes("?") ? "&" : "?"}page=${page}&size=${pageSize}`;
  const first = await api<PageResponse<T>>(pagePath(0));
  if (first.totalPages <= 1) return first.items;
  const remaining = await Promise.all(Array.from({ length: first.totalPages - 1 }, (_, index) =>
    api<PageResponse<T>>(pagePath(index + 1))));
  return [first.items, ...remaining.map((result) => result.items)].flat();
}

export function amountBody(amount: string): string {
  return amount.trim();
}

export function formatRupees(value: string | null | undefined, locale?: string): string {
  const activeLocale = locale ?? (typeof document !== "undefined" && document.documentElement.lang === "bn-IN" ? "bn-IN" : "en-IN");
  if (!value) return activeLocale === "bn-IN" ? new Intl.NumberFormat(activeLocale, { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(0) : "₹0.00";
  if (activeLocale === "bn-IN") {
    const amount = Number(value.trim().replace(/^₹\s?/, ""));
    if (Number.isFinite(amount)) return new Intl.NumberFormat(activeLocale, { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  }
  const normalized = value.trim().replace(/^₹\s?/, "");
  const negative = normalized.startsWith("-");
  const [wholePart = "0", fractionPart = "00"] = normalized.replace(/^-/, "").split(".");
  const whole = wholePart.replace(/\D/g, "") || "0";
  const grouped = whole.length <= 3
    ? whole
    : `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`;
  const fraction = (fractionPart.replace(/\D/g, "") + "00").slice(0, 2);
  return `${negative ? "−" : ""}₹${grouped}.${fraction}`;
}

export function newOperationKey(): string {
  return crypto.randomUUID();
}

export function stableOperationKey(scope: string): string {
  const storageKey = `club-fund-key:${scope}`;
  let key = sessionStorage.getItem(storageKey);
  if (!key) {
    key = newOperationKey();
    sessionStorage.setItem(storageKey, key);
  }
  return key;
}

export function clearStableOperationKey(scope: string): void {
  sessionStorage.removeItem(`club-fund-key:${scope}`);
}
