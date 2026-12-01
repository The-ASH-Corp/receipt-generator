import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ArrowRightLeft,
  FileText,
  Receipt,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { clientBillingApi } from '../services/clientBillingApi';
import type { ClientBillingSettings } from '../services/clientBillingApi';

export interface ClientBillingSettingsContext {
  settings: ClientBillingSettings | null;
  loadFailed: boolean;
  reload: () => void;
  onSaved: (settings: ClientBillingSettings) => void;
}

const BillingSwitch: React.FC<{ destination: string; onClick: () => void; compact?: boolean }> = ({
  destination,
  onClick,
  compact,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={`Switch to ${destination}`}
    className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-indigo-700 bg-indigo-900 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${compact ? 'min-h-11 py-2' : 'py-1.5'}`}
  >
    <ArrowRightLeft aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
    {compact ? (
      <>
        <span className="sm:hidden">Switch</span>
        <span className="hidden sm:inline">Switch to {destination}</span>
      </>
    ) : `Switch to ${destination}`}
  </button>
);

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/students', label: 'Students', icon: Users, end: false },
  { to: '/courses', label: 'Courses', icon: BookOpen, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

const CLIENT_NAV_ITEMS = [
  { to: '/client-billing', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/client-billing/clients', label: 'Clients', icon: Users, end: true },
  { to: '/client-billing/bills', label: 'Invoice History', icon: FileText, end: true },
  { to: '/client-billing/generate', label: 'Generate Invoice', icon: Receipt, end: true },
  { to: '/client-billing/settings', label: 'Settings', icon: Settings, end: true },
];

export const AdminLayout: React.FC = () => {
  const { admin, settings, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isClientBilling = pathname === '/client-billing' || pathname.startsWith('/client-billing/');
  const destination = isClientBilling ? 'Student Billing' : 'Client Bill Generator';
  const navItems = isClientBilling ? CLIENT_NAV_ITEMS : NAV_ITEMS;
  const [clientSettings, setClientSettings] = useState<ClientBillingSettings | null>(null);
  const [clientSettingsLoadFailed, setClientSettingsLoadFailed] = useState(false);
  const [clientSettingsAttempt, setClientSettingsAttempt] = useState(0);
  const switchDialog = useRef<HTMLDialogElement>(null);
  const cancelSwitchButton = useRef<HTMLButtonElement>(null);
  const mobileMenu = useRef<HTMLDialogElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useEffect(() => {
    if (!isClientBilling) return;

    const controller = new AbortController();
    clientBillingApi.getSettings(controller.signal).then((data) => {
      if (!controller.signal.aborted) setClientSettings(data);
    }).catch(() => {
      if (!controller.signal.aborted) setClientSettingsLoadFailed(true);
    });
    return () => controller.abort();
  }, [isClientBilling, clientSettingsAttempt]);

  const brandingName = isClientBilling
    ? clientSettings?.companyName || clientSettings?.defaultCompanyName || 'Client Billing'
    : settings.academyName;
  const brandingLogo = (isClientBilling ? clientSettings?.logo : settings.academyLogo) || '/ash-academy-logo.png';

  useEffect(() => {
    if (!isClientBilling) return;

    const previousTitle = document.title;
    document.title = 'Client Billing Manager';

    return () => {
      document.title = previousTitle;
    };
  }, [isClientBilling]);

  useEffect(() => {
    if (switchDialog.current?.open) switchDialog.current.close();
    if (mobileMenu.current?.open) mobileMenu.current.close();
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches && mobileMenu.current?.open) mobileMenu.current.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const requestSwitch = () => {
    switchDialog.current?.showModal();
    cancelSwitchButton.current?.focus();
  };

  const confirmSwitch = () => {
    switchDialog.current?.close();
    navigate(isClientBilling ? '/' : '/client-billing');
  };

  const handleConfirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-indigo-950 text-white shadow-xl z-30">
        {/* Brand Header */}
        <div className="space-y-3 px-6 py-5 border-b border-indigo-900/80">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center shadow-sm shrink-0 overflow-hidden p-1">
              <img
                src={brandingLogo}
                alt=""
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-heading text-base font-bold tracking-tight text-white truncate">
                ASH BILLING
              </h1>
              <p className="text-xs text-indigo-300 truncate">{brandingName}</p>
            </div>
          </div>
          <BillingSwitch destination={destination} onClick={requestSwitch} />
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3.5 py-6 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-indigo-200 hover:bg-indigo-900/60 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Admin User Footer */}
        <div className="p-4 border-t border-indigo-900/80 bg-indigo-950/60">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <p className="text-xs font-bold text-white truncate">
                  {admin?.name || 'Administrator'}
                </p>
              </div>
              <p className="text-[11px] text-indigo-300 truncate">{admin?.email}</p>
            </div>
            <button
              onClick={() => setShowLogoutConfirm(true)}
              title="Sign Out"
              className="p-2 rounded-lg text-indigo-300 hover:text-white hover:bg-indigo-900 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header & Drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-indigo-950 px-3 py-2 text-white shadow-md sm:px-5 lg:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5">
            <img
              src={brandingLogo}
              alt=""
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{isClientBilling ? 'Client Billing' : 'Student Billing'}</p>
            <p className="truncate text-xs text-indigo-300">{brandingName}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <BillingSwitch compact destination={destination} onClick={requestSwitch} />
          <button
            type="button"
            aria-label="Open navigation"
            aria-haspopup="dialog"
            aria-controls="mobile-navigation"
            aria-expanded={mobileMenuOpen}
            onClick={() => {
              mobileMenu.current?.showModal();
              setMobileMenuOpen(true);
            }}
            className="grid h-11 w-11 place-items-center rounded-lg text-indigo-200 hover:bg-indigo-900 hover:text-white"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </header>

      <dialog
        id="mobile-navigation"
        ref={mobileMenu}
        aria-label="Billing navigation"
        onClose={() => setMobileMenuOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) mobileMenu.current?.close(); }}
        className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-[min(19rem,calc(100%-2rem))] max-w-none overflow-hidden bg-indigo-950 p-0 text-white backdrop:bg-slate-950/60 lg:hidden"
      >
          <div className="flex h-full min-h-0 flex-col p-4">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-indigo-900 pb-2">
              <span className="min-w-0 truncate font-bold text-sm">{brandingName}</span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => mobileMenu.current?.close()}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-indigo-300 hover:bg-indigo-900 hover:text-white"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Billing pages" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => mobileMenu.current?.close()}
                    className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                        isActive
                          ? 'bg-indigo-600 text-white'
                          : 'text-indigo-200 hover:bg-indigo-900/60'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                mobileMenu.current?.close();
                setShowLogoutConfirm(true);
              }}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-indigo-900/80 px-3.5 py-2.5 text-sm font-semibold text-indigo-200 hover:text-white"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
      </dialog>

      <dialog
        ref={switchDialog}
        aria-labelledby="billing-switch-title"
        aria-describedby="billing-switch-description"
        className="w-11/12 max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl backdrop:bg-slate-900/50"
      >
        <h2 id="billing-switch-title" className="font-heading text-lg font-bold text-indigo-900">
          Switch to {destination}?
        </h2>
        <p id="billing-switch-description" className="mt-2 text-sm text-slate-600">
          Continuing opens the other billing dashboard. Any unsaved changes on this page will be lost.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            ref={cancelSwitchButton}
            onClick={() => switchDialog.current?.close()}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmSwitch}
            className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
          >
            Switch
          </button>
        </div>
      </dialog>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-heading text-lg font-bold text-indigo-900">
                  Confirm Sign Out
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Are you sure you want to sign out?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-2xs transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Yes, Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-64">
        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-3 py-4 min-[375px]:px-4 sm:p-6 xl:p-8">
          <Outlet context={{
            settings: clientSettings,
            loadFailed: clientSettingsLoadFailed,
            reload: () => {
              setClientSettingsLoadFailed(false);
              setClientSettingsAttempt((attempt) => attempt + 1);
            },
            onSaved: setClientSettings,
          } satisfies ClientBillingSettingsContext} />
        </main>
      </div>
    </div>
  );
};

