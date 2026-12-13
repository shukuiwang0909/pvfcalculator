/**
 * Site events — the site's one reporting helper.
 *
 * Every browser event the plan names (page_view, task_start, task_complete,
 * task_error, export, cta_click, paywall_shown, tool_job …) goes through
 * `trackSiteEvent(name, props)`. It POSTs the kit's single
 * {name, path, props, sid} body to the site's own route with `keepalive`, so a
 * request still leaves the page when the visitor navigates away.
 *
 * `sid` is the visit id: 16 random lowercase hex characters, made once per tab
 * (crypto.getRandomValues) and kept in sessionStorage. It is never user input,
 * never a cookie, never kept in localStorage and never derived from the
 * address or the browser. When the browser refuses storage the event still
 * goes out, without a visit id.
 *
 * The helper no-ops during the static build (there is no window) and in a
 * browser without fetch, and it never throws: measurement must never break a
 * page. The only address it names is the site's own events route.
 */

const EVENTS_ENDPOINT = "/api/_site/events";
const VISIT_STORAGE_KEY = "shipsite_sid";
const VISIT_ID_PATTERN = /^[0-9a-f]{16}$/;
const MAX_NAME_LENGTH = 40;

/** The visit's id: 16 random lowercase hex characters, created once per tab. */
function readVisitId(): string {
  try {
    const store = window.sessionStorage;
    const stored = store.getItem(VISIT_STORAGE_KEY);
    if (stored && VISIT_ID_PATTERN.test(stored)) return stored;

    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    let id = "";
    for (const byte of bytes) id += byte.toString(16).padStart(2, "0");

    store.setItem(VISIT_STORAGE_KEY, id);
    return id;
  } catch {
    return "";
  }
}

function currentPath(): string {
  try {
    return window.location && window.location.pathname ? window.location.pathname : "/";
  } catch {
    return "/";
  }
}

/**
 * Reports one event: {name, path, props, sid} POSTed (keepalive) to the site's
 * own events route. Nothing else in the tree reports events. Never throws.
 */
export function trackSiteEvent(name: string, props: Record<string, unknown> = {}): void {
  try {
    if (typeof window === "undefined") return;
    if (typeof window.fetch !== "function") return;

    const eventName = typeof name === "string" ? name.trim().slice(0, MAX_NAME_LENGTH) : "";
    if (!eventName) return;

    const body = JSON.stringify({
      name: eventName,
      path: currentPath(),
      props: props && typeof props === "object" ? props : {},
      sid: readVisitId(),
    });

    void window
      .fetch(EVENTS_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      })
      .catch(() => {
        // Measurement is best effort.
      });
  } catch {
    // Measurement never breaks the page.
  }
}
