import { SettingsRadio } from '@/common/components/settings/settingsList';
import { useRouter } from 'next/router';
import { MapPin, Search, Users, Video, type LucideIcon } from 'lucide-react';
import classNames from '@/common/utils/classNames';
import { useCallback, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import fa from '../messages.fa.json';
import { t } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import { extractOvGuardConflictMessage } from '../utils/books';
import { buildCenterRows, filterCenterRows } from '../utils/centerStatus';
import type { CenterRowItem, CenterWithBookingStatus } from '../utils/centerStatus';
import { enableOnlineVisit } from '../utils/enableOnlineVisit';
import type { OnlineVisitEnableResult } from '../utils/enableOnlineVisit';
import { OvGuardDialog, type GuardBlocked } from './ovGuardDialog';
import { PanelIcon } from '../../../components/ui';
import { Field, Section, Spinner, SubScreen } from './ui';

const toastText = fa.centerStatus.toast;

const rowIcon = (item: CenterRowItem): LucideIcon => {
  if (item.kind === 'all') return Users;
  if (item.isOnline) return Video;
  return MapPin;
};

/** «نمایش نوبت‌ها»: the centers (all + each), booking-status hints with their actions, search over many centers. */
export const CentersScreen = () => {
  const router = useRouter();
  const {
    centers,
    centersWithStatus,
    selectedCenter,
    setSelectedCenter,
    closeScreen,
    refreshCentersStatus,
  } = useMyPatients();
  const [search, setSearch] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [guardBlocked, setGuardBlocked] = useState<GuardBlocked | null>(null);

  const rows = useMemo(() => buildCenterRows({ centers, centersWithStatus, selectedCenter }), [centers, centersWithStatus, selectedCenter]);
  const visible = useMemo(() => filterCenterRows(rows, search), [rows, search]);

  const showGuardBlocked = useCallback((res: Extract<OnlineVisitEnableResult, { blocked: true }>) => {
    setGuardBlocked({ openCount: res.openCount, chats: res.chats });
    return res.openCount;
  }, []);

  const resolveStatusCenter = (itemId: string): CenterWithBookingStatus | undefined =>
    centersWithStatus.find(c => String(c.id) === itemId);

  /** quick activation from the row: an open unanswered chat = the chats sheet, nothing changed */
  const handleOnlineToggle = async (itemId: string) => {
    const center = resolveStatusCenter(itemId);
    if (!center || pendingId) return;
    setPendingId(itemId);
    const userCenterId = center.user_center_id ?? center.id;
    try {
      const res = await enableOnlineVisit(userCenterId);
      if (res.blocked) {
        showGuardBlocked(res);
        return;
      }
      // read-back سرور ملاک است — نه مقدار درخواستی
      if (res.canBooking === 1) toast.success(toastText.activationSuccess);
      else toast.error(toastText.activationError);
    } catch (err) {
      toast.error(extractOvGuardConflictMessage(err) ?? toastText.activationError);
    } finally {
      setPendingId(null);
      refreshCentersStatus();
    }
  };

  /** combo (activation + workhour): false = the guard sheet opened (stay on the page); true = navigate */
  const handleOnlineCombo = async (itemId: string): Promise<boolean | undefined> => {
    const center = resolveStatusCenter(itemId);
    if (!center || pendingId) return undefined;
    setPendingId(itemId);
    const userCenterId = center.user_center_id ?? center.id;
    toast(toastText.comboActivationPending, { duration: 2500 });
    try {
      // awaited: navigating before the result would hide the chats sheet for good
      const res = await enableOnlineVisit(userCenterId);
      if (res.blocked) {
        showGuardBlocked(res);
        return false;
      }
      if (res.canBooking !== 1) toast.error(toastText.activationError);
      return true;
    } catch (err) {
      toast.error(extractOvGuardConflictMessage(err) ?? toastText.activationError);
      return true;
    } finally {
      setPendingId(null);
      refreshCentersStatus();
    }
  };

  const navigate = (href: string, sameTab?: boolean) => {
    if (/^https?:\/\//.test(href)) {
      if (sameTab) window.location.href = href;
      else window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    void router.push(href);
  };

  const runAction = async (item: CenterRowItem) => {
    const action = item.action;
    if (!action || pendingId === item.id) return;
    if (action.kind === 'online_toggle') {
      await handleOnlineToggle(item.id);
      return;
    }
    if (action.kind === 'combo') {
      const stay = (await handleOnlineCombo(item.id)) === false;
      if (!stay && action.href) navigate(action.href, action.sameTab);
      return;
    }
    if (action.href) navigate(action.href, action.sameTab);
  };

  const pick = (item: CenterRowItem) => {
    if (!item.selectable || item.selectValue == null) return;
    setSelectedCenter(item.selectValue);
    closeScreen();
  };

  return (
    <SubScreen title="نمایش نوبت‌ها" onBack={closeScreen}>
      {rows.length > 5 && (
        <Section>
          <Field
            value={search}
            onValueChange={setSearch}
            placeholder={t('center', 'searchPlaceholder')}
            aria-label={t('center', 'searchPlaceholder')}
            end={<Search size={18} strokeWidth={1.8} aria-hidden />}
          />
        </Section>
      )}

      {visible.length === 0 ? (
        search.trim() ? (
          <Section>
            <p className="px-4 py-6 text-center text-[14px] text-[#767c86]">{t('center', 'searchNoResults')}</p>
          </Section>
        ) : null
      ) : (
        <Section>
          {visible.map(item => {
            const action = item.action;
            const pending = pendingId === item.id;
            // nelson: the whole card is the target — a selectable row selects, a virtual row runs its own action
            const cardClickable = item.selectable || Boolean(action);
            const onCard = () => (item.selectable ? pick(item) : void runAction(item));
            return (
              <div
                key={item.id}
                role={cardClickable ? 'button' : undefined}
                tabIndex={cardClickable ? 0 : undefined}
                onClick={cardClickable ? onCard : undefined}
                onKeyDown={cardClickable ? event => (event.key === 'Enter' || event.key === ' ') && onCard() : undefined}
                className={classNames(
                  'flex flex-col gap-1 border-t border-black/[0.06] px-4 py-3 first:border-t-0',
                  cardClickable && 'cursor-pointer transition-colors duration-150 active:bg-gray-50',
                )}
              >
                {/* head: label … action button (nelson: both on the same line), then the hint under it */}
                <div className="flex min-h-[40px] items-center gap-3">
                  <PanelIcon icon={rowIcon(item)} />
                  <span className="min-w-0 flex-1 break-words text-[15px] font-medium leading-6 text-[#222]">{item.label}</span>
                  {action ? (
                    <button
                      type="button"
                      disabled={pending}
                      aria-busy={pending || undefined}
                      onClick={event => {
                        event.stopPropagation();
                        void runAction(item);
                      }}
                      className={classNames(
                        'flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors duration-150 disabled:opacity-60',
                        action.tone === 'primary' ? 'border-primary bg-primary text-white' : 'border-primary bg-white text-primary',
                      )}
                    >
                      {pending ? <Spinner className="h-4 w-4" /> : null}
                      {action.label}
                    </button>
                  ) : null}
                  {item.selectable ? <SettingsRadio checked={Boolean(item.isSelected)} /> : null}
                </div>
                {item.hint ? <p className="ps-[52px] text-[12.5px] leading-5 text-[#767c86]">{item.hint}</p> : null}
              </div>
            );
          })}
        </Section>
      )}

      <OvGuardDialog blocked={guardBlocked} onDismiss={() => setGuardBlocked(null)} />
    </SubScreen>
  );
};
