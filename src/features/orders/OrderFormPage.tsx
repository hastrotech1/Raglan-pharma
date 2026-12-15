import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Minus, Plus, Search, Trash2, AlertCircle } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useToast } from '@/src/app/providers/AppProviders';
import { clientService, orderService } from '@/src/services';
import { ApiProblemError } from '@/src/mock/store/mockDb';
import { generateUuid, formatMoney } from '@/src/lib/utils';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { Dialog, DialogClose, DialogContent } from '@/src/components/ui/Dialog';
import { FieldError, Input, Label, Select, Textarea } from '@/src/components/ui/FormControls';
import { Skeleton } from '@/src/components/ui/Skeleton';
import { ErrorState } from '@/src/components/shared/StateDisplays';

const orderLineSchema = z.object({
  productId: z.string().min(1, 'Select a product'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
});

const orderFormSchema = z
  .object({
    clientMode: z.enum(['EXISTING', 'NEW_PROSPECT']),
    clientId: z.string(),
    newClientName: z.string().optional(),
    newClientExtRef: z.string().optional(),
    newClientContact: z.string().optional(),
    newClientPhone: z.string().optional(),
    newClientEmail: z.string().optional(),
    onBehalfOfSalesmanId: z.string().optional(),
    paperFormNumber: z.string().optional(),
    deliveryLine1: z.string().trim(),
    deliveryLine2: z.string().optional(),
    deliveryCity: z.string().trim(),
    deliveryPostcode: z.string().trim(),
    deliveryCountry: z.string().trim(),
    deliveryInstructions: z.string(),
    notes: z.string(),
    lines: z.array(orderLineSchema),
  });

type OrderFormValues = z.infer<typeof orderFormSchema>;

export default function OrderFormPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(orderId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeUser, availableUsers, hasPermission, userPreferences } = useSession();
  const { pushToast } = useToast();

  const isOnBehalfCapable = hasPermission('order:create:on-behalf') && !hasPermission('order:create');
  const [clientRequestId] = useState(() => generateUuid());
  const [productQuery, setProductQuery] = useState('');
  const [submitErrors, setSubmitErrors] = useState<string[]>([]);
  const [pendingSubmitValues, setPendingSubmitValues] = useState<OrderFormValues | null>(null);

  const clientsQ = useQuery({
    queryKey: ['clients', activeUser.id, 'form'],
    queryFn: () => clientService.getClients(activeUser.id),
  });

  const productsQ = useQuery({
    queryKey: ['products', 'active'],
    queryFn: () => clientService.getProducts({ activeOnly: true }),
  });

  const existingOrderQ = useQuery({
    queryKey: ['order', activeUser.id, orderId],
    queryFn: () => orderService.getOrderById(activeUser.id, orderId!),
    enabled: isEdit,
  });

  const form = useForm<OrderFormValues>({
    resolver: zodResolver(orderFormSchema) as never,
    defaultValues: {
      clientMode: 'EXISTING',
      clientId: searchParams.get('clientId') ?? '',
      newClientName: '',
      newClientExtRef: '',
      newClientContact: '',
      newClientPhone: '',
      newClientEmail: '',
      onBehalfOfSalesmanId: isOnBehalfCapable ? 'u-sales-1' : '',
      paperFormNumber: '',
      deliveryLine1: '',
      deliveryLine2: '',
      deliveryCity: '',
      deliveryPostcode: '',
      deliveryCountry: 'GB',
      deliveryInstructions: '',
      notes: '',
      lines: [],
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: 'lines',
  });

  // Populate default address when selecting a client on new order
  const selectedClientId = form.watch('clientId');
  const clientMode = form.watch('clientMode');
  const clients = clientsQ.data ?? [];
  const products = productsQ.data ?? [];
  const salesmen = availableUsers.filter((u) => u.roles.includes('SALESMAN') && u.status === 'ACTIVE');

  useEffect(() => {
    if (!isEdit && selectedClientId && clientMode === 'EXISTING') {
      const client = clients.find((c) => c.id === selectedClientId);
      const addr = client?.addresses[0];
      if (addr && !form.getValues('deliveryLine1')) {
        form.setValue('deliveryLine1', addr.line1);
        form.setValue('deliveryLine2', addr.line2 ?? '');
        form.setValue('deliveryCity', addr.city);
        form.setValue('deliveryPostcode', addr.postcode);
        form.setValue('deliveryCountry', addr.country);
      }
    }
  }, [selectedClientId, clientMode, clients, isEdit, form]);

  useEffect(() => {
    if (isEdit && existingOrderQ.data?.order) {
      const ord = existingOrderQ.data.order;
      form.reset({
        clientMode: 'EXISTING',
        clientId: ord.clientId ?? '',
        newClientName: '',
        newClientExtRef: '',
        newClientContact: '',
        newClientPhone: '',
        newClientEmail: '',
        onBehalfOfSalesmanId: ord.salesmanId,
        paperFormNumber: ord.paperFormNumber ?? '',
        deliveryLine1: ord.delivery.line1,
        deliveryLine2: ord.delivery.line2 ?? '',
        deliveryCity: ord.delivery.city,
        deliveryPostcode: ord.delivery.postcode,
        deliveryCountry: ord.delivery.country || 'GB',
        deliveryInstructions: ord.deliveryInstructions,
        notes: ord.notes,
        lines: ord.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      });
    }
  }, [isEdit, existingOrderQ.data, form]);

  const saveOrSubmitMutation = useMutation({
    mutationFn: async ({ values, intent }: { values: OrderFormValues; intent: 'DRAFT' | 'SUBMIT' }) => {
      setSubmitErrors([]);

      if (intent === 'SUBMIT') {
        const errs: string[] = [];
        if (values.clientMode === 'EXISTING' && !values.clientId) {
          errs.push('Select an existing or prospect pharmacy.');
        }
        if (values.clientMode === 'NEW_PROSPECT') {
          if (!values.newClientName?.trim()) errs.push('New prospect pharmacy name is required.');
          if (!values.newClientContact?.trim()) errs.push('New prospect contact name is required.');
          if (!values.newClientPhone?.trim()) errs.push('New prospect phone is required.');
          if (!values.newClientEmail?.trim()) errs.push('New prospect email is required.');
        }
        if (!values.deliveryLine1.trim()) errs.push('Delivery address line 1 is required.');
        if (!values.deliveryPostcode.trim()) errs.push('Delivery postcode is required.');
        if (values.lines.length === 0 || values.lines.some((l) => l.quantity < 1)) {
          errs.push('Add at least one product line with quantity >= 1.');
        }
        if (errs.length > 0) {
          setSubmitErrors(errs);
          throw new Error('Mandatory submission fields missing.');
        }
      }

      if (isEdit && existingOrderQ.data) {
        const updated = await orderService.updateDraft(activeUser.id, orderId!, {
          expectedVersion: existingOrderQ.data.order.version,
          clientId: values.clientId || null,
          delivery: {
            line1: values.deliveryLine1,
            line2: values.deliveryLine2,
            city: values.deliveryCity,
            postcode: values.deliveryPostcode,
            country: values.deliveryCountry || 'GB',
          },
          deliveryInstructions: values.deliveryInstructions,
          notes: values.notes,
          lines: values.lines,
        });
        if (intent === 'SUBMIT') {
          return orderService.submitOrder(activeUser.id, updated.id, updated.version);
        }
        return updated;
      }

      const created = await orderService.createOrder(activeUser.id, {
        clientRequestId,
        clientId: values.clientMode === 'EXISTING' ? values.clientId || null : null,
        newClient:
          values.clientMode === 'NEW_PROSPECT'
            ? {
                name: values.newClientName ?? '',
                externalIdentifier: values.newClientExtRef,
                contactName: values.newClientContact ?? '',
                phone: values.newClientPhone ?? '',
                email: values.newClientEmail ?? '',
              }
            : undefined,
        onBehalfOfSalesmanId: isOnBehalfCapable ? values.onBehalfOfSalesmanId : undefined,
        source: isOnBehalfCapable ? 'MANUAL_FALLBACK' : 'DIRECT',
        paperFormNumber: isOnBehalfCapable ? values.paperFormNumber : undefined,
        delivery: {
          line1: values.deliveryLine1,
          line2: values.deliveryLine2,
          city: values.deliveryCity,
          postcode: values.deliveryPostcode,
          country: values.deliveryCountry || 'GB',
        },
        deliveryInstructions: values.deliveryInstructions,
        notes: values.notes,
        lines: values.lines,
        capturedAt: new Date().toISOString(),
      });

      if (intent === 'SUBMIT') {
        return orderService.submitOrder(activeUser.id, created.id, created.version);
      }
      return created;
    },
    onSuccess: (order, vars) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      pushToast({
        variant: 'success',
        title: vars.intent === 'SUBMIT' ? `Order Submitted: ${order.reference}` : 'Draft Saved',
        description:
          vars.intent === 'SUBMIT'
            ? `Status: ${order.status} (${order.statusDetail.replace(/_/g, ' ')})`
            : 'Draft order saved.',
      });
      navigate(`/orders/${order.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiProblemError) {
        const msgs = err.problem.errors?.map((e) => e.message) ?? [err.problem.detail];
        setSubmitErrors(msgs);
      }
    },
  });

  if (isEdit && existingOrderQ.isLoading) {
    return <Skeleton className="h-96 w-full rounded-lg" />;
  }
  if (isEdit && existingOrderQ.error) {
    return <ErrorState error={existingOrderQ.error} />;
  }
  if (isEdit && existingOrderQ.data && existingOrderQ.data.order.status !== 'DRAFT') {
    return (
      <div className="space-y-4">
        <PageHeader title="Order Locked" breadcrumbs={[{ label: 'Orders', to: '/orders' }, { label: 'Edit' }]} />
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">Submitted orders are immutable</p>
          <p className="mt-1 text-xs text-amber-900">
            Only orders in DRAFT status may be edited. Post-submission adjustments must be managed through Sales Administration.
          </p>
        </div>
        <Button onClick={() => navigate(`/orders/${orderId}`)}>Return to Order Details</Button>
      </div>
    );
  }

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(productQuery.toLowerCase()) ||
      p.code.toLowerCase().includes(productQuery.toLowerCase()),
  );

  function addProductLine(productId: string) {
    const idx = fields.findIndex((f) => f.productId === productId);
    if (idx >= 0) {
      update(idx, { productId, quantity: fields[idx].quantity + 1 });
    } else {
      append({ productId, quantity: 1 });
    }
  }

  const watchedLines = form.watch('lines');
  const estimatedSubtotal = watchedLines.reduce((sum, l) => {
    const prod = products.find((p) => p.id === l.productId);
    const price = prod?.listPrice ? Number(prod.listPrice) : 0;
    return sum + price * (Number(l.quantity) || 0);
  }, 0);

  return (
    <div className="pb-24 sm:pb-8">
      <PageHeader
        breadcrumbs={[
          { label: 'Orders', to: '/orders' },
          { label: isEdit ? 'Edit Draft' : 'Capture Order' },
        ]}
        title={isEdit ? 'Edit Order Draft' : isOnBehalfCapable ? 'Manual Outage Fallback Order (On Behalf)' : 'Create Order'}
        description={
          isOnBehalfCapable
            ? 'Sales Administration entry of manual fallback paper order forms on behalf of field staff.'
            : 'Order capture for allocated pharmacy clients or new prospective accounts.'
        }
      />

      {submitErrors.length > 0 && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-5 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-[#991B1B]"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Please fix the following before submitting:
          </div>
          <ul className="mt-2 list-disc pl-5 text-xs space-y-1">
            {submitErrors.map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      <form className="grid grid-cols-1 lg:grid-cols-12 gap-6" onSubmit={(e) => e.preventDefault()}>
        <div className="lg:col-span-7 space-y-6">
          {/* Manual Outage Fallback section for Sales Admin */}
          {isOnBehalfCapable && (
            <section className="rounded-lg border border-amber-200 bg-amber-50/50 p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#111827]">Manual Fallback Attribution</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="on-behalf-salesman" required>Attributed Salesman</Label>
                  <Select id="on-behalf-salesman" {...form.register('onBehalfOfSalesmanId')}>
                    {salesmen.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.displayName} ({s.email})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="paper-form">Paper Form Number</Label>
                  <Input
                    id="paper-form"
                    {...form.register('paperFormNumber')}
                    placeholder="e.g. PFORM-2026-041"
                  />
                </div>
              </div>
            </section>
          )}

          {/* Client Selection */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#111827]">1. Pharmacy / Client</h2>
              {!isEdit && (
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => form.setValue('clientMode', 'EXISTING')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors min-h-[36px] ${
                      clientMode === 'EXISTING' ? 'bg-white text-[#111827] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Allocated Client
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      form.setValue('clientMode', 'NEW_PROSPECT');
                      form.setValue('clientId', '');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors min-h-[36px] ${
                      clientMode === 'NEW_PROSPECT' ? 'bg-white text-[#111827] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    New Prospect Pharmacy
                  </button>
                </div>
              )}
            </div>

            {clientMode === 'EXISTING' ? (
              <div>
                <Label htmlFor="order-client" required>Select Pharmacy</Label>
                <Select
                  id="order-client"
                  {...form.register('clientId')}
                  onChange={(e) => {
                    const id = e.target.value;
                    form.setValue('clientId', id);
                    const found = clients.find((c) => c.id === id);
                    const addr = found?.addresses[0];
                    if (addr) {
                      form.setValue('deliveryLine1', addr.line1);
                      form.setValue('deliveryLine2', addr.line2 ?? '');
                      form.setValue('deliveryCity', addr.city);
                      form.setValue('deliveryPostcode', addr.postcode);
                      form.setValue('deliveryCountry', addr.country);
                    }
                  }}
                >
                  <option value="">-- Choose pharmacy --</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} [{c.lifecycleStatus}
                      {c.accountStatus === 'ON_HOLD' ? ' · ACCOUNT ON HOLD' : ''}]
                    </option>
                  ))}
                </Select>
                {selectedClientId && (
                  <p className="mt-1.5 text-xs text-slate-600">
                    {(() => {
                      const c = clients.find((x) => x.id === selectedClientId);
                      if (!c) return null;
                      if (c.lifecycleStatus !== 'ACTIVE') {
                        return 'Note: Client lifecycle is PROSPECT. Submitting will route to Credit Control for underwriting review.';
                      }
                      if (c.accountStatus === 'ON_HOLD') {
                        return 'Note: Account is ON_HOLD. Submitting routes to Sales Administration account review when account check is enabled.';
                      }
                      return 'Active existing account in good standing. Eligible for automatic warehouse release.';
                    })()}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs text-slate-600">
                  Declaring a new pharmacy registers a <strong>PROSPECT</strong> record and routes the submitted order to Credit Control.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="nc-name" required>Pharmacy Name</Label>
                    <Input id="nc-name" {...form.register('newClientName')} placeholder="e.g. Elmwood Pharmacy" />
                  </div>
                  <div>
                    <Label htmlFor="nc-ext">Premises Ref (Optional)</Label>
                    <Input id="nc-ext" {...form.register('newClientExtRef')} placeholder="GPHC-..." />
                  </div>
                  <div>
                    <Label htmlFor="nc-contact" required>Contact Person</Label>
                    <Input id="nc-contact" {...form.register('newClientContact')} />
                  </div>
                  <div>
                    <Label htmlFor="nc-phone" required>Phone</Label>
                    <Input id="nc-phone" {...form.register('newClientPhone')} />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="nc-email" required>Email</Label>
                    <Input id="nc-email" type="email" {...form.register('newClientEmail')} />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Delivery Details */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#111827]">2. Delivery Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <Label htmlFor="del-line1" required>Delivery Address Line 1</Label>
                <Input id="del-line1" {...form.register('deliveryLine1')} />
              </div>
              <div>
                <Label htmlFor="del-city">City / Town</Label>
                <Input id="del-city" {...form.register('deliveryCity')} />
              </div>
              <div>
                <Label htmlFor="del-postcode" required>Postcode</Label>
                <Input id="del-postcode" {...form.register('deliveryPostcode')} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="del-inst">Delivery Instructions</Label>
                <Input id="del-inst" {...form.register('deliveryInstructions')} placeholder="e.g. Rear dispensary entrance before 15:00" />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="ord-notes">Order Notes</Label>
                <Textarea id="ord-notes" {...form.register('notes')} placeholder="Optional notes for Sales Admin or Warehouse..." />
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Product Picker & Order Summary */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#111827]">3. Add Products</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <Input
                type="search"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Filter catalogue by drug name or SKU..."
                aria-label="Filter product catalogue"
                className="pl-9"
              />
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-200 rounded-md border border-slate-200">
              {filteredProducts.map((prod) => (
                <div key={prod.id} className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">{prod.name}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {prod.code} · {prod.packSize} · {formatMoney(prod.listPrice)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="touch"
                    variant="secondary"
                    onClick={() => addProductLine(prod.id)}
                    aria-label={`Add ${prod.name}`}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111827]">Order Lines ({fields.length})</h2>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                Est. Net: {formatMoney(estimatedSubtotal)}
              </span>
            </div>

            {fields.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-300 rounded-md">
                No products added yet. Tap &ldquo;Add&rdquo; above to build the order.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {fields.map((field, index) => {
                  const prod = products.find((p) => p.id === field.productId);
                  const qty = Number(watchedLines[index]?.quantity ?? field.quantity);
                  return (
                    <div key={field.id} className="py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#111827] truncate">
                          {prod?.name ?? field.productId}
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          {prod?.code} · {prod?.unitOfMeasure}
                        </p>
                        <FieldError message={form.formState.errors.lines?.[index]?.quantity?.message} />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${prod?.name}`}
                          onClick={() => {
                            if (qty > 1) update(index, { ...field, quantity: qty - 1 });
                          }}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md border border-slate-300 bg-white hover:bg-slate-100"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          aria-label={`Quantity for ${prod?.name}`}
                          {...form.register(`lines.${index}.quantity`, { valueAsNumber: true })}
                          className="w-16 min-h-[44px] rounded-md border border-slate-300 text-center font-mono text-sm font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${prod?.name}`}
                          onClick={() => update(index, { ...field, quantity: qty + 1 })}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md border border-slate-300 bg-white hover:bg-slate-100"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${prod?.name}`}
                          onClick={() => remove(index)}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-[#B91C1C] hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Desktop Action Buttons */}
            <div className="hidden sm:flex items-center gap-3 pt-2 border-t border-slate-200">
              <Button
                variant="secondary"
                size="touch"
                className="flex-1"
                disabled={saveOrSubmitMutation.isPending}
                onClick={form.handleSubmit((values) =>
                  saveOrSubmitMutation.mutate({ values, intent: 'DRAFT' }),
                )}
              >
                Save Draft
              </Button>
              <Button
                variant="primary"
                size="touch"
                className="flex-1"
                disabled={saveOrSubmitMutation.isPending}
                onClick={form.handleSubmit((values) => {
                  if (userPreferences.confirmBeforeSubmit) {
                    setPendingSubmitValues(values);
                  } else {
                    saveOrSubmitMutation.mutate({ values, intent: 'SUBMIT' });
                  }
                })}
              >
                Submit Order
              </Button>
            </div>
          </section>
        </div>
      </form>

      {/* Mobile Sticky Bottom CTA Bar (thumb zone, compact) */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 px-4 py-2.5 flex items-center gap-2.5">
        <Button
          variant="secondary"
          size="touch"
          className="flex-1"
          disabled={saveOrSubmitMutation.isPending}
          onClick={form.handleSubmit((values) =>
            saveOrSubmitMutation.mutate({ values, intent: 'DRAFT' }),
          )}
        >
          Save Draft
        </Button>
        <Button
          variant="primary"
          size="touch"
          className="flex-1"
          disabled={saveOrSubmitMutation.isPending}
          onClick={form.handleSubmit((values) => {
            if (userPreferences.confirmBeforeSubmit) {
              setPendingSubmitValues(values);
            } else {
              saveOrSubmitMutation.mutate({ values, intent: 'SUBMIT' });
            }
          })}
        >
          Submit Order
        </Button>
      </div>

      {/* Submission Confirmation Modal (controlled by Workspace Settings) */}
      <Dialog
        open={Boolean(pendingSubmitValues)}
        onOpenChange={(open) => {
          if (!open) setPendingSubmitValues(null);
        }}
      >
        <DialogContent
          title="Confirm Order Submission"
          description="Submitted orders are locked for editing and routed immediately for processing."
        >
          <p className="text-sm text-slate-700 leading-relaxed">
            Proceed to submit this order with <strong>{fields.length}</strong> product line(s) (Est. Net{' '}
            <strong className="font-mono">{formatMoney(estimatedSubtotal)}</strong>)?
          </p>
          <div className="mt-6 flex items-center justify-end gap-3">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button
              variant="primary"
              disabled={saveOrSubmitMutation.isPending}
              onClick={() => {
                if (!pendingSubmitValues) return;
                const vals = pendingSubmitValues;
                setPendingSubmitValues(null);
                saveOrSubmitMutation.mutate({ values: vals, intent: 'SUBMIT' });
              }}
            >
              Confirm & Submit
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
