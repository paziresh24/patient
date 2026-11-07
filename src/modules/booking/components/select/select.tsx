import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading/loading';
import Text from '@/common/components/atom/text';
import classNames from '@/common/utils/classNames';
import { ReactNode } from 'react';

interface SelectProps {
  selected: boolean;
  onSelect: () => void;
  title: string;
  subTitle?: string;
  topTitle?: string;
  isLoading?: boolean;
  actionText?: string;
  action?: () => void;
  actionIcon?: ReactNode;
  children?: ReactNode;
  className?: string;
  titleClassName?: string;
  /** Extra rows inside the same card, under the title row (no separate box). */
  footer?: ReactNode;
  /** Show the action as its icon only (the text stays as its accessible name). */
  actionIconOnly?: boolean;
}

export const Select = (props: SelectProps) => {
  const { onSelect, selected, subTitle, topTitle, title, isLoading, action, actionText, actionIcon, children, className, titleClassName, footer, actionIconOnly } =
    props;
  return (
    <div
      className={classNames(
        'cursor-pointer flex flex-col border border-solid transition-all border-slate-200 rounded-lg',
        {
          '!border-primary': selected,
        },
        className,
      )}
      onClick={!selected ? onSelect : undefined}
    >
      <div className="flex items-center justify-between w-full p-4">
        <div className="flex items-center space-s-3">
          <div
            className={classNames(
              'w-5 flex justify-center items-center h-5 rounded-full border border-solid border-slate-200 transition-all',
              {
                '!border-primary bg-primary': selected,
              },
            )}
          >
            {selected && (
              <svg width="10" height="8" viewBox="0 0 10 8" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M9.10914 0.745967C9.41448 1.02586 9.4351 1.50029 9.15521 1.80563L4.20521 7.20563C4.06698 7.35642 3.87315 7.44421 3.66864 7.44866C3.46412 7.4531 3.26666 7.37381 3.12201 7.22916L0.872014 4.97916C0.57912 4.68627 0.57912 4.2114 0.872014 3.9185C1.16491 3.62561 1.63978 3.62561 1.93267 3.9185L3.62878 5.61461L8.04948 0.792039C8.32937 0.4867 8.8038 0.466073 9.10914 0.745967Z"
                  fill="white"
                ></path>
              </svg>
            )}
          </div>
          <div className="flex flex-col space-y-1">
            {topTitle && <Text fontSize="sm">{topTitle}</Text>}
            {isLoading && <Loading width={20} height={20} />}
            {!isLoading && (
              <Text fontWeight="bold" fontSize="sm" className={classNames(titleClassName)}>
                {title}
              </Text>
            )}
            {subTitle && <Text fontSize="sm">{subTitle}</Text>}
          </div>
        </div>

        {actionText && actionIconOnly && (
          <button
            type="button"
            aria-label={actionText}
            title={actionText}
            className="grid w-8 h-8 rounded-full place-content-center text-slate-500 hover:bg-slate-100"
            onClick={e => {
              e.stopPropagation();
              action && action();
            }}
          >
            {actionIcon}
          </button>
        )}
        {actionText && !actionIconOnly && (
          <Button
            variant="text"
            icon={actionIcon}
            className="text-xs text-slate-700"
            size="sm"
            onClick={e => {
              e.stopPropagation();
              action && action();
            }}
          >
            {actionText}
          </Button>
        )}
      </div>
      {footer}
      {children && <div className="p-4 border-t border-slate-200">{children}</div>}
    </div>
  );
};

export default Select;
