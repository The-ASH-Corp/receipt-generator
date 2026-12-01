import { Download, Eye, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useToast } from '../hooks/useToast';
import type { ClientBillingSettingsContext } from '../layouts/AdminLayout';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientBill, ClientPaymentReceipt } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';

const actionClass = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 disabled:opacity-60';
const recordedAtFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function ClientPaymentReceiptActions({ invoice, receipt, compact = false }: {
  invoice: ClientBill;
  receipt: ClientPaymentReceipt;
  compact?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { showToast } = useToast();
  const { settings } = useOutletContext<ClientBillingSettingsContext>();
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const previousBalance = receipt.balanceAfterInPaise + receipt.amountInPaise;
  const details = [
    ['Invoice number', invoice.invoiceNumber],
    ...(settings?.gstin ? [['Company GSTIN', settings.gstin]] : []),
    ['Client', invoice.clientName],
    ...(invoice.clientEmail ? [['Client email', invoice.clientEmail]] : []),
    ['Payment type', receipt.id === 'advance' ? 'Advance payment' : 'Invoice payment'],
    ['Payment date', formatDate(`${receipt.paymentDate}T00:00:00`)],
    ...(receipt.createdAt ? [['Recorded at', recordedAtFormat.format(new Date(receipt.createdAt))]] : []),
    ['Transaction ID', receipt.transactionId || 'Not provided'],
    ['Payment status', receipt.balanceAfterInPaise === 0 ? 'Paid in full' : 'Partial payment'],
  ];
  const amounts = [
    ['Invoice total', invoice.totalInPaise],
    ['Balance before payment', previousBalance],
    ['Amount received', receipt.amountInPaise],
    ['Balance after payment', receipt.balanceAfterInPaise],
  ] as const;

  const download = async () => {
    setDownloading(true);
    setDownloadFailed(false);
    try {
      await clientBillingApi.downloadReceipt(invoice._id, receipt);
    } catch {
      if (dialogRef.current?.open) setDownloadFailed(true);
      else showToast('Could not download the payment receipt.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <div className={compact
        ? 'inline-flex shrink-0 items-center gap-1'
        : 'grid w-full grid-cols-2 items-stretch gap-2 sm:inline-flex sm:w-auto'}
      >
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`View receipt ${receipt.receiptNumber}`}
          className={actionClass}
          onClick={() => {
            setDownloadFailed(false);
            dialogRef.current?.showModal();
          }}
        >
          <Eye aria-hidden="true" className="h-4 w-4 shrink-0" />
          {compact ? 'View' : 'View Receipt'}
        </button>
        <button
          type="button"
          title="Download receipt PDF"
          aria-label={`Download receipt ${receipt.receiptNumber} as PDF`}
          disabled={downloading}
          onClick={download}
          className={`${actionClass} ${compact ? '' : 'border border-indigo-200 py-2 text-center sm:px-3'}`}
        >
          <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
          {!compact && <><span className="sm:hidden">Download PDF</span><span className="hidden sm:inline">Download Receipt</span></>}
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-1.5rem)] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-left text-slate-900 shadow-2xl backdrop:bg-slate-950/60"
      >
        <div className="flex max-h-[calc(100dvh-1.5rem-2px)] flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 bg-indigo-950 px-4 py-3 text-white sm:px-6">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold">Payment Receipt</h2>
              <p className="break-all text-sm text-indigo-200">{receipt.receiptNumber}</p>
            </div>
            <button
              type="button"
              aria-label="Close receipt"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-indigo-100 hover:bg-white/10"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </header>

          <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
            <dl className="grid gap-3 sm:grid-cols-2">
              {details.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs font-medium text-slate-600">{label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
            <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
              {amounts.map(([label, value]) => (
                <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <dt className="text-slate-700">{label}</dt>
                  <dd className="font-semibold tabular-nums text-indigo-950">{formatCurrency(value / 100)}</dd>
                </div>
              ))}
            </dl>
          </div>

          <footer className="shrink-0 space-y-2 border-t border-slate-200 px-4 py-3 text-right sm:px-6">
            {downloadFailed && <p role="alert" className="text-sm text-rose-700">Could not download the payment receipt.</p>}
            <button
              type="button"
              onClick={download}
              disabled={downloading}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-900 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              {downloading ? 'Downloading…' : 'Download PDF'}
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
