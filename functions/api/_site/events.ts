/**
 * POST /api/_site/events — Cloudflare Pages Function.
 *
 * The page-side measurement helper posts exactly one JSON body per real event:
 *
 *   { "name": "page_view" | "task_start" | "task_complete" | "tool_job" | ...,
 *     "path": "/calculator",
 *     "props": { "calculator": "flange_weight", ... },
 *     "sid": "" }
 *
 * Names follow the measurement contract's short lowercase pattern. The site's
 * legacy calc_start/calc_result names stay accepted too.
 *
 * One row is written to D1 table `shipsite_events` (migrations/0001_shipsite_events.sql):
 *
 *   id           "evt_" + 16 lowercase hex chars from crypto.getRandomValues
 *   name         the validated event name
 *   path         the page path, bounded
 *   props        JSON text of a few short scalars (never free text or PII)
 *   occurred_at  ISO-8601 UTC timestamp taken here, not by the browser
 *   sid          the visit id when the page sent one (session mode), else ""
 *
 * Responses:
 *   200  one row stored                       { "ok": true, "id": "evt_…" }
 *   400  invalid JSON, missing/unknown name, or an oversized body
 *   405  any other method, with an `Allow: POST` header
 *   500  D1 unavailable/failed                { "error": "storage_error" }
 *
 * Binding: the Pages project's D1 binding (binding `DB`, database
 * `pvfcalculator-events`, schema in migrations/0001_shipsite_events.sql). It is
 * configured on the Pages project rather than pinned in wrangler.jsonc, because
 * a placeholder database_id there makes every deployment fail before it ships.
 * This Function looks the binding up at request time and never removes or
 * weakens a D1 binding to make a deploy pass; if no binding is present it fails
 * loudly with 500 instead of dropping the event.
 *
 * Payments are refused here: purchase, refund, checkout_started and
 * checkout_completed are only ever written by the Worker/webhook itself with
 * "evs_" ids, so — being outside the allowed name list — they get a 400 and
 * nothing is stored. A payment the page reports is no payment.
 */

/**
 * Event names the page may report. The measurement contract defines the
 * pattern `^[a-z][a-z0-9_]{1,39}/**
 * POST /api/_site/events — Cloudflare Pages Function.
 *
 * The page-side measurement helper posts exactly one JSON body per real event:
 *
 *   { "name": "page_view" | "task_start" | "task_complete" | "tool_job" | ...,
 *     "path": "/calculator",
 *     "props": { "calculator": "flange_weight", ... },
 *     "sid": "" }
 *
 * Names follow the measurement contract's short lowercase pattern. The site's
 * legacy calc_start/calc_result names stay accepted too.
 *
 * One row is written to D1 table `shipsite_events` (migrations/0001_shipsite_events.sql):
 *
 *   id           "evt_" + 16 lowercase hex chars from crypto.getRandomValues
 *   name         the validated event name
 *   path         the page path, bounded
 *   props        JSON text of a few short scalars (never free text or PII)
 *   occurred_at  ISO-8601 UTC timestamp taken here, not by the browser
 *   sid          the visit id when the page sent one (session mode), else ""
 *
 * Responses:
 *   200  one row stored                       { "ok": true, "id": "evt_…" }
 *   400  invalid JSON, missing/unknown name, or an oversized body
 *   405  any other method, with an `Allow: POST` header
 *   500  D1 unavailable/failed                { "error": "storage_error" }
 *
 * Binding: the Pages project's D1 binding (binding `DB`, database
 * `pvfcalculator-events`, schema in migrations/0001_shipsite_events.sql). It is
 * configured on the Pages project rather than pinned in wrangler.jsonc, because
 * a placeholder database_id there makes every deployment fail before it ships.
 * This Function looks the binding up at request time and never removes or
 * weakens a D1 binding to make a deploy pass; if no binding is present it fails
 * loudly with 500 instead of dropping the event.
 *
 * Payments are refused here: purchase, refund, checkout_started and
 * checkout_completed are only ever written by the Worker/webhook itself with
 * "evs_" ids, so — being outside the allowed name list — they get a 400 and
 * nothing is stored. A payment the page reports is no payment.
 */

