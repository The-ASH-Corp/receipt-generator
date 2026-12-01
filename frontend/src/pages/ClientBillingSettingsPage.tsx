import { isAxiosError } from 'axios';
import { Upload } from 'lucide-react';
import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useToast } from '../hooks/useToast';
import type { ClientBillingSettingsContext } from '../layouts/AdminLayout';
import { CLIENT_BILLING_BRANCHES, clientBillingApi } from '../services/clientBillingApi';
import type { ClientBillingContact, ClientBillingSettings, ClientBillingSettingsChanges } from '../services/clientBillingApi';

const fieldClass = 'block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600';
const contactInputs = [
  { field: 'email', type: 'email', label: 'Email address', maxLength: 254, autoComplete: 'section-client-billing email' },
  { field: 'phone', type: 'tel', label: 'Phone number', maxLength: 32, autoComplete: 'section-client-billing tel' },
] as const;

function pendingChanges(settings: ClientBillingSettings | null, edits: ClientBillingSettingsChanges) {
  const changes: ClientBillingSettingsChanges = {};
  if (!settings) return changes;
  const companyName = edits.companyName?.trim().replace(/\s+/g, ' ');
  if (companyName !== undefined && companyName !== settings.companyName) changes.companyName = companyName;
  const gstin = edits.gstin?.trim();
  if (gstin !== undefined && gstin.toUpperCase() !== settings.gstin) changes.gstin = gstin;
  if (edits.logo !== undefined && edits.logo !== settings.logo) changes.logo = edits.logo;
  if (edits.selectedBranch && edits.selectedBranch !== settings.selectedBranch) changes.selectedBranch = edits.selectedBranch;
  for (const branch of CLIENT_BILLING_BRANCHES) {
    const contact = edits.branches?.[branch];
    if (!contact) continue;
    for (const field of ['address', 'email', 'phone'] as const) {
      const value = contact[field]?.trim();
      if (value !== undefined && value !== settings.branches[branch][field]) {
        const branchChanges = changes.branches ??= {};
        (branchChanges[branch] ??= {})[field] = value;
      }
    }
  }
  return changes;
}

