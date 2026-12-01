import sharp from 'sharp';
import { CLIENT_BILLING_BRANCHES, MAX_COMPANY_ADDRESS_LENGTH } from '../models/ClientBilling';
import type { ClientBillingBranch, ClientBillingContact, ClientBillingSettings } from '../models/ClientBilling';
import type { ISettings } from '../models/Settings';
import { clientBillingRepository } from '../repositories/clientBillingRepository';
import type { ClientBillingSettingsChanges } from '../repositories/clientBillingRepository';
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
const maxLogoBytes = 1024 * 1024;
const logoDataUrl = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const isInteger = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);
const isRecordId = (value: unknown): value is string =>
  typeof value === 'string' && value.length === 24 && /^[\da-f]+$/i.test(value);
const isBranch = (value: unknown): value is ClientBillingBranch =>
  CLIENT_BILLING_BRANCHES.some((branch) => branch === value);
const isInput = (value: unknown): value is Input => value !== null && typeof value === 'object' && !Array.isArray(value);
const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isPhone = (value: string) =>
  value.length <= 32 && /^\+?[\d ().-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, ''));
const contactFields = ['address', 'email', 'phone'] as const;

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

async function normalizeCompanyLogo(logo: unknown) {
  if (logo === '') return logo;

  const invalidLogo = new ClientBillingError('validation', 'Upload a valid PNG or JPEG logo up to 1 MB.');
  if (typeof logo !== 'string' || logo.length > 4 * Math.ceil(maxLogoBytes / 3) + 23) {
    throw invalidLogo;
  }
  const match = logoDataUrl.exec(logo);
  if (!match) throw invalidLogo;

  const [, format, encoded] = match;
  const image = Buffer.from(encoded, 'base64');
  const matchesSignature = format === 'png'
    ? image.subarray(0, 8).equals(pngSignature)
    : image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
  if (image.length > maxLogoBytes || !matchesSignature || image.toString('base64') !== encoded) {
    throw invalidLogo;
  }

  try {
    // Normalize before storage so PDFs embed a small, fully decoded image with the correct orientation.
    const normalized = await sharp(image, { limitInputPixels: 16_000_000 })
      .autoOrient()
      .resize(460, 248, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    return `data:image/png;base64,${normalized.toString('base64')}`;
  } catch {
    throw new ClientBillingError('validation', 'Choose a readable PNG or JPEG logo with at most 16 megapixels.');
  }
}

function institutionBranch(institution: ISettings | null): ClientBillingBranch {
  return isBranch(institution?.selectedBranch) ? institution.selectedBranch : 'Tirur';
}

function resolveBillingConfiguration(institution: ISettings | null, saved: ClientBillingSettings | null) {
  const defaultBranch = institutionBranch(institution);
  const selectedBranch = saved?.selectedBranch ?? defaultBranch;
  const resolveContact = (branch: ClientBillingBranch) => {
    const institutionContact = institution?.branches?.[branch];
    const fallback = branch === defaultBranch ? institution : null;
    const overrides = saved?.branches?.[branch];
    return {
      address: overrides?.address ?? (branch === defaultBranch ? saved?.address ?? '' : ''),
      email: overrides?.email ?? '',
      phone: overrides?.phone ?? '',
      defaults: {
        address: institutionContact?.address || fallback?.address || '',
        email: institutionContact?.email || fallback?.email || '',
        phone: institutionContact?.phone || fallback?.phone || '',
      },
    };
  };
  const branches = { Tirur: resolveContact('Tirur'), Calicut: resolveContact('Calicut') };
  const active = branches[selectedBranch];
  const logo = saved?.logo ?? '';
  return {
    settings: { logo, selectedBranch, branches, address: active.address, defaultAddress: active.defaults.address },
    branding: {
      name: institution?.academyName || 'Ash Academy',
      logo,
      branch: selectedBranch,
      address: active.address || active.defaults.address,
      phone: active.phone || active.defaults.phone,
      email: active.email || active.defaults.email,
      website: institution?.branches?.[selectedBranch]?.website || institution?.website,
    },
  };
}

async function getBillingConfiguration() {
  const [institution, saved] = await Promise.all([
    getInstitutionSettings(),
    clientBillingRepository.getSettings(),
  ]);
  return resolveBillingConfiguration(institution, saved);
}

function parseBillingContact(branch: ClientBillingBranch, field: keyof ClientBillingContact, input: unknown): string {
  const value = typeof input === 'string' ? input.trim() : null;
  if (field === 'address') {
    if (value === null || value.length > MAX_COMPANY_ADDRESS_LENGTH) {
      throw new ClientBillingError('validation', `The ${branch} address must be ${MAX_COMPANY_ADDRESS_LENGTH} characters or fewer.`);
    }
    const lines = value.split(/\r\n?|\n/).map((line) => line.trim()).filter(Boolean);
    if (lines.length > 6) throw new ClientBillingError('validation', `Use up to six lines for the ${branch} address.`);
    return lines.join('\n');
  }
  if (field === 'email' && (value === null || (value && !isEmail(value)))) {
    throw new ClientBillingError('validation', `Enter a valid email address for ${branch}.`);
  }
  if (field === 'phone' && (value === null || (value && !isPhone(value)))) {
    throw new ClientBillingError('validation', `Enter a valid phone number with 7 to 15 digits for ${branch}.`);
  }
  return value ?? '';
}

export const clientBillingService = {
  async getSettings() {
    return (await getBillingConfiguration()).settings;
  },

  async updateSettings({ logo, address, selectedBranch, branches }: Input) {
    const changes: ClientBillingSettingsChanges = {};
    if (selectedBranch !== undefined) {
      if (!isBranch(selectedBranch)) throw new ClientBillingError('validation', 'Choose Tirur or Calicut.');
      changes.selectedBranch = selectedBranch;
    }
    if (branches !== undefined) {
      if (!isInput(branches)) throw new ClientBillingError('validation', 'Provide valid branch details.');
      for (const [branch, contact] of Object.entries(branches)) {
        if (!isBranch(branch) || !isInput(contact) || Object.keys(contact).some((field) =>
          !contactFields.some((allowed) => allowed === field))) {
          throw new ClientBillingError('validation', 'Provide valid details for Tirur or Calicut.');
        }
        for (const field of contactFields) {
          if (contact[field] !== undefined) {
            changes[`branches.${branch}.${field}`] = parseBillingContact(branch, field, contact[field]);
          }
        }
      }
    }
    if (logo !== undefined) changes.logo = await normalizeCompanyLogo(logo);
    if (address === undefined && Object.keys(changes).length === 0) {
      throw new ClientBillingError('validation', 'Provide a logo, billing branch, or branch contact detail.');
    }

    const institution = await getInstitutionSettings();
    if (address !== undefined) {
      const current = changes.selectedBranch ?? (await clientBillingRepository.getSettings())?.selectedBranch ??
        institutionBranch(institution);
      changes[`branches.${current}.address`] = parseBillingContact(current, 'address', address);
    }
    const saved = await clientBillingRepository.updateSettings(changes);
    if (!saved) throw new Error('Could not save client billing settings.');
    return resolveBillingConfiguration(institution, saved).settings;
  },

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
    if (typeof email !== 'string' || !isEmail(email.trim())) {
      throw new ClientBillingError('validation', 'Enter a valid email address.');
    }
    if (typeof phone !== 'string' || !isPhone(phone.trim())) {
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
    const { branding } = await getBillingConfiguration();
    return {
      filename: `invoice-${invoice.invoiceNumber}.pdf`,
      document: createClientInvoicePdf(invoice, branding),
    };
  },

  async getReceiptPdf(invoiceId: string, paymentId: string) {
    const invoice = await findInvoice(invoiceId, 'Payment receipt not found.');
    const receipt = invoice.receipts.find(({ id }) => id === paymentId);
    if (!receipt) throw new ClientBillingError('not_found', 'Payment receipt not found.');
    const { branding } = await getBillingConfiguration();
    return {
      filename: `receipt-${receipt.receiptNumber}.pdf`,
      document: createClientReceiptPdf(invoice, receipt, branding),
    };
  },
};
