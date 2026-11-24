import classNames from '@/common/utils/classNames';
import type { HamdastCatalogApp } from '@/modules/hamdast/apis/appList';
import { ds } from '../../designSystem';
import { dsFocusRing } from '../../utils/a11y';
import { subscriptionStatusLine, type MyWidgetSubscription } from '../../widgetSubscriptions/api';
import { RowChevron, getCapabilityTitle, WidgetAppIcon } from './widgetListRow';

export const ActiveWidgetRow = ({
  app,
  onClick,
  isLast,
  isFirst,
  widgetShell = false,
  subscription = null,
  onCancelSubscription,
}: {
  app: HamdastCatalogApp;
  onClick: () => void;
  isLast?: boolean;
  isFirst?: boolean;
  widgetShell?: boolean;
  /** this widget's running subscription: its status replaces the caption, with a way to cancel it */
  subscription?: MyWidgetSubscription | null;
  onCancelSubscription?: (sub: MyWidgetSubscription) => void;
}) => {
  const title = app.title?.trim() || app.app_key;
  const caption = subscription ? subscriptionStatusLine(subscription) : getCapabilityTitle(app);
  const showCaption = caption !== title;
  const pad = widgetShell ? 'px-5 py-3.5' : ds.layout.rowPadding;

  return (
    <div
      className={classNames(
        'flex w-full items-center',
        isFirst && (widgetShell ? 'border-t border-slate-50' : 'border-t border-slate-100'),
        !isLast && (widgetShell ? 'border-b border-slate-50' : 'border-b border-slate-100'),
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className={classNames('flex min-w-0 flex-1 items-center gap-3 text-start', ds.motion.listRow, pad)}
      >
        <span className={classNames('h-10 w-10 overflow-hidden', ds.icon.containerAction, ds.radius.inner)}>
          <WidgetAppIcon app={app} size="compact" />
        </span>
        <span className="min-w-0 flex-1">
          <p className={ds.type.cardTitle}>{title}</p>
          {showCaption ? <p className={classNames(ds.type.caption, 'mt-0.5 line-clamp-1')}>{caption}</p> : null}
        </span>
        {subscription && onCancelSubscription ? null : <RowChevron />}
      </button>
      {subscription && onCancelSubscription ? (
        <button
          type="button"
          onClick={() => onCancelSubscription(subscription)}
          className={classNames('me-3 shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 active:bg-red-50', dsFocusRing)}
        >
          لغو اشتراک
        </button>
      ) : null}
    </div>
  );
};
