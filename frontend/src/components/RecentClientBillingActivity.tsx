import { ArrowUpRight, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ClientBill } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';
import { ClientPaymentReceiptActions } from './ClientPaymentReceiptActions';
import { PaymentStatusBadge } from './StatusBadge';

const panelClass = 'flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs';
const downloadClass = 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 hover:text-indigo-900';

export function RecentClientBillingActivity({
  bills,
  onDownloadInvoice,
}: {
  bills: ClientBill[];
  onDownloadInvoice: (bill: ClientBill) => void;
}) {
  const recentReceipts = bills.flatMap((bill) =>
    [...bill.receipts].reverse().map((receipt) => ({
      bill,
      receipt,
      date: receipt.createdAt ?? `${receipt.paymentDate}T00:00:00`,
    }))
  ).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 5);
  const recentInvoices = bills.slice(0, 5);

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <section aria-labelledby="recent-receipt-title" className={panelClass}>
        <header className="border-b border-slate-200/80 px-4 py-4 sm:px-6">
          <h2 id="recent-receipt-title" className="font-heading text-base font-bold text-indigo-900">Recent Receipts</h2>
        </header>
        {recentReceipts.length ? (
          <ul className="min-w-0 divide-y divide-slate-200/60">
            {recentReceipts.map(({ bill, receipt, date }) => (
              <li key={`${bill._id}-${receipt.id}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-start gap-x-2 gap-y-1 px-4 py-3 hover:bg-slate-50/80 sm:px-6">
                <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
                  <p className="text-sm font-semibold text-slate-900">{bill.clientName}</p>
                  <p className="font-mono text-xs font-bold text-indigo-950">{receipt.receiptNumber}</p>
                  <p className="text-xs text-slate-600">{bill.invoiceNumber}</p>
                </div>
                <p className="min-w-0 text-right text-sm font-bold tabular-nums text-emerald-700 [overflow-wrap:anywhere]">{formatCurrency(receipt.amountInPaise / 100)}</p>
                <p className="self-center text-xs text-slate-600">
                  {receipt.createdAt ? 'Created' : 'Payment date'}{' '}
                  <time dateTime={date}>{formatDate(date)}</time>
                </p>
                <div className="justify-self-end">
                  <ClientPaymentReceiptActions invoice={bill} receipt={receipt} compact />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-10 text-center text-sm text-slate-500">No payment receipts yet.</p>
        )}
      </section>

      <section aria-labelledby="recent-invoice-title" className={panelClass}>
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-200/80 px-4 py-4 sm:px-6">
          <h2 id="recent-invoice-title" className="font-heading text-base font-bold text-indigo-900">Recent Invoices</h2>
          <Link
            to="/client-billing/bills"
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            All Invoices <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </header>
        {recentInvoices.length ? (
          <ul className="flex-1 divide-y divide-slate-200/60">
            {recentInvoices.map((bill) => (
              <li key={bill._id} className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50/80">
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <p className="break-all text-sm font-bold text-slate-900">{bill.invoiceNumber}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{bill.clientName}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    <time dateTime={bill.createdAt}>{formatDate(bill.createdAt)}</time>
                    {' · '}<strong className="text-slate-800">{formatCurrency(bill.totalInPaise / 100)}</strong>
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <PaymentStatusBadge status={bill.paymentStatus} />
                  <button
                    type="button"
                    onClick={() => onDownloadInvoice(bill)}
                    title="Download invoice PDF"
                    aria-label={`Download invoice ${bill.invoiceNumber} as PDF`}
                    className={downloadClass}
                  >
                    <Download aria-hidden="true" className="h-3.5 w-3.5" /> PDF
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-10 text-center text-sm text-slate-500">No invoices generated yet.</p>
        )}
      </section>
    </div>
  );
}
