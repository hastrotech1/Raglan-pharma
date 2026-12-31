import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Keeps the open order in the address (?order=...), so links and the Back button work in queues. */
export function useSelectedOrder(): [string | null, (orderId: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const select = useCallback(
    (orderId: string | null) =>
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        if (orderId) next.set('order', orderId);
        else next.delete('order');
        return next;
      }),
    [setParams],
  );
  return [params.get('order'), select];
}