; accepting the pattern keeps the kit's
 * events (page_view, task_start, task_complete, task_error, export,
 * cta_click, paywall_shown, tool_job, first_paid_use) and the site's legacy
 * calc_start/calc_result names working without an allowlist drift.
 */
const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

/** Payment/bookkeeping events that only the Worker/webhook may write. */
const WORKER_ONLY_NAMES: readonly string[] = [
  "purchase",
  "refund",
  "checkout_started",
  "checkout_completed",
];

/** Hard caps so one body can never bloat a row (or the table). */
const MAX_BODY_CHARS = 8 * 1024;
const MAX_PATH = 512;
const MAX_SID = 64;
const MAX_PROPS_JSON = 2048;
const MAX_PROP_KEYS = 20;
const MAX_PROP_STRING = 120;

const PROP_KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

/** Minimal structural types so this file type-checks without workers-types. */
interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  run(): Promise<unknown>;
}

interface D1Like {
  prepare(query: string): D1StatementLike;
}

interface PagesContextLike {
  request: Request;
  env?: Record<string, unknown>;
}

function jsonResponse(body: unknown, status: number, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...(extra ?? {}),
    },
  });
}

/** "evt_" + 16 lowercase hex characters. */
function newEventId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return `evt_${hex}`;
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
 * A D1 binding is the only kind that exposes `prepare()`, so a KV namespace or
 * an R2 bucket is never picked by mistake.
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

function sanitizePath(value: unknown): string {
  if (typeof value !== "string") return "/";
  /* eslint-disable-next-line no-control-regex */
  const cleaned = value.trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, MAX_PATH);
  return cleaned || "/";
}

function sanitizeSid(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, MAX_SID);
}

/**
 * Keeps only a few short scalar props under plain lowercase keys. Anything
 * else (free text blobs, nested objects, arrays, long strings) is dropped
 * before it reaches D1, and an oversized result becomes NULL.
 */
function sanitizeProps(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, string | number | boolean> = {};
  let kept = 0;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (kept >= MAX_PROP_KEYS) break;
    if (!PROP_KEY_PATTERN.test(key)) continue;
    if (typeof raw === "string") {
      out[key] = raw.slice(0, MAX_PROP_STRING);
    } else if (typeof raw === "number") {
      if (!Number.isFinite(raw)) continue;
      out[key] = raw;
    } else if (typeof raw === "boolean") {
      out[key] = raw;
    } else {
      continue;
    }
    kept += 1;
  }
  if (kept === 0) return null;
  const text = JSON.stringify(out);
  return text.length > MAX_PROPS_JSON ? null : text;
}

async function handlePost(context: PagesContextLike): Promise<Response> {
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
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const body = parsed as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return jsonResponse({ error: "missing_name" }, 400);
  if (WORKER_ONLY_NAMES.indexOf(name) !== -1) {
    return jsonResponse({ error: "worker_only_event" }, 400);
  }
  if (!EVENT_NAME_PATTERN.test(name)) {
    return jsonResponse({ error: "invalid_name" }, 400);
  }

  const path = sanitizePath(body.path);
  const sid = sanitizeSid(body.sid);
  const props = sanitizeProps(body.props);
  const occurredAt = new Date().toISOString();
  const id = newEventId();

  const db = pickD1(context.env);
  if (!db) {
    // Never fall back to "store nothing": a missing binding is a real failure.
    return jsonResponse({ error: "storage_unavailable" }, 500);
  }

  try {
    await db
      .prepare(
        "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(id, name, path, props, occurredAt, sid)
      .run();
  } catch {
    return jsonResponse({ error: "storage_error" }, 500);
  }

  return jsonResponse({ ok: true, id }, 200);
}

/** Stored as one row; safe to call with sendBeacon (no response body read). */
export async function onRequestPost(context: PagesContextLike): Promise<Response> {
  try {
    return await handlePost(context);
  } catch {
    return jsonResponse({ error: "unexpected_error" }, 500);
  }
}

/** Every other method is refused with 405 + `Allow: POST`. */
export async function onRequest(context: PagesContextLike): Promise<Response> {
  const method = context?.request?.method?.toUpperCase() ?? "GET";
  if (method === "POST") return onRequestPost(context);
  return new Response(null, {
    status: 405,
    headers: { Allow: "POST", "cache-control": "no-store" },
  });
}
