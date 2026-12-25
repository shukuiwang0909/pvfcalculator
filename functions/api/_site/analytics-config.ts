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
 * read by GET /api/_site/settings. When that row is present its stored tags
 * are returned unchanged. For deployments where site_settings has not been
 * populated yet, the singleton row in site_analytics_config is used as a
 * compatibility source while still filling vendors it does not store.
 *
 * When D1 is unavailable or neither configuration source can be read, the
 * route still returns 200 with PUBLIC_FALLBACK_TAGS: the production tag ids
 * below are public, browser-visible measurement ids, not secrets, so a
 * storage failure must never silently disable analytics on the live site.
 * This route only reads configuration; it never writes or seeds site_settings.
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
 * Public fallback analytics tags for production. These are public browser tag
 * ids, not secrets, and are only returned when stored settings are unavailable
 * or unconfigured.
 */
const PUBLIC_FALLBACK_TAGS: AnalyticsTags = {
  ga4: "G-PKFFM8ZL3T",
  gtm: "GTM-5Z6JJJP3",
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

/** Returns the public production fallback when no stored configuration is readable. */
function fallbackResponse(): Response {
  return configResponse(PUBLIC_FALLBACK_TAGS, enabledFromTags(PUBLIC_FALLBACK_TAGS));
}

function responseFromConfigRow(row: ConfigRow): Response {
  const src = nonEmptyString(row.plausible_src);
  const domain = nonEmptyString(row.plausible_data_domain);
  const cloudflare = nonEmptyString(row.cloudflare_token);
  const analyticsTags: AnalyticsTags = { ...PUBLIC_FALLBACK_TAGS };

  // The compatibility row is authoritative for the two vendors it stores:
  // keep their stored values when enabled, and omit them when disabled rather
  // than re-enabling them from the static fallback.
  if (isEnabled(row.plausible_enabled) && src && domain) {
    analyticsTags.plausible = { src, domain };
  } else {
    delete analyticsTags.plausible;
  }
  if (isEnabled(row.cloudflare_enabled) && cloudflare) {
    analyticsTags.cloudflare = cloudflare;
  } else {
    delete analyticsTags.cloudflare;
  }

  return configResponse(analyticsTags, enabledFromTags(analyticsTags));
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
  if (!hasAnyTag(stored)) return fallbackResponse();
  return configResponse(stored, enabledFromTags(stored));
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
