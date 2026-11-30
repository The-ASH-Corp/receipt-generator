import { useToast } from '../hooks/useToast';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientBill, ClientPaymentReceipt } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';

export function ClientPaymentReceipts({ invoice }: { invoice: ClientBill }) {
  const { showToast } = useToast();

  const download = async (receipt: ClientPaymentReceipt) => {
    try {
      await clientBillingApi.downloadReceipt(invoice._id, receipt);
    } catch {
      showToast('Could not download the payment receipt.', 'error');
    }
  };

  if (!invoice.receipts.length) return null;

  return (
    <section className="mt-3 border-t border-slate-200 pt-3">
      <h3 className="text-sm font-semibold text-indigo-950">Payment Receipts</h3>
      <ul className="mt-2 divide-y divide-slate-200">
        {invoice.receipts.map((receipt) => (
          <li key={receipt.id} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 break-words">
              <p className="text-sm font-medium">{formatCurrency(receipt.amountInPaise / 100)} received</p>
              <p className="text-xs text-slate-600">
                <time dateTime={receipt.paymentDate}>{formatDate(`${receipt.paymentDate}T00:00:00`)}</time>
                {' · '}{receipt.receiptNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={() => download(receipt)}
              aria-label={`Download receipt ${receipt.receiptNumber}`}
              className="min-h-11 shrink-0 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
            >
              Download Receipt
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
