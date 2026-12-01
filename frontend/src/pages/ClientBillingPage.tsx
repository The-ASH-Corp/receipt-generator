import React, { useEffect, useRef, useState } from 'react';
import { FilePlus2, FileText, IndianRupee, Users } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { AddClientModal } from '../components/AddClientModal';
import { ClientInvoiceForm } from '../components/ClientInvoiceForm';
import { ClientPaymentReceipts } from '../components/ClientPaymentReceipts';
import { RecentClientBillingActivity } from '../components/RecentClientBillingActivity';
import { RecordClientPaymentModal } from '../components/RecordClientPaymentModal';
import { useToast } from '../hooks/useToast';
import type { ClientBillingSettingsContext } from '../layouts/AdminLayout';
import { BillingClient, ClientBill, clientBillingApi } from '../services/clientBillingApi';
import { formatCurrency } from '../utils/formatters';

const TITLES = {
  dashboard: 'Client Billing Dashboard',
  generate: 'Generate Client Invoice',
};

const buttonClass = 'inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 sm:w-auto';
const historyLinkClass = 'inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 sm:w-auto';
const panelClass = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';

type BillingData = Awaited<ReturnType<typeof clientBillingApi.list>>;

export const ClientBillingPage: React.FC<{ section: keyof typeof TITLES }> = ({ section }) => {
  const { settings } = useOutletContext<ClientBillingSettingsContext>();
  const { showToast } = useToast();
  const [data, setData] = useState<BillingData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [generatedBill, setGeneratedBill] = useState<ClientBill | null>(null);
  const generatedInvoice = useRef<HTMLElement>(null);
  const generatedInvoiceId = generatedBill?._id;

  useEffect(() => {
    const controller = new AbortController();
    clientBillingApi.list(controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => {
    if (generatedInvoiceId) generatedInvoice.current?.focus();
  }, [generatedInvoiceId]);

  const addClientToList = (client: BillingClient) => {
    setData((previous) => previous && {
      ...previous,
      clients: [...previous.clients, client].sort((a, b) => a.name.localeCompare(b.name)),
    });
  };

  const handleInvoiceCreated = (invoice: ClientBill) => {
    setGeneratedBill(invoice);
    showToast(`Invoice ${invoice.invoiceNumber} created.`);
  };

  const download = async (bill: ClientBill) => {
    try {
      await clientBillingApi.downloadBill(bill);
    } catch {
      showToast('Could not download the invoice.', 'error');
    }
  };

  const isDashboard = section === 'dashboard';

  return (
    <section className={`min-w-0 ${isDashboard ? 'space-y-6' : 'space-y-5'}`}>
      <header className={`flex flex-col sm:flex-row sm:items-center sm:justify-between ${isDashboard ? 'gap-4' : 'gap-3'}`}>
        <h1 className={`font-heading text-2xl font-semibold text-indigo-900 sm:text-3xl ${isDashboard ? 'tracking-tight' : ''}`}>
          {TITLES[section]}
        </h1>
        {isDashboard && (
          <Link
            to="/client-billing/generate"
            className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-950 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-900 sm:w-auto"
          >
            <FilePlus2 aria-hidden="true" className="h-4 w-4 text-indigo-300" /> Generate Invoice
          </Link>
        )}
        {section === 'generate' && (
          <Link to="/client-billing/bills" className={historyLinkClass}>Invoice History</Link>
        )}
      </header>

      {loadFailed && (
        <div role="alert" className={panelClass}>
          <p className="mb-3 text-sm text-rose-700">Could not load Client Billing.</p>
          <button type="button" className={buttonClass} onClick={() => {
            setLoadFailed(false);
            setLoadAttempt((attempt) => attempt + 1);
          }}>Retry</button>
        </div>
      )}
      {!data && !loadFailed && (
        isDashboard ? (
          <>
            <p role="status" className="sr-only">Loading Client Billing…</p>
            <div aria-hidden="true" className="animate-pulse space-y-4 sm:space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[1, 2, 3].map((card) => (
                  <div key={card} className="h-24 rounded-2xl border border-slate-200 bg-white last:col-span-2 sm:h-32 sm:last:col-span-1" />
                ))}
              </div>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
                <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
              </div>
            </div>
          </>
        ) : <p role="status" className="text-sm text-slate-600">Loading Client Billing…</p>
      )}

      {data && isDashboard && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
            {[
              { label: 'Total Clients', value: data.clients.length, icon: Users, iconClass: 'bg-indigo-50 text-indigo-700', valueClass: 'text-slate-900' },
              { label: 'Invoices Issued', value: data.bills.length, icon: FileText, iconClass: 'bg-blue-50 text-blue-700', valueClass: 'text-slate-900' },
              {
                label: 'Total Billed',
                value: formatCurrency(data.bills.reduce((total, bill) => total + bill.totalInPaise, 0) / 100),
                icon: IndianRupee,
                iconClass: 'bg-amber-50 text-amber-700',
                valueClass: 'text-amber-700',
              },
            ].map(({ label, value, icon: Icon, iconClass, valueClass }) => (
              <div key={label} className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-3 shadow-2xs last:col-span-2 sm:min-h-32 sm:p-5 sm:last:col-span-1">
                <dt className="flex items-center justify-between gap-1.5 text-xs font-semibold text-slate-600 sm:text-sm">
                  {label}
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 sm:rounded-xl ${iconClass}`}>
                    <Icon aria-hidden="true" className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                </dt>
                <dd className={`mt-2 font-heading text-xl font-bold tabular-nums [overflow-wrap:anywhere] sm:mt-4 sm:text-3xl ${valueClass}`}>{value}</dd>
              </div>
            ))}
          </dl>
          <RecentClientBillingActivity bills={data.bills} onDownloadInvoice={download} />
        </>
      )}

      {data && section === 'generate' && (
        data.clients.length === 0 ? (
          <div className={panelClass}>
            <p className="mb-3 text-sm text-slate-600">Add a client before generating an invoice.</p>
            <AddClientModal onCreated={addClientToList} />
          </div>
        ) : (
          <>
            {generatedBill && (
              <section ref={generatedInvoice} tabIndex={-1} aria-label="Generated invoice" className={panelClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 break-words text-sm">
                    <p><strong>{generatedBill.invoiceNumber}</strong> issued to {generatedBill.clientName}.</p>
                    {settings?.gstin && <p className="mt-1 text-slate-600">Company GSTIN <strong className="text-slate-900">{settings.gstin}</strong></p>}
                    <p className="mt-1 text-slate-600">Balance due {formatCurrency(generatedBill.balanceInPaise / 100)}</p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                    <RecordClientPaymentModal key={generatedBill._id} invoice={generatedBill} onInvoiceUpdated={setGeneratedBill} />
                    <button type="button" className={historyLinkClass} onClick={() => download(generatedBill)}>Download Invoice</button>
                  </div>
                </div>
                <ClientPaymentReceipts invoice={generatedBill} />
              </section>
            )}
            <ClientInvoiceForm clients={data.clients} onCreated={handleInvoiceCreated} />
          </>
        )
      )}
    </section>
  );
};
