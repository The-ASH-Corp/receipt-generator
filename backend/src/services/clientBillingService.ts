import { clientBillingRepository } from '../repositories/clientBillingRepository';
import { createClientInvoicePdf } from './clientInvoicePdf';
import {
  calculateGstInPaise,
  formatInvoiceAmount,
  isInvoiceDate,
  MAX_SERVICE_AMOUNT_IN_PAISE,
  MAX_SERVICE_ITEMS,
  parseServiceItems,
  presentClientInvoice,
} from './clientInvoiceService';
import { createClientReceiptPdf } from './clientReceiptPdf';
import { getInstitutionSettings } from './dataStore';

export class ClientBillingError extends Error {
  constructor(
    readonly kind: 'validation' | 'not_found' | 'conflict',
    message: string,
    readonly data?: unknown,
  ) {
    super(message);
  }
}

type Input = Record<string, unknown>;
const isInteger = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);
const isRecordId = (value: unknown): value is string =>
  typeof value === 'string' && value.length === 24 && /^[\da-f]+$/i.test(value);

const parseListQuery = ({ search = '', page = '1', pageSize = '10' }: Input) => {
  if (typeof search !== 'string' || search.length > 254 ||
      typeof page !== 'string' || !/^\d+$/.test(page) || !Number.isSafeInteger(Number(page)) || Number(page) < 1 ||
      typeof pageSize !== 'string' || !/^\d+$/.test(pageSize) || Number(pageSize) < 1 || Number(pageSize) > 100) {
    return null;
  }
  return { search: search.trim(), page: Number(page), pageSize: Number(pageSize) };
};

const findInvoice = async (id: string, missingMessage: string) => {
  const bill = isRecordId(id) ? await clientBillingRepository.findInvoice(id) : null;
  if (!bill) throw new ClientBillingError('not_found', missingMessage);
  return presentClientInvoice(bill);
};

