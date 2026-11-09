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

/** `center.type_id` of hospitals / clinics (offices are 1, the online-visit center is 3). */
const HOSPITAL_TYPE_ID = 2;

/** drprofile answers 404 with this message when a center has no visit types (user_center_service rows) at all. */
const NO_VISIT_TYPES_MESSAGE = 'No services found';

/**
 * True only when drprofile confirms the doctor has NO visit types in this center.
 * Anything else — visit types that exist but are not bookable, a timeout, a 5xx, a malformed
 * body — is "not sure", and the center stays on the profile.
 * A 404 here is an expected answer, so it must not reach the client's error logger.
 */
const hasNoVisitTypes = async (slug: string, centerId: string): Promise<boolean> => {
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
 * A hospital / clinic the doctor has removed every visit type from must leave the profile.
 * Offices (type 1), the online center (type 3), and hospitals that still have any visit type
 * (bookable or not) or no work hours are never touched.
 *
 * Safety control: the "no visit types" answer is only believed when the lookup is proven to work for
 * this doctor, i.e. at least one of their centers does report bookable visit types. If none does, the
 * lookup may be broken for this profile (e.g. center ids that do not match user_center rows), and
 * hiding would wrongly empty the page — so nothing is hidden.
 */
export const dropHospitalsWithoutVisitTypes = async (
  slug: string,
  centers: DoctorCentersResponse[],
): Promise<DoctorCentersResponse[]> => {
  const candidates = centers.filter(center => center.type_id === HOSPITAL_TYPE_ID && center.has_bookable_services === false);
  if (candidates.length === 0) return centers;
  if (!centers.some(center => center.has_bookable_services === true)) return centers;

  const checks = await Promise.all(candidates.map(async center => ((await hasNoVisitTypes(slug, center.id)) ? center.id : null)));
  const emptyCenterIds = new Set(checks.filter((id): id is string => id !== null));
  if (emptyCenterIds.size === 0) return centers;

  return centers.filter(center => !emptyCenterIds.has(center.id));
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
      return Array.isArray(data) ? dropHospitalsWithoutVisitTypes(slug, data) : [];
    }

    return (Array.isArray(data) ? data : []).filter(center => center.has_bookable_services === true);
  } catch (error) {
    console.error('Error fetching doctor centers:', error);
    return [];
  }
};
