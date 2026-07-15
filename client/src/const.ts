export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/**
 * Returns the URL that starts the Discord OAuth2 login flow.
 * Redirects to /api/oauth/discord on the server, which then
 * redirects to Discord's authorization page.
 *
 * Pass an optional returnTo path to redirect back after login.
 */
export const getLoginUrl = (returnTo = "/") => {
  const params = new URLSearchParams({ returnTo });
  return `/api/oauth/discord?${params.toString()}`;
};
