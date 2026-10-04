export type Center = {
  id: string;
  name: string;
  address?: string;
  freeturn?: string;
  isDisable: boolean;
  /** Why the card is disabled: 'doctor' = doctor's booking at this center is off, 'center' = center's own booking is off. */
  disableReason?: 'doctor' | 'center';
  isAvailable?: boolean;
  availableTime?: string;
  type: 'office' | 'hospital' | 'consult';
  phoneNumbers?: string[];
  services: any[];
  waitingTimeInfo: any;
};
