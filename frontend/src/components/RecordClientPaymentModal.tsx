import { isAxiosError } from 'axios';
import { format } from 'date-fns';
import { CalendarDays, Check, Hash, IndianRupee, Receipt } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useToast } from '../hooks/useToast';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientBill } from '../services/clientBillingApi';
import { formatCurrency } from '../utils/formatters';
import {
  billingDialogFieldIconClass,
  billingDialogInputClass,
  billingDialogTriggerClass,
  ClientBillingFormDialog,
} from './ClientBillingFormDialog';

export function RecordClientPaymentModal({
  invoice,
  onInvoiceUpdated,
}: {
  invoice: ClientBill;
  onInvoiceUpdated: (invoice: ClientBill) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const paymentId = useRef('');
  const amountInput = useRef<HTMLInputElement>(null);
  const amountErrorId = useId();
  const balanceLabelId = useId();
  const { showToast } = useToast();
  const [paymentDate, setPaymentDate] = useState('');
  const [amount, setAmount] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const amountInRupees = Number(amount);
  const amountInPaise = Math.round(amountInRupees * 100);
  const exceedsBalance = amountInRupees > invoice.balanceInPaise / 100;
  const remainingBalanceInPaise = !exceedsBalance && Number.isSafeInteger(amountInPaise) &&
    amountInPaise > 0 && amountInRupees === amountInPaise / 100
    ? invoice.balanceInPaise - amountInPaise
    : null;

  const open = () => {
    paymentId.current = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    setPaymentDate(format(new Date(), 'yyyy-MM-dd'));
    setAmount('');
    setTransactionId('');
    setError('');
    dialog.current?.showModal();
    amountInput.current?.focus();
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || remainingBalanceInPaise === null) return;

    setSaving(true);
    setError('');
    try {
      const updated = await clientBillingApi.recordPayment(invoice._id, {
        paymentId: paymentId.current,
        amountInPaise,
        paymentDate,
        transactionId: transactionId.trim() || undefined,
      });
      dialog.current?.close();
      onInvoiceUpdated(updated);
      showToast('Payment recorded. The receipt is ready to view or download.');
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
        <button type="button" aria-haspopup="dialog" onClick={open} className={billingDialogTriggerClass}>
          <Receipt aria-hidden="true" className="h-4 w-4 text-indigo-200" />
          Record Payment
        </button>
      )}
      <ClientBillingFormDialog
        dialogRef={dialog}
        title="Record Payment"
        icon={Receipt}
        submitLabel="Save Payment"
        submitIcon={Check}
        saving={saving}
        error={error}
        onSubmit={save}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 sm:col-span-2">
          <div className="min-w-0 break-words">
            <p className="text-sm font-semibold text-indigo-950">{invoice.clientName}</p>
            <p className="mt-0.5 text-xs text-indigo-800">Invoice {invoice.invoiceNumber}</p>
          </div>
          <dl className="min-w-0 break-words">
            <dt className="text-xs font-medium text-indigo-800">Balance due</dt>
            <dd className="text-lg font-bold tabular-nums text-indigo-950">{formatCurrency(invoice.balanceInPaise / 100)}</dd>
          </dl>
        </div>
        <label className="min-w-0 text-sm font-semibold text-slate-800">
          Amount received (INR) <span aria-hidden="true" className="text-indigo-600">*</span>
          <span className="relative mt-1.5 block">
            <IndianRupee aria-hidden="true" className={billingDialogFieldIconClass} />
            <input
              ref={amountInput}
              name="amount"
              type="number"
              inputMode="decimal"
              required
              min="0.01"
              max={invoice.balanceInPaise / 100}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.currentTarget.value)}
              aria-invalid={exceedsBalance || undefined}
              aria-describedby={exceedsBalance ? amountErrorId : undefined}
              className={billingDialogInputClass}
            />
          </span>
          {exceedsBalance && (
            <span id={amountErrorId} className="mt-1.5 block text-xs text-rose-700">
              Amount cannot exceed the balance due.
            </span>
          )}
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-800">
          Payment date <span aria-hidden="true" className="text-indigo-600">*</span>
          <span className="relative mt-1.5 block">
            <CalendarDays aria-hidden="true" className={billingDialogFieldIconClass} />
            <input
              name="paymentDate"
              type="date"
              required
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.currentTarget.value)}
              className={billingDialogInputClass}
            />
          </span>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-800 sm:col-span-2">
          Transaction ID <span className="font-normal text-slate-500">(optional)</span>
          <span className="relative mt-1.5 block">
            <Hash aria-hidden="true" className={billingDialogFieldIconClass} />
            <input
              name="transactionId"
              type="text"
              maxLength={100}
              value={transactionId}
              onChange={(event) => setTransactionId(event.currentTarget.value)}
              className={billingDialogInputClass}
            />
          </span>
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 sm:col-span-2">
          <span id={balanceLabelId} className="text-sm font-medium text-slate-700">Balance after payment</span>
          <output
            aria-labelledby={balanceLabelId}
            className="font-semibold tabular-nums text-indigo-950"
          >
            {remainingBalanceInPaise === null ? '—' : formatCurrency(remainingBalanceInPaise / 100)}
          </output>
        </div>
      </ClientBillingFormDialog>
    </>
  );
}
