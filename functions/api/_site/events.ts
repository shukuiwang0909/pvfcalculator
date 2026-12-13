/**
 * POST /api/_site/events
 *
 * The site's own event route. Pages Functions are answered before the static
 * assets, so the site's tracker gets a real reply here instead of the host's
 * 405. One row per event lands in shipsite_events (D1, bound as DB on preview
 * and production alike; see migrations/0001_shipsite_events.sql).
 *
 * The four payment facts (purchase, refund, checkout_started and
 * checkout_completed) are written by the Worker's own code straight into D1
 * with an "evs_" id; a browser may send anything, so this route refuses them.
 */

interface D1RunResult {
  success?: boolean;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<D1RunResult>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  /** The D1 database the Worker binds for preview and production. */
  DB?: D1DatabaseLike;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const MAX_PATH_LENGTH = 512;
const MAX_PROPS_LENGTH = 2000;
const MAX_PROP_KEYS = 20;
const MAX_PROP_KEY_LENGTH = 40;
const MAX_PROP_TEXT_LENGTH = 120;
const MAX_SID_LENGTH = 64;

const NAME_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

/** The names the page may report: page_view plus the plan's browser events. */
const TRACKER_NAMES = new Set([
  'page_view',
  'task_start',
  'task_complete',
  'task_error',
  'export',
  'cta_click',
  'paywall_shown',
  'first_paid_use',
  'tool_job',
]);

/** Payment facts only the Worker writes, never a browser. */
const WORKER_ONLY_NAMES = new Set([
  'purchase',
  'refund',
  'checkout_started',
  'checkout_completed',
]);

const INSERT_SQL =
  'INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/** "evt_" plus 16 lowercase hex characters (8 random bytes). */
function newEventId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return `evt_${hex}`;
}

function clampString(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

/** A JSON object of a few short scalars; never what the visitor typed or uploaded. */
function clampProps(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '{}';

  const kept: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [rawKey, rawValue] of Object.entries(value as Record<string, unknown>)) {
    if (count >= MAX_PROP_KEYS) break;
    const key = rawKey.slice(0, MAX_PROP_KEY_LENGTH);
    if (!key) continue;
    if (typeof rawValue === 'string') {
      kept[key] = rawValue.slice(0, MAX_PROP_TEXT_LENGTH);
    } else if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
      kept[key] = rawValue;
    } else if (typeof rawValue === 'boolean') {
      kept[key] = rawValue;
    } else {
      continue;
    }
    count += 1;
  }

  const serialized = JSON.stringify(kept);
  return serialized.length > MAX_PROPS_LENGTH ? '{}' : serialized;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse(400, { ok: false, error: 'invalid_json' });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(400, { ok: false, error: 'invalid_body' });
  }

  const payload = body as Record<string, unknown>;
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';

  if (!name) {
    return jsonResponse(400, { ok: false, error: 'missing_name' });
  }
  if (WORKER_ONLY_NAMES.has(name)) {
    return jsonResponse(400, { ok: false, error: 'reserved_name' });
  }
  if (!NAME_PATTERN.test(name) || !TRACKER_NAMES.has(name)) {
    return jsonResponse(400, { ok: false, error: 'unknown_name' });
  }

  const path = clampString(payload.path, MAX_PATH_LENGTH);
  const props = clampProps(payload.props);
  const sid = clampString(payload.sid, MAX_SID_LENGTH);
  const occurredAt = new Date().toISOString();
  const id = newEventId();

  const db = context.env?.DB;
  if (!db) {
    return jsonResponse(503, { ok: false, error: 'events_unavailable' });
  }

  try {
    await db.prepare(INSERT_SQL).bind(id, name, path, props, occurredAt, sid).run();
  } catch {
    return jsonResponse(500, { ok: false, error: 'insert_failed' });
  }

  return jsonResponse(202, { ok: true, id });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'cache-control': 'no-store',
    },
  });
}

export async function onRequest(): Promise<Response> {
  return new Response(JSON.stringify({ ok: false, error: 'method_not_allowed' }), {
    status: 405,
    headers: { ...JSON_HEADERS, allow: 'POST, OPTIONS' },
  });
}
