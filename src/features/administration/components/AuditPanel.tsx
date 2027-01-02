import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/src/app/providers/SessionContext';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { Section } from '@/src/components/layout/Section';
import { DataTable, Pagination } from '@/src/components/tables/DataTable';
import { Label, Select } from '@/src/components/ui/FormControls';
import { eventLabel, permissionChangeText } from '@/src/features/administration/labels';
import { formatDateTime } from '@/src/lib/utils';
import { adminService } from '@/src/services';
import type { AuditLogEntry } from '@/src/types/domain';

const PAGE_SIZE = 15;
const TYPES: AuditLogEntry['entityType'][] = ['ORDER', 'CLIENT', 'USER', 'CONFIG', 'PRODUCT', 'REFERENCE'];

export function AuditPanel() {
  const { activeUser } = useSession();
  const [entityType, setEntityType] = useState<AuditLogEntry['entityType'] | undefined>();
  const [page, setPage] = useState(1);
  const audit = useQuery({
    queryKey: ['audit', activeUser.id, { entityType }],
    queryFn: () => adminService.getAuditLogs(activeUser.id, { entityType }),
  });

  return (
    <Section title="Audit log" description="Newest first. Entries cannot be edited here." flush>
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
        <Label htmlFor="audit-type" className="mb-0 shrink-0">
          Show
        </Label>
        <Select
          id="audit-type"
          className="max-w-52"
          value={entityType ?? ''}
          onChange={(e) => {
            setEntityType(TYPES.find((t) => t === e.target.value));
            setPage(1);
          }}
        >
          <option value="">Everything</option>
          <option value="ORDER">Orders</option>
          <option value="CLIENT">Clients</option>
          <option value="USER">Users</option>
          <option value="PRODUCT">Products and stock</option>
          <option value="REFERENCE">Reference lists</option>
          <option value="CONFIG">Settings</option>
        </Select>
      </div>
      <QueryView query={audit}>
        {(entries) =>
          entries.length === 0 ? (
            <EmptyState title="No entries of this kind" />
          ) : (
            <>
              <DataTable
                caption="Audit log"
                dense
                rows={entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                rowKey={(e) => e.eventId}
                columns={[
                  { header: 'When', cell: (e) => <span className="whitespace-nowrap">{formatDateTime(e.occurredAt)}</span> },
                  { header: 'Who', cell: (e) => e.actorDisplayName },
                  { header: 'What', rowHeader: true, cell: (e) => eventLabel(e.eventType) },
                  { header: 'Record', cell: (e) => <span className="font-mono text-xs">{e.entityId}</span> },
                  {
                    header: 'Change',
                    hideBelow: 'md',
                    cell: (e) => {
                      if (e.eventType === 'USER_PERMISSIONS_CHANGED') return permissionChangeText(e.newState);
                      return e.newState && e.newState !== e.previousState ? `${e.previousState ? eventLabel(e.previousState) : 'New'} to ${eventLabel(e.newState)}` : 'No status change';
                    },
                  },
                ]}
              />
              <Pagination
                label="Audit log pages"
                page={{ number: page, size: PAGE_SIZE, totalItems: entries.length, totalPages: Math.ceil(entries.length / PAGE_SIZE) }}
                onChange={setPage}
              />
            </>
          )
        }
      </QueryView>
    </Section>
  );
}
