import { ArrowUpRight, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useToast } from '../hooks/useToast';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientBill, ClientPaymentReceipt } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';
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
  const { showToast } = useToast();

  const downloadReceipt = async (invoiceId: string, receipt: ClientPaymentReceipt) => {
    try {
      await clientBillingApi.downloadReceipt(invoiceId, receipt);
    } catch {
      showToast('Could not download the payment receipt.', 'error');
    }
  };

  const recentReceipts = bills.flatMap((bill) =>
    [...bill.receipts].reverse().map((receipt) => ({
      bill,
      receipt,
      date: receipt.createdAt ?? `${receipt.paymentDate}T00:00:00`,
    }))
  ).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 5);
  const recentInvoices = bills.slice(0, 5);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section aria-labelledby="recent-receipt-title" className={`${panelClass} lg:col-span-7`}>
        <header className="border-b border-slate-200/80 px-6 py-4">
          <h2 id="recent-receipt-title" className="font-heading text-base font-bold text-indigo-900">Recent Receipts</h2>
        </header>
        {recentReceipts.length ? (
          <div className="flex-1 overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="px-3 py-3">Receipt No.</th>
                  <th scope="col" className="hidden px-3 py-3 xl:table-cell">Client</th>
                  <th scope="col" className="px-3 py-3">Amount</th>
                  <th scope="col" className="hidden px-3 py-3 xl:table-cell">Date</th>
                  <th scope="col" className="px-3 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-sm">
                {recentReceipts.map(({ bill, receipt, date }) => {
                  const dateLabel = receipt.createdAt ? 'Created' : 'Payment date';
                  return (
                    <tr key={`${bill._id}-${receipt.id}`} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-3 py-3.5 align-top">
                        <p className="break-all font-mono text-xs font-bold text-indigo-950">{receipt.receiptNumber}</p>
                        <p className="mt-0.5 break-all text-xs text-slate-600">{bill.invoiceNumber}</p>
                        <div className="mt-1 space-y-1 xl:hidden">
                          <p className="text-xs font-semibold text-slate-900 [overflow-wrap:anywhere]">{bill.clientName}</p>
                          <p className="text-xs text-slate-500">{dateLabel} <time dateTime={date}>{formatDate(date)}</time></p>
                        </div>
                      </td>
                      <td className="hidden px-3 py-3.5 font-semibold text-slate-900 [overflow-wrap:anywhere] xl:table-cell">{bill.clientName}</td>
                      <td className="px-3 py-3.5 font-bold text-emerald-700">{formatCurrency(receipt.amountInPaise / 100)}</td>
                      <td className="hidden px-3 py-3.5 text-xs text-slate-500 xl:table-cell">
                        <span className="block font-semibold text-slate-800">{dateLabel}</span>
                        <time dateTime={date}>{formatDate(date)}</time>
                      </td>
                      <td className="pr-2 text-right">
                        <button
                          type="button"
                          onClick={() => downloadReceipt(bill._id, receipt)}
                          title="Download receipt PDF"
                          aria-label={`Download receipt ${receipt.receiptNumber} as PDF`}
                          className={downloadClass}
                        >
                          <Download aria-hidden="true" className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-10 text-center text-sm text-slate-500">No payment receipts yet.</p>
        )}
      </section>

      <section aria-labelledby="recent-invoice-title" className={`${panelClass} lg:col-span-5`}>
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-200/80 px-6 py-4">
          <h2 id="recent-invoice-title" className="font-heading text-base font-bold text-indigo-900">Recent Invoices</h2>
          <Link
            to="/client-billing/bills"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900"
          >
            All Invoices <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </header>
        {recentInvoices.length ? (
          <ul className="flex-1 divide-y divide-slate-200/60">
            {recentInvoices.map((bill) => (
              <li key={bill._id} className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50/80">
                <div className="min-w-0 flex-1 break-words">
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
