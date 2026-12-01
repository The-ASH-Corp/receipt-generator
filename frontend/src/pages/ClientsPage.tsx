import { Search } from 'lucide-react';
import { useState } from 'react';
import { AddClientModal } from '../components/AddClientModal';
import { Pagination } from '../components/Pagination';
import { useBillingList } from '../hooks/useBillingList';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientListQuery } from '../services/clientBillingApi';

const initialQuery: ClientListQuery = { search: '', address: 'all', contact: 'all', page: 1 };
const fieldClass = 'mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600';

export function ClientsPage() {
  const [query, setQuery] = useState(initialQuery);
  const { result, loading, loadFailed, reload } = useBillingList(clientBillingApi.listClients, query);
  const changeFilters = (changes: Partial<Omit<ClientListQuery, 'page'>>) => {
    setQuery((previous) => ({ ...previous, ...changes, page: 1 }));
  };
  const hasFilters = Boolean(query.search.trim()) || query.address !== 'all' || query.contact !== 'all';

  return (
    <section className="min-w-0 space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-heading text-2xl font-semibold text-indigo-900 sm:text-3xl">Clients</h1>
        <AddClientModal onCreated={reload} />
      </header>

      <div className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm min-[400px]:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="min-w-0 text-sm font-semibold text-slate-700 min-[400px]:col-span-2 xl:col-span-1">
          Search clients
          <span className="relative block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query.search}
              onChange={(event) => changeFilters({ search: event.currentTarget.value })}
              maxLength={254}
              placeholder="Name, email, phone, or address"
              className={`${fieldClass} !pl-9`}
            />
          </span>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-700">
          Address
          <select
            value={query.address}
            onChange={(event) => changeFilters({ address: event.currentTarget.value as ClientListQuery['address'] })}
            className={fieldClass}
          >
            <option value="all">Any address</option>
            <option value="with">Has an address</option>
            <option value="without">No address</option>
          </select>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-700">
          Contact details
          <select
            value={query.contact}
            onChange={(event) => changeFilters({ contact: event.currentTarget.value as ClientListQuery['contact'] })}
            className={fieldClass}
          >
            <option value="all">Any contact details</option>
            <option value="complete">Has email and phone</option>
            <option value="missing">Missing email or phone</option>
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

      <div aria-busy={loading} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading && (
          <p role="status" className={result ? 'sr-only' : 'p-5 text-sm text-slate-600'}>Loading clients…</p>
        )}
        {loadFailed && (
          <div role="alert" className="p-5">
            <p className="mb-3 text-sm text-rose-700">Could not load clients.</p>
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
          result.clients.length ? (
            <>
              <ul aria-label="Clients" className="divide-y divide-slate-200 px-4 sm:px-5">
                {result.clients.map((client) => (
                  <li key={client._id} className="py-3 [overflow-wrap:anywhere]">
                    <p className="text-sm font-semibold">{client.name}</p>
                    {client.email && <p className="text-sm text-slate-600">{client.email}</p>}
                    {client.phone && <p className="text-sm text-slate-600">{client.phone}</p>}
                    {client.address && <p className="whitespace-pre-wrap text-sm text-slate-600">{client.address}</p>}
                  </li>
                ))}
              </ul>
              <Pagination
                currentPage={result.page}
                totalItems={result.totalCount}
                pageSize={result.pageSize}
                onPageChange={(page) => setQuery((previous) => ({ ...previous, page }))}
                itemName="clients"
                compactOnMobile
              />
            </>
          ) : !loading && (
            <p className="p-5 text-sm text-slate-600">
              {hasFilters ? 'No clients match your search and filters.' : 'No clients yet.'}
            </p>
          )
        )}
      </div>
    </section>
  );
}
