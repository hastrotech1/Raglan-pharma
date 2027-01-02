import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useSession } from '@/src/app/providers/SessionContext';
import { useUnsavedChanges } from '@/src/app/providers/UnsavedChanges';
import { Notice } from '@/src/components/feedback/Notice';
import { useToast } from '@/src/components/feedback/Toasts';
import { FormField } from '@/src/components/forms/FormField';
import { Section } from '@/src/components/layout/Section';
import { DecisionNote } from '@/src/components/shared/DecisionNote';
import { statusDetailLabel, statusLabel } from '@/src/components/shared/StatusBadge';
import { Button } from '@/src/components/ui/Button';
import { Input, Select, Textarea } from '@/src/components/ui/FormControls';
import { OrderReview } from '@/src/features/orders/components/OrderReview';
import { ProductPicker } from '@/src/features/orders/components/ProductPicker';
import { addressFields, deliveryFrom, draftSchema, initialValues, submitSchema, type OrderFormValues } from '@/src/features/orders/orderFormSchema';
import { cn, formatMoney, plural } from '@/src/lib/utils';
import { orderService } from '@/src/services';
import { errorMessage } from '@/src/services/errors';
import type { Client, OrderSummaryView, Product, ProductView } from '@/src/types/domain';

type Intent = 'draft' | 'submit' | 'amend';
const compact = (value: string) => value.toLowerCase().replace(/\s+/g, '');

