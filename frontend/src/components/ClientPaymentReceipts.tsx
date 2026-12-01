import type { ClientBill } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';
import { ClientPaymentReceiptActions } from './ClientPaymentReceiptActions';

export function ClientPaymentReceipts({ invoice }: { invoice: ClientBill }) {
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
            <ClientPaymentReceiptActions invoice={invoice} receipt={receipt} />
          </li>
        ))}
      </ul>
    </section>
  );
}
