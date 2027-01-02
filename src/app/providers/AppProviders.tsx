import { useEffect, useState, type ReactNode } from 'react';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { SessionProvider } from '@/src/app/providers/SessionContext';
import { ToastProvider } from '@/src/components/feedback/Toasts';
import { sessionService } from '@/src/services';

export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 10_000, retry: false, refetchOnWindowFocus: false } },
    mutationCache: new MutationCache({
      // One action can change an order, its tasks, notifications and reports, and a failed invoice
      // changes records too. Refreshing everything after each action keeps every screen in step.
      onSettled: () => {
        void client.invalidateQueries();
      },
    }),
  });
  return client;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  // Another tab may have moved an order on, so show its work here too.
  useEffect(() => sessionService.onChangedElsewhere(() => void queryClient.invalidateQueries()), [queryClient]);
  return (
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          <SessionProvider>
            <ToastProvider>{children}</ToastProvider>
          </SessionProvider>
        </MotionConfig>
      </LazyMotion>
    </QueryClientProvider>
  );
}
