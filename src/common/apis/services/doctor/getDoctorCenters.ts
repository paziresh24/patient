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
 */
const hasNoVisitTypes = async (slug: string, centerId: string): Promise<boolean> => {
  try {
    const { data } = await drProfileClient.get(
      `/api/doctors/${encodeURIComponent(slug)}/centers/${encodeURIComponent(centerId)}/services`,
      { timeout: 3000 },
    );
    return Array.isArray(data) && data.length === 0;
  } catch (error: any) {
    return error?.response?.status === 404 && String(error?.response?.data?.message ?? '').includes(NO_VISIT_TYPES_MESSAGE);
  }
};

/**
 * A hospital / clinic the doctor has removed every visit type from must leave the profile.
 * Offices (type 1), the online center (type 3), and hospitals that still have any visit type
 * (bookable or not) or no work hours are never touched.
 */
export const dropHospitalsWithoutVisitTypes = async (
  slug: string,
  centers: DoctorCentersResponse[],
): Promise<DoctorCentersResponse[]> => {
  const candidates = centers.filter(center => center.type_id === HOSPITAL_TYPE_ID && center.has_bookable_services === false);
  if (candidates.length === 0) return centers;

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
