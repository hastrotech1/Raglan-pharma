import { useRef } from 'react';
import { FileText, Upload } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { Button } from '@/src/components/ui/Button';
import { useAction } from '@/src/hooks/useAction';
import { saveFile } from '@/src/lib/csv';
import { formatDateTime } from '@/src/lib/utils';
import { clientFileService, isShared } from '@/src/services';
import type { ClientFile } from '@/src/types/domain';

const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export function ClientDocuments({ file }: { file: ClientFile }) {
  const { activeUser, hasPermission } = useSession();
  const picker = useRef<HTMLInputElement>(null);
  const canEdit = hasPermission('client-file:complete');
  const add = useAction({
    run: async (chosen: File) => clientFileService.addDocument(activeUser.id, file.clientId, { name: chosen.name, type: chosen.type, data: await chosen.arrayBuffer() }),
    success: (document) => ({ title: `${document.name} added` }),
    failureTitle: 'Document not added',
  });
  const remove = useAction({
    run: (id: string) => clientFileService.removeDocument(activeUser.id, file.clientId, id),
    success: () => ({ title: 'Document removed' }),
    failureTitle: 'Document not removed',
  });
  const download = useAction({
    run: (id: string) => clientFileService.getDocument(activeUser.id, file.clientId, id),
    success: (content) => ({ title: `${content.name} downloaded` }),
    failureTitle: 'Document not opened',
    onSuccess: (content) => saveFile(content.name, content.data, content.type),
  });

  return (
    <div className="rounded-md border border-slate-300 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold">Documents</h3>
          <p className="text-xs text-slate-600">PDF, JPG or PNG, up to 5 MB each.{isShared ? '' : ' Kept in this browser only.'}</p>
        </div>
        {canEdit && (
          <>
            <input
              ref={picker}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              aria-label="Choose a document"
              className="hidden"
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                // Cleared so that choosing the same file again still counts as a change.
                event.target.value = '';
                if (chosen) add.mutate(chosen);
              }}
            />
            <Button variant="secondary" disabled={add.isPending} onClick={() => picker.current?.click()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {add.isPending ? 'Adding…' : 'Add document'}
            </Button>
          </>
        )}
      </div>
      {file.documents.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">No documents yet.</p>
      ) : (
        <ul aria-label="Documents" className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
          {file.documents.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-sm font-semibold break-words">{document.name}</p>
                <p className="text-xs text-slate-600">
                  {fileSize(document.size)}, {document.uploadedByName}, {formatDateTime(document.uploadedAt)}
                </p>
              </div>
              <Button variant="ghost" size="sm" aria-label={`Download ${document.name}`} disabled={download.isPending} onClick={() => download.mutate(document.id)}>
                Download
              </Button>
              {canEdit && file.status !== 'COMPLETE' && (
                <Button variant="ghost" size="sm" className="text-danger" aria-label={`Remove ${document.name}`} disabled={remove.isPending} onClick={() => remove.mutate(document.id)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <DecisionNote id="OD-24" className="mt-2" />
    </div>
  );
}
