import { isAxiosError } from 'axios';
import { format } from 'date-fns';
import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useToast } from '../hooks/useToast';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientBill } from '../services/clientBillingApi';
import { formatCurrency } from '../utils/formatters';

const fieldClass = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm';

export function RecordClientPaymentModal({
  invoice,
  onInvoiceUpdated,
}: {
  invoice: ClientBill;
  onInvoiceUpdated: (invoice: ClientBill) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const paymentId = useRef('');
  const titleId = useId();
  const { showToast } = useToast();
  const [paymentDate, setPaymentDate] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const open = () => {
    paymentId.current = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    setPaymentDate(format(new Date(), 'yyyy-MM-dd'));
    setAmount('');
    setError('');
    dialog.current?.showModal();
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError('');
    try {
      const updated = await clientBillingApi.recordPayment(invoice._id, {
        paymentId: paymentId.current,
        amountInPaise: Math.round(Number(amount) * 100),
        paymentDate,
      });
      dialog.current?.close();
      onInvoiceUpdated(updated);
      showToast('Payment recorded. The receipt is ready to download.');
    } catch (cause) {
      const response = isAxiosError<{ message?: string; data?: ClientBill }>(cause) ? cause.response?.data : undefined;
      const message = response?.message || 'Could not confirm the payment. Try again to check its status.';
      const currentInvoice = response?.data;
      if (currentInvoice?.balanceInPaise === 0) {
        dialog.current?.close();
        showToast(message, 'error');
      } else {
        setError(message);
      }
      if (currentInvoice) onInvoiceUpdated(currentInvoice);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {invoice.balanceInPaise > 0 && (
        <button
          type="button"
          onClick={open}
          className="min-h-11 w-full rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 sm:w-auto"
        >
          Record Payment
        </button>
      )}
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onCancel={(event) => { if (saving) event.preventDefault(); }}
        className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-900/60 sm:p-6"
      >
        <h2 id={titleId} className="text-lg font-semibold text-indigo-900">Record Payment</h2>
        <p className="mb-4 mt-1 break-words text-sm text-slate-600">
          {invoice.invoiceNumber} · {invoice.clientName} · Balance due {formatCurrency(invoice.balanceInPaise / 100)}
        </p>
        <form onSubmit={save} className="space-y-4">
          <label className="block text-sm font-medium">
            Amount received (INR)
            <input
              name="amount"
              type="number"
              inputMode="decimal"
              required
              min="0.01"
              max={invoice.balanceInPaise / 100}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.currentTarget.value)}
              disabled={saving}
              className={fieldClass}
            />
          </label>
          <label className="block text-sm font-medium">
            Payment date
            <input
              name="paymentDate"
              type="date"
              required
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.currentTarget.value)}
              disabled={saving}
              className={fieldClass}
            />
          </label>
          {error && <p role="alert" className="break-words text-sm text-rose-700">{error}</p>}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              disabled={saving}
              className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Payment'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
