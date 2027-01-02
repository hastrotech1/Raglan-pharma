import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useSession } from '@/src/app/providers/SessionContext';
import { Notice } from '@/src/components/feedback/Notice';
import { EmptyState, QueryView } from '@/src/components/feedback/StateDisplays';
import { FormField } from '@/src/components/forms/FormField';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { QueueRow } from '@/src/components/shared/QueueRow';
import { DataTable } from '@/src/components/tables/DataTable';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogContent } from '@/src/components/ui/Dialog';
import { Input, Textarea } from '@/src/components/ui/FormControls';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/src/components/ui/Tabs';
import { ClientDocuments } from '@/src/features/client-files/ClientDocuments';
import { useAction } from '@/src/hooks/useAction';
import { useSelectedOrder } from '@/src/hooks/useSelectedOrder';
import { useTab } from '@/src/hooks/useTab';
import { formatDateTime } from '@/src/lib/utils';
import { clientFileService } from '@/src/services';
import type { ClientFile, ClientFileData } from '@/src/types/domain';

const schema = z.object({
  tradingName: z.string().trim().min(1, 'Enter the trading name.'),
  premisesRegRef: z.string(),
  primaryContactName: z.string(),
  primaryContactEmail: z.string(),
  primaryContactPhone: z.string(),
  billingAddressLine1: z.string().trim().min(1, 'Enter the first line of the billing address.'),
  billingCity: z.string(),
  billingPostcode: z.string().trim().min(1, 'Enter the billing postcode.'),
  accountReferenceNotes: z.string(),
  verifiedChecklistConfirmed: z.boolean().refine(Boolean, 'Tick the box to complete the file.'),
}) satisfies z.ZodType<ClientFileData>;

function ClientFileForm({ orderId, file, onDone }: { orderId: string; file: ClientFile; onDone: () => void }) {
  const { activeUser } = useSession();
  const { register, handleSubmit, getValues, formState } = useForm<ClientFileData>({ resolver: zodResolver(schema), defaultValues: file.data });
  const { errors } = formState;
  const save = useAction({
    run: (data: ClientFileData) => clientFileService.saveClientFileProgress(activeUser.id, orderId, data),
    success: () => ({ title: 'Client file saved', description: 'The order still waits.' }),
    onSuccess: onDone,
  });
  const complete = useAction({
    run: (data: ClientFileData) => clientFileService.completeClientFile(activeUser.id, orderId, data),
    success: (order) => ({ title: `${order.reference} released`, description: `${order.clientName} is now an active client, account ${order.clientAccountNumber}.` }),
    failureTitle: 'Client file not completed',
    onSuccess: onDone,
  });
  const busy = save.isPending || complete.isPending;

  return (
    <form noValidate onSubmit={(event) => void handleSubmit((data) => complete.mutate(data))(event)} className="grid gap-4 sm:grid-cols-2">
      <Notice className="sm:col-span-2">These details were copied from the first order. The fields are subject to Raglan approval.</Notice>
      <FormField label="Trading name" required error={errors.tradingName?.message} className="sm:col-span-2">
        {(control) => <Input {...control} {...register('tradingName')} />}
      </FormField>
      <FormField label="Contact name">{(control) => <Input {...control} {...register('primaryContactName')} />}</FormField>
      <FormField label="Contact phone">{(control) => <Input {...control} type="tel" {...register('primaryContactPhone')} />}</FormField>
      <FormField label="Contact email">{(control) => <Input {...control} type="email" {...register('primaryContactEmail')} />}</FormField>
      <FormField label="Identifying reference" hint="Undecided (OD-14).">
        {(control) => <Input {...control} {...register('premisesRegRef')} />}
      </FormField>
      <FormField label="Billing address line 1" required error={errors.billingAddressLine1?.message} className="sm:col-span-2">
        {(control) => <Input {...control} {...register('billingAddressLine1')} />}
      </FormField>
      <FormField label="Billing town or city">{(control) => <Input {...control} {...register('billingCity')} />}</FormField>
      <FormField label="Billing postcode" required error={errors.billingPostcode?.message}>
        {(control) => <Input {...control} {...register('billingPostcode')} />}
      </FormField>
      <FormField label="Notes" className="sm:col-span-2">
        {(control) => <Textarea {...control} {...register('accountReferenceNotes')} />}
      </FormField>
      <div className="sm:col-span-2">
        <ClientDocuments file={file} />
      </div>
      <div className="rounded-md border border-slate-300 p-3.5 sm:col-span-2">
        <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-brand"
            aria-invalid={Boolean(errors.verifiedChecklistConfirmed)}
            aria-describedby="confirm-note"
            {...register('verifiedChecklistConfirmed')}
          />
          The client file is complete
        </label>
        <div id="confirm-note" className="mt-1.5 pl-8">
          {errors.verifiedChecklistConfirmed && <p className="text-xs font-semibold text-danger">{errors.verifiedChecklistConfirmed.message}</p>}
          <DecisionNote id="OD-24" />
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-3 sm:col-span-2">
        <Button variant="secondary" disabled={busy} onClick={() => save.mutate(getValues())}>
          Save for later
        </Button>
        <Button type="submit" disabled={busy}>
          {complete.isPending ? 'Completing…' : 'Complete file and release order'}
        </Button>
      </div>
    </form>
  );
}

