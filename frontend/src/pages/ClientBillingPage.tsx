import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AddClientModal } from '../components/AddClientModal';
import { ClientInvoiceForm } from '../components/ClientInvoiceForm';
import { ClientPaymentReceipts } from '../components/ClientPaymentReceipts';
import { InvoiceBreakdown } from '../components/InvoiceBreakdown';
import { RecordClientPaymentModal } from '../components/RecordClientPaymentModal';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { useToast } from '../hooks/useToast';
import { BillingClient, ClientBill, clientBillingApi } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';

const TITLES = {
  dashboard: 'Client Billing Dashboard',
  clients: 'Clients',
  bills: 'Invoice History',
  generate: 'Generate Client Invoice',
};

const buttonClass = 'inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 sm:w-auto';
const historyLinkClass = 'inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 sm:w-auto';
const panelClass = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';

type BillingData = Awaited<ReturnType<typeof clientBillingApi.list>>;

export const ClientBillingPage: React.FC<{ section: keyof typeof TITLES }> = ({ section }) => {
  const { showToast } = useToast();
  const [data, setData] = useState<BillingData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [generatedBill, setGeneratedBill] = useState<ClientBill | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    clientBillingApi.list(controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    });
    return () => controller.abort();
  }, [loadAttempt]);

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

  const updateInvoiceInHistory = (invoice: ClientBill) => {
    setData((previous) => previous && {
      ...previous,
      bills: previous.bills.map((bill) => bill._id === invoice._id ? invoice : bill),
    });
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
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-heading text-2xl font-semibold text-indigo-900 sm:text-3xl">{TITLES[section]}</h1>
        {data && section === 'clients' && <AddClientModal onCreated={addClientToList} />}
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
      {!data && !loadFailed && <p role="status" className="text-sm text-slate-600">Loading Client Billing…</p>}

      {data && section === 'dashboard' && (
        <>
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className={panelClass}>
              <dt className="text-sm text-slate-600">Clients</dt>
              <dd className="mt-1 text-2xl font-semibold text-indigo-900">{data.clients.length}</dd>
            </div>
            <div className={panelClass}>
              <dt className="text-sm text-slate-600">Invoices issued</dt>
              <dd className="mt-1 text-2xl font-semibold text-indigo-900">{data.bills.length}</dd>
            </div>
            <div className={panelClass}>
              <dt className="text-sm text-slate-600">Total billed</dt>
              <dd className="mt-1 break-words text-2xl font-semibold text-indigo-900">
                {formatCurrency(data.bills.reduce((total, bill) => total + bill.totalInPaise, 0) / 100)}
              </dd>
            </div>
          </dl>
          <Link to="/client-billing/generate" className={buttonClass}>Generate Invoice</Link>
        </>
      )}

      {data && section === 'clients' && (
        <div className={panelClass}>
          {data.clients.length === 0 ? (
            <p className="text-sm text-slate-600">No clients yet.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {data.clients.map((client) => (
                <li key={client._id} className="break-words py-3">
                  <p className="text-sm font-semibold">{client.name}</p>
                  {client.email && <p className="text-sm text-slate-600">{client.email}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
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
              <div className={panelClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 break-words text-sm">
                    <p><strong>{generatedBill.invoiceNumber}</strong> issued to {generatedBill.clientName}.</p>
                    <p className="mt-1 text-slate-600">Balance due {formatCurrency(generatedBill.balanceInPaise / 100)}</p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                    <RecordClientPaymentModal key={generatedBill._id} invoice={generatedBill} onInvoiceUpdated={setGeneratedBill} />
                    <button type="button" className={historyLinkClass} onClick={() => download(generatedBill)}>Download Invoice</button>
                  </div>
                </div>
                <ClientPaymentReceipts invoice={generatedBill} />
              </div>
            )}
            <ClientInvoiceForm clients={data.clients} onCreated={handleInvoiceCreated} />
          </>
        )
      )}

      {data && section === 'bills' && (
        data.bills.length === 0 ? (
          <p className={`${panelClass} text-sm text-slate-600`}>No invoices issued yet.</p>
        ) : (
          <ul className="space-y-3">
            {data.bills.map((bill) => (
              <li key={bill._id} className={panelClass}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1 break-words">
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
                  <div className="flex min-w-0 flex-col gap-2 sm:items-end">
                    <RecordClientPaymentModal invoice={bill} onInvoiceUpdated={updateInvoiceInHistory} />
                    <button type="button" className={historyLinkClass} onClick={() => download(bill)}>Download Invoice</button>
                  </div>
                </div>
                <details className="mt-3 border-t border-slate-200 pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-indigo-800">Invoice details</summary>
                  <p className="my-3 whitespace-pre-wrap break-words text-sm text-slate-700">{bill.description}</p>
                  <div className="max-w-sm">
                    <InvoiceBreakdown invoice={bill} />
                  </div>
                </details>
                <ClientPaymentReceipts invoice={bill} />
              </li>
            ))}
          </ul>
        )
      )}
    </section>
  );
};
