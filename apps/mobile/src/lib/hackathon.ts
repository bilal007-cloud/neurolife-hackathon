/**
 * Hackathon mode (ATOX × TAMAPUSC 2026).
 *
 * While HACKATHON is true the app shows only the 3D Brain Map and the Hi3D keepsake page.
 * Every other module stays in the code, but it is hidden from the menus and any visit to it
 * is sent back to /brain. Set HACKATHON to false and rebuild to bring the full app back.
 */
export const HACKATHON = true;

/** Routes that stay reachable in hackathon mode. Everything else redirects to /brain. */
export const HACKATHON_ROUTES = ['/brain', '/legal'];

/** Static page (apps/mobile/public/keepsake.html) that shows the model made with Hi3D. */
export const KEEPSAKE_URL = '/keepsake.html';

export function openKeepsake() {
  if (typeof window !== 'undefined') window.location.assign(KEEPSAKE_URL);
}
