/**
 * The support site's role of the visitor: patients 3, doctors 4, centers 5. Read once from Hami's department
 * selector (what support.paziresh24.com itself asks) and kept for the session.
 */
const KEY = "support:departmentId";
const SELECTOR_URL = "https://apigw.paziresh24.com/v1/hami/department-selector";
const BY_REDIRECT = { patients: 3, doctors: 4, centers: 5 };

let pending = null;

export async function getSupportDepartment() {
  try {
    const cached = Number(window.sessionStorage.getItem(KEY));
    if ([3, 4, 5].includes(cached)) return cached;
  } catch {
    /* private mode */
  }
  if (!pending) {
    pending = fetch(SELECTOR_URL, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const raw = String(data?.redirect_url ?? data?.data?.redirect_url ?? "");
        const key = Object.keys(BY_REDIRECT).find((k) => raw.includes(k));
        const dept = key ? BY_REDIRECT[key] : 3;
        try {
          window.sessionStorage.setItem(KEY, String(dept));
        } catch {
          /* private mode */
        }
        return dept;
      })
      .catch(() => 3)
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}
