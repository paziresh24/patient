import { splunkInstance } from '@/common/services/splunk';

type DoctorHomeFeature =
  | 'stat_satisfaction'
  | 'stat_appointments'
  | 'stat_page_view'
  | 'stat_wallet'
  | 'stat_performance'
  | 'growth_path_step'
  | 'growth_path_action'
  | 'online_visit_toggle'
  | 'online_visit_widget_confirm'
  | 'online_visit_guard_blocked'
  | 'online_visit_guard_sheet_close'
  | 'online_visit_guard_chat_click'
  | 'online_visit_cancel_books'
  | 'online_visit_actions_open'
  | 'clinic_actions_open'
  | 'clinic_picker_select'
  | 'appointments_see_all'
  | 'reviews_see_all'
  | 'notification_click'
  | 'tools_see_all'
  | 'tools_browse'
  | 'widget_open'
  | 'widget_subscription_cancel'
  | 'widget_subscriptions_toggle'
  | 'widget_subscriptions_close'
  | 'view_mode_switch'
  | 'shortcut_workhours'
  | 'shortcut_vacation'
  | 'shortcut_tariff'
  | 'shortcut_booking_settings'
  | 'shortcut_notifications'
  | 'push_enable_click'
  | 'push_enable_result'
  | 'quick_action'
  | 'quick_suggestion_view'
  | 'quick_suggestion_dismiss'
  | 'quick_vacation_submit';

export const sendDoctorHomeEvent = (
  userId: string | undefined,
  feature: DoctorHomeFeature,
  metaData?: Record<string, unknown>,
) => {
  if (!userId) return;

  splunkInstance('dashboard').sendEvent({
    group: 'launcher_statistics',
    type: 'widget_features',
    event: {
      feature,
      user_id: userId,
      is_doctor: true,
      meta_data: metaData,
    },
  });
};
