import Button from '@/common/components/atom/button/button';
import Card from '@/common/components/atom/card/card';
import Text from '@/common/components/atom/text/text';
import ChevronIcon from '@/common/components/icons/chevron';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { ReactNode } from 'react';
import { ProfileIcon } from '../ProfileIcon';

interface ServiceCardProps {
  kind?: 'presence';
  header?: {
    icon?: ReactNode;
    title: string;
    badge?: ReactNode;
    hint?: ReactNode;
    description?: string;
  };
  body?: {
    description: Array<string | undefined>;
    /** New app: Airbnb-style key facts (icon + short title + one grey line) instead of the description list. */
    highlights?: { icon: ReactNode; title: string; text?: string }[];
  };
  alert?: ReactNode;
  footer?: {
    component?: ReactNode;
    actions?: {
      text: string;
      onClick: () => void;
      loading?: boolean;
      disabled?: boolean;
      bookingCta?: boolean;
      hint?: ReactNode;
      icon?: ReactNode;
      className?: string;
    }[];
  };
}

export const ServiceCard = (props: ServiceCardProps) => {
  const { header, footer, body, alert } = props;
  const isApp = useIsNewAppShell();
  const isAppPresence = isApp && props.kind === 'presence';
  const highlights = isApp ? body?.highlights?.filter(item => item.title) : undefined;
  return (
    <Card data-app-service-card={isAppPresence ? '' : undefined} className="!p-0 !py-4 space-y-3 !rounded-none md:!rounded-lg">
      {header && (
        <div className="flex items-center justify-between gap-2 px-4 pb-4 border-b-2 border-slate-100">
          <div className="flex items-center flex-wrap gap-2">
            {isAppPresence ? <span data-service-icon=""><ProfileIcon name="hospital" /></span> : header.icon}
            <div>
            <Text fontWeight="bold" fontSize="sm">
              {isAppPresence ? 'نوبت حضوری در مطب' : header.title}
            </Text>
            {isApp && header.description && <p className="text-[12px] leading-5 text-slate-500">{header.description}</p>}
            </div>
            {header.badge}
          </div>
          {header.hint && (
            <Text fontWeight="semiBold" fontSize="sm" className="shrink-0">
              {header.hint}
            </Text>
          )}
        </div>
      )}
      {highlights && highlights.length > 0 ? (
        <ul className="flex flex-col gap-4 px-4 py-1">
          {highlights.map(item => (
            <li key={item.title} className="flex items-start gap-4">
              <span className="mt-0.5 shrink-0 text-primary">{item.icon}</span>
              <div className="flex flex-col gap-0.5">
                <span className="text-[14px] leading-6 text-[#1f2937]">{item.title}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : body && body.description?.length > 0 && (
        <ul className="flex flex-col px-3 py-1 mx-4 space-y-1 border-r-2 border-slate-200">
          {body.description?.map(item => (
            <li key={item}>
              <Text fontSize="sm" dangerouslySetInnerHTML={{ __html: item ?? '' }} />
            </li>
          ))}
        </ul>
      )}
      {alert && <div className="px-4">{alert}</div>}
      {footer && (
        <div className="px-4">
          {footer.actions?.map((action, index) => (
            <Button
              block
              key={index}
              loading={action.loading}
              disabled={action.disabled}
              data-profile-booking-cta={action.bookingCta ? 'presence' : undefined}
              {...(action.icon && { icon: action.icon })}
              onClick={action.onClick}
              className={action.className ?? ''}
            >
              <div className="flex items-center justify-between w-full">
                <Text>{action.text}</Text>
                <div className={isApp ? 'hidden' : 'flex items-center space-s-3'}>
                  {action.hint && <Text>{action.hint}</Text>}
                  <ChevronIcon dir="left" />
                </div>
              </div>
            </Button>
          ))}
          {footer && footer.component}
        </div>
      )}
    </Card>
  );
};

export default ServiceCard;
