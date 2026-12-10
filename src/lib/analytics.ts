/**
 * Calculator analytics helpers — browser-side only, dependency-free and
 * tree-shakeable so Astro's `<script>` bundling can inline them.
 *
 * These helpers reuse the single GA4 bootstrap that already lives in
 * src/layouts/Base.astro (`window.gtag` + `window.dataLayer`). They never
 * load gtag themselves, never throw, and silently no-op during SSR / static
 * build (`window` is undefined) or when GA4 is absent (known bots/crawlers
 * are filtered out before gtag is created).
 *
 * Event schema (GA4 / GTM dataLayer)
 * --------------------------------
 * `calc_start` — fired when a user kicks off a calculation.
 *   calculator  string  Calculator identifier, e.g. "flange_weight".
 *   page_path   string  Pathname where the calculation started.
 *   ...extra    any     Optional context (nps, class, schedule, material, ...).
 *
 * `calc_result` — fired when a calculation returns a result (or fails).
 *   calculator    string   Same identifier used in `calc_start`.
 *   status        string   "success" | "error".
 *   error_reason  string   Present only when status === "error"; always a
 *                          non-empty snake_case reason such as "invalid_input",
 *                          "out_of_range", "unsupported_size_class",
 *                          "missing_schedule" (falls back to "unknown_error").
 *   value         number   Optional computed weight/value (finite numbers only).
 *   unit          string   Optional unit for `value`, e.g. "kg" | "lb".
 *   page_path     string   Pathname where the result was produced.
 *   ...extra      any      Optional context passed through from the caller.
 *
 * Funnel reading: `calc_start` = usage, `calc_result`(status="success") =
 * completed calculation, `calc_result`(status="error") = blocked by input
 * validation / range / unsupported spec with the reason in `error_reason`.
 */

export const CALC_EVENTS = {
  start: "calc_start",
  result: "calc_result",
} as const;

export type CalcResultStatus = "success" | "error";

export interface CalcStartInput {
  /** Calculator identifier, e.g. "flange_weight", "elbow_weight". */
  calculator: string;
  /** Override the page path (defaults to window.location.pathname). */
  page_path?: string;
  /** Any additional context is forwarded with the event. */
  [key: string]: unknown;
}

export interface CalcResultInput {
  /** Calculator identifier — should match the paired calc_start event. */
  calculator: string;
  status: CalcResultStatus;
  /**
   * Why the calculation failed. Required (effectively) when status is
   * "error": an empty/missing value is replaced with "unknown_error" so the
   * emitted event always carries a non-empty `error_reason`.
   */
  reason?: string;
  /** Computed result (ignored when not a finite number). */
  value?: number | null;
  /** Unit for `value`, e.g. "kg" or "lb". */
  unit?: string;
  /** Override the page path (defaults to window.location.pathname). */
  page_path?: string;
  /** Any additional context is forwarded with the event. */
  [key: string]: unknown;
}

interface AnalyticsWindow {
  gtag?: (...args: unknown[]) => void;
  dataLayer?: unknown[];
  location?: { pathname?: string };
}

const RESERVED_START_KEYS = ["calculator", "page_path"];
const RESERVED_RESULT_KEYS = [
  "calculator",
  "status",
  "reason",
  "value",
  "unit",
  "page_path",
  "error_reason",
];

/** Returns the browser window, or null during SSR / static build. */
function getBrowserWindow(): AnalyticsWindow | null {
  if (typeof globalThis === "undefined") return null;
  const root = globalThis as unknown as { window?: AnalyticsWindow };
  const win = root.window;
  if (!win || typeof win !== "object") return null;
  return win;
}

function resolvePagePath(override: unknown): string {
  if (typeof override === "string" && override.trim()) return override.trim();
  const win = getBrowserWindow();
  const pathname = win && win.location ? win.location.pathname : undefined;
  return typeof pathname === "string" && pathname ? pathname : "/";
}

function normalizeCalculator(calculator: unknown): string {
  if (typeof calculator === "string" && calculator.trim()) return calculator.trim();
  return "unknown";
}

function normalizeReason(reason: unknown): string {
  if (typeof reason === "string") {
    const trimmed = reason.trim();
    if (trimmed) return trimmed.slice(0, 120);
  }
  return "unknown_error";
}

/** Copy caller-supplied context, skipping reserved keys and unserializable values. */
function collectExtras(
  input: Record<string, unknown>,
  reserved: readonly string[],
): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    if (reserved.indexOf(key) !== -1) continue;
    const value = input[key];
    if (value === undefined) continue;
    const kind = typeof value;
    if (kind === "function" || kind === "symbol" || kind === "bigint") continue;
    extras[key] = value;
  }
  return extras;
}

/** Push one GA4 event; no-ops when gtag/dataLayer are missing. Never throws. */
function emit(eventName: string, payload: Record<string, unknown>): void {
  try {
    const win = getBrowserWindow();
    if (!win) return;

    if (typeof win.gtag === "function") {
      win.gtag("event", eventName, payload);
      return;
    }

    if (Array.isArray(win.dataLayer)) {
      win.dataLayer.push({ event: eventName, ...payload });
    }
  } catch {
    // Analytics must never break a calculation.
  }
}

/** Emits `calc_start` when a user begins a calculation. */
export function trackCalcStart(input: CalcStartInput): void {
  try {
    const raw = (input ?? {}) as unknown as Record<string, unknown>;
    const payload: Record<string, unknown> = {
      calculator: normalizeCalculator(raw.calculator),
      page_path: resolvePagePath(raw.page_path),
      ...collectExtras(raw, RESERVED_START_KEYS),
    };
    emit(CALC_EVENTS.start, payload);
  } catch {
    // Swallow: tracking is best-effort only.
  }
}

/**
 * Emits `calc_result` when a calculation produces a value or fails.
 * Always includes `status`; failure events always include a non-empty
 * `error_reason` string.
 */
export function trackCalcResult(input: CalcResultInput): void {
  try {
    const raw = (input ?? {}) as unknown as Record<string, unknown>;
    const status: CalcResultStatus = raw.status === "error" ? "error" : "success";
    const payload: Record<string, unknown> = {
      calculator: normalizeCalculator(raw.calculator),
      status,
      page_path: resolvePagePath(raw.page_path),
    };

    if (status === "error") {
      payload.error_reason = normalizeReason(raw.reason);
    } else {
      if (typeof raw.value === "number" && Number.isFinite(raw.value)) {
        payload.value = raw.value;
      }
      if (typeof raw.unit === "string" && raw.unit.trim()) {
        payload.unit = raw.unit.trim();
      }
    }

    Object.assign(payload, collectExtras(raw, RESERVED_RESULT_KEYS));
    emit(CALC_EVENTS.result, payload);
  } catch {
    // Swallow: tracking is best-effort only.
  }
}
