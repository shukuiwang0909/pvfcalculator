/**
 * Site analytics helpers.
 *
 * Production analytics <script> tags (Plausible, GA4/gtag, Clarity and
 * Cloudflare) are rendered server-side by src/components/AnalyticsTags.astro.
 * This client module no longer mounts or lazy-loads vendor tags and contains no
 * user-agent or bot gating. The configuration helpers below are kept for
 * compatibility with existing callers; the event-reporting helpers at the end
 * are the client-side API and call window.plausible / window.gtag /
 * window.clarity only when those globals exist.
 */

declare global {
  interface ImportMetaEnv {
    readonly NEXT_PUBLIC_BUILD_ENV?: string;
  }
}

declare const __SITE_BUILD_ENV__: string | undefined;

export interface CloudflareAnalyticsTag {
  /** Cloudflare Web Analytics token, passed as data-cf-beacon={"token": ...}. */
  token: string;
}

export interface PlausibleAnalyticsTag {
  /** Script URL exactly as stored in the site settings. */
  src: string;
  /** Domain the script counts (`data-domain`). */
  domain: string;
}

/** The public analyticsTags shape stored in D1 and returned by the settings API. */
export interface SiteAnalyticsTags {
  /** Cloudflare Web Analytics beacon token. */
  cloudflare?: string;
  plausible?: PlausibleAnalyticsTag;
  /** Google Tag Manager container id; the tag is skipped entirely when absent. */
  gtm?: string;
  /** Google Analytics 4 measurement id. */
  ga4?: string;
  /** Microsoft Clarity project id. */
  clarity?: string;
}

export const SETTINGS_ENDPOINT = "/api/_site/settings";
export const ANALYTICS_CONFIG_ENDPOINT = "/api/_site/analytics-config";

/** Vendor loader addresses used by the layout when the matching tag exists. */
export const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
export const GTM_SRC = "https://www.googletagmanager.com/gtm.js";
export const GA4_SRC = "https://www.googletagmanager.com/gtag/js";
export const CLARITY_SRC = "https://www.clarity.ms/tag";

/**
 * Empty placeholder kept for older imports. Live values come from D1 through
 * `loadSiteAnalyticsTags()`; never add vendor ids or script URLs here.
 */
export const SITE_ANALYTICS: SiteAnalyticsTags = {};

/**
 * Public production analytics tags for pvfcalculator.com. None of these values
 * is a secret — they are the ids the page hands to the vendor scripts — so
 * they double as the fallback when `/api/_site/settings` and
 * `/api/_site/analytics-config` cannot read D1 (storage_error, 5xx, offline).
 */
export const DEFAULT_ANALYTICS_TAGS: SiteAnalyticsTags = {
  ga4: "G-PKFFM8ZL3T",
  gtm: "GTM-5Z6JJJP3",
  clarity: "ztem36rs3x",
  cloudflare: "1290f712e1cf45e3bce683370c5c30ea",
  plausible: {
    src: "https://plausible.shipsolo.io/js/script.js",
    domain: "pvfcalculator.com",
  },
};

/**
 * Build-time environment, e.g. "production" on the live site and
 * "development" for preview/dev builds. Resolved while the site is built
 * (Vite's define then the Node environment), never in the browser.
 */
export function resolveBuildEnv(): string {
  try {
    // Vite replaces this exact expression at build time (astro.config.mjs).
    const fromVite = import.meta.env.NEXT_PUBLIC_BUILD_ENV;
    if (typeof fromVite === "string" && fromVite.trim()) return fromVite.trim();
  } catch {
    // Fall through to the other build-time markers.
  }
  try {
    // astro.config.mjs also defines __SITE_BUILD_ENV__; `typeof` keeps this
    // safe if the module is evaluated outside Vite.
    const fromDefine = typeof __SITE_BUILD_ENV__ === "string" ? __SITE_BUILD_ENV__ : "";
    if (fromDefine.trim()) return fromDefine.trim();
  } catch {
    // Fall through to the Node environment.
  }
  try {
    const nodeProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
    const fromNode = nodeProcess?.env?.NEXT_PUBLIC_BUILD_ENV;
    if (typeof fromNode === "string" && fromNode.trim()) return fromNode.trim();
  } catch {
    // Fall back to development.
  }
  return "development";
}

