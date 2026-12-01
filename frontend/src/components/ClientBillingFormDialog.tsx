import { CircleAlert, LoaderCircle, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId } from 'react';
import type { FormEventHandler, ReactNode, Ref, RefObject } from 'react';

export const billingDialogInputClass = 'block min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 pl-10 text-base text-slate-900 transition-colors placeholder:text-slate-500 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:opacity-60 sm:text-sm';
export const billingDialogFieldIconClass = 'pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-indigo-500';

export const billingDialogTriggerClass = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-950 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-900 sm:w-auto';

interface ClientBillingFormDialogProps {
  dialogRef: RefObject<HTMLDialogElement>;
  formRef?: Ref<HTMLFormElement>;
  title: string;
  icon: LucideIcon;
  submitLabel: string;
  submitIcon: LucideIcon;
  saving: boolean;
  error: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}

export function ClientBillingFormDialog({
  dialogRef,
  formRef,
  title,
  icon: Icon,
  submitLabel,
  submitIcon: SubmitIcon,
  saving,
  error,
  onSubmit,
  children,
}: ClientBillingFormDialogProps) {
  const titleId = useId();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => { if (saving) event.preventDefault(); }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60"
    >
      <form ref={formRef} onSubmit={onSubmit} className="flex max-h-[calc(100dvh-1.5rem-2px)] flex-col">
        <header className="flex shrink-0 items-center gap-3 bg-gradient-to-r from-indigo-950 to-indigo-800 px-4 py-3 text-white sm:px-6 sm:py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10">
            <Icon aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 id={titleId} className="flex-1 text-lg font-semibold sm:text-xl">{title}</h2>
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={() => dialogRef.current?.close()}
            disabled={saving}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-indigo-100 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
            {children}
          </fieldset>
        </div>

        <footer className="shrink-0 space-y-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          {error && (
            <p role="alert" className="flex items-start gap-2 break-words rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0">{error}</span>
            </p>
          )}
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-2 sm:flex sm:justify-end">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              disabled={saving}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-950 px-2.5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-900 disabled:opacity-60 sm:px-4"
            >
              {saving ? (
                <><LoaderCircle aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" /> Saving…</>
              ) : (
                <><SubmitIcon aria-hidden="true" className="h-4 w-4" /> {submitLabel}</>
              )}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
