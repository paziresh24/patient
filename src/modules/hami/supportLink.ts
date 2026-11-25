/**
 * Where «پشتیبانی» goes: the native support inside the messenger (modules/hami/app/support) for everyone — the app, the
 * website and older app builds alike (HamiLayout always opens the support pages native). Every support link of the site
 * is built here, so none of them sends anyone to support.paziresh24.com any more.
 */

/** The support site: only for what the native support does not do (the n8n «ticket by turn» link, the store policy text). */
export const SUPPORT_SITE_URL = 'https://support.paziresh24.com/';

/** Support inside the native messenger: the list of the user's requests. */
export const NATIVE_SUPPORT_PATH = 'https://support.paziresh24.com/';

/**
 * «درخواست جدید». `department` picks the role the form opens with (3 patient, 4 doctor / secretary, 5 centre), `category`
 * files a fixed kind of request, `message` pre-fills the text — the same query the support site's /chats/new takes.
 */
export function supportNewRequestPath(query: { department?: 3 | 4 | 5; category?: number; message?: string } = {}) {
  const q = new URLSearchParams();
  if (query.department) q.set('department', String(query.department));
  if (query.category) q.set('category', String(query.category));
  if (query.message) q.set('message', query.message);
  const s = q.toString();
  return `${NATIVE_SUPPORT_PATH}new/${s ? `?${s}` : ''}`;
}

/** One support request (a ticket id of the support backend). */
export const supportChatPath = (id: string | number) => `${NATIVE_SUPPORT_PATH}${encodeURIComponent(String(id))}/`;

/** The support link of the menus; a hook so the menus need not change if it ever depends on the user again. */
export function useSupportLink() {
  return SUPPORT_SITE_URL;
}
