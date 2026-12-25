/**
 * Calculator analytics helpers — browser-side only, dependency-free and
 * tree-shakeable so Astro's `<script>` bundling can inline them.
 *
 * Every event goes through one reporter, `trackEvent(name, { path, props, sid })`
 * (see the "One reporter for every browser event" section below). It:
 *   1. keeps a short in-page ring buffer on `window.__shipsiteEvents`,
 *   2. forwards the event to the analytics platforms the layout loaded
 *      (GA4 via `window.gtag`/`window.dataLayer`, Plausible via
 *      `window.plausible`), and
 *   3. POSTs `{ name, path, props, sid }` to this site's own Worker endpoint
 *      `/api/_site/events` (functions/api/_site/events.ts -> D1
 *      `shipsite_events`) with `fetch(..., { keepalive: true })` and a
 *      `navigator.sendBeacon` fallback.
 *
 * The visit id (`sid`) is 16 lowercase hex characters generated once per tab
 * from `crypto.getRandomValues` and kept in `sessionStorage` — never a
 * cookie, never `localStorage`, never derived from the browser or address.
 *
 * Nothing is retried, polled or synthesized: each helper is called once at
 * the moment the event really happens. They never throw, never block
 * rendering, and silently no-op during SSR / static build (`window` is
 * undefined) or when a platform is absent (known bots/crawlers are filtered
 * out before GA4 is created).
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

import {
  CLOUDFLARE_BEACON_SRC,
  CLARITY_SRC,
  DEFAULT_ANALYTICS_TAGS,
  GA4_SRC,
  GTM_SRC,
  isProductionBuild,
  trackGA4Event,
  trackPlausibleEvent,
  type SiteAnalyticsTags,
} from "./site-analytics";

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
  /** Defaults to "success" (a real result exists). */
  status?: CalcResultStatus;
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

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

type BlobConstructorLike = new (parts: unknown[], options?: { type?: string }) => unknown;

interface AnalyticsWindow {
  gtag?: (...args: unknown[]) => void;
  dataLayer?: unknown[];
  plausible?: (name: string, options?: { props?: Record<string, unknown> }) => void;
  clarity?: (...args: unknown[]) => void;
  location?: { pathname?: string; search?: string; hostname?: string };
  document?: { referrer?: string };
  performance?: { getEntriesByType?: (type: string) => Array<{ type?: string }> };
  navigator?: { sendBeacon?: (url: string, data?: unknown) => boolean };
  fetch?: (input: string, init?: Record<string, unknown>) => PromiseLike<unknown> | undefined;
  sessionStorage?: StorageLike;
  __shipsiteEvents?: Array<Record<string, unknown>>;
  __shipsiteAnalyticsTagsStarted?: boolean;
}

const RESERVED_START_KEYS = ["calculator", "path", "page_path", "sid", "props", "units", "input_count"];
const RESERVED_RESULT_KEYS = [
  "calculator",
  "status",
  "reason",
  "value",
  "unit",
  "path",
  "page_path",
  "error_reason",
  "sid",
  "props",
  "units",
  "input_count",
];

/** Calculator id, units and input count are the only props these pages send. */
const CALC_PROP_DEFAULTS: Record<string, unknown> = {};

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

/* ------------------------------------------------------------------------- *
 * One reporter for every browser event
 * ------------------------------------------------------------------------- *
 * `trackEvent(name, { path, props, sid })` is the only code that talks to the
 * measurement endpoint. It reports each event exactly once, never retries,
 * never throws and never blocks rendering:
 *
 *   1. keeps a short ring buffer on `window.__shipsiteEvents` (preview and
 *      production) for debugging / QA,
 *   2. forwards the event to the analytics platforms the layout loaded (GA4
 *      via gtag/dataLayer, Plausible when present) — except `page_view`,
 *      which those platforms already count themselves,
 *   3. POSTs `{ name, path, props, sid }` to this site's own Worker endpoint
 *      `/api/_site/events`, which stores it in D1 `shipsite_events`.
 *
 * The visit id is 16 lowercase hex characters generated once per tab from
 * `crypto.getRandomValues` and kept in `sessionStorage` (never a cookie,
 * never in `localStorage`, never derived from the browser or the address).
 */

