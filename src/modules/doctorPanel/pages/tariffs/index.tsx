import { SETTINGS_PAGE_BG } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { AlertTriangle, CalendarDays, Info, Pencil, type LucideIcon } from 'lucide-react';
import { PanelSection, PanelTextButton } from '../../components/ui';
import { useSelectedCenterStore } from '@/modules/doctorHome/store/selectedCenter';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { TariffCenterChooser, TariffCenterSelect } from './components/centerPicker';
import { EditCostModal } from './components/editCostModal';
import { usePaymentSettings, useTariffCenters, useTariffServices } from './queries';
import {
  ONLINE_VISIT_CENTER_ID,
  SUPPORT_URL,
  isInPersonClinic,
  isLegacyOnlineVisit,
  formatToman,
  isPaymentActive,
  readCenterIdFromLocationSearch,
  resolveServiceTypeId,
} from './utils';
import type { DrService } from '../../apis/tariffs';

const LAST_CENTER_KEY = 'p24-panel-tariffs-center';

const readLastCenterId = () => {
  try {
    return localStorage.getItem(LAST_CENTER_KEY);
  } catch {
    return null;
  }
};

const StateBlock = ({ icon: Icon, text, action, onAction }: { icon: LucideIcon; text: string; action?: string; onAction?: () => void }) => (
  <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-[#8a8a8a]" aria-hidden>
      <Icon className="h-6 w-6" strokeWidth={1.8} />
    </span>
    <p className="text-[14px] leading-6 text-[#767c86]">{text}</p>
    {action && <PanelTextButton onClick={onAction}>{action}</PanelTextButton>}
  </div>
);

const RowsSkeleton = ({ rows }: { rows: number }) => (
  <PanelSection>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex min-h-[56px] items-center gap-3 border-t border-black/[0.06] px-4 py-3 first:border-t-0">
        <span className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-gray-100" />
        <span className="flex flex-1 flex-col gap-2">
          <span className="h-3.5 w-2/5 animate-pulse rounded-md bg-gray-100" />
          <span className="h-3 w-1/4 animate-pulse rounded-md bg-gray-100" />
        </span>
      </div>
    ))}
  </PanelSection>
);

const Notice = ({ icon = Info, ...rest }: { icon?: LucideIcon; text: string; action?: string; onAction?: () => void }) => (
  <PanelSection>
    <StateBlock icon={icon} {...rest} />
  </PanelSection>
);

