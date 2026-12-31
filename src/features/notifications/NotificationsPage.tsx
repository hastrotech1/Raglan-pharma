import { useMutation, useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Button, ButtonLink } from '@/src/components/ui/Button';
import { useAction } from '@/src/hooks/useAction';
import { cn, formatDateTime } from '@/src/lib/utils';
import { notificationService } from '@/src/services';

export default function NotificationsPage() {
  const { activeUser, activeRole } = useSession();
  const notifications = useQuery({ queryKey: ['notifications', activeUser.id], queryFn: () => notificationService.getNotifications(activeUser.id) });
  const markRead = useMutation({ mutationFn: (id: string) => notificationService.markNotificationRead(activeUser.id, id) });
  const markAll = useAction({ run: () => notificationService.markAllRead(activeUser.id), success: () => ({ title: 'All marked as read' }) });
  const unread = notifications.data?.filter((n) => !n.readAt).length ?? 0;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Notifications' }]}
        title="Notifications"
        description="Shown in the app only. No email or text message is sent."
        actions={
          unread > 0 && (
            <Button variant="secondary" size="lg" disabled={markAll.isPending} onClick={() => markAll.mutate(undefined)}>
              Mark all as read
            </Button>
          )
        }
      />
      <QueryView query={notifications}>
        {(items) =>
          items.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white">
              <EmptyState title="No notifications" description="Order events that concern this role appear here." />
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {items.map((n) => (
                <li key={n.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex min-w-0 gap-3 text-sm">
                    <span aria-hidden="true" className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-brand')} />
                    <div className="min-w-0">
                      <p className={n.readAt ? 'font-semibold' : 'font-extrabold'}>
                        {n.title}
                        {!n.readAt && <span className="sr-only">, unread</span>}
                      </p>
                      <p className="mt-0.5 text-slate-700">{n.message}</p>
                      <p className="mt-1 text-xs text-slate-600">{formatDateTime(n.createdAt)}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2 pl-5 sm:pl-0">
                    {!n.readAt && (
                      <Button variant="ghost" aria-label={`Mark as read: ${n.title}`} disabled={markRead.isPending} onClick={() => markRead.mutate(n.id)}>
                        Mark as read
                      </Button>
                    )}
                    {n.orderId && activeRole !== 'SYSTEM_ADMIN' && (
                      <ButtonLink variant="secondary" to={`/orders/${n.orderId}`} aria-label={`Open order ${n.orderReference ?? ''}`}>
                        Open order
                      </ButtonLink>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </>
  );
}
