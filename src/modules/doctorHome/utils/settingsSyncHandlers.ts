import {
  autoReplyKey,
  chatSmsKey,
  createQuickReply,
  deleteQuickReply,
  lifecycleKey,
  quickRepliesKey,
  saveSmartIntake,
  setChatSms,
  setClinicalCopilot,
  setVoiceCall,
  updateAutoReply,
  updateLifecycle,
  updateQuickReply,
  voiceCallKey,
  type AutoReplySettings,
  type IntakePlaybook,
  type LifecycleValues,
  type QuickReply,
} from '../apis/chatSettings';
import { secretaryNumberKey, updateSecretaryNumber } from '../apis/secretaryNumber';
import {
  bankAccountsKey,
  deleteBankAccount,
  disableRecurringSettlement,
  enableRecurringSettlement,
  recurringKey,
  setSettlementSms,
  type BankAccount,
  type RecurringSettlement,
} from '../apis/paymentSettings';
import { secureCallKey, setSecureCallOnServer, withSecureCall, type VisitChannel } from '../apis/secureCall';
import {
  notificationPreferencesQueryKey,
  updateNotificationPreferences,
  type NotificationPreferences,
  type NotificationPreferencesPatch,
} from '@/common/apis/services/notifications/inbox';
import { authMeQueryKey } from '../apis/doctorAccount';
import axios from 'axios';
import { defineSync } from './settingsSync';

/**
 * Every change a settings screen can make, registered in one place so the queue (settingsSync) can send it from
 * anywhere in the app and redraw it over fresh data. `targets` must be idempotent: applying a change twice gives
 * the same data as applying it once.
 */

type Account = { id: string; type: 'userid' | 'centerid' };

/* ---- گفت‌وگو ---- */

export const syncCopilot = defineSync<{ enabled: boolean }>('chat.copilot', {
  run: ({ enabled }) => setClinicalCopilot(enabled),
  targets: ({ enabled }) => [{ key: autoReplyKey, apply: (d: AutoReplySettings) => ({ ...d, clinical_copilot_enabled: enabled }) }],
});
export const syncVoiceCall = defineSync<{ on: boolean }>('chat.voiceCall', {
  run: ({ on }) => setVoiceCall(on),
  targets: ({ on }) => [{ key: voiceCallKey, apply: () => on }],
});
export const syncChatSms = defineSync<{ on: boolean }>('chat.sms', {
  run: ({ on }) => setChatSms(on),
  targets: ({ on }) => [{ key: chatSmsKey, apply: () => on }],
});
export const syncAutoReply = defineSync<AutoReplySettings>('chat.autoReply', {
  run: payload => updateAutoReply(payload),
  targets: payload => [{ key: autoReplyKey, apply: (d: AutoReplySettings) => ({ ...d, ...payload }) }],
});
export const syncLifecycle = defineSync<LifecycleValues>('chat.lifecycle', {
  run: payload => updateLifecycle(payload),
  targets: payload => [
    { key: lifecycleKey, apply: (d: { defaults?: LifecycleValues; global?: LifecycleValues }) => ({ ...d, global: { ...(d?.global ?? d?.defaults ?? {}), ...payload } }) },
  ],
});
export const syncSmartIntake = defineSync<{ on: boolean; playbook: IntakePlaybook }>('chat.smartIntake', {
  run: ({ on, playbook }) => saveSmartIntake(on, playbook),
  targets: ({ on, playbook }) => [
    { key: autoReplyKey, apply: (d: AutoReplySettings) => ({ ...d, smart_intake_enabled: on }) },
    { key: [...autoReplyKey, 'smart'], apply: (d: any) => ({ ...d, smart_intake_enabled: on, smart_intake_playbook: playbook }) },
  ],
});
export const syncSecureCall = defineSync<{ on: boolean }>('chat.secureCall', {
  run: ({ on }) => setSecureCallOnServer(on),
  targets: ({ on }) => [{ key: secureCallKey, apply: (d: VisitChannel[]) => withSecureCall(d, on) }],
});

