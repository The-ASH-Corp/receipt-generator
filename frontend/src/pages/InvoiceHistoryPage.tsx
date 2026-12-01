import { Search } from 'lucide-react';
import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ClientPaymentReceipts } from '../components/ClientPaymentReceipts';
import { InvoiceBreakdown } from '../components/InvoiceBreakdown';
import { Pagination } from '../components/Pagination';
import { RecordClientPaymentModal } from '../components/RecordClientPaymentModal';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { useBillingList } from '../hooks/useBillingList';
import { useToast } from '../hooks/useToast';
import type { ClientBillingSettingsContext } from '../layouts/AdminLayout';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientBill, InvoiceListQuery } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';

const initialQuery: InvoiceListQuery = { search: '', paymentStatus: 'all', page: 1 };
const fieldClass = 'mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600';
const panelClass = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5';
const downloadClass = 'inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 sm:w-auto';

export function InvoiceHistoryPage() {
  const { settings } = useOutletContext<ClientBillingSettingsContext>();
  const [query, setQuery] = useState(initialQuery);
  const { result, loading, loadFailed, reload } = useBillingList(clientBillingApi.listInvoices, query);
  const { showToast } = useToast();
  const hasFilters = Boolean(query.search.trim()) || query.paymentStatus !== 'all';

  const changeFilters = (changes: Partial<Omit<InvoiceListQuery, 'page'>>) => {
    setQuery((previous) => ({ ...previous, ...changes, page: 1 }));
  };

  const download = async (bill: ClientBill) => {
    try {
      await clientBillingApi.downloadBill(bill);
    } catch {
      showToast('Could not download the invoice.', 'error');
    }
  };

  return (
    <section className="min-w-0 space-y-5">
      <h1 className="font-heading text-2xl font-semibold text-indigo-900 sm:text-3xl">Invoice History</h1>

      <div className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <label className="min-w-0 text-sm font-semibold text-slate-700">
          Search invoices
          <span className="relative block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query.search}
              onChange={(event) => changeFilters({ search: event.currentTarget.value })}
              maxLength={254}
              placeholder="Client name or invoice number"
              className={`${fieldClass} !pl-9`}
            />
          </span>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-700">
          Payment status
          <select
            value={query.paymentStatus}
            onChange={(event) => changeFilters({ paymentStatus: event.currentTarget.value as InvoiceListQuery['paymentStatus'] })}
            className={fieldClass}
          >
            <option value="all">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Paid">Paid</option>
          </select>
        </label>
        {hasFilters && (
          <button
            type="button"
            onClick={() => setQuery(initialQuery)}
            className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            Clear search and filters
          </button>
        )}
      </div>

      {loading && (
        <p role="status" className={result ? 'sr-only' : `${panelClass} text-sm text-slate-600`}>Loading invoices…</p>
      )}
      {loadFailed && (
        <div role="alert" className={panelClass}>
          <p className="mb-3 text-sm text-rose-700">Could not load invoices.</p>
          <button
            type="button"
            onClick={reload}
            className="min-h-11 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
          >
            Retry
          </button>
        </div>
      )}
      {!loadFailed && result && (
        <div aria-busy={loading} className="space-y-3">
          {result.bills.length > 0 ? (
            <>
              <ul aria-label="Invoices" className="space-y-3">
                {result.bills.map((bill) => (
                  <li key={bill._id} className={panelClass}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <h2 className="text-sm font-semibold text-indigo-950">{bill.invoiceNumber}</h2>
                          <PaymentStatusBadge status={bill.paymentStatus} />
                        </div>
                        <p className="text-sm font-medium">{bill.clientName}</p>
                        <p className="text-sm text-slate-600">
                          <time dateTime={bill.invoiceDate}>{formatDate(`${bill.invoiceDate}T00:00:00`)}</time>
                          {' · Total '}{formatCurrency(bill.totalInPaise / 100)}
                          {' · Balance '}{formatCurrency(bill.balanceInPaise / 100)}
                        </p>
                      </div>
                      <div className="grid min-w-0 gap-2 min-[380px]:grid-cols-2 sm:flex sm:shrink-0 sm:flex-col sm:items-end">
                        <RecordClientPaymentModal invoice={bill} onInvoiceUpdated={reload} />
                        <button type="button" className={downloadClass} onClick={() => download(bill)}>Download Invoice</button>
                      </div>
                    </div>
                    <details className="mt-3 border-t border-slate-200 pt-3">
                      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-indigo-800">Invoice details</summary>
                      {settings?.gstin && (
                        <p className="text-sm text-slate-600">Company GSTIN <strong className="text-slate-900">{settings.gstin}</strong></p>
                      )}
                      <ul className="my-3 divide-y divide-slate-200">
                        {bill.items.map((item, index) => (
                          <li key={index} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                            <div className="min-w-0">
                              <p className="whitespace-pre-wrap font-medium text-slate-800 [overflow-wrap:anywhere]">{item.description}</p>
                              <p className="text-slate-600">{item.quantity} × {formatCurrency(item.unitPriceInPaise / 100)}</p>
                            </div>
                            <p className="font-semibold text-indigo-900">{formatCurrency(item.lineTotalInPaise / 100)}</p>
                          </li>
                        ))}
                      </ul>
                      <div className="max-w-sm">
                        <InvoiceBreakdown invoice={bill} />
                      </div>
                    </details>
                    <ClientPaymentReceipts invoice={bill} />
                  </li>
                ))}
              </ul>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <Pagination
                  currentPage={result.page}
                  totalItems={result.totalCount}
                  pageSize={result.pageSize}
                  onPageChange={(page) => setQuery((previous) => ({ ...previous, page }))}
                  itemName="invoices"
                  compactOnMobile
                />
              </div>
            </>
          ) : !loading && (
            <p className={`${panelClass} text-sm text-slate-600`}>
              {hasFilters ? 'No invoices match your search and filters.' : 'No invoices issued yet.'}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
