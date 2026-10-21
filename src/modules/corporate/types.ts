/**
 * «ویزیت آنلاین سازمانی» — an employer pays for its staff's online visits.
 *
 * Design stage only: there is no backend yet, so everything here is fed from `mock.ts`.
 * Prices are in toman (the API sends rial; convert once at the edge, not in the components).
 */

export interface CorporateOrganization {
  name: string;
  /** The name as the organization writes it in full, e.g. «گروه فولاد مبارکه». */
  fullName: string;
  /** Shown under the name, e.g. «طرح سلامت کارکنان». */
  planTitle: string;
  logo: OrganizationLogoImage;
}

/**
 * The organization's own logo file. `box` is where the mark sits inside it (px of the file), so a logo
 * served with padding around it can still be shown edge to edge.
 */
export interface OrganizationLogoImage {
  src: string;
  width: number;
  height: number;
  box: { x: number; width: number };
}

/** A number of free visits per period («۳ از ۵ ویزیت باقی‌مانده»). */
export interface CorporateQuotaPlan {
  kind: 'quota';
  organization: CorporateOrganization;
  total: number;
  remaining: number;
  /** Persian date the quota renews, e.g. «۱ آذر». */
  renewsOn: string;
  familyAllowed: boolean;
}

/** The organization pays up to a ceiling for every visit; the patient pays the rest. */
export interface CorporateCapPlan {
  kind: 'cap';
  organization: CorporateOrganization;
  capToman: number;
  familyAllowed: boolean;
}

/**
 * The organization has charged a budget (e.g. ۲۰۰ میلیون تومان) and pays every online visit of its
 * staff in full. The employee sees no quota and no ceiling — only that the visit is free.
 */
export interface CorporateBudgetPlan {
  kind: 'budget';
  organization: CorporateOrganization;
  familyAllowed: boolean;
}

export type CorporatePlan = CorporateQuotaPlan | CorporateCapPlan | CorporateBudgetPlan;

export interface CorporateDoctor {
  id: string;
  name: string;
  expertise: string;
  priceToman: number;
  /** Doctor is on the organization's list. */
  inNetwork: boolean;
  rate: number;
  rateCount: number;
  satisfaction: number;
  address: string;
  tags: string[];
  /** Also books in-person visits — the search card then has two buttons. */
  hasInPerson: boolean;
}

/**
 * - `none`: the user has no corporate plan — every screen stays exactly as today.
 * - `notCovered`: the doctor is not on the organization's list.
 * - `exhausted`: quota plan with no visits left this period.
 * - `optedOut`: the patient turned the credit off on the invoice to keep their quota.
 * - `full` / `partial`: the organization pays all / part of the visit.
 */
export type CoverageStatus = 'none' | 'notCovered' | 'exhausted' | 'optedOut' | 'full' | 'partial';

export interface Coverage {
  status: CoverageStatus;
  priceToman: number;
  coveredToman: number;
  payableToman: number;
}
