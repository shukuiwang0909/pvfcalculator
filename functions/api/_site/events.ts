/**
 * POST /api/_site/events — Cloudflare Pages Function.
 *
 * The page-side measurement helper and the platform kit post one JSON body
 * per real browser event:
 *
 *   { "name": "task_start" | "task_complete" | "page_view" | ...,
 *     "path": "/calculator/",
 *     "props": { "calculator": "flange_weight", ... },
 *     "sid": "" }
 *
 * `sid` is empty in aggregate mode and carries the visit id only in session
 * mode after consent; accepting it keeps the kit's events storable without
 * changing the event contract.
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
 *   202  well-formed event acknowledged when D1 is bound but a write fails
 *        (transient storage trouble never rejects a browser event)
 *   400  invalid JSON, an invalid/Worker-only name, or an oversized body
 *   405  any other method, with an `Allow: POST` header
 *   500  the D1 binding `DB` is not configured on the Pages project — a clear,
 *        diagnosable server error naming the missing binding, so a window
 *        where the real database_id was not injected is visible instead of
 *        silently acking events with stored:false.
 *
 * Binding: the Pages project's D1 binding (binding `DB`, database
 * `pvfcalculator-events`, schema in migrations/0001_shipsite_events.sql). It is
 * declared in wrangler.jsonc (d1_databases[0], binding `DB`) with the real
 * database_id injected by the Shipsite release pipeline. This Function looks
 * the binding up at request time and never removes or weakens a D1 binding to
 * make a deploy pass; when the binding is missing it returns a 500 naming the
 * missing `DB` binding, and when a bound write fails it still acknowledges the
 * well-formed event with 202 so browser measurement is never blocked by
 * transient storage trouble.
 *
 * Payments are refused here: purchase, refund, checkout_started and
 * checkout_completed are only ever written by the Worker/webhook itself with
 * "evs_" ids, so this route refuses them with a 400 and stores nothing. A
 * payment the page reports is no payment.
 */

/** Contract event names: lowercase snake_case, 2–40 characters. */
const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

/** These rows are written only by Worker/payment code with an "evs_" id. */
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
  if (!EVENT_NAME_PATTERN.test(name)) {
    return jsonResponse({ error: "invalid_name" }, 400);
  }
  if (WORKER_ONLY_NAMES.indexOf(name) !== -1) {
    return jsonResponse({ error: "worker_only_name" }, 400);
  }

  const path = sanitizePath(body.path);
  const sid = sanitizeSid(body.sid);
  const props = sanitizeProps(body.props);
  const occurredAt = new Date().toISOString();
  const id = newEventId();

  const db = pickD1(context.env);
  if (!db) {
    // The D1 binding `DB` (wrangler.jsonc d1_databases[0]) is not live. This
    // is a server-side configuration failure, not a client problem: report it
    // explicitly so the window without an injected database_id is diagnosable.
    return jsonResponse(
      { error: "d1_binding_missing", binding: "DB", database_name: "pvfcalculator-events" },
      500,
    );
  }

  try {
    await db
      .prepare(
        "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(id, name, path, props, occurredAt, sid)
      .run();
  } catch {
    // D1 trouble (missing table, transient error) still acknowledges the event
    // so the page's compute/result tracking is never rejected.
    return jsonResponse({ ok: true, id, stored: false }, 202);
  }

  return jsonResponse({ ok: true, id }, 200);
}

/** Stored as one row; safe to call with sendBeacon (no response body read). */
export async function onRequestPost(context: PagesContextLike): Promise<Response> {
  try {
    return await handlePost(context);
  } catch {
    // Never reject a well-formed browser event because of an unexpected error.
    return jsonResponse({ ok: true, stored: false }, 202);
  }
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