/** True only when the site is built for the live domain. */
export function isProductionBuild(): boolean {
  return resolveBuildEnv() === "production";
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Keeps only the public analytics tag fields the page understands. */
export function normalizeAnalyticsTags(value: unknown): SiteAnalyticsTags {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const tags: SiteAnalyticsTags = {};

  const cloudflare = nonEmptyString(raw.cloudflare);
  if (cloudflare) tags.cloudflare = cloudflare;

  const plausibleRaw = raw.plausible;
  if (plausibleRaw && typeof plausibleRaw === "object" && !Array.isArray(plausibleRaw)) {
    const plausible = plausibleRaw as Record<string, unknown>;
    const src = nonEmptyString(plausible.src);
    const domain = nonEmptyString(plausible.domain);
    if (src && domain) tags.plausible = { src, domain };
  }

  const gtm = nonEmptyString(raw.gtm);
  if (gtm) tags.gtm = gtm;
  const ga4 = nonEmptyString(raw.ga4);
  if (ga4) tags.ga4 = ga4;
  const clarity = nonEmptyString(raw.clarity);
  if (clarity) tags.clarity = clarity;

  return tags;
}

/** Parses either the stored JSON text or an already-decoded analyticsTags value. */
export function parseAnalyticsTags(value: unknown): SiteAnalyticsTags {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return {};
    try {
      return normalizeAnalyticsTags(JSON.parse(trimmed));
    } catch {
      return {};
    }
  }
  return normalizeAnalyticsTags(value);
}

/** Builds the beacon payload expected by data-cf-beacon when the token exists. */
export function cloudflareBeacon(tags: SiteAnalyticsTags = SITE_ANALYTICS): CloudflareAnalyticsTag | null {
  const token = nonEmptyString(tags?.cloudflare);
  return token ? { token } : null;
}

/** True when at least one tag is configured. */
export function hasAnalyticsTags(tags: SiteAnalyticsTags = SITE_ANALYTICS): boolean {
  if (!tags || typeof tags !== "object") return false;
  const cloudflare = nonEmptyString(tags.cloudflare);
  const plausible = Boolean(
    tags.plausible && nonEmptyString(tags.plausible.src) && nonEmptyString(tags.plausible.domain),
  );
  const gtm = nonEmptyString(tags.gtm);
  const ga4 = nonEmptyString(tags.ga4);
  const clarity = nonEmptyString(tags.clarity);
  return Boolean(cloudflare || plausible || gtm || ga4 || clarity);
}

interface FetchResponseLike {
  ok?: boolean;
  json?: () => Promise<unknown>;
}

type FetchLike = (
  input: string,
  init?: Record<string, unknown>,
) => Promise<FetchResponseLike> | FetchResponseLike;

function getFetch(): FetchLike | null {
  try {
    const root = globalThis as unknown as {
      fetch?: FetchLike;
      window?: { fetch?: FetchLike };
    };
    if (typeof root.fetch === "function") return root.fetch.bind(globalThis) as FetchLike;
    if (root.window && typeof root.window.fetch === "function") {
      return root.window.fetch.bind(root.window) as FetchLike;
    }
  } catch {
    // No fetch available (SSR/build); the caller gets an empty config.
  }
  return null;
}

