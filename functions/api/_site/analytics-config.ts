/**
 * GET /api/_site/analytics-config — Cloudflare Pages Function.
 *
 * Returns only public, browser-safe analytics configuration:
 *
 *   200  {
 *          "analyticsTags": {
 *            "cloudflare": "...",
 *            "plausible": { "src": "...", "domain": "..." },
 *            "gtm": "...", "ga4": "...", "clarity": "..."
 *          },
 *          "enabled": {
 *            "cloudflare": true, "plausible": true,
 *            "gtm": false, "ga4": true, "clarity": true
 *          }
 *        }
 *
 * The primary source is the analyticsTags row in site_settings, the same row
 * read by GET /api/_site/settings. For deployments where that table has not
 * been created yet, the singleton row in site_analytics_config is used as a
 * read-only compatibility lookup.
 *
 * This route only SELECTs: it never INSERTs, UPDATEs, UPSERTs or seeds
 * site_settings, so stored rows are returned without being overwritten. When
 * D1 is unavailable, unconfigured, or throws, the route still returns 200 with
 * PUBLIC_FALLBACK_TAGS: the static public, browser-visible production tag ids
 * defined in this file (never loaded from migrations), because a storage
 * failure must never silently disable analytics on the live site. Stored
 * values win when present; missing vendors use the static fallback so the live
 * page keeps loading their public ids.
 *
 *   405  any other method, with an `Allow: GET` header
 *
 * Binding: the Pages project's D1 binding (`DB`, database
 * `pvfcalculator-events`), resolved using the same rules as the settings and
 * events Functions. No secret values are returned.
 */

const SETTINGS_KEY = "analyticsTags";
const CACHE_CONTROL = "public, max-age=60";

/**
 * Static public fallback analytics tags for pvfcalculator.com. These are
 * public browser tag ids, not secrets, and are served read-only when
 * site_settings/D1 is missing or throws. They are never written to D1.
 */
const PUBLIC_FALLBACK_TAGS: AnalyticsTags = {
  ga4: "G-PKFFM8ZL3T",
  clarity: "ztem36rs3x",
  cloudflare: "1290f712e1cf45e3bce683370c5c30ea",
  plausible: {
    src: "https://plausible.shipsolo.io/js/script.js",
    domain: "pvfcalculator.com",
  },
};

interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

interface D1Like {
  prepare(query: string): D1StatementLike;
}

interface PagesContextLike {
  request: Request;
  env?: Record<string, unknown>;
}

interface AnalyticsTags {
  cloudflare?: string;
  plausible?: { src: string; domain: string };
  gtm?: string;
  ga4?: string;
  clarity?: string;
}

interface EnabledTags {
  cloudflare: boolean;
  plausible: boolean;
  gtm: boolean;
  ga4: boolean;
  clarity: boolean;
}

interface ConfigRow {
  plausible_src?: unknown;
  plausible_data_domain?: unknown;
  plausible_enabled?: unknown;
  cloudflare_token?: unknown;
  cloudflare_enabled?: unknown;
}

function jsonResponse(body: unknown, status: number, cacheControl = "no-store"): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cacheControl,
    },
  });
}

function isD1(value: unknown): value is D1Like {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as { prepare?: unknown }).prepare === "function"
  );
}

