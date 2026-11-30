import { isAxiosError } from 'axios';
import { format } from 'date-fns';
import { useState } from 'react';
import { BillingClient, ClientBill, clientBillingApi } from '../services/clientBillingApi';
import type { PaymentStatus } from '../types';
import { formatCurrency } from '../utils/formatters';
import { InvoiceBreakdown } from './InvoiceBreakdown';

const fieldClass = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm';

const initialAmounts = { amount: '', gst: '', discount: '', advance: '' };
const numericFields = [
  { name: 'amount', label: 'Service amount (INR)', min: '0.01', required: true },
  { name: 'discount', label: 'Discount (INR)', min: '0', required: false },
  { name: 'gst', label: 'GST rate (%)', min: '0', required: false },
  { name: 'advance', label: 'Advance payment (INR)', min: '0', required: false },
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const amountInPaise = asHundredths(amounts.amount);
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
  const showBreakdown = amountInPaise > 0 && !discountTooHigh && !advanceTooHigh &&
    gstRateBasisPoints >= 0 && gstRateBasisPoints <= 10000 && discountInPaise >= 0 && advanceInPaise >= 0;

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !showBreakdown) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    setError('');
    setSaving(true);
    try {
      const invoice = await clientBillingApi.createBill({
        clientId: String(fields.get('clientId')),
        description: String(fields.get('description')).trim(),
        invoiceDate: String(fields.get('invoiceDate')),
        amountInPaise,
        gstRateBasisPoints,
        discountInPaise,
        advanceInPaise,
      });
      form.reset();
      setAmounts(initialAmounts);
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
      className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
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
        <label className="min-w-0 text-sm font-medium sm:col-span-2">
          Service description
          <textarea name="description" required maxLength={1000} rows={4} className={fieldClass} />
        </label>
        {numericFields.map(({ name, label, min, required }) => {
          const max = {
            amount: 999999999.99,
            discount: amountInPaise / 100,
            gst: 100,
            advance: totalInPaise / 100,
          }[name];
          const errorText = name === 'discount' && discountTooHigh
            ? 'Discount cannot exceed the service amount.'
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
                required={required}
                step="0.01"
                min={min}
                max={max}
                placeholder={required ? undefined : '0'}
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
      <div className="min-w-0 space-y-4">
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
