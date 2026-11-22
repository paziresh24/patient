import Button from '@/common/components/atom/button/button';
import Card from '@/common/components/atom/card/card';
import Text from '@/common/components/atom/text/text';
import ChevronIcon from '@/common/components/icons/chevron';
import { ReactNode } from 'react';

interface ServiceCardProps {
  header?: {
    icon?: ReactNode;
    title: string;
    badge?: ReactNode;
    hint?: ReactNode;
  };
  /** above the description: what the card has to say first (the opening queue's status line) */
  top?: ReactNode;
  body?: {
    description: Array<string | undefined>;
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
      variant?: 'primary' | 'secondary';
    }[];
  };
}

export const ServiceCard = (props: ServiceCardProps) => {
  const { header, footer, body, alert, top } = props;
  return (
    <Card className="!p-0 !py-4 space-y-3 !rounded-none md:!rounded-lg">
      {header && (
        <div className="flex items-center justify-between gap-2 px-4 pb-4 border-b-2 border-slate-100">
          <div className="flex items-center flex-wrap gap-2">
            {header.icon}
            <Text fontWeight="bold" fontSize="sm">
              {header.title}
            </Text>
            {header.badge}
          </div>
          {header.hint && (
            <Text fontWeight="semiBold" fontSize="sm" className="shrink-0">
              {header.hint}
            </Text>
          )}
        </div>
      )}
      {top && <div className="px-4">{top}</div>}
      {body && body.description?.length > 0 && (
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
              variant={action.variant}
              onClick={action.onClick}
              className={action.className ?? ''}
            >
              <div className="flex items-center justify-between w-full">
                <Text>{action.text}</Text>
                <div className="flex items-center space-s-3">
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
