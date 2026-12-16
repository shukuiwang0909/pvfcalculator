/**
 * GET /api/_site/settings — Cloudflare Pages Function.
 *
 * Returns the site's stored analytics tags so the page loads only the
 * configured measurement vendors:
 *
 *   200  { "analyticsTags": { "cloudflare": "...",
 *                             "plausible": { "src": "...", "domain": "..." },
 *                             "gtm": "...", "ga4": "...", "clarity": "..." } }
 *        analyticsTags is {} when the settings row is absent or unreadable.
 *   405  any other method, with an `Allow: GET` header
 *   500  D1 unavailable/failed                { "error": "storage_unavailable" | "storage_error" }
 *
 * Read-only and unauthenticated: these are public client-side tag ids, not
 * secrets. The row lives in D1 table `site_settings` under key
 * "analyticsTags": migrations/0002_site_settings.sql created the table and
 * migrations/0005_site_analytics_tags_prod.sql stores the production tags
 * (ga4, clarity, cloudflare and plausible).
 *
 * Binding: the Pages project's D1 binding (binding `DB`, database
 * `pvfcalculator-events`). Like functions/api/_site/events.ts, this Function
 * resolves the project's binding at request time, so no binding or secret is
 * added to wrangler.jsonc.
 */

const SETTINGS_KEY = "analyticsTags";
/** Short public cache: tags change rarely, but a release should show up fast. */
const CACHE_CONTROL = "public, max-age=60";

/** Minimal structural types so this file type-checks without workers-types. */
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

/**
 * Finds the project's D1 binding: `DB` first (the name the site's Pages project
 * uses), then any database-like binding name, then any other D1-shaped binding.
 * Mirrors functions/api/_site/events.ts so both routes read the same database.
 */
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

/** Keeps only the public analytics tag fields the page understands. */
function normalizeAnalyticsTags(value: unknown): AnalyticsTags {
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

function parseAnalyticsTags(value: unknown): AnalyticsTags {
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    return normalizeAnalyticsTags(JSON.parse(value));
  } catch {
    return {};
  }
}

async function handleGet(context: PagesContextLike): Promise<Response> {
  const db = pickD1(context.env);
  if (!db) {
    // Never fall back to "no tags": a missing binding is a real failure.
    return jsonResponse({ error: "storage_unavailable" }, 500);
  }

  let row: { value?: string } | null = null;
  try {
    row = await db
      .prepare("SELECT value FROM site_settings WHERE key = ?")
      .bind(SETTINGS_KEY)
      .first<{ value?: string }>();
  } catch {
    return jsonResponse({ error: "storage_error" }, 500);
  }

  // No stored row simply means no analytics tags are configured yet.
  const analyticsTags = parseAnalyticsTags(row?.value);
  return jsonResponse({ analyticsTags }, 200, CACHE_CONTROL);
}

export async function onRequestGet(context: PagesContextLike): Promise<Response> {
  try {
    return await handleGet(context);
  } catch {
    return jsonResponse({ error: "unexpected_error" }, 500);
  }
}

/** Every other method is refused with 405 + `Allow: GET`. */
export async function onRequest(context: PagesContextLike): Promise<Response> {
  const method = context?.request?.method?.toUpperCase() ?? "GET";
  if (method === "GET") return onRequestGet(context);
  return new Response(null, {
    status: 405,
    headers: { Allow: "GET", "cache-control": "no-store" },
  });
}