const EVENTS_ENDPOINT = "/api/_site/events";
const SID_STORAGE_KEY = "shipsite_sid";
const PAGE_VIEW_STORAGE_PREFIX = "shipsite_pv:";
const SESSION_ID_PATTERN = /^[0-9a-f]{16,64}$/;
const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;
const PROP_KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
const MAX_PROP_KEYS = 20;
const MAX_PROP_STRING = 120;
const MAX_PATH_LENGTH = 512;
const MAX_BUFFERED_EVENTS = 100;

let cachedSessionId = "";
const reportedPageViews = new Set<string>();

export interface TrackEventOptions {
  /** Page path; defaults to `window.location.pathname`. */
  path?: string;
  /** A few short, non-PII props under plain lowercase keys. */
  props?: Record<string, unknown>;
  /** Visit id; defaults to this tab's session id. */
  sid?: string;
}

export interface PageViewOptions {
  path?: string;
  props?: Record<string, unknown>;
}

/** N random bytes -> 2N lowercase hex characters (never a fingerprint). */
function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  let filled = false;
  try {
    const cryptoLike = (globalThis as unknown as {
      crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
    }).crypto;
    if (cryptoLike && typeof cryptoLike.getRandomValues === "function") {
      cryptoLike.getRandomValues(bytes);
      filled = true;
    }
  } catch {
    filled = false;
  }
  if (!filled) {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function getSessionStorage(): StorageLike | null {
  try {
    const win = getBrowserWindow();
    if (!win) return null;
    const store = win.sessionStorage;
    if (!store || typeof store.getItem !== "function" || typeof store.setItem !== "function") {
      return null;
    }
    return store;
  } catch {
    return null;
  }
}

function readSessionValue(key: string): string | null {
  try {
    const store = getSessionStorage();
    if (!store) return null;
    const value = store.getItem(key);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

function writeSessionValue(key: string, value: string): void {
  try {
    const store = getSessionStorage();
    if (store) store.setItem(key, value);
  } catch {
    // Storage can be blocked or full; the in-memory id still works.
  }
}

/**
 * The visit id: 16 lowercase hex characters, generated once per tab and kept
 * in sessionStorage. The same value is reused for every event of the visit.
 */
export function getSessionId(): string {
  try {
    if (cachedSessionId) return cachedSessionId;
    const existing = readSessionValue(SID_STORAGE_KEY);
    if (existing && SESSION_ID_PATTERN.test(existing)) {
      cachedSessionId = existing;
      return cachedSessionId;
    }
    cachedSessionId = randomHex(8);
    writeSessionValue(SID_STORAGE_KEY, cachedSessionId);
    return cachedSessionId;
  } catch {
    if (!cachedSessionId) cachedSessionId = randomHex(8);
    return cachedSessionId;
  }
}

/**
 * Keeps only a few short scalar props under plain lowercase keys; anything
 * else (free text blobs, nested objects, arrays, long strings) is dropped
 * before it is sent.
 */
function sanitizeProps(input: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  const source = input as Record<string, unknown>;
  let kept = 0;
  for (const key of Object.keys(source)) {
    if (kept >= MAX_PROP_KEYS) break;
    if (!PROP_KEY_PATTERN.test(key)) continue;
    const value = source[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) continue;
      out[key] = trimmed.slice(0, MAX_PROP_STRING);
    } else if (typeof value === "number") {
      if (!Number.isFinite(value)) continue;
      out[key] = value;
    } else if (typeof value === "boolean") {
      out[key] = value;
    } else {
      continue;
    }
    kept += 1;
  }
  return out;
}

/** Accepts either `path` or the legacy `page_path` field. */
function pickPath(input: Record<string, unknown>): unknown {
  if (typeof input.path === "string" && input.path) return input.path;
  return input.page_path;
}

/**
 * Fire-and-forget POST to the site's own Worker. Uses `fetch(keepalive)` and
 * falls back to `navigator.sendBeacon`; failures (offline, 4xx, 5xx) are
 * swallowed, never retried and never logged.
 */
function postEvent(body: Record<string, unknown>): void {
  const win = getBrowserWindow();
  if (!win) return;

  let payload = "";
  try {
    payload = JSON.stringify(body);
  } catch {
    return;
  }
  if (!payload) return;

  try {
    if (typeof win.fetch === "function") {
      const result = win.fetch(EVENTS_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
        keepalive: true,
        credentials: "same-origin",
      });
      if (result && typeof result.then === "function") {
        result.then(undefined, () => {
          // Network failure: nothing to do, and nothing to retry.
        });
      }
      return;
    }
  } catch {
    // Fall through to sendBeacon.
  }

  try {
    const nav = win.navigator;
    if (nav && typeof nav.sendBeacon === "function") {
      const BlobCtor = (globalThis as unknown as { Blob?: BlobConstructorLike }).Blob;
      const data = typeof BlobCtor === "function"
        ? new BlobCtor([payload], { type: "application/json" })
        : payload;
      nav.sendBeacon(EVENTS_ENDPOINT, data);
    }
  } catch {
    // Measurement must never break the page.
  }
}

/* ------------------------------------------------------------------------- *
 * Production vendor tags (Plausible, Clarity, GA4, GTM, Cloudflare)
 * ------------------------------------------------------------------------- *
 * The analytics ids are public (not secrets) and are embedded statically in
 * the production page. `DEFAULT_ANALYTICS_TAGS` mirrors those same values so
 * `initSiteAnalytics()` can install `window.plausible`, `window.gtag` and
 * `window.clarity` synchronously without reading `/api/_site/settings` or
 * `/api/_site/analytics-config`.
 */

const ANALYTICS_TAG_ATTR = "data-shipsite-analytics";

type AnalyticsVendor = "ga4" | "clarity" | "gtm" | "cloudflare" | "plausible";

type VendorQueue = ((...args: unknown[]) => void) & { q?: unknown[] };

function nonEmptyText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** True when a script for this vendor (or this exact src) is already present. */
function hasAnalyticsScript(vendor: AnalyticsVendor, src: string): boolean {
  try {
    if (typeof document === "undefined") return true;
    const scripts = document.getElementsByTagName("script");
    for (let index = 0; index < scripts.length; index += 1) {
      const script = scripts.item(index);
      if (!script) continue;
      if (script.getAttribute(ANALYTICS_TAG_ATTR) === vendor) return true;
      const existing = script.getAttribute("src") || script.src || "";
      if (src && existing === src) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function appendAnalyticsScript(
  src: string,
  vendor: AnalyticsVendor,
  attrs: Record<string, string> = {},
): void {
  const url = nonEmptyText(src);
  if (!url) return;
  if (typeof document === "undefined" || !document.head) return;
  if (hasAnalyticsScript(vendor, url)) return;
  try {
    const script = document.createElement("script");
    script.async = true;
    script.src = url;
    script.setAttribute(ANALYTICS_TAG_ATTR, vendor);
    for (const key of Object.keys(attrs)) script.setAttribute(key, attrs[key]);
    document.head.appendChild(script);
  } catch {
    // Analytics must never break rendering.
  }
}

/** Queue stub used by the vendor snippets until the real script takes over. */
function vendorQueueStub(): VendorQueue {
  function queue(...args: unknown[]): void {
    const store = queue as VendorQueue;
    store.q = store.q || [];
    store.q.push(args);
  }
  return queue as VendorQueue;
}

/** True when the shared dataLayer already holds a gtag config for this id. */
function ga4Configured(id: string): boolean {
  const win = getBrowserWindow();
  if (!win) return false;
  try {
    const layer = win.dataLayer;
    if (!Array.isArray(layer)) return false;
    for (let index = 0; index < layer.length; index += 1) {
      const entry = layer[index] as unknown;
      if (!entry || typeof entry !== "object") continue;
      const command = (entry as { [key: number]: unknown })[0];
      const target = (entry as { [key: number]: unknown })[1];
      if (command === "config" && target === id) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function loadTagGa4(id: string): void {
  const ga4 = nonEmptyText(id);
  if (!ga4) return;
  const win = getBrowserWindow();
  if (!win) return;
  try {
    let gtag = win.gtag;
    if (typeof gtag !== "function") {
      const dataLayer = win.dataLayer || [];
      win.dataLayer = dataLayer;
      gtag = (...args: unknown[]) => {
        dataLayer.push(args);
      };
      win.gtag = gtag;
    }
    // Base.astro's inline initializer configures GA4 once for interactive
    // browsers and skips headless user agents. When the shared dataLayer has
    // no config for this id yet (headless QA, blocked inline or disabled tag),
    // configure it here so GA4 still initializes exactly once.
    if (!ga4Configured(ga4)) {
      gtag("js", new Date());
      gtag("config", ga4);
    }
  } catch {
    // Fall through to script injection.
  }
  appendAnalyticsScript(`${GA4_SRC}?id=${encodeURIComponent(ga4)}`, "ga4");
}

function loadTagClarity(id: string): void {
  const clarityId = nonEmptyText(id);
  if (!clarityId) return;
  const win = getBrowserWindow();
  if (!win) return;
  try {
    if (typeof win.clarity !== "function") win.clarity = vendorQueueStub();
  } catch {
    // Fall through to script injection.
  }
  appendAnalyticsScript(`${CLARITY_SRC}/${encodeURIComponent(clarityId)}`, "clarity");
}

function loadTagPlausible(src: string, domain: string): void {
  const url = nonEmptyText(src);
  const site = nonEmptyText(domain);
  if (!url || !site) return;
  const win = getBrowserWindow();
  if (!win) return;
  try {
    if (typeof win.plausible !== "function") win.plausible = vendorQueueStub();
  } catch {
    // Fall through to script injection.
  }
  appendAnalyticsScript(url, "plausible", { "data-domain": site });
}

function loadTagGtm(id: string): void {
  const gtm = nonEmptyText(id);
  if (!gtm) return;
  const win = getBrowserWindow();
  if (!win) return;
  const url = `${GTM_SRC}?id=${encodeURIComponent(gtm)}`;
  if (hasAnalyticsScript("gtm", url)) return;
  try {
    const dataLayer = Array.isArray(win.dataLayer) ? win.dataLayer : (win.dataLayer = []);
    dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  } catch {
    // Fall through to script injection.
  }
  appendAnalyticsScript(url, "gtm");
}

function loadTagCloudflare(token: string): void {
  const beaconToken = nonEmptyText(token);
  if (!beaconToken) return;
  appendAnalyticsScript(CLOUDFLARE_BEACON_SRC, "cloudflare", {
    "data-cf-beacon": JSON.stringify({ token: beaconToken }),
  });
}

/**
 * Injects every configured vendor script into <head>. Idempotent: a vendor
 * script is appended at most once per page, and a vendor that is already
 * present (e.g. the inline GA4 snippet in Base.astro) is left alone.
 */
export function installAnalyticsTags(tags: SiteAnalyticsTags | null | undefined): void {
  try {
    if (!tags || typeof tags !== "object") return;
    loadTagPlausible(tags.plausible?.src ?? "", tags.plausible?.domain ?? "");
    loadTagGa4(tags.ga4 ?? "");
    loadTagClarity(tags.clarity ?? "");
    loadTagGtm(tags.gtm ?? "");
    loadTagCloudflare(tags.cloudflare ?? "");
  } catch {
    // Analytics must never break rendering.
  }
}

/**
 * Production-only entry point. Installs the public default tags synchronously
 * so `window.plausible`, `window.gtag` and `window.clarity` exist even when
 * `/api/_site/settings`, `/api/_site/analytics-config` or D1 are unreachable.
 * The four production tags are also embedded in the page itself; no runtime
 * settings request is required before events can be reported.
 */
export function initSiteAnalytics(): void {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (!isProductionBuild()) return;
    const win = getBrowserWindow();
    if (!win || win.__shipsiteAnalyticsTagsStarted) return;
    win.__shipsiteAnalyticsTagsStarted = true;

    installAnalyticsTags(DEFAULT_ANALYTICS_TAGS);
  } catch {
    // Analytics must never break a page.
  }
}

/**
 * The one reporter. Reports `name` exactly once: ring buffer, analytics
 * platforms (GA4/Plausible), and this site's own endpoint. Never throws.
 */
export function trackEvent(name: string, options: TrackEventOptions = {}): void {
  try {
    if (typeof name !== "string" || !EVENT_NAME_PATTERN.test(name)) return;
    const win = getBrowserWindow();
    if (!win) return; // SSR / static build: nothing to report.

    const opts = options ?? {};
    const path = resolvePagePath(opts.path).slice(0, MAX_PATH_LENGTH);
    const props = sanitizeProps(opts.props);
    const sid = typeof opts.sid === "string" && SESSION_ID_PATTERN.test(opts.sid.trim())
      ? opts.sid.trim()
      : getSessionId();
    const at = new Date().toISOString();

    // 1. In-page buffer (preview and production).
    try {
      if (!Array.isArray(win.__shipsiteEvents)) win.__shipsiteEvents = [];
      const buffer = win.__shipsiteEvents as Array<Record<string, unknown>>;
      if (buffer.length < MAX_BUFFERED_EVENTS) buffer.push({ name, path, at });
    } catch {
      // Buffer is best-effort only.
    }

    // 2. The analytics platforms the page loaded. `page_view` is skipped on
    //    purpose: GA4 and Plausible already count page views themselves.
    //    Each vendor is dispatched independently through the helpers in
    //    site-analytics, so a missing or throwing global in one vendor never
    //    prevents the same event from reaching the others. Nothing here waits
    //    for `/api/_site/settings` or `/api/_site/analytics-config`.
    if (name !== "page_view") {
      const platformProps = { ...props, page_path: path };
      trackGA4Event(name, platformProps);
      trackPlausibleEvent(name, platformProps);
      try {
        if (typeof win.clarity === "function") {
          win.clarity("event", name);
          win.clarity("set", "funnel_step", name);
        }
      } catch {
        // Clarity forwarding is best-effort only.
      }
    }

    // 3. This site's own record (D1 `shipsite_events`).
    postEvent({ name, path, props, sid });
  } catch {
    // Measurement must never break a calculation.
  }
}

/**
 * Where the visit came from, computed once per page view: `entrance` is true
 * when the referrer is empty or another host and the page is not a reload.
 * Only the referring host (never the full address) and utm_source are kept.
 */
function detectEntrance(win: AnalyticsWindow): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  try {
    const doc = win.document;
    const referrer = doc && typeof doc.referrer === "string" ? doc.referrer : "";
    let referrerHost = "";
    if (referrer) {
      try {
        const UrlCtor = (globalThis as unknown as {
          URL?: new (input: string) => { hostname?: string };
        }).URL;
        if (typeof UrlCtor === "function") {
          referrerHost = new UrlCtor(referrer).hostname ?? "";
        }
      } catch {
        referrerHost = "";
      }
    }
    const selfHost = win.location && typeof win.location.hostname === "string"
      ? win.location.hostname
      : "";

    let reloaded = false;
    try {
      const perf = win.performance;
      const entries = perf && typeof perf.getEntriesByType === "function"
        ? perf.getEntriesByType("navigation")
        : [];
      reloaded = !!entries && entries.length > 0 && entries[0].type === "reload";
    } catch {
      reloaded = false;
    }

    if (reloaded) return props;
    const external = !!referrerHost && referrerHost !== selfHost;
    if (referrerHost && !external) return props; // internal navigation

    props.entrance = true;
    if (external) props.referrer = referrerHost.slice(0, MAX_PROP_STRING);

    const search = win.location && typeof win.location.search === "string" ? win.location.search : "";
    if (search) {
      const match = /[?&]utm_source=([^&#]*)/.exec(search);
      if (match && match[1]) {
        let source = match[1];
        try {
          source = decodeURIComponent(source);
        } catch {
          // Keep the raw value.
        }
        if (source) props.utm_source = source.slice(0, MAX_PROP_STRING);
      }
    }
  } catch {
    // Entrance detection is best-effort only.
  }
  return props;
}

/**
 * Reports `page_view` at most once per path per tab (an in-page guard plus a
 * sessionStorage marker), so a page never reports the same view twice.
 */
export function trackPageView(options: PageViewOptions = {}): void {
  try {
    const win = getBrowserWindow();
    if (!win) return;

    const opts = options ?? {};
    const path = resolvePagePath(opts.path).slice(0, MAX_PATH_LENGTH);
    if (reportedPageViews.has(path)) return;
    reportedPageViews.add(path);

    const marker = PAGE_VIEW_STORAGE_PREFIX + path;
    if (readSessionValue(marker)) return;
    writeSessionValue(marker, "1");

    trackEvent("page_view", {
      path,
      props: { ...detectEntrance(win), ...sanitizeProps(opts.props) },
    });
  } catch {
    // Measurement must never break the page.
  }
}

/** Emits `calc_start` when a user begins a calculation. */
export function trackCalcStart(input: CalcStartInput): void {
  try {
    const raw = (input ?? {}) as unknown as Record<string, unknown>;
    const props: Record<string, unknown> = {
      ...CALC_PROP_DEFAULTS,
      calculator: normalizeCalculator(raw.calculator),
      ...collectExtras(raw, RESERVED_START_KEYS),
    };
    trackEvent(CALC_EVENTS.start, { path: pickPath(raw), props });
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
    const props: Record<string, unknown> = {
      ...CALC_PROP_DEFAULTS,
      calculator: normalizeCalculator(raw.calculator),
      status,
    };

    if (status === "error") {
      props.error_reason = normalizeReason(raw.reason);
    } else {
      if (typeof raw.value === "number" && Number.isFinite(raw.value)) {
        props.value = raw.value;
      }
      if (typeof raw.unit === "string" && raw.unit.trim()) {
        props.unit = raw.unit.trim();
      }
    }

    Object.assign(props, collectExtras(raw, RESERVED_RESULT_KEYS));
    trackEvent(CALC_EVENTS.result, { path: pickPath(raw), props });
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

/* Compatibility re-exports for pages that still import the public helpers. */
export type { SiteAnalyticsTags } from "./site-analytics";
export {
  ANALYTICS_CONFIG_ENDPOINT,
  SETTINGS_ENDPOINT,
  hasAnalyticsTags,
  isProductionBuild,
  loadSiteAnalyticsTags,
} from "./site-analytics";

/*
 * Base.astro imports this module on every page for `trackPageView()`, so
 * installing the public tags here keeps Plausible, GA4, Clarity and Cloudflare
 * available site-wide even when no settings API answers. It is a no-op outside
 * production builds, during SSR and after the first run.
 */
if (typeof window !== "undefined") {
  initSiteAnalytics();
}
