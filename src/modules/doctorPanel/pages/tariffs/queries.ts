import { useQuery } from '@tanstack/react-query';
import { getDrProfileCenters, getDrServices, getPaymentSettings, type DrService } from '../../apis/tariffs';
import { getUserCenterId, normalizeTariffCenters, resolveServiceTypeId, type TariffCenter } from './utils';

export const useTariffCenters = (userId: number | string | undefined) =>
  useQuery(['panel', 'tariffs', 'centers', userId], async () => normalizeTariffCenters(await getDrProfileCenters(userId as string)), {
    enabled: !!userId,
    staleTime: 5 * 60_000,
    keepPreviousData: true,
  });

export const useTariffServices = (center: TariffCenter | null, enabled: boolean) => {
  const typeId = center ? resolveServiceTypeId(center) : 0;
  return useQuery(
    ['panel', 'tariffs', 'services', center?.id, typeId],
    async (): Promise<DrService[]> => {
      const result = await getDrServices((center as TariffCenter).id, getUserCenterId(center as TariffCenter), typeId);
      return Array.isArray(result) ? result : [];
    },
    { enabled: enabled && !!center, staleTime: 60_000, retry: 1 },
  );
};

export const usePaymentSettings = (centerId: string | number | undefined, enabled: boolean) =>
  useQuery(['panel', 'tariffs', 'payment', String(centerId)], () => getPaymentSettings(centerId as string), {
    enabled: enabled && centerId != null,
    staleTime: 60_000,
    retry: 1,
  });
