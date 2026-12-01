import { mongo, Types } from 'mongoose';
import type { FilterQuery, InferSchemaType } from 'mongoose';
import { BillingClient, ClientBill, ClientBillingSettingsModel } from '../models/ClientBilling';
import type { ClientBillingBranch, ClientBillingContact, ClientBillingDefaults, ClientBillingSettings } from '../models/ClientBilling';
import { CounterModel } from '../models/Counter';
import type { PaymentStatusType } from '../models/Student';
import type { ServiceItem } from '../services/clientInvoiceService';

type ClientRecord = InferSchemaType<typeof BillingClient.schema>;
type InvoiceRecord = InferSchemaType<typeof ClientBill.schema>;
type ClientInput = Pick<ClientRecord, 'name' | 'email' | 'phone' | 'address'>;
type InvoiceInput = Pick<InvoiceRecord, 'clientId' | 'clientName' | 'clientEmail' |
  'amountInPaise' | 'invoiceNumber' | 'invoiceDate' | 'gstRateBasisPoints' | 'gstInPaise' |
  'discountInPaise' | 'advanceInPaise'> & { items: ServiceItem[] };
type ClientFilter = FilterQuery<ClientRecord>;
export type ClientBillingSettingsChanges = Partial<Pick<ClientBillingSettings, 'companyName' | 'gstin' | 'logo' | 'selectedBranch'>> &
  Partial<Record<`branches.${ClientBillingBranch}.${keyof ClientBillingContact}`, string>>;

type ListOptions = {
  search: string;
  page: number;
  pageSize: number;
};

const recentFirst = { createdAt: -1, _id: -1 } as const;
const settingsId = 'company';
const recordedPaymentAmount = { $sum: '$payments.amountInPaise' };
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clampPage = (page: number, pageSize: number, totalCount: number) =>
  Math.min(page, Math.max(1, Math.ceil(totalCount / pageSize)));

export const clientBillingRepository = {
  getSettings: () => ClientBillingSettingsModel.findById(settingsId).lean(),
  initializeSettingsDefaults: (defaults: ClientBillingDefaults) =>
    ClientBillingSettingsModel.updateOne(
      { _id: settingsId },
      [{ $set: { defaults: { $ifNull: ['$defaults', { $literal: defaults }] } } }],
      { upsert: true },
    ),
  updateSettings: (changes: ClientBillingSettingsChanges) =>
    ClientBillingSettingsModel.findOneAndUpdate(
      { _id: settingsId }, { $set: changes }, { upsert: true, new: true, runValidators: true },
    ).lean(),

  listClients: () => BillingClient.find().sort({ name: 1 }).lean(),
  listInvoices: () => ClientBill.find().sort(recentFirst).lean(),
  findClient: (clientId: string) => BillingClient.findById(clientId).lean(),
  findInvoice: (invoiceId: string) => ClientBill.findById(invoiceId).lean(),
  createClient: async (input: ClientInput) => (await BillingClient.create(input)).toObject(),
  createInvoice: async (input: InvoiceInput) => (await ClientBill.create(input)).toObject(),

  async findClientPage({ search, page, pageSize, address, contact }: ListOptions & {
    address: 'all' | 'with' | 'without';
    contact: 'all' | 'complete' | 'missing';
  }) {
    const conditions: ClientFilter[] = [];
    if (search) {
      const literal = new RegExp(escapeRegex(search), 'i');
      const digits = search.replace(/\D/g, '');
      const phone = /^[+\d ().-]+$/.test(search) && digits.length > 0 && digits.length <= 15
        ? new RegExp(digits.split('').join('[ ().-]*'))
        : literal;
      conditions.push({ $or: [{ name: literal }, { email: literal }, { phone }, { address: literal }] });
    }

    const filled = /\S/;
    if (address === 'with') conditions.push({ address: filled });
    if (address === 'without') conditions.push({ address: { $not: filled } });
    if (contact === 'complete') conditions.push({ email: filled, phone: filled });
    if (contact === 'missing') conditions.push({ $or: [{ email: { $not: filled } }, { phone: { $not: filled } }] });

    const filter = conditions.length ? { $and: conditions } : {};
    const totalCount = await BillingClient.countDocuments(filter);
    const currentPage = clampPage(page, pageSize, totalCount);
    const clients = await BillingClient.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort({ name: 1, _id: 1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize)
      .lean();

    return { clients, totalCount, page: currentPage, pageSize };
  },

  async findInvoicePage({ search, page, pageSize, paymentStatus }: ListOptions & {
    paymentStatus: 'all' | PaymentStatusType;
  }) {
    const filter: FilterQuery<InvoiceRecord> = {};
    if (search) {
      const literal = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { clientName: literal },
        { invoiceNumber: literal },
        // Earlier invoices display their document ID as the invoice number.
        { invoiceNumber: null, $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: literal } } },
      ];
    }

    if (paymentStatus !== 'all') {
      const total = {
        $add: [
          { $subtract: ['$amountInPaise', { $ifNull: ['$discountInPaise', 0] }] },
          { $ifNull: ['$gstInPaise', 0] },
        ],
      };
      const paid = { $add: [{ $ifNull: ['$advanceInPaise', 0] }, recordedPaymentAmount] };
      // Match the breakdown calculated by presentClientInvoice.
      filter.$expr = {
        $eq: [
          {
            $switch: {
              branches: [
                { case: { $eq: [total, paid] }, then: 'Paid' },
                { case: { $gt: [paid, 0] }, then: 'Partially Paid' },
              ],
              default: 'Pending',
            },
          },
          paymentStatus,
        ],
      };
    }

    const totalCount = await ClientBill.countDocuments(filter);
    const currentPage = clampPage(page, pageSize, totalCount);
    const bills = await ClientBill.find(filter)
      .sort(recentFirst)
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize)
      .lean();

    return { bills, totalCount, page: currentPage, pageSize };
  },

  async nextInvoiceSequence() {
    const key = 'client-invoice';
    const counter = await CounterModel.findOneAndUpdate(
      { key }, { $inc: { seq: 1 } }, { new: true, upsert: true },
    ).catch((error: unknown) => {
      // Another request may have inserted the counter during its first upsert.
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        return CounterModel.findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { new: true });
      }
      throw error;
    });

    if (!counter) throw new Error('Could not assign an invoice number.');
    return counter.seq;
  },

  appendPayment(invoiceId: string, payment: {
    id: string;
    paymentDate: string;
    amountInPaise: number;
    transactionId?: string;
  }, limitInPaise: number) {
    const { id: paymentId, ...details } = payment;
    const id = new Types.ObjectId(paymentId);
    // Apply the balance and duplicate-payment checks in the same write as the payment.
    return ClientBill.findOneAndUpdate(
      {
        _id: invoiceId,
        'payments._id': { $ne: id },
        $expr: {
          $lte: [
            { $add: [recordedPaymentAmount, details.amountInPaise] },
            limitInPaise,
          ],
        },
      },
      { $push: { payments: { _id: id, ...details, createdAt: new Date() } } },
      { new: true, runValidators: true },
    ).lean();
  },
};
