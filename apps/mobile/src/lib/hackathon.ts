/**
 * Hackathon mode (ATOX × TAMAPUSC 2026).
 *
 * While HACKATHON is true the app shows only the 3D Brain Map and the Hi3D keepsake page.
 * Every other module stays in the code, but it is hidden from the menus and any visit to it
 * is sent back to /brain. Set HACKATHON to false and rebuild to bring the full app back.
 */
export const HACKATHON = true;

/** Routes that stay reachable in hackathon mode. Everything else redirects to /brain. */
/** True only in the static Netlify build (no server), where report upload can't work. */
const STATIC_BUILD = process.env.EXPO_PUBLIC_STATIC_DEMO === '1';
/** Lab-report upload (ReportLens) is shown when the backend is running, e.g. the laptop demo. */
export const SHOW_UPLOAD = !STATIC_BUILD;
export const HACKATHON_ROUTES = SHOW_UPLOAD ? ['/brain', '/legal', '/reports', '/report', '/prep'] : ['/brain', '/legal'];

/** Static page (apps/mobile/public/keepsake.html) that shows the model made with Hi3D. */
export const KEEPSAKE_URL = '/keepsake.html';

export function openKeepsake() {
  if (typeof window !== 'undefined') window.location.assign(KEEPSAKE_URL);
}

/**
 * Static demo (for free static hosting such as Netlify, with no server).
 * Built with EXPO_PUBLIC_STATIC_DEMO=1 (see scripts/make_static_demo.sh), the app answers the few
 * API calls the 3D Brain Map needs from saved JSON files in /demo-data instead of the server.
 */
export const STATIC_DEMO = process.env.EXPO_PUBLIC_STATIC_DEMO === '1';
const STATIC_FILES: [RegExp, string][] = [
  [/^\/v1\/demo\/seed$/, '/demo-data/seed.json'],
  [/^\/v1\/me$/, '/demo-data/me.json'],
  [/^\/v1\/brain$/, '/demo-data/brain.json'],
];
if (STATIC_DEMO && typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const realFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    let path = raw;
    try { path = new URL(raw, window.location.href).pathname; } catch { /* keep raw */ }
    if (path.startsWith('/v1/')) {
      const hit = STATIC_FILES.find(([re]) => re.test(path));
      if (hit) return realFetch(hit[1]);
      return Promise.resolve(new Response(JSON.stringify({ detail: 'Not part of the static hackathon demo' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }));
    }
    return realFetch(input as RequestInfo, init);
  };
}
