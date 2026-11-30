import { mongo, Types } from 'mongoose';
import { CounterModel } from '../models/Counter';
import type { PaymentStatusType } from '../models/Student';

interface ServiceItem {
  description: string;
  quantity: number;
  unitPriceInPaise: number;
}

export interface StoredInvoice {
  _id: Types.ObjectId;
  amountInPaise: number;
  createdAt: Date;
  description?: string | null;
  items?: ServiceItem[] | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  gstRateBasisPoints?: number | null;
  gstInPaise?: number | null;
  discountInPaise?: number | null;
  advanceInPaise?: number | null;
  payments?: Array<{
    _id: Types.ObjectId;
    amountInPaise: number;
    paymentDate: string;
    createdAt?: Date | null;
  }> | null;
}

export const MAX_SERVICE_ITEMS = 100;
export const MAX_SERVICE_AMOUNT_IN_PAISE = 99999999999;

export function parseServiceItems(input: unknown): ServiceItem[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_SERVICE_ITEMS) return null;

  const items: ServiceItem[] = [];
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') return null;
    const { description, quantity, unitPriceInPaise } = entry;
    if (typeof description !== 'string' || !description.trim() || description.trim().length > 1000 ||
        !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999999 ||
        !Number.isSafeInteger(unitPriceInPaise) || unitPriceInPaise < 0 ||
        unitPriceInPaise > MAX_SERVICE_AMOUNT_IN_PAISE) return null;

    items.push({ description: description.trim(), quantity, unitPriceInPaise });
  }
  return items;
}

export const calculateGstInPaise = (taxableInPaise: number, gstRateBasisPoints: number): number =>
  Math.round(taxableInPaise * gstRateBasisPoints / 10000);

export const isInvoiceDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

export const nextInvoiceNumber = async (): Promise<string> => {
  const key = 'client-invoice';
  const counter = await CounterModel.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  ).catch((error: unknown) => {
    // Another request may have inserted the counter during its first upsert.
    if (error instanceof mongo.MongoServerError && error.code === 11000) {
      return CounterModel.findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { new: true });
    }
    throw error;
  });

  if (!counter) throw new Error('Could not assign an invoice number.');
  return `INV-${String(counter.seq).padStart(6, '0')}`;
};

export const presentClientInvoice = <T extends StoredInvoice>(invoice: T) => {
  const { items: storedItems, description, ...record } = invoice;
  const serviceItems = storedItems?.length ? storedItems : [{
    description: description ?? 'Service',
    quantity: 1,
    unitPriceInPaise: invoice.amountInPaise,
  }];
  const items = serviceItems.map(({ description, quantity, unitPriceInPaise }) => ({
    description,
    quantity,
    unitPriceInPaise,
    lineTotalInPaise: quantity * unitPriceInPaise,
  }));
  const discountInPaise = invoice.discountInPaise ?? 0;
  const gstInPaise = invoice.gstInPaise ?? 0;
  const advanceInPaise = invoice.advanceInPaise ?? 0;
  const taxableInPaise = invoice.amountInPaise - discountInPaise;
  const totalInPaise = taxableInPaise + gstInPaise;
  const invoiceNumber = invoice.invoiceNumber ?? invoice._id.toHexString().toUpperCase();
  const invoiceDate = invoice.invoiceDate ?? invoice.createdAt.toISOString().slice(0, 10);
  const recordedPayments = (invoice.payments ?? []).map((payment) => ({
    id: payment._id.toHexString(),
    amountInPaise: payment.amountInPaise,
    paymentDate: payment.paymentDate,
    createdAt: payment.createdAt ?? null,
  }));
  if (advanceInPaise > 0) {
    recordedPayments.unshift({
      id: 'advance',
      amountInPaise: advanceInPaise,
      paymentDate: invoiceDate,
      createdAt: invoice.createdAt,
    });
  }

  let paidInPaise = 0;
  const receipts = recordedPayments.map((payment, index) => {
    paidInPaise += payment.amountInPaise;
    return {
      ...payment,
      receiptNumber: `RCP-${invoiceNumber.replace(/^INV-/, '')}-${String(index + 1).padStart(2, '0')}`,
      balanceAfterInPaise: totalInPaise - paidInPaise,
    };
  });

  const balanceInPaise = totalInPaise - paidInPaise;
  let paymentStatus: PaymentStatusType = 'Pending';
  if (balanceInPaise === 0) paymentStatus = 'Paid';
  else if (paidInPaise > 0) paymentStatus = 'Partially Paid';

  return {
    ...record,
    description: description ?? items[0].description,
    items,
    invoiceNumber,
    invoiceDate,
    gstRateBasisPoints: invoice.gstRateBasisPoints ?? 0,
    discountInPaise,
    gstInPaise,
    advanceInPaise,
    taxableInPaise,
    totalInPaise,
    paidInPaise,
    balanceInPaise,
    paymentStatus,
    receipts,
  };
};
