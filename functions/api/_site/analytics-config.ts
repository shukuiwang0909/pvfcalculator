/**
 * /api/_site/analytics-config — Cloudflare Pages Function.
 *
 * GET returns the public analytics configuration used by the production page:
 *
 *   {
 *     "ok": true,
 *     "enabled": true,
 *     "plausible": {
 *       "src": "https://plausible.shipsolo.io/js/script.js",
 *       "domain": "pvfcalculator.com"
 *     },
 *     "cloudflare": { "token": "1290f712e1cf45e3bce683370c5c30ea" }
 *   }
 *
 * The values are read from D1 table `site_analytics_config`
 * (migrations/0002_site_analytics_config.sql). If D1, the table, or the row is
 * missing, the site's stored settings below are returned; GET never fails a
 * page because analytics storage is unavailable.
 *
 * PUT/POST/PATCH save the same configuration. Writes require an admin token in
 * the Pages environment (`ANALYTICS_CONFIG_TOKEN` or `SITE_ADMIN_TOKEN`), sent
 * as `Authorization: Bearer <token>` or `x-shipsite-admin-token`.
 *
 * Binding: the project's D1 binding (`DB`, database `pvfcalculator-events`),
 * resolved at request time the same way as functions/api/_site/events.ts.
 */

interface AnalyticsConfig {
  plausibleSrc: string;
  dataDomain: string;
  cloudflareToken: string;
  enabled: boolean;
}

const DEFAULT_CONFIG: AnalyticsConfig = {
  plausibleSrc: "https://plausible.shipsolo.io/js/script.js",
  dataDomain: "pvfcalculator.com",
  cloudflareToken: "1290f712e1cf45e3bce683370c5c30ea",
  enabled: true,
};

const ROW_ID = "default";
const MAX_BODY_CHARS = 8 * 1024;
const MAX_SRC = 500;
const MAX_DOMAIN = 253;
const MAX_TOKEN = 128;
const DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/i;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
const SRC_PATTERN = /^https:\/\/[^\s]{1,500}$/;

/** Minimal structural types so this file type-checks without workers-types. */
interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface D1Like {
  prepare(query: string): D1StatementLike;
}

interface PagesContextLike {
  request: Request;
  env?: Record<string, unknown>;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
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
 * Finds the project's D1 binding: `DB` first, then any database-like binding
 * name, then any other D1-shaped binding.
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string") return value;
  }
  return undefined;
}

function parseEnabled(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "yes" || normalized === "on") {
      return true;
    }
    if (normalized === "false" || normalized === "0" || normalized === "no" || normalized === "off") {
      return false;
    }
  }
  return fallback;
}

function publicConfig(config: AnalyticsConfig): Record<string, unknown> {
  return {
    ok: true,
    enabled: config.enabled,
    plausible: {
      src: config.plausibleSrc,
      domain: config.dataDomain,
    },
    cloudflare: {
      token: config.cloudflareToken,
    },
    // Flat aliases keep the D1/settings shape available to the page as well.
    data_domain: config.dataDomain,
    plausible_src: config.plausibleSrc,
    cloudflare_token: config.cloudflareToken,
    analyticsTags: {
      cloudflare: config.cloudflareToken,
      plausible: {
        src: config.plausibleSrc,
        domain: config.dataDomain,
      },
    },
  };
}

async function readConfig(db: D1Like | null): Promise<AnalyticsConfig> {
  if (!db) return DEFAULT_CONFIG;
  try {
    const row = await db
      .prepare(
        "SELECT plausible_src, data_domain, cloudflare_token, enabled FROM site_analytics_config WHERE id = ? LIMIT 1",
      )
      .bind(ROW_ID)
      .first<Record<string, unknown>>();
    if (!row) return DEFAULT_CONFIG;
    return {
      plausibleSrc:
        firstString(row.plausible_src)?.trim().slice(0, MAX_SRC) || DEFAULT_CONFIG.plausibleSrc,
      dataDomain:
        firstString(row.data_domain)?.trim().slice(0, MAX_DOMAIN) || DEFAULT_CONFIG.dataDomain,
      cloudflareToken:
        firstString(row.cloudflare_token)?.trim().slice(0, MAX_TOKEN) ??
        DEFAULT_CONFIG.cloudflareToken,
      enabled: parseEnabled(row.enabled, true),
    };
  } catch {
    // Missing table/row or a temporary D1 error must not break the page.
    return DEFAULT_CONFIG;
  }
}