export const TariffsPage = () => {
  const userId = useUserInfoStore(s => s.info?.id);
  const homeCenterId = useSelectedCenterStore(s => s.selectedCenterId);
  const centersQuery = useTariffCenters(userId);
  const centers = centersQuery.data;
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<DrService | null>(null);

  const selectedCenter = useMemo(() => {
    if (!centers?.length) return null;
    const find = (id: string | null | undefined) => (id ? centers.find(c => String(c.id) === String(id)) : undefined);
    return find(chosenId) ?? find(readCenterIdFromLocationSearch()) ?? find(homeCenterId) ?? find(readLastCenterId()) ?? (centers.length === 1 ? centers[0] : null);
  }, [centers, chosenId, homeCenterId]);

  const serviceTypeId = selectedCenter ? resolveServiceTypeId(selectedCenter) : 1;
  const legacyByCenter = !!selectedCenter && String(selectedCenter.id) === ONLINE_VISIT_CENTER_ID && serviceTypeId !== 8;
  const inPerson = !!selectedCenter && isInPersonClinic(selectedCenter);
  const servicesQuery = useTariffServices(selectedCenter, !legacyByCenter);
  const paymentQuery = usePaymentSettings(selectedCenter?.id, inPerson);

  const services = servicesQuery.data;
  const legacyOnlineVisit = legacyByCenter || (!!selectedCenter && !!services && isLegacyOnlineVisit(selectedCenter, services));
  const paymentOnlineActive = inPerson && paymentQuery.data ? isPaymentActive(paymentQuery.data.active) : null;

  // nelson raises a toast whenever the centers or the services fail to load
  useEffect(() => {
    if (centersQuery.isError) toast.error('خطا در بارگذاری اطلاعات');
  }, [centersQuery.isError]);
  useEffect(() => {
    if (servicesQuery.isError) toast.error('خطا در بارگذاری لیست خدمات');
  }, [servicesQuery.isError]);

  const selectCenter = (id: string) => {
    setChosenId(id);
    try {
      localStorage.setItem(LAST_CENTER_KEY, id);
    } catch {
      // storage blocked: the choice only lasts for this visit
    }
  };

  let content;
  if (!centers) {
    content = centersQuery.isError ? (
      <Notice icon={AlertTriangle} text="خطا در بارگذاری اطلاعات" action="تلاش دوباره" onAction={() => centersQuery.refetch()} />
    ) : (
      <>
        <RowsSkeleton rows={1} />
        <RowsSkeleton rows={3} />
      </>
    );
  } else if (centers.length === 0) {
    content = <Notice text="هیچ مرکزی یافت نشد. لطفاً ابتدا مرکز خود را ثبت کنید." />;
  } else if (!selectedCenter) {
    content = <TariffCenterChooser centers={centers} onSelect={selectCenter} />;
  } else {
    content = (
      <>
        <TariffCenterSelect centers={centers} selectedId={selectedCenter.id} onSelect={selectCenter} />

        <PanelSection title="تعرفه خدمات">
          {legacyOnlineVisit ? (
            <StateBlock
              icon={Info}
              text="شما از اعضای سرویس ویزیت آنلاین قدیمی پذیرش۲۴ هستید. برای ویرایش با پشتیبانی ارتباط بگیرید."
              action="تماس با پشتیبانی"
              onAction={() => window.open(SUPPORT_URL, '_blank', 'noopener,noreferrer')}
            />
          ) : !services || (inPerson && paymentQuery.isLoading) ? (
            servicesQuery.isError ? (
              <StateBlock icon={AlertTriangle} text="خطا در بارگذاری لیست خدمات" action="تلاش دوباره" onAction={() => servicesQuery.refetch()} />
            ) : (
              <RowsSkeleton rows={2} />
            )
          ) : services.length === 0 ? (
            <StateBlock icon={CalendarDays} text="برای مرکز انتخابی شما هیچ خدمتی یافت نشد." />
          ) : (
            <ul className="flex flex-col gap-3 p-4 pt-2">
              {services.map(service => (
                <li key={String(service.service_id ?? service.alias_title)} className="flex flex-col gap-3 rounded-xl border border-black/[0.08] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    <div className="break-words text-[15px] font-semibold leading-6 text-[#222]">{service.alias_title}</div>
                    <dl className="m-0 flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="shrink-0 text-[13px] text-[#767c86]">تعرفه</dt>
                        <dd className="m-0 text-[14px] font-medium tabular-nums text-[#222]">
                          {service.free_price != null && service.free_price > 0 ? formatTomanRial(service.free_price) : 'تعیین نشده'}
                        </dd>
                      </div>
                      {inPerson && (
                        <div className="flex items-baseline justify-between gap-3">
                          <dt className="shrink-0 text-[13px] text-[#767c86]">پرداخت آنلاین</dt>
                          <dd className={classNames('m-0 text-[14px]', paymentOnlineActive === true ? 'font-semibold text-emerald-600' : 'font-medium text-[#767c86]')}>
                            {paymentOnlineActive === true ? 'فعال' : paymentOnlineActive === false ? 'غیرفعال' : 'تعیین نشده'}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(service)}
                    className="flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-primary text-[14px] font-medium text-primary transition-colors duration-150 active:bg-primary/10 sm:w-auto sm:min-w-[140px]"
                  >
                    <Pencil size={16} strokeWidth={1.8} aria-hidden />
                    ویرایش
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>
      </>
    );
  }

  return (
    <div className={`mx-auto flex min-h-full w-full max-w-xl flex-col gap-3 px-4 pb-28 pt-3 ${SETTINGS_PAGE_BG}`} dir="rtl">
      {content}
      {editing && selectedCenter && (
        <EditCostModal
          key={String(editing.service_id)}
          onClose={() => setEditing(null)}
          centerId={selectedCenter.id}
          centerTypeId={selectedCenter.type_id}
          serviceId={editing.service_id}
          serviceAlias={editing.alias_title}
          initialFreePrice={editing.free_price}
          serviceTypeId={editing.service_type_id ?? serviceTypeId}
          doctorId={userId ? Number(userId) : undefined}
        />
      )}
    </div>
  );
};

const formatTomanRial = (rial: number) => formatToman(Math.round(rial / 10));

export default TariffsPage;
