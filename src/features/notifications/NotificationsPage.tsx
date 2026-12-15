import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { notificationService } from '@/src/services';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { EmptyState, ErrorState } from '@/src/components/shared/StateDisplays';
import { Button } from '@/src/components/ui/Button';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { formatDateTime } from '@/src/lib/utils';

export default function NotificationsPage() {
  const { activeUser } = useSession();
  const queryClient = useQueryClient();

  const notifQ = useQuery({
    queryKey: ['notifications', activeUser.id],
    queryFn: () => notificationService.getNotifications(activeUser.id),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationService.markNotificationRead(activeUser.id, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationService.markAllRead(activeUser.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const list = notifQ.data ?? [];
  const unreadCount = list.filter((n) => !n.readAt).length;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Notifications' }]}
        title="Notifications Inbox"
        description={`In-app workflow notifications scoped to ${activeUser.displayName}.`}
        actions={
          unreadCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              disabled={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read ({unreadCount})
            </Button>
          )
        }
      />

      {notifQ.isLoading ? (
        <Skeleton className="h-64 w-full rounded-lg" />
      ) : notifQ.error ? (
        <ErrorState error={notifQ.error} onRetry={() => notifQ.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          title="No notifications"
          description="Workflow events such as credit decisions, account flags, or warehouse check alerts will appear here."
        />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200">
          {list.map((n) => {
            const isUnread = !n.readAt;
            return (
              <div
                key={n.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isUnread ? 'bg-[#DCFCE7]/25' : 'bg-white'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Bell
                      className={`h-4 w-4 shrink-0 ${isUnread ? 'text-[#15803D]' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    <p className="text-sm font-bold text-[#111827]">{n.title}</p>
                    {isUnread && (
                      <span className="rounded border border-green-300 bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-bold text-[#166534]">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700">{n.message}</p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {formatDateTime(n.createdAt)} · Type: {n.type}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link to={`/orders/${n.orderId}`}>
                    <Button variant="secondary" size="sm">
                      View Order {n.orderReference ?? ''}
                    </Button>
                  </Link>
                  {isUnread && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markReadMutation.mutate(n.id)}
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