function mergeConfig(current: AnalyticsConfig, body: Record<string, unknown>): AnalyticsConfig {
  const plausible = asRecord(body.plausible);
  const cloudflare = asRecord(body.cloudflare);
  const analyticsTags = asRecord(body.analyticsTags);
  const tagsPlausible = analyticsTags ? asRecord(analyticsTags.plausible) : null;
  const tagsCloudflare = analyticsTags ? analyticsTags.cloudflare : undefined;

  const src = firstString(
    body.plausible_src,
    body.plausibleSrc,
    body["plausible-src"],
    plausible?.src,
    tagsPlausible?.src,
  );
  const domain = firstString(
    body.data_domain,
    body.dataDomain,
    body["data-domain"],
    plausible?.domain,
    tagsPlausible?.domain,
  );
  const token = firstString(
    body.cloudflare_token,
    body.cloudflareToken,
    body["cloudflare-token"],
    cloudflare?.token,
    body.cloudflare,
    tagsCloudflare,
  );
  const enabled = body.enabled !== undefined ? body.enabled : body.enable;

  return {
    plausibleSrc: src !== undefined ? src.trim() : current.plausibleSrc,
    dataDomain: domain !== undefined ? domain.trim() : current.dataDomain,
    cloudflareToken: token !== undefined ? token.trim() : current.cloudflareToken,
    enabled: enabled !== undefined ? parseEnabled(enabled, current.enabled) : current.enabled,
  };
}

function validateConfig(config: AnalyticsConfig): string | null {
  if (
    !config.plausibleSrc ||
    config.plausibleSrc.length > MAX_SRC ||
    !SRC_PATTERN.test(config.plausibleSrc)
  ) {
    return "invalid_plausible_src";
  }
  if (
    !config.dataDomain ||
    config.dataDomain.length > MAX_DOMAIN ||
    !DOMAIN_PATTERN.test(config.dataDomain)
  ) {
    return "invalid_data_domain";
  }
  if (
    config.cloudflareToken &&
    (config.cloudflareToken.length > MAX_TOKEN || !TOKEN_PATTERN.test(config.cloudflareToken))
  ) {
    return "invalid_cloudflare_token";
  }
  return null;
}

function adminToken(env: Record<string, unknown> | undefined): string {
  if (!env) return "";
  const value = env.ANALYTICS_CONFIG_TOKEN ?? env.SITE_ADMIN_TOKEN;
  return typeof value === "string" ? value.trim() : "";
}

function isAdmin(request: Request, env: Record<string, unknown> | undefined): boolean {
  const expected = adminToken(env);
  if (!expected) return false;
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^bearer\s+/i.test(authorization)
    ? authorization.replace(/^bearer\s+/i, "").trim()
    : "";
  const header =
    request.headers.get("x-shipsite-admin-token") ??
    request.headers.get("x-analytics-admin-token") ??
    "";
  return bearer === expected || header.trim() === expected;
}

async function handleGet(context: PagesContextLike): Promise<Response> {
  const db = pickD1(context.env);
  const config = await readConfig(db);
  return jsonResponse(publicConfig(config), 200);
}

async function handleWrite(context: PagesContextLike): Promise<Response> {
  if (!isAdmin(context.request, context.env)) {
    const configured = Boolean(adminToken(context.env));
    return jsonResponse(
      { error: configured ? "unauthorized" : "admin_token_not_configured" },
      configured ? 401 : 403,
    );
  }

  let raw = "";
  try {
    raw = await context.request.text();
  } catch {
    return jsonResponse({ error: "invalid_body" }, 400);
  }
  if (!raw || raw.length > MAX_BODY_CHARS) {
    return jsonResponse({ error: "invalid_body" }, 400);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }
  const body = asRecord(parsed);
  if (!body) return jsonResponse({ error: "invalid_json" }, 400);

  const db = pickD1(context.env);
  if (!db) return jsonResponse({ error: "storage_unavailable" }, 500);

  const current = await readConfig(db);
  const next = mergeConfig(current, body);
  const invalid = validateConfig(next);
  if (invalid) return jsonResponse({ error: invalid }, 400);

  try {
    await db
      .prepare(
        `INSERT INTO site_analytics_config
           (id, plausible_src, data_domain, cloudflare_token, enabled, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           plausible_src = excluded.plausible_src,
           data_domain = excluded.data_domain,
           cloudflare_token = excluded.cloudflare_token,
           enabled = excluded.enabled,
           updated_at = excluded.updated_at`,
      )
      .bind(
        ROW_ID,
        next.plausibleSrc,
        next.dataDomain,
        next.cloudflareToken,
        next.enabled ? 1 : 0,
        new Date().toISOString(),
      )
      .run();
  } catch {
    return jsonResponse({ error: "storage_error" }, 500);
  }

  return jsonResponse(publicConfig(next), 200);
}

/** GET reads the public configuration; PUT/POST/PATCH save it with an admin token. */
export async function onRequest(context: PagesContextLike): Promise<Response> {
  try {
    const method = context?.request?.method?.toUpperCase() ?? "GET";
    if (method === "GET") return await handleGet(context);
    if (method === "POST" || method === "PUT" || method === "PATCH") {
      return await handleWrite(context);
    }
    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          Allow: "GET, POST, PUT, PATCH, OPTIONS",
          "cache-control": "no-store",
        },
      });
    }
    return new Response(null, {
      status: 405,
      headers: {
        Allow: "GET, POST, PUT, PATCH, OPTIONS",
        "cache-control": "no-store",
      },
    });
  } catch {
    return jsonResponse({ error: "unexpected_error" }, 500);
  }
}
