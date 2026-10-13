import { splunkInstance } from '@/common/services/splunk';

/**
 * The share button on a doctor profile. Sent to the `search` instance (rokhdad), like the
 * substitute-doctor events, because that is the Splunk our reporting token can read and join to
 * bookings by `terminal_id`. The instance adds `terminal_id`, `current_url` and `is_application`.
 * Without this event the share side of the loop has no denominator: we can count arrivals from a
 * shared link (utm_source=doctorprofile-share-button) but not how many people shared.
 */
export const sendDoctorProfileShareEvent = ({ slug, method }: { slug: string; method: 'native' | 'clipboard' }) =>
  splunkInstance('search').sendEvent({
    group: 'doctor_profile_share',
    type: 'doctor_profile_share-click',
    event: { slug, share_method: method },
  });
