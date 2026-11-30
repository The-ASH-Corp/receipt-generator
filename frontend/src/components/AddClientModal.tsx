import { isAxiosError } from 'axios';
import { Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useToast } from '../hooks/useToast';
import { BillingClient, clientBillingApi } from '../services/clientBillingApi';

const fieldClass = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm';

export function AddClientModal({ onCreated }: { onCreated: (client: BillingClient) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const open = () => {
    form.current?.reset();
    setError('');
    dialog.current?.showModal();
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const fields = new FormData(event.currentTarget);
    const name = String(fields.get('name') ?? '').trim();
    const email = String(fields.get('email') ?? '').trim();
    const phone = String(fields.get('phone') ?? '').trim();
    const address = String(fields.get('address') ?? '').trim();
    setError('');
    setSaving(true);
    try {
      const client = await clientBillingApi.createClient({ name, email, phone, address: address || undefined });
      dialog.current?.close();
      onCreated(client);
      showToast('Client added.');
    } catch (cause) {
      const message = isAxiosError<{ message?: string }>(cause) ? cause.response?.data?.message : undefined;
      setError(message || 'Could not add the client. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 sm:w-auto"
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
        Add Client
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onCancel={(event) => { if (saving) event.preventDefault(); }}
        className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-900/60 sm:p-6"
      >
        <h2 id={titleId} className="mb-4 text-lg font-semibold text-indigo-900">Add Client</h2>
        <form ref={form} onSubmit={save} className="space-y-4">
          <label className="block text-sm font-medium">
            Name
            <input
              name="name"
              required
              maxLength={150}
              autoComplete="name"
              className={fieldClass}
            />
          </label>
          <label className="block text-sm font-medium">
            Email
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              className={fieldClass}
            />
          </label>
          <label className="block text-sm font-medium">
            Phone
            <input
              name="phone"
              type="tel"
              required
              maxLength={32}
              autoComplete="tel"
              className={fieldClass}
            />
          </label>
          <label className="block text-sm font-medium">
            Address (optional)
            <textarea
              name="address"
              rows={2}
              maxLength={500}
              autoComplete="street-address"
              className={fieldClass}
            />
          </label>
          {error && <p role="alert" className="break-words text-sm text-rose-700">{error}</p>}
          <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:justify-end">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              disabled={saving}
              className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Add Client'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