function Waiting() {
  const { activeUser } = useSession();
  const [selectedId, select] = useSelectedOrder();
  const files = useQuery({ queryKey: ['pending-files', activeUser.id], queryFn: () => clientFileService.getPendingClientFiles(activeUser.id) });
  const selected = files.data?.find((f) => f.order.id === selectedId);
  return (
    <Section title="Files to complete" description="The order is released only when credit is approved and the client file is complete." flush>
      <QueryView query={files}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No files waiting" description="A credit approval creates one." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map(({ order, creditAssessment }) => (
                <QueueRow key={order.id} order={order} action={order.allowedActions.includes('complete-client-file') && <Button onClick={() => select(order.id)}>Open file</Button>}>
                  <p>Credit approved. The client file is the last step before release.</p>
                  <p className="text-xs">
                    Approved by {creditAssessment.decidedByName}, {formatDateTime(creditAssessment.decidedAt)}
                  </p>
                </QueueRow>
              ))}
            </ul>
          )
        }
      </QueryView>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
        {selected && (
          <DialogContent mode="drawer" title={selected.client.name} description={`Client file for ${selected.order.reference}`}>
            <ClientFileForm orderId={selected.order.id} file={selected.clientFile} onDone={() => select(null)} />
          </DialogContent>
        )}
      </Dialog>
    </Section>
  );
}

function AllFiles() {
  const { activeUser } = useSession();
  const files = useQuery({ queryKey: ['client-files', activeUser.id], queryFn: () => clientFileService.getAllClientFiles(activeUser.id) });
  return (
    <Section title="All client files" flush>
      <QueryView query={files}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No client files yet" />
          ) : (
            <DataTable
              caption="All client files"
              rows={items}
              rowKey={(i) => i.clientFile.id}
              columns={[
                {
                  header: 'Client',
                  rowHeader: true,
                  cell: (i) => (
                    <Link to={`/clients/${i.client.id}`} className="text-brand underline underline-offset-2">
                      {i.client.name}
                    </Link>
                  ),
                },
                { header: 'Account', hideBelow: 'sm', cell: (i) => i.client.accountNumber ?? 'None yet' },
                { header: 'File', cell: (i) => (i.clientFile.status === 'COMPLETE' ? 'Complete' : 'In progress') },
                { header: 'Documents', align: 'right', hideBelow: 'sm', cell: (i) => i.clientFile.documents.length },
                { header: 'Completed by', cell: (i) => i.clientFile.completedByName ?? 'Not yet' },
                { header: 'Updated', hideBelow: 'md', cell: (i) => formatDateTime(i.clientFile.updatedAt) },
              ]}
            />
          )
        }
      </QueryView>
    </Section>
  );
}

export default function ClientFilesPage() {
  const tab = useTab(['waiting', 'all']);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Client files' }]} title="Client files" />
      <Tabs {...tab}>
        <TabsList aria-label="Client files">
          <TabsTrigger value="waiting">To complete</TabsTrigger>
          <TabsTrigger value="all">All files</TabsTrigger>
        </TabsList>
        <TabsPanel value="waiting">
          <Waiting />
        </TabsPanel>
        <TabsPanel value="all">
          <AllFiles />
        </TabsPanel>
      </Tabs>
    </>
  );
}
