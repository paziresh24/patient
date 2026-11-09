import { drProfileClient } from '../../client';

export interface DoctorCentersResponse {
  id: string;
  name: string;
  display_number: string[];
  tell: string[];
  address: string;
  type_id: number;
  status: number;
  server_id: number;
  /** Clinic booking id — required by getFreeTurn / book */
  user_center_id?: string;
  active_booking?: boolean;
  description?: string;
  has_bookable_services: boolean;
  city: {
    id: number;
    name: string;
    slug: string;
    province: {
      id: number;
      name: string;
      slug: string;
    };
  };
  location: {
    lat: number;
    lon: number;
  };
}

export type GetDoctorCentersOptions = {
  /**
   * When true (default), keep only centers with has_bookable_services.
   * Profile SSR passes false so address/phone still show for offices that have
   * schedules in panel but can_booking/has_bookable_services=false.
   */
  onlyBookable?: boolean;
};

/** `center.type_id`: 1 = office (مطب), 2 = hospital, 3 = clinic. Offices are never hidden by this rule. */
const HIDEABLE_CENTER_TYPE_IDS = [2, 3];
/** The online-visit center (type 3 too) has its own visibility logic; it is never hidden by this rule. */
const ONLINE_VISIT_CENTER_ID = '5532';

/** drprofile answers 404 with this message when a center has no visit types (user_center_service rows) at all. */
const NO_VISIT_TYPES_MESSAGE = 'No services found';

/**
 * Answer 1 (fresh, per center): drprofile says this center has NO visit types.
 * Anything else — visit types that exist but are not bookable, a timeout, a 5xx, a malformed body — is "not sure".
 * A 404 here is an expected answer, so it must not reach the client's error logger.
 */
const centerHasNoVisitTypes = async (slug: string, centerId: string): Promise<boolean> => {
  try {
    const { status, data } = await drProfileClient.get(
      `/api/doctors/${encodeURIComponent(slug)}/centers/${encodeURIComponent(centerId)}/services`,
      { timeout: 2000, validateStatus: code => (code >= 200 && code < 300) || code === 404 },
    );
    if (status === 404) return String((data as any)?.message ?? '').includes(NO_VISIT_TYPES_MESSAGE);
    return Array.isArray(data) && data.length === 0;
  } catch {
    return false;
  }
};

/**
 * Answer 2 (independent source): the ids of every center in which the doctor still has a visit type,
 * read from drprofile's legacy services list (plain SQL by user_info, it does not share the center-id
 * mapping of answer 1). null = not sure. The edge caches this URL for 24h, so a fresh query string is sent.
 */
const centerIdsWithVisitTypes = async (slug: string): Promise<Set<string> | null> => {
  try {
    const { data } = await drProfileClient.get(`/api/doctors/${encodeURIComponent(slug)}/services-legacy`, {
      timeout: 2000,
      params: { x: Date.now().toString(36) },
    });
    if (!Array.isArray(data)) return null;
    return new Set(data.map((row: any) => String(row?.center_id)));
  } catch {
    return null;
  }
};

/**
 * A hospital / clinic the doctor has removed every visit type from must leave the profile.
 * Offices, the online-visit center, centers that still have any visit type (bookable or not),
 * and centers without work hours are never touched. A center is hidden only when BOTH answers agree
 * that it has no visit types; any doubt keeps it (= how the profile behaved before this rule).
 */
export const dropCentersWithoutVisitTypes = async (
  slug: string,
  centers: DoctorCentersResponse[],
): Promise<DoctorCentersResponse[]> => {
  const candidates = centers.filter(
    center =>
      HIDEABLE_CENTER_TYPE_IDS.includes(center.type_id) &&
      String(center.id) !== ONLINE_VISIT_CENTER_ID &&
      center.has_bookable_services === false,
  );
  if (candidates.length === 0) return centers;

  const [verdicts, idsWithVisitTypes] = await Promise.all([
    Promise.all(candidates.map(async center => ({ id: String(center.id), empty: await centerHasNoVisitTypes(slug, center.id) }))),
    centerIdsWithVisitTypes(slug),
  ]);
  if (!idsWithVisitTypes) return centers;

  const emptyCenterIds = new Set(verdicts.filter(v => v.empty && !idsWithVisitTypes.has(v.id)).map(v => v.id));
  if (emptyCenterIds.size === 0) return centers;

  return centers.filter(center => !emptyCenterIds.has(String(center.id)));
};

export const getDoctorCenters = async (
  slug: string,
  university?: string,
  options?: GetDoctorCentersOptions,
): Promise<DoctorCentersResponse[]> => {
  const onlyBookable = options?.onlyBookable !== false;
  const encodedSlug = encodeURIComponent(slug);
  const url = `/api/doctors/${encodedSlug}/centers`;
  const params: Record<string, string> = {
    check_bookable_services: 'true',
  };
  if (university) {
    params.university = university;
  }
  try {
    const { data } = await drProfileClient.get<DoctorCentersResponse[]>(url, {
      timeout: 5000,
      params,
    });

    if (!onlyBookable) {
      return Array.isArray(data) ? dropCentersWithoutVisitTypes(slug, data) : [];
    }

    return (Array.isArray(data) ? data : []).filter(center => center.has_bookable_services === true);
  } catch (error) {
    console.error('Error fetching doctor centers:', error);
    return [];
  }
};
