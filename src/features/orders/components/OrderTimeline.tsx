import { StatusBadge } from '@/src/components/shared/StatusBadge';
import { formatDateTime } from '@/src/lib/utils';
import type { OrderDetailBundle, OrderStatus } from '@/src/types/domain';

interface TimelineEvent {
  id: string;
  at: string;
  who: string;
  /** Absent when something happened but the status stayed the same. */
  status?: OrderStatus;
  label?: string;
  note?: string;
}

/** Steps that the resulting status would not explain. */
const COMMAND_LABELS: Record<string, string | undefined> = { AMEND_ORDER: 'Order changed', CANCEL_ORDER: 'Cancelled', CREATE_BACK_ORDER: 'Back order created' };

function eventsFrom({ statusHistory, creditAssessment, accountReview, clientFile, order }: OrderDetailBundle): TimelineEvent[] {
  const events: TimelineEvent[] = statusHistory.map((h) => ({
    id: h.id,
    at: h.occurredAt,
    who: h.actorDisplayName,
    ...(COMMAND_LABELS[h.command] ? { label: COMMAND_LABELS[h.command] } : { status: h.toStatus }),
    note: h.note,
  }));
  if (creditAssessment?.decision === 'APPROVED') {
    events.push({
      id: creditAssessment.id,
      at: creditAssessment.decidedAt,
      who: creditAssessment.decidedByName,
      label: 'Credit approved',
      note: creditAssessment.reasonText,
    });
  }
  if (clientFile?.completedAt && clientFile.completedByName && clientFile.prepopulatedFromOrderId === order.id) {
    events.push({ id: clientFile.id, at: clientFile.completedAt, who: clientFile.completedByName, label: 'Client file completed' });
  }
  for (const decision of accountReview?.decisions ?? []) {
    if (decision.decision === 'HOLD') {
      events.push({ id: decision.id, at: decision.decidedAt, who: decision.decidedByName, label: 'Kept on hold', note: decision.reasonText });
    }
  }
  // Newest first. The sort is stable, so steps recorded in the same minute keep their order.
  return events.reverse().sort((a, b) => b.at.localeCompare(a.at));
}

export function OrderTimeline({ bundle }: { bundle: OrderDetailBundle }) {
  return (
    <ol className="space-y-5">
      {eventsFrom(bundle).map((event) => (
        <li key={event.id} className="relative border-l-2 border-slate-200 pl-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {event.status ? <StatusBadge status={event.status} /> : <span className="text-sm font-bold">{event.label}</span>}
            <span className="text-sm">
              {event.who}, <time dateTime={event.at}>{formatDateTime(event.at)}</time>
            </span>
          </div>
          {event.note && <p className="mt-1 text-sm text-slate-600">{event.note}</p>}
        </li>
      ))}
    </ol>
  );
}
