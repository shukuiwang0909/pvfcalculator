/**
 * Site settings — this site's own source of truth for the third-party ids
 * that the layout reads when it loads analytics on the production build.
 *
 * This repository is Astro and keeps its settings in code, not in a
 * ShipSite-managed `lib/site-config.json`; nothing else in the tree may
 * repeat these ids. There is deliberately no script creation and no network
 * code here — the analytics component appends the vendor tags, this module
 * only names them.
 */

/** Vendor tags the site may load. A key that is absent is simply not loaded. */
export interface AnalyticsTags {
  /** Google Analytics 4 measurement id, e.g. "G-XXXXXXXXXX". */
  ga4?: string;
  /** Google Tag Manager container id, e.g. "GTM-XXXXXXX". */
  gtm?: string;
  /** Microsoft Clarity project id. */
  clarity?: string;
  /** Cloudflare Web Analytics beacon token for the beacon's data-cf-beacon. */
  cloudflare?: string;
  /** Plausible: the script address to load and the domain it reports for. */
  plausible?: {
    /** Absolute address of the Plausible script (read from config, never written). */
    src: string;
    /** Value of the script's data-domain attribute. */
    domain: string;
  };
}

/** The site's own settings, as read by the layout and the event helper. */
export interface SiteConfig {
  analyticsTags: AnalyticsTags;
}

/**
 * The site's settings. Analytics tags are installed only when the build is a
 * production build, so previews and local builds stay unmeasured.
 */
export const siteConfig: SiteConfig = {
  analyticsTags: {
    cloudflare: "1290f712e1cf45e3bce683370c5c30ea",
    plausible: {
      src: "https://plausible.shipsolo.io/js/script.js",
      domain: "pvfcalculator.com",
    },
  },
};
