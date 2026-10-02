import { InputHTMLAttributes, useRef } from 'react';
import Text from '../text/text';

interface MessageBoxProps extends InputHTMLAttributes<HTMLTextAreaElement> {
  className?: string;
  submitText?: string;
  submitHandled?: (value: string) => void;
  isLoading?: boolean;
  height?: string;
}

export const MessageBox = (props: MessageBoxProps) => {
  const { height = '3rem', submitText, submitHandled, isLoading = false, className, ...inputProps } = props;
  const ref = useRef<any>();

  const inputHandled = () => {
    const element = ref.current;
    element.style.height = height;
    element.style.height = element.scrollHeight + 'px';
  };

  return (
    <>
      <div className="relative flex items-center">
        <textarea
          ref={ref}
          data-field-action={submitText ? 'left' : undefined}
          style={{ height: height }}
          className="patient-field-control h-full pl-14 no-scroll resize-none bg-transparent flex w-full appearance-none border !border-slate-300 items-center"
          {...inputProps}
          onInput={inputHandled}
        />
        {submitText && (
          <Text
            onClick={() => {
              submitHandled && submitHandled(ref.current.value! ?? '');
            }}
            fontSize="sm"
            fontWeight="medium"
            className="ml-3 text-[#0077db] cursor-pointer absolute left-0"
          >
            {submitText}
          </Text>
        )}
      </div>
    </>
  );
};
export default MessageBox;
