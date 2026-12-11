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

/* ------------------------------------------------------------------------- *
 * Gated, de-duplicated calculator instrumentation
 * ------------------------------------------------------------------------- *
 * Calling convention for calculator pages (flange / elbow / tee / reducer /
 * pipe weight calculators). Page tasks should follow it exactly so events stay
 * consistent across tools:
 *
 *   import { buildCalcSignature, createCalcTracker } from "../lib/analytics";
 *
 *   // One tracker per calculator page, created inside the client <script>.
 *   const calc = createCalcTracker("flange_weight");
 *
 *   function recalc(source: "init" | "user") {        // "init" = first paint
 *     const sig = buildCalcSignature([
 *       state.type, state.cls, state.nps, state.density, state.unit,
 *     ]);
 *     if (source === "user") {
 *       calc.markInteractive();   // unlocks reporting for this page
 *       calc.start(sig);          // calc_start, at most once per signature
 *     }
 *
 *     const r = compute(...);
 *     if (!r.valid) {             // blocked attempts are still recorded
 *       if (source === "user") calc.error(sig, "unsupported_size_class");
 *       showValidationMessage();  // existing behaviour, untouched
 *       return;
 *     }
 *
 *     render(r);                  // existing render code, untouched
 *     if (source === "user") calc.success(sig, r.weightKg, state.unit);
 *   }
 *
 *   recalc("init");               // automatic first render: nothing is sent
 *   input.addEventListener("change", () => recalc("user"));
 *
 * Rules encoded below:
 *  - Nothing is emitted until `markInteractive()` (or the page-wide
 *    `beginUserSession()`) has been called, so the initial automatic render
 *    can never produce `calc_start` / `calc_result`.
 *  - `calc_start` is emitted at most once per calculator + signature and
 *    `calc_result` likewise. Signatures are internal keys built from the
 *    current inputs; they are never sent and contain no personal data.
 *  - Payloads are restricted to calculator, page_path, status, value, unit and
 *    error_reason — no free-form context, therefore no PII.
 *  - Every helper swallows its own errors and returns false instead of
 *    throwing, so missing gtag/dataLayer never breaks a calculation.
 */

export interface CalcTrackerOptions {
  /** Override the reported page path (defaults to window.location.pathname). */
  page_path?: string;
  /** Distinct signatures remembered before eviction (1–1000, default 100). */
  maxSignatures?: number;
}

export interface CalcTrackedOutcome {
  status: CalcResultStatus;
  /** Required for status "error"; empty/missing becomes "unknown_error". */
  reason?: string;
  value?: number | null;
  unit?: string;
}

export interface CalcTracker {
  /** Normalized calculator identifier used in every emitted event. */
  readonly calculator: string;
  /** Unlocks reporting for this page after the first real user interaction. */
  markInteractive(): void;
  /** True once reporting is unlocked (page flag or page-wide user session). */
  isInteractive(): boolean;
  /** Clears interaction state and remembered signatures. */
  reset(): void;
  /** Emits `calc_start` once per signature; returns whether it was sent. */
  start(signature?: string): boolean;
  /** Emits `calc_result` once per signature; returns whether it was sent. */
  result(signature: string, outcome: CalcTrackedOutcome): boolean;
  /** Convenience wrapper for a successful result. */
  success(signature: string, value?: number | null, unit?: string): boolean;
  /** Convenience wrapper for a failed result with a non-empty reason. */
  error(signature: string, reason: string): boolean;
}

/**
 * Page-wide user-interaction gate. Only needed when a page has several
 * calculators sharing one interaction signal; `CalcTracker.markInteractive()`
 * is the usual way to unlock a single tracker.
 */
export function beginUserSession(): void {
  userSessionActive = true;
}

/** Whether the page-wide user-interaction gate has been opened. */
export function isUserSessionActive(): boolean {
  return userSessionActive;
}

/** Clears the page-wide interaction gate (useful for tests / re-init). */
export function resetUserSession(): void {
  userSessionActive = false;
}

let userSessionActive = false;