/* پاسخ‌های سریع */
export const syncQuickReplyCreate = defineSync<{ tempId: number; shortcut: string; content: string }>('chat.quickReply.create', {
  run: ({ shortcut, content }) => createQuickReply({ shortcut, content }),
  targets: ({ tempId, shortcut, content }) => [
    { key: quickRepliesKey, apply: (d: QuickReply[]) => (d.some(item => item.id === tempId) ? d : [...d, { id: tempId, shortcut, content }]) },
  ],
});
export const syncQuickReplyUpdate = defineSync<{ id: number; shortcut: string; content: string }>('chat.quickReply.update', {
  run: ({ id, shortcut, content }) => updateQuickReply(id, { shortcut, content }),
  targets: ({ id, shortcut, content }) => [
    { key: quickRepliesKey, apply: (d: QuickReply[]) => d.map(item => (item.id === id ? { ...item, shortcut, content } : item)) },
  ],
});
export const syncQuickReplyDelete = defineSync<{ id: number }>('chat.quickReply.delete', {
  run: ({ id }) => deleteQuickReply(id),
  targets: ({ id }) => [{ key: quickRepliesKey, apply: (d: QuickReply[]) => d.filter(item => item.id !== id) }],
});

/* ---- اعلان‌ها ---- */

export const syncNotificationPrefs = defineSync<NotificationPreferencesPatch>('notif.prefs', {
  run: patch => updateNotificationPreferences(patch),
  targets: patch => [
    {
      key: notificationPreferencesQueryKey,
      apply: (p: NotificationPreferences) => ({
        ...p,
        push_paused: patch.push_paused ?? p.push_paused,
        quiet_hours: patch.quiet_hours !== undefined ? patch.quiet_hours : p.quiet_hours,
      }),
    },
  ],
});

/* ---- منشی و رمز ---- */

export const syncSecretaryNumber = defineSync<{ number: string }>('secretary.save', {
  run: ({ number }) => updateSecretaryNumber(number),
  targets: ({ number }) => [{ key: secretaryNumberKey, apply: () => number }],
});
export const syncPasswordRemove = defineSync<Record<string, never>>('password.remove', {
  run: () => axios.post('https://apigw.paziresh24.com/gozargah/removepassword', undefined, { withCredentials: true }),
  targets: () => [{ key: authMeQueryKey, apply: (d: Record<string, unknown>) => ({ ...d, is_static_password_enabled: false }) }],
});

/* ---- پرداخت ---- */

export const syncDeleteBankAccount = defineSync<{ account: Account; accountId: number | string }>('pay.deleteAccount', {
  run: ({ accountId }) => deleteBankAccount(accountId),
  targets: ({ account, accountId }) => [
    { key: bankAccountsKey(account), apply: (d: BankAccount[]) => d.filter(item => item.accountid !== accountId) },
    { key: recurringKey(account), apply: (d: RecurringSettlement | null) => (d && d.accountid === accountId ? null : d) },
  ],
});
export const syncEnableSettlement = defineSync<{ account: Account; accountId: number | string; iban?: string; payment_number?: string | null }>(
  'pay.settlement.enable',
  {
    run: ({ accountId }) => enableRecurringSettlement(accountId),
    targets: ({ account, accountId, iban, payment_number }) => [
      { key: recurringKey(account), apply: (d: RecurringSettlement | null) => (d?.accountid === accountId ? d : { accountid: accountId, iban, payment_number, metadata: { sms_alert: false } }) },
    ],
  },
);
export const syncDisableSettlement = defineSync<{ account: Account; accountId: number | string }>('pay.settlement.disable', {
  run: ({ accountId }) => disableRecurringSettlement(accountId),
  targets: ({ account }) => [{ key: recurringKey(account), apply: () => null }],
});
export const syncSettlementSms = defineSync<{ account: Account; settlementRequestId: number | string; on: boolean }>('pay.settlement.sms', {
  run: ({ settlementRequestId, on }) => setSettlementSms(settlementRequestId, on),
  targets: ({ account, on }) => [
    { key: recurringKey(account), apply: (d: RecurringSettlement | null) => (d ? { ...d, metadata: { ...(d.metadata ?? {}), sms_alert: on } } : d) },
  ],
});
