/** What Dabbeh needs to know about the doctor (taken from the profile when the patient joins). */
export interface DabbehDoctor {
  slug: string;
  name: string;
  expertise?: string;
  avatar?: string;
  /** In-person center of the full-capacity card — where «تأیید و دریافت نوبت» books. */
  centerId?: string;
  /** That center's name, shown under the doctor in the queue sheet (one line). */
  centerName?: string;
  /** The doctor's own account id — tells the owner apart (test tools). */
  userId?: string;
  /** ISO — next release of new appointments (Saman `nearest_available_time`). */
  releaseAt?: string | null;
}

/**
 * «نوبت به نام»: whose name the queue books the slot in — the account owner or one of their saved people,
 * chosen when joining and locked for the life of the seat. The national code and the rest are read live
 * from the account when needed, never kept here.
 */
export interface DabbehPatient {
  /** The account's (or saved person's) user id — the booking's `selected_user_id`. */
  id: string;
  /** «نام نام‌خانوادگی», for the cards (null when the service has none). */
  name?: string | null;
}

/**
 * The one-month subscription; one subscription covers the queues of several doctors. The dates are absent
 * when Plus says the subscription is active but not until when — the screens then leave the date rows out
 * instead of making one up.
 */
export interface DabbehSubscription {
  startedAt?: string;
  endsAt?: string;
  trackingCode: string;
  pricePaid: number;
}

/**
 * A seat in one doctor's queue.
 * - `waiting`: in line
 * - `offered`: an appointment was released and is held for the patient until `offer.holdExpiresAt`
 * - `missed`: the hold ran out (or the patient passed it); the patient is back at the end of the line
 */
export interface DabbehMembership {
  doctor: DabbehDoctor;
  joinedAt: string;
  /** 1-based place in line. */
  position: number;
  /** The hold just ran out on this page: the new place is the service's to say (until the next sync). */
  positionPending?: boolean;
  trackingCode: string;
  status: 'waiting' | 'offered' | 'missed';
  /** Joined with an already active subscription (nothing was bought). */
  viaSubscription: boolean;
  /** The seat in the queue service (dabbeh) (absent in the on-device prototype). */
  seatId?: number;
  /** «نوبت به نام», locked when joining; absent for seats from before it was asked (= the account owner). */
  patient?: DabbehPatient;
  offer?: {
    /** The service's offer id (absent in the on-device prototype). */
    id?: number;
    /** ISO — the slot's time; absent when the clinic gave none (then `visitLabel` is shown). */
    visitAt?: string;
    /** The clinic's own wording of the slot, e.g. «فردا ساعت ۱۰:۲۰». */
    visitLabel?: string;
    holdExpiresAt: string;
    /** The slot the queue service holds for the patient (`request_code` of the platform's suspend). */
    centerId?: string;
    serviceId?: string;
    serverId?: string;
    userCenterId?: string;
    requestCode?: string;
  };
}
