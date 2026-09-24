import { getCookie } from 'cookies-next';

/**
 * Auth token for outgoing requests.
 *
 * `gozargah_token` is preferred: services verify it locally with the gozargah
 * public key (RS256). Sessions logged in before its introduction only have the
 * legacy `token` cookie — fall back to it so they keep working unchanged.
 */
export const getAuthToken = (): string | undefined => {
  return (getCookie('gozargah_token') as string) || (getCookie('token') as string) || undefined;
};