async function readEndpoint(endpoint: string): Promise<SiteAnalyticsTags> {
  const fetcher = getFetch();
  if (!fetcher) return {};
  try {
    const response = await fetcher(endpoint, {
      method: "GET",
      headers: { accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response || response.ok === false || typeof response.json !== "function") return {};
    const payload = await response.json();
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      const record = payload as Record<string, unknown>;
      return parseAnalyticsTags(record.analyticsTags);
    }
  } catch {
    // Measurement must never break the page; an unreadable endpoint means no tags.
  }
  return {};
}

/**
 * Completes `primary` with `fallback`: stored values win, missing vendors come
 * from the fallback so every public tag still loads.
 */
export function mergeAnalyticsTags(
  primary: SiteAnalyticsTags | null | undefined,
  fallback: SiteAnalyticsTags | null | undefined,
): SiteAnalyticsTags {
  const merged: SiteAnalyticsTags = { ...normalizeAnalyticsTags(fallback) };
  const override = normalizeAnalyticsTags(primary);
  if (override.cloudflare) merged.cloudflare = override.cloudflare;
  if (override.plausible) merged.plausible = override.plausible;
  if (override.gtm) merged.gtm = override.gtm;
  if (override.ga4) merged.ga4 = override.ga4;
  if (override.clarity) merged.clarity = override.clarity;
  return merged;
}

/**
 * Reads the analyticsTags stored in D1 through the site's own settings API.
 * Falls back to /api/_site/analytics-config when the settings row is absent,
 * and to the public `DEFAULT_ANALYTICS_TAGS` when neither can be read. Never
 * throws: a D1 `storage_error` still yields usable Plausible/Clarity tags.
 */
export async function loadSiteAnalyticsTags(): Promise<SiteAnalyticsTags> {
  let stored: SiteAnalyticsTags = {};
  try {
    const fromSettings = await readEndpoint(SETTINGS_ENDPOINT);
    if (hasAnalyticsTags(fromSettings)) {
      stored = fromSettings;
    } else {
      const fromConfig = await readEndpoint(ANALYTICS_CONFIG_ENDPOINT);
      if (hasAnalyticsTags(fromConfig)) stored = fromConfig;
    }
  } catch {
    stored = {};
  }
  return mergeAnalyticsTags(stored, DEFAULT_ANALYTICS_TAGS);
}

/* -------------------------------------------------------------------------- */
/* Event reporting                                                            */
/* -------------------------------------------------------------------------- */

export type AnalyticsEventProperties = Record<string, unknown>;
export type AnalyticsPropertyValue = string | number | boolean;

type PlausibleFunction = ((
  eventName: string,
  options?: { props?: Record<string, AnalyticsPropertyValue> },
) => void) & { q?: unknown[] };

type GtagFunction = (...args: unknown[]) => void;
type ClarityFunction = (...args: unknown[]) => void;

interface AnalyticsGlobalScope {
  plausible?: PlausibleFunction;
  gtag?: GtagFunction;
  clarity?: ClarityFunction;
  dataLayer?: unknown[];
  window?: AnalyticsGlobalScope;
}

function analyticsScope(): AnalyticsGlobalScope {
  const root = globalThis as unknown as AnalyticsGlobalScope;
  return root.window ?? root;
}

function normalizeEventName(eventName: unknown): string {
  if (typeof eventName !== "string") return "";
  return eventName.trim();
}

function normalizePropertyValue(value: unknown): AnalyticsPropertyValue | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "object") {
    try {
      const serialized = JSON.stringify(value);
      return typeof serialized === "string" ? serialized : null;
    } catch {
      return null;
    }
  }
  return String(value);
}

function toVendorProperties(
  properties?: AnalyticsEventProperties,
): Record<string, AnalyticsPropertyValue> | undefined {
  if (!properties || typeof properties !== "object" || Array.isArray(properties)) return undefined;
  const output: Record<string, AnalyticsPropertyValue> = {};
  for (const [key, rawValue] of Object.entries(properties)) {
    const name = normalizeEventName(key);
    if (!name) continue;
    const value = normalizePropertyValue(rawValue);
    if (value === null) continue;
    output[name] = value;
  }
  return Object.keys(output).length > 0 ? output : undefined;
}

