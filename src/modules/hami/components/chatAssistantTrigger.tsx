import SparkleIcon from '@/common/components/icons/sparkle';
import { VARDAST_NAME } from '@/modules/hami/components/chatAssistantTypography';

/** ظاهر تب دستگیره — بدون هندلر؛ کلیک روی لایه والد */
export const ChatAssistantTriggerVisual = () => (
  <span className="vardast-trigger-tab relative flex w-[40px] cursor-grab flex-col items-center gap-2 rounded-l-2xl border border-r-0 border-slate-200 bg-white py-4 shadow-sm transition-transform active:scale-[0.97] active:cursor-grabbing md:hover:-translate-x-0.5">
    <span className="absolute inset-y-3 right-0 w-0.5 rounded-full bg-primary" aria-hidden />
    <SparkleIcon className="vardast-trigger-sparkle h-4 w-4 text-primary" />
    <span className="text-[13px] font-bold text-primary [writing-mode:vertical-rl]">{VARDAST_NAME}</span>
  </span>
);

export default ChatAssistantTriggerVisual;
