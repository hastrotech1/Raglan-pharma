import { z } from 'zod';
import type { Client, OrderSummaryView } from '@/src/types/domain';

const EMAIL = z.email();

const fields = z.object({
  clientMode: z.enum(['EXISTING', 'NEW']),
  clientId: z.string(),
  newClientName: z.string(),
  newClientReference: z.string(),
  newClientContact: z.string(),
  newClientPhone: z.string(),
  newClientEmail: z.string(),
  salesmanId: z.string(),
  paperFormNumber: z.string(),
  line1: z.string(),
  line2: z.string(),
  city: z.string(),
  postcode: z.string(),
  country: z.string(),
  deliveryInstructions: z.string().max(300, 'Use 300 characters or fewer.'),
  notes: z.string().max(500, 'Use 500 characters or fewer.'),
  lines: z.array(
    z.object({
      productId: z.string(),
      quantity: z.number({ error: 'Enter a quantity.' }).int('Use a whole number.').min(1, 'Enter 1 or more.').max(9999, 'Enter 9,999 or fewer.'),
    }),
  ),
});

export type OrderFormValues = z.infer<typeof fields>;
type Field = keyof OrderFormValues;

function required(values: OrderFormValues, ctx: z.RefinementCtx<OrderFormValues>, checks: Array<[Field, string]>) {
  for (const [field, message] of checks) {
    if (!String(values[field]).trim()) ctx.addIssue({ code: 'custom', path: [field], message });
  }
}

/** A draft can be saved half finished. Only a new client's name is needed, to have a record at all. */
export const draftSchema = fields.superRefine((values, ctx) => {
  if (values.clientMode === 'NEW') required(values, ctx, [['newClientName', 'Enter a name so the draft can be saved.']]);
});

/** What a submitted order needs. The list is illustrative until Raglan settles OD-02. */
export const submitSchema = fields.superRefine((values, ctx) => {
  if (values.clientMode === 'EXISTING') {
    required(values, ctx, [['clientId', 'Choose a client.']]);
  } else {
    required(values, ctx, [
      ['newClientName', 'Enter the pharmacy name.'],
      ['newClientContact', 'Enter a contact name.'],
      ['newClientPhone', 'Enter a phone number.'],
      ['newClientEmail', 'Enter an email address.'],
    ]);
    if (values.newClientEmail.trim() && !EMAIL.safeParse(values.newClientEmail.trim()).success) {
      ctx.addIssue({ code: 'custom', path: ['newClientEmail'], message: 'Enter an email address like name@pharmacy.example.' });
    }
  }
  required(values, ctx, [
    ['line1', 'Enter the first line of the address.'],
    ['postcode', 'Enter the postcode.'],
  ]);
  if (values.lines.length === 0) ctx.addIssue({ code: 'custom', path: ['lines'], message: 'Add at least one product.' });
});

export function addressFields(client: Client | undefined): Pick<OrderFormValues, 'line1' | 'line2' | 'city' | 'postcode' | 'country'> {
  const address = client?.addresses.find((a) => a.isDefault) ?? client?.addresses[0];
  return {
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    city: address?.city ?? '',
    postcode: address?.postcode ?? '',
    country: address?.country ?? 'GB',
  };
}

export function initialValues(input: { order?: OrderSummaryView; client?: Client; salesmanId: string }): OrderFormValues {
  const { order, client, salesmanId } = input;
  return {
    clientMode: 'EXISTING',
    clientId: order?.clientId ?? client?.id ?? '',
    newClientName: '',
    newClientReference: '',
    newClientContact: '',
    newClientPhone: '',
    newClientEmail: '',
    salesmanId: order?.salesmanId ?? client?.allocatedSalesmanId ?? salesmanId,
    paperFormNumber: order?.paperFormNumber ?? '',
    ...(order
      ? { ...order.delivery, line2: order.delivery.line2 ?? '' }
      : addressFields(client)),
    deliveryInstructions: order?.deliveryInstructions ?? '',
    notes: order?.notes ?? '',
    lines: order?.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })) ?? [],
  };
}

export function deliveryFrom(values: OrderFormValues) {
  return {
    line1: values.line1.trim(),
    line2: values.line2.trim() || undefined,
    city: values.city.trim(),
    postcode: values.postcode.trim().toUpperCase(),
    country: values.country || 'GB',
  };
}
