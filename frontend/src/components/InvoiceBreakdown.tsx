import type { ClientBill } from '../services/clientBillingApi';
import { formatCurrency } from '../utils/formatters';
import { PaymentStatusBadge } from './StatusBadge';

type InvoiceAmounts = Pick<ClientBill, 'amountInPaise' | 'discountInPaise' | 'taxableInPaise' |
  'gstRateBasisPoints' | 'gstInPaise' | 'totalInPaise' | 'advanceInPaise' | 'balanceInPaise' | 'paymentStatus'> &
  Partial<Pick<ClientBill, 'paidInPaise'>>;

export function InvoiceBreakdown({ invoice }: { invoice: InvoiceAmounts }) {
  const paidInPaise = invoice.paidInPaise ?? invoice.advanceInPaise;
  const rows: Array<[string, number]> = [
    ['Service subtotal', invoice.amountInPaise],
    ['Discount', invoice.discountInPaise],
    ['Taxable amount', invoice.taxableInPaise],
    [`GST (${invoice.gstRateBasisPoints / 100}%)`, invoice.gstInPaise],
    ['Invoice total', invoice.totalInPaise],
    ['Advance payment', invoice.advanceInPaise],
  ];
  if (paidInPaise > invoice.advanceInPaise) rows.push(['Total received', paidInPaise]);

  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([label, amount]) => (
        <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <dt className="text-slate-600">{label}</dt>
          <dd className="min-w-0 font-medium tabular-nums [overflow-wrap:anywhere]">{formatCurrency(amount / 100)}</dd>
        </div>
      ))}
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 border-t border-indigo-200 pt-2 font-semibold text-indigo-950">
        <dt>Balance due</dt>
        <dd className="min-w-0 tabular-nums [overflow-wrap:anywhere]">{formatCurrency(invoice.balanceInPaise / 100)}</dd>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <dt className="text-slate-600">Payment status</dt>
        <dd><PaymentStatusBadge status={invoice.paymentStatus} /></dd>
      </div>
    </dl>
  );
}