/** Reports an event to Plausible when `window.plausible` is available. */
export function trackPlausibleEvent(eventName: string, properties?: AnalyticsEventProperties): void {
  const name = normalizeEventName(eventName);
  if (!name) return;
  const scope = analyticsScope();
  const plausible = scope.plausible;
  if (typeof plausible !== "function") return;
  try {
    const props = toVendorProperties(properties);
    if (props) plausible.call(scope, name, { props });
    else plausible.call(scope, name);
  } catch {
    // Analytics must never break page behaviour.
  }
}

/**
 * Reports an event through GA4 when `window.gtag` is available. When the
 * inline gtag loader has not run yet but the static GTM/GA4 queue
 * (`window.dataLayer`) exists, the event is queued there instead so it is not
 * lost while the script is still loading.
 */
export function trackGA4Event(eventName: string, parameters?: AnalyticsEventProperties): void {
  const name = normalizeEventName(eventName);
  if (!name) return;
  const scope = analyticsScope();
  const params = toVendorProperties(parameters);
  const gtag = scope.gtag;
  if (typeof gtag === "function") {
    try {
      if (params) gtag.call(scope, "event", name, params);
      else gtag.call(scope, "event", name);
    } catch {
      // Analytics must never break page behaviour.
    }
    return;
  }
  try {
    const layer = scope.dataLayer;
    if (Array.isArray(layer)) {
      if (params) layer.push({ event: name, ...params });
      else layer.push({ event: name });
    }
  } catch {
    // Analytics must never break page behaviour.
  }
}

/** Sets a custom tag/session property through Microsoft Clarity. */
export function setClarityTag(key: string, value: unknown): void {
  const name = normalizeEventName(key);
  if (!name) return;
  const scope = analyticsScope();
  const clarity = scope.clarity;
  if (typeof clarity !== "function") return;
  const normalized = normalizePropertyValue(value);
  if (normalized === null) return;
  try {
    clarity.call(scope, "set", name, normalized);
  } catch {
    // Analytics must never break page behaviour.
  }
}

/** Reports an event through Microsoft Clarity, attaching properties via `set`. */
export function trackClarityEvent(eventName: string, properties?: AnalyticsEventProperties): void {
  const name = normalizeEventName(eventName);
  if (!name) return;
  const scope = analyticsScope();
  const clarity = scope.clarity;
  if (typeof clarity !== "function") return;
  try {
    const props = toVendorProperties(properties);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        clarity.call(scope, "set", key, value);
      }
    }
    clarity.call(scope, "event", name);
  } catch {
    // Analytics must never break page behaviour.
  }
}

/* -------------------------------------------------------------------------- */
/* First-party event reporting                                                 */
/* -------------------------------------------------------------------------- */

export const SITE_EVENTS_ENDPOINT = "/api/_site/events";

const FIRST_PARTY_EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;
const FIRST_PARTY_PROP_KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
const FIRST_PARTY_MAX_PROPS = 20;
const FIRST_PARTY_MAX_PROP_STRING = 120;
const FIRST_PARTY_MAX_PATH = 512;
const FIRST_PARTY_MAX_SID = 64;

type FirstPartyFetch = (
  input: string,
  init?: Record<string, unknown>,
) => PromiseLike<unknown> | undefined;

interface FirstPartyBrowserWindow extends AnalyticsGlobalScope {
  fetch?: FirstPartyFetch;
  navigator?: { sendBeacon?: (url: string, data?: unknown) => boolean };
  location?: { pathname?: string };
}

function getFirstPartyWindow(): FirstPartyBrowserWindow | null {
  try {
    const root = globalThis as unknown as { window?: unknown };
    if (!root.window || typeof root.window !== "object") return null;
    return root.window as FirstPartyBrowserWindow;
  } catch {
    return null;
  }
}

function resolveFirstPartyPath(win: FirstPartyBrowserWindow, override?: string): string {
  const raw =
    typeof override === "string" && override.trim()
      ? override.trim()
      : win.location && typeof win.location.pathname === "string" && win.location.pathname
        ? win.location.pathname
        : "/";
  /* eslint-disable-next-line no-control-regex */
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, FIRST_PARTY_MAX_PATH);
  return cleaned || "/";
}