export function OrderForm({
  order,
  clients,
  products,
  initialClientId,
  onBehalf,
  amending = false,
  onDone,
  onDraftKept,
}: {
  order?: OrderSummaryView;
  clients: Client[];
  products: ProductView[];
  initialClientId: string | null;
  onBehalf: boolean;
  /** Changing an order that is already submitted. Its client stays the same. */
  amending?: boolean;
  onDone: (orderId: string) => void;
  /** The order was saved, but submitting it failed. */
  onDraftKept: (orderId: string) => void;
}) {
  const { activeUser, usersQuery, preferences } = useSession();
  const { pushToast } = useToast();
  const [requestId] = useState(() => `form-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [reviewing, setReviewing] = useState<OrderFormValues | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const savedId = useRef<string | null>(null);
  // The version this form was filled from. `order` itself refreshes when another tab saves.
  const version = useRef(order?.version ?? 0);
  const salesmen = (usersQuery.data ?? []).filter((u) => u.roles.includes('SALESMAN') && u.status === 'ACTIVE');

  const form = useForm<OrderFormValues>({
    resolver: zodResolver(submitSchema),
    defaultValues: initialValues({
      order,
      client: clients.find((c) => c.id === initialClientId),
      salesmanId: onBehalf ? (salesmen[0]?.id ?? '') : activeUser.id,
    }),
  });
  const { register, control, setValue, formState } = form;
  const { errors, isDirty } = formState;
  const { setDirty } = useUnsavedChanges();
  useEffect(() => {
    setDirty(isDirty);
  }, [isDirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);

  /** What this order can take: the free stock, and whatever it has already claimed. */
  const availableFor = (product: ProductView) =>
    product.available + (amending && order?.holdState !== 'AWAITING_STOCK' ? (order?.lines.find((l) => l.productId === product.id)?.quantity ?? 0) : 0);
  const lines = useFieldArray({ control, name: 'lines' });
  const values = useWatch({ control }) as OrderFormValues;

  const available = clients.filter((c) => !onBehalf || c.allocatedSalesmanId === values.salesmanId);
  const client = values.clientMode === 'EXISTING' ? clients.find((c) => c.id === values.clientId) : undefined;
  const similar =
    values.clientMode === 'NEW'
      ? clients.filter(
          (c) =>
            (values.newClientName.trim().length > 3 && c.normalisedName.startsWith(values.newClientName.trim().toLowerCase())) ||
            (values.postcode.trim() && c.addresses.some((a) => compact(a.postcode) === compact(values.postcode))),
        )
      : [];
  const quantities = new Map(values.lines.map((l) => [l.productId, l.quantity]));
  const subtotal = values.lines.reduce(
    (sum, l) => sum + Number(products.find((p) => p.id === l.productId)?.listPrice ?? 0) * (l.quantity || 0),
    0,
  );

  const save = useMutation({
    mutationFn: async ({ input, intent }: { input: OrderFormValues; intent: Intent }) => {
      const shared = {
        delivery: deliveryFrom(input),
        deliveryInstructions: input.deliveryInstructions.trim(),
        notes: input.notes.trim(),
        lines: input.lines,
      };
      if (intent === 'amend' && order) return orderService.amendOrder(activeUser.id, order.id, { ...shared, expectedVersion: version.current });
      const draft = order
        ? await orderService.updateDraft(activeUser.id, order.id, { ...shared, expectedVersion: version.current, clientId: input.clientId || null })
        : await orderService.createOrder(activeUser.id, {
            ...shared,
            clientRequestId: requestId,
            clientId: input.clientMode === 'EXISTING' ? input.clientId || null : null,
            newClient:
              input.clientMode === 'NEW'
                ? {
                    name: input.newClientName,
                    externalIdentifier: input.newClientReference,
                    contactName: input.newClientContact,
                    phone: input.newClientPhone,
                    email: input.newClientEmail,
                  }
                : undefined,
            onBehalfOfSalesmanId: onBehalf ? input.salesmanId : undefined,
            paperFormNumber: onBehalf ? input.paperFormNumber : undefined,
          });
      savedId.current = draft.id;
      version.current = draft.version;
      return intent === 'submit' ? orderService.submitOrder(activeUser.id, draft.id, draft.version) : draft;
    },
    onSuccess: (saved, { intent }) => {
      setDirty(false);
      pushToast(
        intent === 'submit'
          ? {
              tone: 'success',
              title: `${saved.reference} submitted`,
              description: `Now ${statusLabel(saved.status)}: ${statusDetailLabel(saved.statusDetail).toLowerCase()}.`,
            }
          : { tone: 'success', title: intent === 'amend' ? `${saved.reference} changed` : 'Draft saved' },
      );
      onDone(saved.id);
    },
    onError: (error, { intent }) => {
      const kept = savedId.current !== null && intent === 'submit';
      pushToast({
        tone: 'danger',
        title: intent === 'submit' ? 'Order not submitted' : intent === 'amend' ? 'Order not changed' : 'Draft not saved',
        description: `${errorMessage(error)}${kept ? ' Your draft is saved.' : ''}`,
      });
      setReviewing(null);
      if (kept && savedId.current && !order) {
        setDirty(false);
        onDraftKept(savedId.current);
      }
    },
  });

  const reviewOrSubmit = form.handleSubmit(
    (input) => (amending ? save.mutate({ input, intent: 'amend' }) : preferences.confirmBeforeSubmit ? setReviewing(input) : save.mutate({ input, intent: 'submit' })),
    (invalid) => {
      // The form library focuses the first bad input. An empty product list has none to focus.
      if (Object.keys(invalid).every((key) => key === 'lines') && values.lines.length === 0) searchRef.current?.focus();
    },
  );

  function saveDraft() {
    const input = form.getValues();
    const result = draftSchema.safeParse(input);
    form.clearErrors();
    if (result.success) {
      save.mutate({ input, intent: 'draft' });
      return;
    }
    result.error.issues.forEach((issue, index) =>
      form.setError(issue.path.join('.') as 'newClientName', { message: issue.message }, { shouldFocus: index === 0 }),
    );
  }

  function chooseClient(clientId: string) {
    setValue('clientId', clientId, { shouldDirty: true, shouldValidate: formState.isSubmitted });
    for (const [field, value] of Object.entries(addressFields(clients.find((c) => c.id === clientId)))) {
      setValue(field as 'line1', value, { shouldValidate: formState.isSubmitted });
    }
  }

  function addProduct(product: Product) {
    const index = values.lines.findIndex((l) => l.productId === product.id);
    if (index < 0) lines.append({ productId: product.id, quantity: 1 }, { shouldFocus: false });
    else changeQuantity(index, (values.lines[index].quantity || 0) + 1);
    form.clearErrors('lines');
  }

  function changeQuantity(index: number, quantity: number) {
    setValue(`lines.${index}.quantity`, Math.max(1, quantity), { shouldDirty: true, shouldValidate: true });
  }

  if (reviewing) {
    return (
      <OrderReview
        values={reviewing}
        client={client}
        salesmanName={onBehalf ? salesmen.find((s) => s.id === reviewing.salesmanId)?.displayName : undefined}
        products={products}
        busy={save.isPending}
        onBack={() => setReviewing(null)}
        onSubmit={() => save.mutate({ input: reviewing, intent: 'submit' })}
      />
    );
  }

  const errorCount = Object.keys(errors).length;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void reviewOrSubmit();
      }}
      className="pb-24 lg:pb-0"
    >
      {errorCount > 0 && (
        <Notice tone="danger" alert className="mb-5" title="The order needs a few more details">
          {plural(errorCount, 'item')} to fix below.
        </Notice>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          {onBehalf && !order && (
            <Section title="Paper order">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Salesman" required>
                  {(control) => (
                    <Select {...control} {...register('salesmanId', { onChange: () => chooseClient('') })}>
                      {salesmen.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.displayName}
                        </option>
                      ))}
                    </Select>
                  )}
                </FormField>
                <FormField label="Paper form number">
                  {(control) => <Input {...control} {...register('paperFormNumber')} />}
                </FormField>
              </div>
            </Section>
          )}

          <Section title="1. Client">
            {!order && !onBehalf && (
              <fieldset className="mb-4">
                <legend className="sr-only">Existing or new client</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(['EXISTING', 'NEW'] as const).map((mode) => (
                    <label
                      key={mode}
                      className={cn(
                        'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand',
                        values.clientMode === mode ? 'border-brand bg-brand-soft text-brand-deep' : 'border-slate-300 bg-white',
                      )}
                    >
                      <input
                        type="radio"
                        value={mode}
                        className="accent-brand"
                        {...register('clientMode', {
                          onChange: () => {
                            form.clearErrors();
                            chooseClient('');
                          },
                        })}
                      />
                      {mode === 'EXISTING' ? 'My clients' : 'New client'}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {amending ? (
              <p className="text-sm">
                <strong>{order?.clientName}</strong>. To change the client, cancel this order and enter a new one.
              </p>
            ) : values.clientMode === 'EXISTING' ? (
              <FormField
                label="Client"
                required
                error={errors.clientId?.message}
                hint={
                  client &&
                  (client.lifecycleStatus !== 'ACTIVE'
                    ? 'A prospect. Credit Control sees this order first.'
                    : client.accountStatus === 'ON_HOLD'
                      ? 'Carries an account flag. Sales Administration sees this order first.'
                      : `Active client, account ${client.accountNumber}.`)
                }
              >
                {(control) => (
                  <Select {...control} {...register('clientId', { onChange: (e: { target: { value: string } }) => chooseClient(e.target.value) })}>
                    <option value="">Choose a client</option>
                    {available.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.lifecycleStatus === 'ACTIVE' ? '' : ', prospect'}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Pharmacy name" required error={errors.newClientName?.message} className="sm:col-span-2">
                  {(control) => <Input {...control} autoComplete="off" {...register('newClientName')} />}
                </FormField>
                <FormField label="Contact name" required error={errors.newClientContact?.message}>
                  {(control) => <Input {...control} autoComplete="off" {...register('newClientContact')} />}
                </FormField>
                <FormField label="Phone" required error={errors.newClientPhone?.message}>
                  {(control) => <Input {...control} type="tel" autoComplete="off" {...register('newClientPhone')} />}
                </FormField>
                <FormField label="Email" required error={errors.newClientEmail?.message}>
                  {(control) => <Input {...control} type="email" autoComplete="off" {...register('newClientEmail')} />}
                </FormField>
                <FormField label="Identifying reference" hint="Which reference to use is undecided (OD-14).">
                  {(control) => <Input {...control} autoComplete="off" {...register('newClientReference')} />}
                </FormField>
                {similar.length > 0 && (
                  <Notice tone="warning" title="This may already be a client" className="sm:col-span-2">
                    {similar.map((c) => c.name).join(', ')}. Check before you continue.
                  </Notice>
                )}
              </div>
            )}
          </Section>

          <Section title="2. Delivery">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Address line 1" required error={errors.line1?.message} className="sm:col-span-2">
                {(control) => <Input {...control} autoComplete="off" {...register('line1')} />}
              </FormField>
              <FormField label="Address line 2" className="sm:col-span-2">
                {(control) => <Input {...control} autoComplete="off" {...register('line2')} />}
              </FormField>
              <FormField label="Town or city">{(control) => <Input {...control} autoComplete="off" {...register('city')} />}</FormField>
              <FormField label="Postcode" required error={errors.postcode?.message}>
                {(control) => <Input {...control} autoComplete="off" {...register('postcode')} />}
              </FormField>
              <FormField label="Delivery instructions" error={errors.deliveryInstructions?.message} className="sm:col-span-2">
                {(control) => <Input {...control} {...register('deliveryInstructions')} />}
              </FormField>
              <FormField label="Notes" error={errors.notes?.message} className="sm:col-span-2">
                {(control) => <Textarea {...control} {...register('notes')} />}
              </FormField>
            </div>
          </Section>
        </div>

        <div className="min-w-0 space-y-6">
          <Section title="3. Products">
            <ProductPicker products={products} quantities={quantities} onAdd={addProduct} searchRef={searchRef} error={errors.lines?.message ?? errors.lines?.root?.message} />
          </Section>

          <Section title={`On this order (${lines.fields.length})`} flush>
            {lines.fields.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">Products you add appear here.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {lines.fields.map((field, index) => {
                  const product = products.find((p) => p.id === field.productId);
                  const name = product?.name ?? 'Unavailable product';
                  const quantity = values.lines[index]?.quantity ?? field.quantity;
                  const error = errors.lines?.[index]?.quantity?.message;
                  const step = 'inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
                  return (
                    <li key={field.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="text-sm font-semibold">{name}</p>
                        <p className="text-xs text-slate-600">
                          {product?.packSize}, {formatMoney(product?.listPrice)}
                        </p>
                        {product && quantity > availableFor(product) && (
                          <p className="text-xs font-semibold text-warning">Only {availableFor(product)} in stock. The rest may go on a back order.</p>
                        )}
                        {error && (
                          <p id={`${field.id}-error`} className="text-xs font-semibold text-danger">
                            {error}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" className={step} aria-label={`One fewer ${name}`} disabled={quantity <= 1} onClick={() => changeQuantity(index, quantity - 1)}>
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          step={1}
                          className="w-20 text-center tabular-nums"
                          aria-label={`Quantity of ${name}`}
                          hasError={Boolean(error)}
                          aria-invalid={Boolean(error)}
                          aria-describedby={error ? `${field.id}-error` : undefined}
                          {...register(`lines.${index}.quantity`, { valueAsNumber: true })}
                        />
                        <button type="button" className={step} aria-label={`One more ${name}`} onClick={() => changeQuantity(index, (quantity || 0) + 1)}>
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" className={cn(step, 'border-transparent text-danger hover:bg-red-50')} aria-label={`Remove ${name}`} onClick={() => lines.remove(index)}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
              <DecisionNote id="OD-09">Prices are not final. Tax is not included.</DecisionNote>
              <p className="text-sm">
                Subtotal <strong className="ml-1 tabular-nums">{formatMoney(subtotal)}</strong>
              </p>
            </div>
          </Section>

          {/* On phones and tablets the actions stay within reach at the bottom of the screen. */}
          <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-slate-200 bg-white px-4 py-2.5 lg:static lg:justify-end lg:border-0 lg:bg-transparent lg:p-0">
            {!amending && (
              <Button variant="secondary" size="lg" className="flex-1 lg:flex-none" disabled={save.isPending} onClick={saveDraft}>
                Save draft
              </Button>
            )}
            <Button type="submit" size="lg" className="flex-1 lg:flex-none" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : amending ? 'Save changes' : preferences.confirmBeforeSubmit ? 'Review order' : 'Submit order'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
