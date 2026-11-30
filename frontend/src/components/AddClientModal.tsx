import { isAxiosError } from 'axios';
import { CircleAlert, LoaderCircle, Mail, MapPin, Phone, Plus, UserRound, UserRoundPlus, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useToast } from '../hooks/useToast';
import { BillingClient, clientBillingApi } from '../services/clientBillingApi';

const fieldClass = 'block min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 pl-10 text-base text-slate-900 transition-colors placeholder:text-slate-500 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:opacity-60 sm:text-sm';
const fieldIconClass = 'pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-indigo-500';

export function AddClientModal({ onCreated }: { onCreated: (client: BillingClient) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const open = () => {
    form.current?.reset();
    setError('');
    dialog.current?.showModal();
    nameInput.current?.focus();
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
        aria-haspopup="dialog"
        onClick={open}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-950 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-900 sm:w-auto"
      >
        <UserRoundPlus aria-hidden="true" className="h-4 w-4 text-indigo-200" />
        Add Client
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onCancel={(event) => { if (saving) event.preventDefault(); }}
        className="m-auto w-[calc(100%-1.5rem)] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60"
      >
        <form ref={form} onSubmit={save} className="flex max-h-[calc(100dvh-1.5rem-2px)] flex-col">
          <header className="flex shrink-0 items-center gap-3 bg-gradient-to-r from-indigo-950 to-indigo-800 px-4 py-3 text-white sm:px-6 sm:py-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10">
              <UserRoundPlus aria-hidden="true" className="h-5 w-5" />
            </div>
            <h2 id={titleId} className="flex-1 text-lg font-semibold sm:text-xl">Add Client</h2>
            <button
              type="button"
              aria-label="Close Add Client"
              onClick={() => dialog.current?.close()}
              disabled={saving}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-indigo-100 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </header>

          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className="min-w-0 text-sm font-semibold text-slate-800 sm:col-span-2">
                Name <span aria-hidden="true" className="text-indigo-600">*</span>
                <span className="relative mt-1.5 block">
                  <UserRound aria-hidden="true" className={fieldIconClass} />
                  <input
                    ref={nameInput}
                    name="name"
                    required
                    maxLength={150}
                    autoComplete="name"
                    className={fieldClass}
                  />
                </span>
              </label>
              <label className="min-w-0 text-sm font-semibold text-slate-800">
                Email <span aria-hidden="true" className="text-indigo-600">*</span>
                <span className="relative mt-1.5 block">
                  <Mail aria-hidden="true" className={fieldIconClass} />
                  <input name="email" type="email" required maxLength={254} autoComplete="email" className={fieldClass} />
                </span>
              </label>
              <label className="min-w-0 text-sm font-semibold text-slate-800">
                Phone <span aria-hidden="true" className="text-indigo-600">*</span>
                <span className="relative mt-1.5 block">
                  <Phone aria-hidden="true" className={fieldIconClass} />
                  <input name="phone" type="tel" required maxLength={32} autoComplete="tel" className={fieldClass} />
                </span>
              </label>
              <label className="min-w-0 text-sm font-semibold text-slate-800 sm:col-span-2">
                Address <span className="text-xs font-medium text-slate-500">(optional)</span>
                <span className="relative mt-1.5 block">
                  <MapPin aria-hidden="true" className={fieldIconClass} />
                  <textarea
                    name="address"
                    rows={2}
                    maxLength={500}
                    autoComplete="street-address"
                    className={`${fieldClass} resize-none`}
                  />
                </span>
              </label>
            </fieldset>
          </div>

          <footer className="shrink-0 space-y-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
            {error && (
              <p role="alert" className="flex items-start gap-2 break-words rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">{error}</span>
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                disabled={saving}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-950 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-900 disabled:opacity-60"
              >
                {saving ? (
                  <><LoaderCircle aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" /> Saving…</>
                ) : (
                  <><Plus aria-hidden="true" className="h-4 w-4" /> Add Client</>
                )}
              </button>
            </div>
          </footer>
        </form>
      </dialog>
    </>
  );
}