function toFirstPartyProperties(
  properties?: AnalyticsEventProperties,
): Record<string, string | number | boolean> {
  const output: Record<string, string | number | boolean> = {};
  if (!properties || typeof properties !== "object" || Array.isArray(properties)) return output;

  let kept = 0;
  for (const [rawKey, rawValue] of Object.entries(properties)) {
    if (kept >= FIRST_PARTY_MAX_PROPS) break;
    const key = normalizeEventName(rawKey);
    if (!FIRST_PARTY_PROP_KEY_PATTERN.test(key)) continue;

    if (typeof rawValue === "string") {
      const trimmed = rawValue.trim();
      if (!trimmed) continue;
      output[key] = trimmed.slice(0, FIRST_PARTY_MAX_PROP_STRING);
    } else if (typeof rawValue === "number") {
      if (!Number.isFinite(rawValue)) continue;
      output[key] = rawValue;
    } else if (typeof rawValue === "boolean") {
      output[key] = rawValue;
    } else {
      continue;
    }
    kept += 1;
  }
  return output;
}

export interface SiteEventOptions {
  /** Page path override; defaults to window.location.pathname. */
  path?: string;
  /** Visit id when the site measures by session; empty otherwise. */
  sid?: string;
}

function postFirstPartyEvent(
  name: string,
  properties?: AnalyticsEventProperties,
  options?: SiteEventOptions,
): void {
  if (!FIRST_PARTY_EVENT_NAME_PATTERN.test(name)) return;
  const win = getFirstPartyWindow();
  if (!win) return;

  let payload = "";
  try {
    const body = {
      name,
      path: resolveFirstPartyPath(win, options?.path),
      props: toFirstPartyProperties(properties),
      sid: typeof options?.sid === "string" ? options.sid.trim().slice(0, FIRST_PARTY_MAX_SID) : "",
    };
    payload = JSON.stringify(body);
  } catch {
    return;
  }
  if (!payload) return;

  try {
    if (typeof win.fetch === "function") {
      const result = win.fetch(SITE_EVENTS_ENDPOINT, {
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
      const BlobCtor = (globalThis as unknown as {
        Blob?: new (parts: unknown[], options?: { type?: string }) => unknown;
      }).Blob;
      const data =
        typeof BlobCtor === "function"
          ? new BlobCtor([payload], { type: "application/json" })
          : payload;
      nav.sendBeacon(SITE_EVENTS_ENDPOINT, data);
    }
  } catch {
    // Measurement must never break the page.
  }
}

/**
 * Reports one event to every configured vendor and to this site's first-party
 * endpoint. Each vendor call is guarded so missing globals (preview builds,
 * blocked scripts, disabled tags) are no-ops.
 */
export function trackEvent(
  eventName: string,
  properties?: AnalyticsEventProperties,
  options?: SiteEventOptions,
): void {
  const name = normalizeEventName(eventName);
  if (!name) return;
  trackPlausibleEvent(name, properties);
  trackGA4Event(name, properties);
  trackClarityEvent(name, properties);
  postFirstPartyEvent(name, properties, options);
}

export interface TaskEventInput {
  /** Tool/calculator identifier, e.g. "flange_weight". */
  tool?: string;
  /** Compatibility alias for the calculator identifier. */
  calculator?: string;
  tool_id?: string;
  path?: string;
  page_path?: string;
  props?: AnalyticsEventProperties;
  sid?: string;
  status?: string;
  success?: boolean;
  reason?: string;
  value?: number | null;
  unit?: string;
  retry?: boolean;
  [key: string]: unknown;
}

export type TaskEventSource = string | TaskEventInput;

interface NormalizedTaskInput {
  tool: string;
  path?: string;
  sid?: string;
  raw: TaskEventInput;
  baseProps: AnalyticsEventProperties;
}

function normalizeTaskTool(value: unknown): string {
  if (typeof value !== "string") return "calculator";
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized ? normalized.slice(0, 80) : "calculator";
}

function normalizeTaskSource(input: TaskEventSource): NormalizedTaskInput {
  const raw: TaskEventInput = typeof input === "string" ? { tool: input } : (input ?? {});
  const tool = normalizeTaskTool(raw.tool ?? raw.calculator ?? raw.tool_id);
  const path =
    typeof raw.path === "string" && raw.path.trim()
      ? raw.path.trim()
      : typeof raw.page_path === "string" && raw.page_path.trim()
        ? raw.page_path.trim()
        : undefined;
  const baseProps: AnalyticsEventProperties =
    raw.props && typeof raw.props === "object" && !Array.isArray(raw.props)
      ? { ...raw.props }
      : {};
  return {
    tool,
    path,
    sid: typeof raw.sid === "string" ? raw.sid : undefined,
    raw,
    baseProps,
  };
}

function buildTaskProps(normalized: NormalizedTaskInput): AnalyticsEventProperties {
  const { tool, raw, baseProps } = normalized;
  const calculator =
    typeof baseProps.calculator === "string" && baseProps.calculator.trim()
      ? baseProps.calculator.trim()
      : tool;
  const props: AnalyticsEventProperties = { ...baseProps, tool, calculator };
  if (raw.retry === true) props.retry = true;
  return props;
}

/** Emits task_start when a visitor begins a calculator task. */
export function trackTaskStart(input: TaskEventSource): void {
  const normalized = normalizeTaskSource(input);
  const props = buildTaskProps(normalized);
  trackEvent("task_start", props, { path: normalized.path, sid: normalized.sid });
}

/** Emits task_complete with status/success fields when a calculator finishes. */
export function trackTaskComplete(input: TaskEventSource): void {
  const normalized = normalizeTaskSource(input);
  const raw = normalized.raw;
  const props = buildTaskProps(normalized);
  const failed = raw.status === "error" || raw.success === false;
  const status = failed ? "error" : "success";
  props.status = status;
  props.success = status === "success";

  if (failed) {
    const reason =
      typeof raw.reason === "string" && raw.reason.trim() ? raw.reason.trim() : "unknown_error";
    props.reason = reason;
    if (props.error_reason === undefined) props.error_reason = reason;
  } else {
    if (typeof raw.value === "number" && Number.isFinite(raw.value)) props.value = raw.value;
    if (typeof raw.unit === "string" && raw.unit.trim()) props.unit = raw.unit.trim();
  }

  trackEvent("task_complete", props, { path: normalized.path, sid: normalized.sid });
}

/** Emits task_error for a failed calculator task with a short reason code. */
export function trackTaskError(input: TaskEventSource): void {
  const normalized = normalizeTaskSource(input);
  const props = buildTaskProps(normalized);
  const reason =
    typeof normalized.raw.reason === "string" && normalized.raw.reason.trim()
      ? normalized.raw.reason.trim()
      : "unknown_error";
  props.status = "error";
  props.success = false;
  props.reason = reason;
  if (props.error_reason === undefined) props.error_reason = reason;
  trackEvent("task_error", props, { path: normalized.path, sid: normalized.sid });
}

export const trackToolStart = trackTaskStart;
export const trackToolComplete = trackTaskComplete;
export const trackToolError = trackTaskError;
export const emitTaskStart = trackTaskStart;
export const emitTaskComplete = trackTaskComplete;

export const trackPlausible = trackPlausibleEvent;
export const trackGA4 = trackGA4Event;
export const trackClarity = trackClarityEvent;
export const trackClaritySet = setClarityTag;
export const trackAnalyticsEvent = trackEvent;
export const reportAnalyticsEvent = trackEvent;
export const reportEvent = trackEvent;
export const sendAnalyticsEvent = trackEvent;
export const sendEvent = trackEvent;