/** Normalizes one part of an input signature; never throws, never leaks PII. */
function normalizeSignaturePart(part: unknown): string {
  try {
    if (part === null || part === undefined) return "";
    if (typeof part === "string") return part.trim().slice(0, 40);
    if (typeof part === "number") return Number.isFinite(part) ? String(part) : "";
    if (typeof part === "boolean") return part ? "1" : "0";
    if (typeof part === "bigint") return part.toString();
    if (typeof part === "function" || typeof part === "symbol") return "";
    if (Array.isArray(part)) return part.map(normalizeSignaturePart).join(",");
    if (typeof part === "object") {
      const record = part as Record<string, unknown>;
      return Object.keys(record)
        .sort()
        .map((key) => `${key}=${normalizeSignaturePart(record[key])}`)
        .join(",");
    }
    return "";
  } catch {
    return "";
  }
}

/**
 * Builds a stable input signature from the calculator inputs, e.g.
 * `buildCalcSignature(["WN", 150, 4, 7850, "kg"])`. Signature strings are used
 * only as local de-duplication keys — they are never attached to an event.
 */
export function buildCalcSignature(...parts: unknown[]): string {
  try {
    const signature = parts.map(normalizeSignaturePart).join("|").slice(0, 300);
    return signature || "default";
  } catch {
    return "default";
  }
}

function normalizeSignatureKey(signature: unknown): string {
  if (typeof signature === "string") {
    const trimmed = signature.trim();
    return trimmed ? trimmed.slice(0, 300) : "default";
  }
  return normalizeSignaturePart(signature) || "default";
}

/**
 * Creates a gated, de-duplicated tracker for one calculator.
 *
 * - `markInteractive()` must be called from a real user interaction handler
 *   before anything is sent; the initial automatic render stays silent.
 * - `start()` / `result()` / `success()` / `error()` never throw and never
 *   forward anything beyond calculator, page_path, status, value, unit and
 *   error_reason.
 */
export function createCalcTracker(
  calculator: string,
  options: CalcTrackerOptions | string = {},
): CalcTracker {
  const id = normalizeCalculator(calculator);
  const opts: CalcTrackerOptions = typeof options === "string" ? { page_path: options } : (options ?? {});
  const pagePath =
    typeof opts.page_path === "string" && opts.page_path.trim() ? opts.page_path.trim() : undefined;

  let limit = 100;
  if (typeof opts.maxSignatures === "number" && Number.isFinite(opts.maxSignatures)) {
    limit = Math.floor(opts.maxSignatures);
  }
  if (limit < 1) limit = 1;
  if (limit > 1000) limit = 1000;

  let interactive = false;
  const startedSignatures = new Set<string>();
  const resultSignatures = new Set<string>();

  const remember = (store: Set<string>, key: string): boolean => {
    if (store.has(key)) return false;
    store.add(key);
    if (store.size > limit) {
      const oldest = store.values().next();
      if (!oldest.done) store.delete(oldest.value);
    }
    return true;
  };

  const markInteractive = (): void => {
    interactive = true;
  };

  const isInteractive = (): boolean => interactive || isUserSessionActive();

  const reset = (): void => {
    interactive = false;
    startedSignatures.clear();
    resultSignatures.clear();
  };

  const start = (signature?: string): boolean => {
    try {
      if (!isInteractive()) return false;
      const key = `${id}::${normalizeSignatureKey(signature)}`;
      if (!remember(startedSignatures, key)) return false;
      trackCalcStart({ calculator: id, page_path: pagePath });
      return true;
    } catch {
      return false;
    }
  };

  const result = (signature: string, outcome: CalcTrackedOutcome): boolean => {
    try {
      if (!isInteractive()) return false;
      const key = `${id}::${normalizeSignatureKey(signature)}`;
      if (!remember(resultSignatures, key)) return false;
      const payload = outcome ?? ({} as CalcTrackedOutcome);
      if (payload.status === "error") {
        trackCalcResult({
          calculator: id,
          status: "error",
          reason: payload.reason,
          page_path: pagePath,
        });
      } else {
        trackCalcResult({
          calculator: id,
          status: "success",
          value: payload.value ?? undefined,
          unit: payload.unit,
          page_path: pagePath,
        });
      }
      return true;
    } catch {
      return false;
    }
  };

  const success = (signature: string, value?: number | null, unit?: string): boolean =>
    result(signature, { status: "success", value, unit });

  const error = (signature: string, reason: string): boolean =>
    result(signature, { status: "error", reason });

  return {
    calculator: id,
    markInteractive,
    isInteractive,
    reset,
    start,
    result,
    success,
    error,
  };
}