export const clientBillingService = {
  async getOverview() {
    const [clients, bills] = await Promise.all([
      clientBillingRepository.listClients(),
      clientBillingRepository.listInvoices(),
    ]);
    return { clients, bills: bills.map(presentClientInvoice) };
  },

  async listClients(query: Input) {
    const { address = 'all', contact = 'all' } = query;
    const listQuery = parseListQuery(query);
    if (!listQuery ||
        (address !== 'all' && address !== 'with' && address !== 'without') ||
        (contact !== 'all' && contact !== 'complete' && contact !== 'missing')) {
      throw new ClientBillingError('validation', 'Invalid client search, filters, or pagination.');
    }
    return clientBillingRepository.findClientPage({ ...listQuery, address, contact });
  },

  async createClient({ name, email, phone, address }: Input) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      throw new ClientBillingError('validation', 'Enter a client name.');
    }
    if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new ClientBillingError('validation', 'Enter a valid email address.');
    }
    if (typeof phone !== 'string' || phone.trim().length > 32 || !/^\+?[\d ().-]+$/.test(phone.trim()) ||
        !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) {
      throw new ClientBillingError('validation', 'Enter a valid phone number with 7 to 15 digits.');
    }
    if (address !== undefined && (typeof address !== 'string' || address.trim().length > 500)) {
      throw new ClientBillingError('validation', 'The address must be 500 characters or fewer.');
    }
    return clientBillingRepository.createClient({ name, email, phone, address: address?.trim() || undefined });
  },

  async listInvoices(query: Input) {
    const { paymentStatus = 'all' } = query;
    const listQuery = parseListQuery(query);
    if (!listQuery || (paymentStatus !== 'all' && paymentStatus !== 'Pending' &&
        paymentStatus !== 'Partially Paid' && paymentStatus !== 'Paid')) {
      throw new ClientBillingError('validation', 'Invalid invoice search, payment status, or pagination.');
    }

    const page = await clientBillingRepository.findInvoicePage({ ...listQuery, paymentStatus });
    return { ...page, bills: page.bills.map(presentClientInvoice) };
  },

  async createInvoice({
    clientId,
    description,
    amountInPaise: legacyAmount,
    items: inputItems,
    invoiceDate = new Date().toISOString().slice(0, 10),
    gstRateBasisPoints = 0,
    discountInPaise = 0,
    advanceInPaise = 0,
  }: Input) {
    if (!isRecordId(clientId) || !isInvoiceDate(invoiceDate)) {
      throw new ClientBillingError('validation', 'Choose a client and enter a valid invoice date.');
    }
    const items = parseServiceItems(inputItems === undefined
      ? [{ description, quantity: 1, unitPriceInPaise: legacyAmount }]
      : inputItems);
    if (!items) {
      throw new ClientBillingError(
        'validation', `Enter 1 to ${MAX_SERVICE_ITEMS} service items with a description, a whole-number quantity, and a valid unit price.`,
      );
    }
    const amountInPaise = items.reduce((sum, item) => sum + item.quantity * item.unitPriceInPaise, 0);
    if (!isInteger(amountInPaise) || amountInPaise < 1 || amountInPaise > MAX_SERVICE_AMOUNT_IN_PAISE) {
      throw new ClientBillingError('validation', 'The service subtotal must be between INR 0.01 and INR 99,99,99,999.99.');
    }
    if (!isInteger(gstRateBasisPoints) || gstRateBasisPoints < 0 || gstRateBasisPoints > 10000) {
      throw new ClientBillingError('validation', 'Enter a GST rate from 0% to 100%.');
    }
    if (!isInteger(discountInPaise) || discountInPaise < 0 || discountInPaise > amountInPaise) {
      throw new ClientBillingError('validation', 'Discount must be between zero and the service amount.');
    }

    const taxableInPaise = amountInPaise - discountInPaise;
    const gstInPaise = calculateGstInPaise(taxableInPaise, gstRateBasisPoints);
    if (!isInteger(advanceInPaise) || advanceInPaise < 0 || advanceInPaise > taxableInPaise + gstInPaise) {
      throw new ClientBillingError('validation', 'Advance payment must be between zero and the invoice total.');
    }

    const client = await clientBillingRepository.findClient(clientId);
    if (!client) throw new ClientBillingError('not_found', 'Client not found.');

    const sequence = await clientBillingRepository.nextInvoiceSequence();
    const bill = await clientBillingRepository.createInvoice({
      clientId: client._id,
      clientName: client.name,
      clientEmail: client.email,
      items,
      amountInPaise,
      invoiceNumber: `INV-${String(sequence).padStart(6, '0')}`,
      invoiceDate,
      gstRateBasisPoints,
      gstInPaise,
      discountInPaise,
      advanceInPaise,
    });
    return presentClientInvoice(bill);
  },

  async recordPayment(invoiceId: string, { paymentId, amountInPaise, paymentDate }: Input) {
    if (!isRecordId(invoiceId) || !isRecordId(paymentId) ||
        !isInteger(amountInPaise) || amountInPaise <= 0 || !isInvoiceDate(paymentDate)) {
      throw new ClientBillingError('validation', 'Enter a valid payment amount and payment date.');
    }

    const invoice = await findInvoice(invoiceId, 'Invoice not found.');
    const updated = await clientBillingRepository.appendPayment(
      invoiceId, paymentId, paymentDate, amountInPaise, invoice.totalInPaise - invoice.advanceInPaise,
    );
    if (updated) return { created: true, invoice: presentClientInvoice(updated) };

    const current = await findInvoice(invoiceId, 'Invoice not found.');
    const existing = current.receipts.find((receipt) => receipt.id === paymentId.toLowerCase());
    if (existing && existing.amountInPaise === amountInPaise && existing.paymentDate === paymentDate) {
      return { created: false, invoice: current };
    }

    const message = existing
      ? 'This payment was already recorded. Close this form and review the invoice before adding another payment.'
      : `Payment exceeds the current balance of ${formatInvoiceAmount(current.balanceInPaise)}.`;
    throw new ClientBillingError('conflict', message, current);
  },

  async getInvoicePdf(invoiceId: string) {
    const invoice = await findInvoice(invoiceId, 'Bill not found.');
    return {
      filename: `invoice-${invoice.invoiceNumber}.pdf`,
      document: createClientInvoicePdf(invoice, await getInstitutionSettings()),
    };
  },

  async getReceiptPdf(invoiceId: string, paymentId: string) {
    const invoice = await findInvoice(invoiceId, 'Payment receipt not found.');
    const receipt = invoice.receipts.find(({ id }) => id === paymentId);
    if (!receipt) throw new ClientBillingError('not_found', 'Payment receipt not found.');
    return {
      filename: `receipt-${receipt.receiptNumber}.pdf`,
      document: createClientReceiptPdf(invoice, receipt, await getInstitutionSettings()),
    };
  },
};
