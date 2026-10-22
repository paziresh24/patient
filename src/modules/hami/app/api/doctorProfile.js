/**
 * Doctor profile API (paziresh24): fetch with credentials, transform to app profile shape.
 * Used when current user is assignee and has no profile data.
 * "دریافت نوبت از من" link uses service_id from full-profile (center 5532 freeturns_info).
 */

const DOCTOR_PROFILE_URL = "https://apigw.paziresh24.com/v1/doctor/profile";
const FULL_PROFILE_BASE = "https://apigw.paziresh24.com/v1/full-profile";
const FACTOR_BASE = "https://www.paziresh24.com/factor/v2";
const BOOKING_CENTER_ID = "5532";

const MAX_SHORT = 60;
const MAX_LONG = 500;
const MAX_TAG_LEN = 20;
const MAX_TAGS = 10;

function stripHtml(html) {
  if (typeof html !== "string") return "";
  const doc = typeof document !== "undefined" ? document : null;
  if (doc) {
    const div = doc.createElement("div");
    div.innerHTML = html;
    return (div.textContent || div.innerText || "").replace(/\s+/g, " ").trim();
  }
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Fetch full profile by slug (credentials included). Returns data object or null on error.
 * @param {string} slug - doctor slug from profile API
 * @returns {Promise<Object|null>} response.data or null
 */
export async function fetchFullProfile(slug) {
  if (!slug || String(slug).trim() === "") return null;
  try {
    const path = encodeURIComponent(String(slug).trim());
    const url = `${FULL_PROFILE_BASE}/${path}/`;
    const res = await fetch(url, {
      method: "GET",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.status !== "SUCCESS" || !json?.data) return null;
    return json.data;
  } catch {
    return null;
  }
}

/**
 * Get service_id from center 5532 in full-profile data (first freeturns_info entry).
 * @param {Object} fullProfileData - full-profile response data
 * @returns {string|null}
 */
export function getServiceIdFromCenter5532(fullProfileData) {
  if (!fullProfileData || typeof fullProfileData !== "object") return null;
  const centers = Array.isArray(fullProfileData.centers) ? fullProfileData.centers : [];
  const center5532 = centers.find((c) => String(c?.id) === String(BOOKING_CENTER_ID));
  const freeturnsInfo = center5532?.freeturns_info;
  if (!Array.isArray(freeturnsInfo) || freeturnsInfo.length === 0) return null;
  const serviceId = freeturnsInfo[0]?.service_id;
  return typeof serviceId === "string" && serviceId.trim() ? serviceId.trim() : null;
}

/**
 * Transform doctor API response to our profile shape for display.
 * Link "دریافت نوبت از من" uses slug + service_id from full-profile (center 5532).
 * @param {Object} data - response.data from doctor profile API
 * @param {string|null} serviceId - service_id from center 5532 freeturns_info
 * @returns {{ short_description: string, long_description: string, tags: string[], links: Array<{url: string, label: string}> }}
 */
export function transformDoctorProfileToAppProfile(data, serviceId) {
  if (!data || typeof data !== "object") {
    return { short_description: "", long_description: "", tags: [], links: [] };
  }

  const expertises = Array.isArray(data.expertises) ? data.expertises : [];
  const firstAlias = expertises[0]?.alias_title;
  const short_description = (firstAlias || "")
    .trim()
    .slice(0, MAX_SHORT);

  const biography = stripHtml(data.biography || "").slice(0, MAX_LONG);
  const long_description = biography;

  const tags = expertises
    .map((e) => (e?.expertise?.name || e?.alias_title || "").trim().slice(0, MAX_TAG_LEN))
    .filter(Boolean);
  const uniqueTags = [...new Set(tags)].slice(0, MAX_TAGS);

  const slug = (data.slug || "").trim();
  const links =
    slug && serviceId
      ? [{ url: `${FACTOR_BASE}/${encodeURIComponent(slug)}/${serviceId}`, label: "دریافت نوبت از من" }]
      : [];

  return {
    short_description: short_description || null,
    long_description: long_description || null,
    tags: uniqueTags,
    links,
  };
}

/**
 * Fetch doctor profile (credentials included). Then fetches full-profile by slug
 * and builds "دریافت نوبت از من" link using service_id from center 5532 freeturns_info.
 * @param {string|number|null} [_remoteUserId] - unused; kept for API compatibility
 * @returns {Promise<{ short_description, long_description, tags, links } | null>}
 */
export async function fetchDoctorProfile(_remoteUserId) {
  try {
    const res = await fetch(DOCTOR_PROFILE_URL, {
      method: "GET",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.data) return null;

    const profileData = json.data;
    const slug = (profileData.slug || "").trim();
    let serviceId = null;
    if (slug) {
      const fullData = await fetchFullProfile(slug);
      serviceId = getServiceIdFromCenter5532(fullData);
    }

    return transformDoctorProfileToAppProfile(profileData, serviceId);
  } catch {
    return null;
  }
}
