import classNames from '@/common/utils/classNames';

interface CountdownDigitsProps {
  /** functions/openingQueue.ts formatUntil: «۰۱:۲۳» */
  value: string;
  /** read by a screen reader instead of the digits, which change every second */
  label: string;
  size?: 'md' | 'lg';
  /** the last seconds: the digits take the primary colour */
  urgent?: boolean;
}

const sizes = {
  md: { tile: 'w-8 h-10 text-xl rounded-lg', separator: 'w-3 h-10 text-xl' },
  lg: { tile: 'w-12 h-16 text-4xl rounded-xl', separator: 'w-5 h-16 text-4xl' },
};

/**
 * A countdown in fixed tiles: a digit that changes drops into its tile, the others stay still, and the width
 * never moves (no layout shift from one second to the next). Each pair of tiles has its unit under it: without
 * them «۰۸:۱۳» below a row of clock times («۸:۰۰ ۸:۰۱ ۸:۰۲») is read as one more clock time.
 */
export const CountdownDigits = ({ value, label, size = 'lg', urgent }: CountdownDigitsProps) => {
  const [minutes = '', seconds = ''] = value.split(':');
  const pair = (digits: string, unit: string) => (
    <span className="flex flex-col items-center gap-1">
      <span className="flex gap-1">
        {digits.split('').map((char, index) => (
          <span
            key={`tile-${index}`}
            aria-hidden
            className={classNames('relative overflow-hidden bg-white border border-slate-200', sizes[size].tile)}
          >
            <span
              key={char}
              className="absolute inset-0 flex items-center justify-center animate-opening-queue-digit motion-reduce:animate-none"
            >
              {char}
            </span>
          </span>
        ))}
      </span>
      <span aria-hidden dir="rtl" className="text-xs font-normal text-slate-500">
        {unit}
      </span>
    </span>
  );

  return (
    <div
      dir="ltr"
      role="timer"
      aria-label={label}
      className={classNames(
        'flex items-start justify-center gap-1 font-bold tabular-nums transition-colors duration-300',
        urgent ? 'text-primary' : 'text-slate-800',
      )}
      data-testid="opening-queue-countdown"
    >
      {pair(minutes, 'دقیقه')}
      <span aria-hidden className={classNames('flex items-center justify-center opacity-40', sizes[size].separator)}>
        :
      </span>
      {pair(seconds, 'ثانیه')}
    </div>
  );
};

export default CountdownDigits;
