import { useMutation } from '@tanstack/react-query';
import { useToast } from '@/src/components/feedback/Toasts';
import { errorMessage } from '@/src/services/errors';

/**
 * A mutation that reports its result as a message. Every simulated action in the app uses it, so
 * success and failure look the same everywhere.
 */
export function useAction<TInput, TResult>({
  run,
  success,
  failureTitle = 'That did not work',
  onSuccess,
}: {
  run: (input: TInput) => Promise<TResult>;
  success: (result: TResult, input: TInput) => { title: string; description?: string };
  failureTitle?: string;
  onSuccess?: (result: TResult, input: TInput) => void;
}) {
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: run,
    onSuccess: (result, input) => {
      pushToast({ tone: 'success', ...success(result, input) });
      onSuccess?.(result, input);
    },
    onError: (error) => pushToast({ tone: 'danger', title: failureTitle, description: errorMessage(error) }),
  });
}
