import { isAxiosError } from 'axios';
import { Mail, MapPin, Phone, Plus, UserRound, UserRoundPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { useToast } from '../hooks/useToast';
import { BillingClient, clientBillingApi } from '../services/clientBillingApi';
import {
  billingDialogFieldIconClass,
  billingDialogInputClass,
  billingDialogTriggerClass,
  ClientBillingFormDialog,
} from './ClientBillingFormDialog';

export function AddClientModal({ onCreated }: { onCreated: (client: BillingClient) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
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
        className={billingDialogTriggerClass}
      >
        <UserRoundPlus aria-hidden="true" className="h-4 w-4 text-indigo-200" />
        Add Client
      </button>
      <ClientBillingFormDialog
        dialogRef={dialog}
        formRef={form}
        title="Add Client"
        icon={UserRoundPlus}
        submitLabel="Add Client"
        submitIcon={Plus}
        saving={saving}
        error={error}
        onSubmit={save}
      >
        <label className="min-w-0 text-sm font-semibold text-slate-800 sm:col-span-2">
          Name <span aria-hidden="true" className="text-indigo-600">*</span>
          <span className="relative mt-1.5 block">
            <UserRound aria-hidden="true" className={billingDialogFieldIconClass} />
            <input
              ref={nameInput}
              name="name"
              required
              maxLength={150}
              autoComplete="name"
              className={billingDialogInputClass}
            />
          </span>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-800">
          Email <span aria-hidden="true" className="text-indigo-600">*</span>
          <span className="relative mt-1.5 block">
            <Mail aria-hidden="true" className={billingDialogFieldIconClass} />
            <input name="email" type="email" required maxLength={254} autoComplete="email" className={billingDialogInputClass} />
          </span>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-800">
          Phone <span aria-hidden="true" className="text-indigo-600">*</span>
          <span className="relative mt-1.5 block">
            <Phone aria-hidden="true" className={billingDialogFieldIconClass} />
            <input name="phone" type="tel" required maxLength={32} autoComplete="tel" className={billingDialogInputClass} />
          </span>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-800 sm:col-span-2">
          Address <span className="text-xs font-medium text-slate-500">(optional)</span>
          <span className="relative mt-1.5 block">
            <MapPin aria-hidden="true" className={billingDialogFieldIconClass} />
            <textarea
              name="address"
              rows={2}
              maxLength={500}
              autoComplete="street-address"
              className={`${billingDialogInputClass} resize-none`}
            />
          </span>
        </label>
      </ClientBillingFormDialog>
    </>
  );
}
