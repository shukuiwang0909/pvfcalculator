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
 * The primary source is the analyticsTags row in site_settings
 * (migrations/0005_site_analytics_tags_prod.sql), the same row read by
 * GET /api/_site/settings. For deployments where that migration has not been
 * applied yet, the singleton row in site_analytics_config
 * (migrations/0004_site_analytics_config.sql) is used as a compatibility
 * fallback. Missing or incomplete vendors are omitted from analyticsTags.
 *
 *   405  any other method, with an `Allow: GET` header
 *   500  D1 unavailable or neither configuration source can be read
 *
 * Binding: the Pages project's D1 binding (`DB`, database
 * `pvfcalculator-events`), resolved using the same rules as the settings and
 * events Functions. No secret values are returned.
 */

const SETTINGS_KEY = "analyticsTags";
const CACHE_CONTROL = "public, max-age=60";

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

function emptyResponse(): Response {
  return configResponse({}, enabledFromTags({}));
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

  return configResponse(analyticsTags, {
    cloudflare: cloudflareEnabled,
    plausible,
    gtm: false,
    ga4: false,
    clarity: false,
  });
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
  const analyticsTags = parseSettingsTags(value);
  return configResponse(analyticsTags, enabledFromTags(analyticsTags));
}

async function handleGet(context: PagesContextLike): Promise<Response> {
  const db = pickD1(context.env);
  if (!db) return jsonResponse({ error: "storage_unavailable" }, 500);

  let settingsReadOk = false;
  try {
    const row = await db
      .prepare("SELECT value FROM site_settings WHERE key = ?")
      .bind(SETTINGS_KEY)
      .first<{ value?: unknown }>();
    settingsReadOk = true;
    if (hasAnyTag(parseSettingsTags(row?.value))) {
      return responseFromSettings(row?.value);
    }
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
    return emptyResponse();
  } catch {
    if (settingsReadOk) return emptyResponse();
    return jsonResponse({ error: "storage_error" }, 500);
  }
}

export async function onRequestGet(context: PagesContextLike): Promise<Response> {
  try {
    return await handleGet(context);
  } catch {
    return jsonResponse({ error: "unexpected_error" }, 500);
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
