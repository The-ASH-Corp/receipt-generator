import { isAxiosError } from 'axios';
import { format } from 'date-fns';
import { useRef, useState } from 'react';
import { BillingClient, ClientBill, clientBillingApi } from '../services/clientBillingApi';
import type { PaymentStatus } from '../types';
import { formatCurrency } from '../utils/formatters';
import { InvoiceBreakdown } from './InvoiceBreakdown';

const fieldClass = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base';

const initialAmounts = { gst: '', discount: '', advance: '' };
const newItem = (id: number) => ({ id, description: '', quantity: '1', unitPrice: '' });
const maxServiceAmountInPaise = 99999999999;
const maxServiceItems = 100;
const numericFields = [
  { name: 'discount', label: 'Discount (INR)' },
  { name: 'gst', label: 'GST rate (%)' },
  { name: 'advance', label: 'Advance payment (INR)' },
] as const;

const asHundredths = (value: string) => Math.round(Number(value) * 100);

export function ClientInvoiceForm({
  clients,
  onCreated,
}: {
  clients: BillingClient[];
  onCreated: (invoice: ClientBill) => void;
}) {
  const [amounts, setAmounts] = useState(initialAmounts);
  const [items, setItems] = useState(() => [newItem(0)]);
  const nextItemId = useRef(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const invoiceItems = items.map((item) => ({
    description: item.description.trim(),
    quantity: Number(item.quantity),
    unitPriceInPaise: asHundredths(item.unitPrice),
  }));
  const amountInPaise = invoiceItems.reduce((sum, item) => sum + item.quantity * item.unitPriceInPaise, 0);
  const gstRateBasisPoints = asHundredths(amounts.gst);
  const discountInPaise = asHundredths(amounts.discount);
  const advanceInPaise = asHundredths(amounts.advance);
  const taxableInPaise = Math.max(0, amountInPaise - discountInPaise);
  const gstInPaise = Math.round(taxableInPaise * gstRateBasisPoints / 10000);
  const totalInPaise = taxableInPaise + gstInPaise;
  const balanceInPaise = Math.max(0, totalInPaise - advanceInPaise);
  const paymentStatus: PaymentStatus = balanceInPaise === 0 ? 'Paid' : advanceInPaise > 0 ? 'Partially Paid' : 'Pending';
  const discountTooHigh = discountInPaise > amountInPaise;
  const advanceTooHigh = advanceInPaise > totalInPaise;
  const showBreakdown = amountInPaise > 0 && amountInPaise <= maxServiceAmountInPaise &&
    items.every((item, index) => {
      const { quantity, unitPriceInPaise } = invoiceItems[index];
      return item.unitPrice !== '' && Number.isInteger(quantity) && quantity > 0 && quantity <= 999999 &&
        unitPriceInPaise >= 0;
    }) &&
    !discountTooHigh && !advanceTooHigh &&
    gstRateBasisPoints >= 0 && gstRateBasisPoints <= 10000 && discountInPaise >= 0 && advanceInPaise >= 0;

  const updateItem = (id: number, field: 'description' | 'quantity' | 'unitPrice', value: string) => {
    setItems((previous) => previous.map((item) => item.id === id ? { ...item, [field]: value } : item));
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (invoiceItems.some((item) => !item.description)) {
      setError('Enter a description for every service item.');
      return;
    }
    if (!showBreakdown) {
      setError('Check the service subtotal, discount, GST, and advance payment amounts.');
      return;
    }

    const form = event.currentTarget;
    const fields = new FormData(form);
    setError('');
    setSaving(true);
    try {
      const invoice = await clientBillingApi.createBill({
        clientId: String(fields.get('clientId')),
        invoiceDate: String(fields.get('invoiceDate')),
        items: invoiceItems,
        gstRateBasisPoints,
        discountInPaise,
        advanceInPaise,
      });
      form.reset();
      setAmounts(initialAmounts);
      const id = nextItemId.current++;
      setItems([newItem(id)]);
      onCreated(invoice);
    } catch (cause) {
      const message = isAxiosError<{ message?: string }>(cause) ? cause.response?.data?.message : undefined;
      setError(message || 'Could not generate the invoice. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={save}
      className="grid min-w-0 gap-5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
    >
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="min-w-0 text-sm font-medium">
          Invoice number
          <p className={`${fieldClass} flex items-center bg-slate-50 text-slate-600`}>Assigned when saved</p>
        </div>
        <label className="min-w-0 text-sm font-medium">
          Invoice date
          <input name="invoiceDate" type="date" required defaultValue={format(new Date(), 'yyyy-MM-dd')} className={fieldClass} />
        </label>
        <label className="min-w-0 text-sm font-medium sm:col-span-2">
          Client
          <select name="clientId" required defaultValue={clients.length === 1 ? clients[0]._id : ''} className={fieldClass}>
            <option value="" disabled>Choose a client</option>
            {clients.map((client) => (
              <option key={client._id} value={client._id}>
                {client.name}{client.email ? ` (${client.email})` : ''}
              </option>
            ))}
          </select>
        </label>
        <fieldset disabled={saving} className="min-w-0 space-y-3 sm:col-span-2">
          <legend className="mb-2 text-sm font-semibold text-indigo-900">Service items</legend>
          {items.map((item, index) => (
            <div key={item.id} className="space-y-3 rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-indigo-900">Service {index + 1}</h2>
                {items.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove service ${index + 1}`}
                    onClick={() => setItems((previous) => previous.filter(({ id }) => id !== item.id))}
                    className="min-h-11 rounded-lg px-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="block text-sm font-medium">
                Service description
                <textarea
                  required maxLength={1000} rows={2} name="description" value={item.description}
                  onChange={(event) => updateItem(item.id, 'description', event.currentTarget.value)}
                  className={fieldClass}
                />
              </label>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3">
                <label className="min-w-0 text-sm font-medium">
                  Quantity
                  <input
                    required name="quantity" type="number" inputMode="numeric" step={1} min={1} max={999999}
                    value={item.quantity}
                    onChange={(event) => updateItem(item.id, 'quantity', event.currentTarget.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="min-w-0 text-sm font-medium">
                  Unit price (INR)
                  <input
                    required name="unitPrice" type="number" inputMode="decimal"
                    step="0.01" min="0" max={maxServiceAmountInPaise / 100} value={item.unitPrice}
                    onChange={(event) => updateItem(item.id, 'unitPrice', event.currentTarget.value)}
                    className={fieldClass}
                  />
                </label>
              </div>
              <p className="break-words text-right text-sm text-slate-600">
                Line total <strong className="ml-1 text-indigo-900">
                  {formatCurrency(invoiceItems[index].quantity * invoiceItems[index].unitPriceInPaise / 100)}
                </strong>
              </p>
            </div>
          ))}
          <button
            type="button"
            disabled={items.length >= maxServiceItems}
            onClick={() => {
              const id = nextItemId.current++;
              setItems((previous) => [...previous, newItem(id)]);
            }}
            className="min-h-11 w-full rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 disabled:opacity-60 sm:w-auto"
          >
            Add Service
          </button>
        </fieldset>
        {numericFields.map(({ name, label }) => {
          const max = {
            discount: amountInPaise / 100,
            gst: 100,
            advance: totalInPaise / 100,
          }[name];
          const errorText = name === 'discount' && discountTooHigh
            ? 'Discount cannot exceed the service subtotal.'
            : name === 'advance' && advanceTooHigh
              ? `Advance cannot exceed ${formatCurrency(totalInPaise / 100)}.`
              : '';

          return (
            <label key={name} className="min-w-0 text-sm font-medium">
              {label}
              <input
                type="number"
                inputMode="decimal"
                name={name}
                step="0.01"
                min="0"
                max={max}
                placeholder="0"
                value={amounts[name]}
                aria-invalid={errorText ? true : undefined}
                aria-describedby={errorText ? `invoice-${name}-error` : undefined}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setAmounts((previous) => ({ ...previous, [name]: value }));
                }}
                className={fieldClass}
              />
              {errorText && <span id={`invoice-${name}-error`} className="mt-1 block text-xs text-rose-700">{errorText}</span>}
            </label>
          );
        })}
      </div>
      <div className="min-w-0 space-y-4 xl:self-start 2xl:top-6 2xl:[@media(min-height:700px)]:sticky">
        <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
          <h2 className="text-sm font-semibold text-indigo-900">Invoice summary</h2>
          <p className="text-xs text-slate-600">GST is applied after the discount.</p>
          {showBreakdown ? (
            <InvoiceBreakdown invoice={{
              amountInPaise, discountInPaise, taxableInPaise, gstRateBasisPoints, gstInPaise,
              totalInPaise, advanceInPaise, balanceInPaise, paymentStatus,
            }} />
          ) : (
            <p className="text-sm text-slate-600">Enter valid amounts to see GST, balance due, and payment status.</p>
          )}
        </div>
        {error && <p role="alert" className="break-words text-sm text-rose-700">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 w-full rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Generate Invoice'}
        </button>
      </div>
    </form>
  );
}
