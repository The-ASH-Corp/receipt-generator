import { apiClient } from './api';

export interface BillingClient {
  _id: string;
  name: string;
  email?: string;
}

export interface ClientBill {
  _id: string;
  clientName: string;
  description: string;
  amountInPaise: number;
  createdAt: string;
}

interface ClientBillingData {
  clients: BillingClient[];
  bills: ClientBill[];
}

export const clientBillingApi = {
  async list(signal: AbortSignal) {
    const response = await apiClient.get<{ data: ClientBillingData }>('/client-billing', { signal });
    return response.data.data;
  },
  async createClient(payload: { name: string; email: string }) {
    const response = await apiClient.post<{ data: BillingClient }>('/client-billing/clients', payload);
    return response.data.data;
  },
  async createBill(payload: { clientId: string; description: string; amountInPaise: number }) {
    const response = await apiClient.post<{ data: ClientBill }>('/client-billing/bills', payload);
    return response.data.data;
  },
  async downloadBill(id: string) {
    const response = await apiClient.get<Blob>(`/client-billing/bills/${id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bill-${id.toUpperCase()}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
