/**
 * Vendor analytics installer.
 *
 * `installAnalyticsTags()` appends the site's configured analytics tags to
 * `document.head` as real <script> elements, with each vendor's bootstrap
 * written as ordinary JavaScript — never as script text, never through
 * `innerHTML`. It is idempotent and no-ops on the server, when the build is
 * not a production build, and when no tag is configured.
 *
 * The addresses this file may name are the vendors' own:
 *   - https://www.googletagmanager.com/gtag/js?id=<ga4>
 *   - https://www.googletagmanager.com/gtm.js?id=<gtm>
 *   - https://www.clarity.ms/tag/<id>
 *   - https://static.cloudflareinsights.com/beacon.min.js
 * The Plausible address is read from the site's own settings
 * (`analyticsTags.plausible.src`) and is deliberately never written here.
 */

import type { AnalyticsTags } from "./site-config";

const GA4_SCRIPT_SRC = "https://www.googletagmanager.com/gtag/js?id=";
const GTM_SCRIPT_SRC = "https://www.googletagmanager.com/gtm.js?id=";
const CLARITY_SCRIPT_SRC = "https://www.clarity.ms/tag/";
const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

interface ClarityStub {
  (...args: unknown[]): void;
  q?: unknown[];
}

interface AnalyticsWindow {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ClarityStub;
}

interface ScriptOptions {
  async?: boolean;
  defer?: boolean;
  attributes?: Record<string, string>;
}

/**
 * True only for Astro's production build — the equivalent of
 * NEXT_PUBLIC_BUILD_ENV=production. Previews and local builds stay unmeasured.
 */
function isProductionBuild(): boolean {
  try {
    return Boolean(import.meta.env.PROD);
  } catch {
    return false;
  }
}

/** Append one vendor <script>; async/defer are always set explicitly. */
function addScript(src: string, options: ScriptOptions = {}): void {
  const head = document.head || document.getElementsByTagName("head")[0];
  if (!head || !src) return;

  const script = document.createElement("script");
  script.async = options.async === true;
  script.defer = options.defer === true;

  const attributes = options.attributes || {};
  for (const name of Object.keys(attributes)) {
    const value = attributes[name];
    if (typeof value === "string") script.setAttribute(name, value);
  }

  script.src = src;
  head.appendChild(script);
}

let installed = false;

/**
 * Install the tags that are actually configured in `analyticsTags`.
 * Safe to call from a bundled client script: it never throws.
 */
export function installAnalyticsTags(analyticsTags?: AnalyticsTags | null): void {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (!isProductionBuild()) return;
    if (installed) return;

    const tags: AnalyticsTags = analyticsTags || {};
    const plausible = tags.plausible;
    const hasTags = Boolean(
      tags.ga4 || tags.gtm || tags.clarity || tags.cloudflare || (plausible && plausible.src),
    );
    if (!hasTags) return;

    installed = true;
    const win = window as unknown as AnalyticsWindow;

    // Google Analytics 4: dataLayer/gtag bootstrap, then the gtag loader.
    if (tags.ga4) {
      win.dataLayer = win.dataLayer || [];
      const gtag = function (): void {
        (win.dataLayer as unknown[]).push(arguments);
      };
      win.gtag = gtag;
      gtag("js", new Date());
      gtag("config", tags.ga4);
      addScript(GA4_SCRIPT_SRC + encodeURIComponent(tags.ga4), { async: true });
    }

    // Microsoft Clarity: queue fallback, then the project tag.
    if (tags.clarity) {
      if (typeof win.clarity !== "function") {
        const stub = function (): void {
          const queue = stub as ClarityStub;
          queue.q = queue.q || [];
          queue.q.push(arguments);
        } as ClarityStub;
        win.clarity = stub;
      }
      addScript(CLARITY_SCRIPT_SRC + encodeURIComponent(tags.clarity), { async: true });
    }

    // Google Tag Manager: gtm.start push, then the container.
    if (tags.gtm) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(GTM_SCRIPT_SRC + encodeURIComponent(tags.gtm), { async: true });
    }

    // Cloudflare Web Analytics: beacon token travels in data-cf-beacon.
    if (tags.cloudflare) {
      addScript(CLOUDFLARE_BEACON_SRC, {
        defer: true,
        attributes: { "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }) },
      });
    }

    // Plausible: address and domain come from the site's settings.
    if (plausible && plausible.src) {
      addScript(plausible.src, {
        defer: true,
        attributes: { "data-domain": plausible.domain || "" },
      });
    }
  } catch {
    // Analytics must never break the page.
  }
}