function pickD1(env: Record<string, unknown> | undefined): D1Like | null {
  if (!env) return null;
  if (isD1(env.DB)) return env.DB;
  const keys = Object.keys(env);
  const named = keys.find(
    (key) => /(^|_)(db|d1|database|events)(_|$)/i.test(key) && isD1(env[key]),
  );
  if (named) return env[named] as D1Like;
  const anyD1 = keys.find((key) => isD1(env[key]));
  return anyD1 ? (env[anyD1] as D1Like) : null;
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function isEnabled(value: unknown): boolean {
  return value === 1 || value === "1" || value === true;
}

function enabledFromTags(tags: AnalyticsTags): EnabledTags {
  return {
    cloudflare: Boolean(tags.cloudflare),
    plausible: Boolean(tags.plausible),
    gtm: Boolean(tags.gtm),
    ga4: Boolean(tags.ga4),
    clarity: Boolean(tags.clarity),
  };
}

function hasAnyTag(tags: AnalyticsTags): boolean {
  return Boolean(tags.cloudflare || tags.plausible || tags.gtm || tags.ga4 || tags.clarity);
}

function configResponse(analyticsTags: AnalyticsTags, enabled: EnabledTags): Response {
  return jsonResponse({ analyticsTags, enabled }, 200, CACHE_CONTROL);
}

/** Merges stored tags over the public fallback so missing vendors stay enabled. */
function fallbackResponse(stored: AnalyticsTags = {}): Response {
  const merged: AnalyticsTags = { ...PUBLIC_FALLBACK_TAGS, ...stored };
  if (!hasAnyTag(merged)) return configResponse({}, enabledFromTags({}));
  return configResponse(merged, enabledFromTags(merged));
}

function responseFromConfigRow(row: ConfigRow): Response {
  const src = nonEmptyString(row.plausible_src);
  const domain = nonEmptyString(row.plausible_data_domain);
  const cloudflare = nonEmptyString(row.cloudflare_token);
  const plausible = Boolean(src && domain && isEnabled(row.plausible_enabled));
  const cloudflareEnabled = Boolean(cloudflare && isEnabled(row.cloudflare_enabled));
  const analyticsTags: AnalyticsTags = {};

  if (plausible && src && domain) analyticsTags.plausible = { src, domain };
  if (cloudflareEnabled && cloudflare) analyticsTags.cloudflare = cloudflare;

  return fallbackResponse(analyticsTags);
}

/** Keeps only the public analytics tag fields the page understands. */
function normalizeSettingsTags(value: unknown): AnalyticsTags {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const tags: AnalyticsTags = {};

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

function parseSettingsTags(value: unknown): AnalyticsTags {
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    return normalizeSettingsTags(JSON.parse(value));
  } catch {
    return {};
  }
}

function responseFromSettings(value: unknown): Response {
  const stored = parseSettingsTags(value);
  return fallbackResponse(stored);
}

async function handleGet(context: PagesContextLike): Promise<Response> {
  const db = pickD1(context.env);
  if (!db) return fallbackResponse();

  try {
    const row = await db
      .prepare("SELECT value FROM site_settings WHERE key = ?")
      .bind(SETTINGS_KEY)
      .first<{ value?: unknown }>();
    const stored = parseSettingsTags(row?.value);
    if (hasAnyTag(stored)) return responseFromSettings(row?.value);
  } catch {
    // The compatibility config table below covers a database where the
    // site_settings table has not been migrated yet.
  }

  try {
    const row = await db
      .prepare(
        "SELECT plausible_src, plausible_data_domain, plausible_enabled, cloudflare_token, cloudflare_enabled FROM site_analytics_config WHERE id = 'site'",
      )
      .first<ConfigRow>();
    if (row) return responseFromConfigRow(row);
  } catch {
    // Both D1 sources failed; the public fallback below keeps analytics alive.
  }

  // No readable row (or an empty one): fall back to the public tag defaults so
  // Plausible/Clarity/GA4/Cloudflare keep loading on the live site.
  return fallbackResponse();
}

export async function onRequestGet(context: PagesContextLike): Promise<Response> {
  try {
    return await handleGet(context);
  } catch {
    return fallbackResponse();
  }
}

export async function onRequest(context: PagesContextLike): Promise<Response> {
  const method = context?.request?.method?.toUpperCase() ?? "GET";
  if (method === "GET") return onRequestGet(context);
  return new Response(null, {
    status: 405,
    headers: { Allow: "GET", "cache-control": "no-store" },
  });
}
