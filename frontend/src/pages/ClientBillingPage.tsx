import React, { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { Link } from 'react-router-dom';
import { useToast } from '../hooks/useToast';
import { ClientBill, clientBillingApi } from '../services/clientBillingApi';
import { formatCurrency, formatDate } from '../utils/formatters';

const TITLES = {
  dashboard: 'Client Billing Dashboard',
  clients: 'Clients',
  bills: 'Client Bills',
  generate: 'Generate Client Bill',
};

const fieldClass = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const buttonClass = 'inline-flex rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60';
const panelClass = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';

type BillingData = Awaited<ReturnType<typeof clientBillingApi.list>>;

export const ClientBillingPage: React.FC<{ section: keyof typeof TITLES }> = ({ section }) => {
  const { showToast } = useToast();
  const [data, setData] = useState<BillingData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [generatedBill, setGeneratedBill] = useState<ClientBill | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    clientBillingApi.list(controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    });
    return () => controller.abort();
  }, [loadAttempt]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (name: string) => String(fields.get(name) ?? '').trim();

    setSaving(true);
    try {
      if (section === 'clients') {
        const client = await clientBillingApi.createClient({ name: value('name'), email: value('email') });
        setData((previous) => previous && {
          ...previous,
          clients: [...previous.clients, client].sort((a, b) => a.name.localeCompare(b.name)),
        });
        showToast('Client added.');
      } else {
        const bill = await clientBillingApi.createBill({
          clientId: value('clientId'),
          description: value('description'),
          amountInPaise: Math.round(Number(value('amount')) * 100),
        });
        setGeneratedBill(bill);
        showToast('Client bill created.');
      }
      form.reset();
    } catch (error) {
      const message = isAxiosError<{ message?: string }>(error) ? error.response?.data.message : undefined;
      showToast(message || 'Could not save. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const download = async (bill: ClientBill) => {
    try {
      await clientBillingApi.downloadBill(bill._id);
    } catch {
      showToast('Could not download the bill.', 'error');
    }
  };

  return (
    <section className="space-y-5">
      <h1 className="font-heading text-2xl font-semibold text-indigo-900 sm:text-3xl">{TITLES[section]}</h1>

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
              <dt className="text-sm text-slate-600">Bills issued</dt>
              <dd className="mt-1 text-2xl font-semibold text-indigo-900">{data.bills.length}</dd>
            </div>
            <div className={panelClass}>
              <dt className="text-sm text-slate-600">Total billed</dt>
              <dd className="mt-1 text-2xl font-semibold text-indigo-900">
                {formatCurrency(data.bills.reduce((total, bill) => total + bill.amountInPaise, 0) / 100)}
              </dd>
            </div>
          </dl>
          <Link to="/client-billing/generate" className={buttonClass}>Generate Bill</Link>
        </>
      )}

      {data && section === 'clients' && (
        <>
          <form onSubmit={handleSubmit} className={`${panelClass} space-y-4`}>
            <h2 className="font-semibold text-indigo-900">Add Client</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">Name
                <input name="name" required maxLength={150} className={fieldClass} />
              </label>
              <label className="text-sm font-medium">Email (optional)
                <input name="email" type="email" maxLength={254} className={fieldClass} />
              </label>
            </div>
            <button className={buttonClass} disabled={saving}>{saving ? 'Saving…' : 'Add Client'}</button>
          </form>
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
        </>
      )}

      {data && section === 'generate' && (
        data.clients.length === 0 ? (
          <div className={panelClass}>
            <p className="mb-3 text-sm text-slate-600">Add a client before generating a bill.</p>
            <Link to="/client-billing/clients" className={buttonClass}>Add Client</Link>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className={`${panelClass} max-w-xl space-y-4`}>
              <label className="block text-sm font-medium">Client
                <select name="clientId" required defaultValue="" className={fieldClass}>
                  <option value="" disabled>Choose a client</option>
                  {data.clients.map((client) => (
                    <option key={client._id} value={client._id}>
                      {client.name}{client.email ? ` (${client.email})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium">Description
                <textarea name="description" required maxLength={1000} rows={4} className={fieldClass} />
              </label>
              <label className="block text-sm font-medium">Amount (INR)
                <input name="amount" type="number" required min="0.01" max="999999999.99" step="0.01" className={fieldClass} />
              </label>
              <button className={buttonClass} disabled={saving}>{saving ? 'Saving…' : 'Generate Bill'}</button>
            </form>
            {generatedBill && (
              <div className={`${panelClass} max-w-xl`}>
                <p className="mb-3 text-sm">Bill created for <strong>{generatedBill.clientName}</strong>.</p>
                <button type="button" className={buttonClass} onClick={() => download(generatedBill)}>Download PDF</button>
              </div>
            )}
          </>
        )
      )}

      {data && section === 'bills' && (
        <div className={panelClass}>
          {data.bills.length === 0 ? (
            <p className="text-sm text-slate-600">No bills issued yet.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {data.bills.map((bill) => (
                <li key={bill._id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="min-w-0 break-words">
                    <p className="text-sm font-semibold">{bill.clientName} · {formatCurrency(bill.amountInPaise / 100)}</p>
                    <p className="text-sm text-slate-600">{bill.description}</p>
                    <p className="text-xs text-slate-600">{formatDate(bill.createdAt)} · {bill._id.toUpperCase()}</p>
                  </div>
                  <button type="button" className={buttonClass} onClick={() => download(bill)}>Download PDF</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
