import { Notice } from '@/src/components/feedback/Notice';
import { DataTable } from '@/src/components/tables/DataTable';
import { formatDateTime } from '@/src/lib/utils';
import type { WarehouseCheck, WarehousePick } from '@/src/types/domain';

/** Every pick attempt, with the supervisor's count beside it. */
export function WarehouseRecords({ picks, checks }: { picks: WarehousePick[]; checks: WarehouseCheck[] }) {
  return (
    <div className="divide-y divide-slate-200">
      {[...picks].reverse().map((pick) => {
        const check = checks.find((c) => c.pickId === pick.id);
        return (
          <div key={pick.id} className="py-4">
            <h3 className="px-4 text-sm font-bold sm:px-5">Attempt {pick.attempt}</h3>
            <p className="px-4 text-xs text-slate-600 sm:px-5">
              Picked by {pick.pickedByName}, {formatDateTime(pick.pickedAt)}
            </p>
            <div className="my-3">
              <DataTable
                caption={`Quantities for attempt ${pick.attempt}`}
                dense
                rows={pick.lines}
                rowKey={(l) => l.orderItemId}
                columns={[
                  { header: 'Product', rowHeader: true, cell: (l) => l.productName },
                  { header: 'Ordered', align: 'right', cell: (l) => l.orderedQty },
                  { header: 'Picked', align: 'right', cell: (l) => l.quantityPicked },
                  {
                    header: 'Counted',
                    align: 'right',
                    cell: (l) => {
                      const counted = check?.lines.find((c) => c.orderItemId === l.orderItemId)?.actualQty;
                      if (counted === undefined) return <span className="text-slate-600">Not yet</span>;
                      return counted === l.orderedQty ? counted : <strong className="text-danger">{counted}</strong>;
                    },
                  },
                ]}
              />
            </div>
            <div className="px-4 sm:px-5">
              {check ? (
                <Notice tone={check.result === 'PASS' ? 'success' : 'danger'} title={check.result === 'PASS' ? 'Check passed' : 'Check failed'}>
                  {check.reasonText && <p>{check.reasonText}</p>}
                  <p className="text-xs">
                    {check.checkedByName}, {formatDateTime(check.checkedAt)}
                  </p>
                </Notice>
              ) : (
                <p className="text-sm text-slate-600">Waiting for a supervisor check.</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