export function ClientBillingSettingsPage() {
  const { showToast } = useToast();
  const { settings, loadFailed, reload, onSaved } = useOutletContext<ClientBillingSettingsContext>();
  const [edits, setEdits] = useState<ClientBillingSettingsChanges>({});
  const [readingLogo, setReadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const logo = edits.logo ?? settings?.logo ?? '';
  const selectedBranch = edits.selectedBranch ?? settings?.selectedBranch ?? CLIENT_BILLING_BRANCHES[0];
  const savedContact = settings?.branches[selectedBranch];
  const contact = { ...savedContact, ...edits.branches?.[selectedBranch] };
  const changes = pendingChanges(settings, edits);
  const hasChanges = Object.keys(changes).length > 0;

  const changeContact = (field: keyof ClientBillingContact, value: string) => {
    setFormError('');
    setEdits((previous) => ({
      ...previous,
      branches: {
        ...previous.branches,
        [selectedBranch]: { ...previous.branches?.[selectedBranch], [field]: value },
      },
    }));
  };

  const changeLogo = (logo: string) => {
    setFormError('');
    setEdits((previous) => ({ ...previous, logo }));
  };

  const handleLogoFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024 || !['image/png', 'image/jpeg'].includes(file.type)) {
      setFormError('Choose a PNG or JPEG image up to 1 MB.');
      return;
    }

    setFormError('');
    setReadingLogo(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result !== 'string') throw new Error();
        const image = new Image();
        image.src = reader.result;
        await image.decode();
        changeLogo(reader.result);
      } catch {
        setFormError('Could not read this image. Choose another PNG or JPEG.');
      } finally {
        setReadingLogo(false);
      }
    };
    reader.onerror = () => {
      setFormError('Could not read this image. Choose another PNG or JPEG.');
      setReadingLogo(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!settings || !hasChanges || readingLogo || saving) return;
    setSaving(true);
    setFormError('');
    try {
      const saved = await clientBillingApi.updateSettings(changes);
      onSaved(saved);
      setEdits({});
      showToast('Client billing settings saved.');
    } catch (error) {
      const message = isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined;
      setFormError(message || 'Could not save client billing settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-2xl space-y-5">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold text-indigo-900 sm:text-3xl">Client Billing Settings</h1>
        <p className="text-sm text-slate-600">Manage the company and branch details shown on client invoices and payment receipts.</p>
      </header>

      {!settings && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {loadFailed ? (
            <>
              <p role="alert" className="text-sm text-rose-700">Could not load client billing settings.</p>
              <button
                type="button"
                onClick={reload}
                className="mt-2 min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-slate-50"
              >
                Retry
              </button>
            </>
          ) : <p role="status" className="text-sm text-slate-600">Loading settings…</p>}
        </div>
      )}

      {settings && (
        <form onSubmit={handleSave} aria-busy={saving} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <fieldset disabled={saving || readingLogo} className="min-w-0 space-y-6">
            <div className="space-y-1.5">
              <label htmlFor="client-company-name" className="block text-sm font-semibold text-slate-800">
                Company name
              </label>
              <input
                id="client-company-name"
                type="text"
                maxLength={150}
                autoComplete="section-client-billing organization"
                value={edits.companyName ?? settings.companyName}
                placeholder={settings.defaultCompanyName}
                onChange={(event) => {
                  const companyName = event.currentTarget.value;
                  setFormError('');
                  setEdits((previous) => ({ ...previous, companyName }));
                }}
                aria-describedby="client-company-name-help"
                className={fieldClass}
              />
              <p id="client-company-name-help" className="text-xs text-slate-600">Leave blank to use the Client Billing default for both branches.</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="client-company-gstin" className="block text-sm font-semibold text-slate-800">
                Company GSTIN <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="client-company-gstin"
                type="text"
                maxLength={15}
                pattern="[A-Za-z0-9]{15}"
                autoCapitalize="characters"
                spellCheck={false}
                value={edits.gstin ?? settings.gstin}
                onChange={(event) => {
                  const gstin = event.currentTarget.value;
                  setFormError('');
                  setEdits((previous) => ({ ...previous, gstin }));
                }}
                aria-describedby="client-company-gstin-help"
                className={fieldClass}
              />
              <p id="client-company-gstin-help" className="text-xs text-slate-600">
                Enter the 15-character GSTIN used on invoices and receipts for both branches.
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-800">Company logo</p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 sm:w-36">
                  <img src={logo || '/ash-academy-logo.png'} alt="Company logo preview" className="max-h-full max-w-full object-contain" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-indigo-600">
                      <Upload aria-hidden="true" className="h-4 w-4 text-indigo-600" />
                      {readingLogo ? 'Reading image…' : 'Choose logo'}
                      <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={handleLogoFile} aria-describedby="client-logo-help" />
                    </label>
                    {logo && (
                      <button type="button" onClick={() => changeLogo('')} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60">
                        Use default logo
                      </button>
                    )}
                  </div>
                  <p id="client-logo-help" className="text-xs text-slate-600">PNG or JPEG, up to 1 MB.</p>
                </div>
              </div>
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div className="space-y-1.5">
                <label htmlFor="client-billing-branch" className="block text-sm font-semibold text-slate-800">
                  Billing branch
                </label>
                <select
                  id="client-billing-branch"
                  value={selectedBranch}
                  onChange={(event) => {
                    const branch = CLIENT_BILLING_BRANCHES.find((option) => option === event.currentTarget.value);
                    if (branch) setEdits((previous) => ({ ...previous, selectedBranch: branch }));
                  }}
                  aria-describedby="client-branch-help"
                  className={fieldClass}
                >
                  {CLIENT_BILLING_BRANCHES.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
                </select>
                <p id="client-branch-help" className="text-xs text-slate-600">Save to use this branch on client invoices and payment receipts.</p>
              </div>

              <p id="client-contact-help" className="text-xs text-slate-600">Leave a contact field blank to use the Client Billing default for that branch.</p>
              <div className="space-y-1.5">
                <label htmlFor="client-company-address" className="block text-sm font-semibold text-slate-800">
                  Branch address
                </label>
                <textarea
                  id="client-company-address"
                  rows={4}
                  maxLength={300}
                  value={contact.address ?? ''}
                  placeholder={savedContact?.defaults.address || 'Enter the branch address'}
                  onChange={(event) => changeContact('address', event.currentTarget.value)}
                  aria-describedby="client-contact-help client-address-help"
                  className={fieldClass}
                />
                <p id="client-address-help" className="text-xs text-slate-600">Up to six lines and 300 characters.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {contactInputs.map(({ field, label, type, maxLength, autoComplete }) => (
                  <div key={field} className="min-w-0 space-y-1.5">
                    <label htmlFor={`client-company-${field}`} className="block text-sm font-semibold text-slate-800">
                      {label}
                    </label>
                    <input
                      id={`client-company-${field}`}
                      type={type}
                      maxLength={maxLength}
                      autoComplete={autoComplete}
                      value={contact[field] ?? ''}
                      placeholder={savedContact?.defaults[field]}
                      onChange={(event) => changeContact(field, event.currentTarget.value)}
                      aria-describedby="client-contact-help"
                      className={fieldClass}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              {formError && <p role="alert" className="text-sm text-rose-700">{formError}</p>}
              <button
                type="submit"
                disabled={!hasChanges}
                className="min-h-11 w-full rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 sm:w-auto"
              >
                {saving ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </section>
  );
}
