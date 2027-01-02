import { useEffect, useRef, type InputHTMLAttributes } from 'react';

/** A checkbox that can also show "some, not all". */
export function Checkbox({ partly = false, ...props }: InputHTMLAttributes<HTMLInputElement> & { partly?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partly;
  }, [partly]);
  return <input ref={ref} type="checkbox" className="h-5 w-5 shrink-0 cursor-pointer accent-brand" {...props} />;
}
