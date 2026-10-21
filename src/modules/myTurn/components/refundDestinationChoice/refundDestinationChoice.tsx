import Text from '@/common/components/atom/text/text';
import classNames from '@/common/utils/classNames';
import { RefundDestination, RefundDestinationChoiceState } from '@/modules/myTurn/hooks/useRefundDestinationChoice';

interface RefundDestinationChoiceProps {
  choice: RefundDestinationChoiceState;
}

/** «مبلغ به کجا برگردد؟» — shown in the cancel modal only when `choice.showChoice`. */
export const RefundDestinationChoice = ({ choice }: RefundDestinationChoiceProps) => {
  if (!choice.showChoice) return null;

  const items: { id: RefundDestination; title: string; hint: string }[] = [
    {
      id: 'original_rail',
      title: `برگشت به ${choice.railLabel}`,
      hint: `وجه پرداختی به ${choice.railLabel} شما مسترد می‌شود.`,
    },
    {
      id: 'wallet',
      title: 'برگشت به کیف پول',
      hint: 'وجه پرداختی همان لحظهٔ لغو به کیف پول شما برمی‌گردد و برای نوبت بعدی قابل استفاده است.',
    },
  ];

  return (
    <div className="mb-4 flex flex-col gap-2" data-testid="refund-destination-choice">
      <Text fontSize="sm" fontWeight="bold">
        مبلغ پرداختی به کجا برگردد؟
      </Text>
      {items
        .filter(item => choice.options.includes(item.id))
        .map(item => {
          const isSelected = choice.selected === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => choice.setSelected(item.id)}
              data-testid={`refund-destination-${item.id}`}
              className={classNames(
                'flex w-full items-start space-s-3 rounded-xl border px-3 py-2.5 text-right transition-colors',
                isSelected ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-slate-300',
              )}
            >
              <span
                className={classNames(
                  'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                  isSelected ? 'border-primary' : 'border-slate-300',
                )}
              >
                {isSelected && <span className="h-2 w-2 rounded-full bg-primary" />}
              </span>
              <span className="flex flex-col">
                <span className={classNames('text-sm font-medium leading-6', isSelected ? 'text-primary' : 'text-slate-700')}>
                  {item.title}
                </span>
                <span className="text-xs leading-5 text-slate-500">{item.hint}</span>
              </span>
            </button>
          );
        })}
    </div>
  );
};

export default RefundDestinationChoice;
