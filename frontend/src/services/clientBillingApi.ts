import type { PaymentStatus } from '../types';
import { apiClient } from './api';

export interface BillingClient {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
}

export interface ClientListQuery {
  search: string;
  address: 'all' | 'with' | 'without';
  contact: 'all' | 'complete' | 'missing';
  page: number;
}

interface PageInfo {
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface InvoiceListQuery {
  search: string;
  paymentStatus: 'all' | PaymentStatus;
  page: number;
}

export interface ClientPaymentReceipt {
  id: string;
  receiptNumber: string;
  paymentDate: string;
  transactionId: string | null;
  createdAt: string | null;
  amountInPaise: number;
  balanceAfterInPaise: number;
}

export interface ClientInvoiceItemInput {
  description: string;
  quantity: number;
  unitPriceInPaise: number;
}

export interface ClientInvoiceItem extends ClientInvoiceItemInput {
  lineTotalInPaise: number;
}

export interface ClientBill {
  _id: string;
  clientName: string;
  clientEmail?: string | null;
  items: ClientInvoiceItem[];
  amountInPaise: number;
  invoiceNumber: string;
  invoiceDate: string;
  createdAt: string;
  gstRateBasisPoints: number;
  gstInPaise: number;
  discountInPaise: number;
  advanceInPaise: number;
  taxableInPaise: number;
  totalInPaise: number;
  paidInPaise: number;
  balanceInPaise: number;
  paymentStatus: PaymentStatus;
  receipts: ClientPaymentReceipt[];
}

export interface ClientInvoiceInput {
  clientId: string;
  items: ClientInvoiceItemInput[];
  invoiceDate: string;
  gstRateBasisPoints: number;
  discountInPaise: number;
  advanceInPaise: number;
}

interface ClientBillingData {
  clients: BillingClient[];
  bills: ClientBill[];
}

export const CLIENT_BILLING_BRANCHES = ['Tirur', 'Calicut'] as const;
export type ClientBillingBranch = typeof CLIENT_BILLING_BRANCHES[number];

export interface ClientBillingContact {
  address: string;
  email: string;
  phone: string;
}

export interface ClientBillingSettings {
  companyName: string;
  defaultCompanyName: string;
  gstin: string;
  logo: string;
  selectedBranch: ClientBillingBranch;
  branches: Record<ClientBillingBranch, ClientBillingContact & { defaults: ClientBillingContact }>;
}

export interface ClientBillingSettingsChanges {
  companyName?: string;
  gstin?: string;
  logo?: string;
  selectedBranch?: ClientBillingBranch;
  branches?: Partial<Record<ClientBillingBranch, Partial<ClientBillingContact>>>;
}

async function downloadPdf(path: string, filename: string) {
  const response = await apiClient.get<Blob>(path, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const clientBillingApi = {
  async getSettings(signal: AbortSignal) {
    const response = await apiClient.get<{ data: ClientBillingSettings }>('/client-billing/settings', { signal });
    return response.data.data;
  },
  async updateSettings(changes: ClientBillingSettingsChanges) {
    const response = await apiClient.patch<{ data: ClientBillingSettings }>('/client-billing/settings', changes);
    return response.data.data;
  },
  async list(signal: AbortSignal) {
    const response = await apiClient.get<{ data: ClientBillingData }>('/client-billing', { signal });
    return response.data.data;
  },
  async listClients(params: ClientListQuery, signal: AbortSignal) {
    const response = await apiClient.get<{ data: PageInfo & { clients: BillingClient[] } }>(
      '/client-billing/clients', { params, signal },
    );
    return response.data.data;
  },
  async listInvoices(params: InvoiceListQuery, signal: AbortSignal) {
    const response = await apiClient.get<{ data: PageInfo & { bills: ClientBill[] } }>(
      '/client-billing/bills', { params, signal },
    );
    return response.data.data;
  },
  async createClient(payload: { name: string; email: string; phone: string; address?: string }) {
    const response = await apiClient.post<{ data: BillingClient }>('/client-billing/clients', payload);
    return response.data.data;
  },
  async createBill(payload: ClientInvoiceInput) {
    const response = await apiClient.post<{ data: ClientBill }>('/client-billing/bills', payload);
    return response.data.data;
  },
  async recordPayment(invoiceId: string, payload: {
    paymentId: string;
    amountInPaise: number;
    paymentDate: string;
    transactionId?: string;
  }) {
    const response = await apiClient.post<{ data: ClientBill }>(`/client-billing/bills/${invoiceId}/payments`, payload);
    return response.data.data;
  },
  downloadBill(invoice: ClientBill) {
    return downloadPdf(`/client-billing/bills/${invoice._id}/pdf`, `invoice-${invoice.invoiceNumber}.pdf`);
  },
  downloadReceipt(invoiceId: string, receipt: ClientPaymentReceipt) {
    return downloadPdf(
      `/client-billing/bills/${invoiceId}/receipts/${receipt.id}/pdf`,
      `receipt-${receipt.receiptNumber}.pdf`,
    );
  },
};
