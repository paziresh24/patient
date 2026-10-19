/** What Jabaz needs to know about the doctor (taken from the profile when the patient joins). */
export interface JabazDoctor {
  slug: string;
  name: string;
  expertise?: string;
  avatar?: string;
  /** In-person center of the full-capacity card — where «تأیید و دریافت نوبت» books. */
  centerId?: string;
  /** The doctor's own account id — tells the owner apart (test tools). */
  userId?: string;
  /** ISO — next release of new appointments (Saman `nearest_available_time`). */
  releaseAt?: string | null;
}

/** The one-month subscription; one subscription covers the queues of several doctors. */
export interface JabazSubscription {
  startedAt: string;
  endsAt: string;
  trackingCode: string;
  pricePaid: number;
}

/**
 * A seat in one doctor's queue.
 * - `waiting`: in line
 * - `offered`: an appointment was released and is held for the patient until `offer.holdExpiresAt`
 * - `missed`: the hold ran out (or the patient passed it); the patient is back at the end of the line
 */
export interface JabazMembership {
  doctor: JabazDoctor;
  joinedAt: string;
  /** 1-based place in line. */
  position: number;
  trackingCode: string;
  status: 'waiting' | 'offered' | 'missed';
  /** Joined with an already active subscription (nothing was bought). */
  viaSubscription: boolean;
  offer?: {
    visitAt: string;
    holdExpiresAt: string;
    /** The slot the queue service holds for the patient (`request_code` of the platform's suspend). */
    centerId?: string;
    serviceId?: string;
    requestCode?: string;
  };
}
