/**
 * Usage statistics for the panel (dev/ANALYTICS.md): Google Analytics 4 through
 * gtag, counted as the same anonymous user as the server that serves the page.
 *
 * Nothing loads unless that server hands over a config — it does only while its
 * telemetry is on — and nothing at all from the Vite dev server. The screen
 * changes with history.replaceState, so page views are sent by hand: each with a
 * fixed title and an address made of the panel's origin and the screen's fixed
 * name, never the address bar, which carries the project id.
 */

export type Screen = 'list' | 'project' | 'docs' | 'readiness' | 'transfer';

const TITLES: Record<Screen, string> = {
  list: 'Projects',
  project: 'Project',
  docs: 'Document',
  readiness: 'Readiness',
  transfer: 'Transfer',
};

/** What GET /api/telemetry hands over: the server's measurement ID and its client_id. */
export interface AnalyticsConfig {
  id: string;
  clientId: string;
  appVersion: string;
  releaseChannel: string;
  debug: boolean;
}

type Gtag = (...args: unknown[]) => void;
let gtag: Gtag | null = null;
// The screen on view: sent, or waiting for gtag to arrive.
let shown: Screen | null = null;

/** The address a page view reports: no path, query or hash of the real one. */
export function screenPage(origin: string, screen: Screen) {
  return { page_title: `Kortext · ${TITLES[screen]}`, page_location: `${origin}/${screen}` };
}

/** The settings gtag starts with: the server's client_id, no cookies, no page view of its own. */
export function gtagSettings(config: AnalyticsConfig, origin: string): Record<string, unknown> {
  return {
    client_id: config.clientId,
    send_page_view: false,
    page_location: `${origin}/`,
    page_referrer: '',
    client_storage: 'none',
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    app_version: config.appVersion,
    release_channel: config.releaseChannel,
    ...(config.debug ? { debug_mode: true } : {}),
  };
}

/** Ask the server once; with telemetry off it answers null and the page stays as it is. */
export function startAnalytics(): void {
  if (import.meta.env.DEV) return;
  fetch('/api/telemetry')
    .then((r) => (r.ok ? (r.json() as Promise<{ config: AnalyticsConfig | null }>) : null))
    .then((r) => {
      if (r?.config) install(r.config);
    })
    .catch(() => {
      /* no statistics is never an error the panel shows */
    });
}

function install(config: AnalyticsConfig): void {
  const w = window as unknown as { dataLayer?: unknown[] };
  const layer = (w.dataLayer = w.dataLayer ?? []);
  // Google's own snippet: gtag reads the arguments object, not an array.
  const tag: Gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  };
  tag('js', new Date());
  tag('config', config.id, gtagSettings(config, location.origin));
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.id)}`;
  document.head.appendChild(script);
  gtag = tag;
  if (shown) send(shown);
}

function send(screen: Screen): void {
  const page = screenPage(location.origin, screen);
  // Later events (sibling_clicked) carry the same address.
  gtag?.('set', page);
  gtag?.('event', 'page_view', page);
}

/** One page view per change of screen; the same screen twice in a row is one view. */
export function pageView(screen: Screen): void {
  if (screen === shown) return;
  shown = screen;
  send(screen);
}

/** A panel event. Parameters are fixed names only (dev/ANALYTICS.md). */
export function track(name: string, params: Record<string, string>): void {
  gtag?.('event', name, params);
}
