import { mongo, Types } from 'mongoose';
import { CounterModel } from '../models/Counter';
import type { PaymentStatusType } from '../models/Student';

interface StoredInvoice {
  _id: Types.ObjectId;
  amountInPaise: number;
  createdAt: Date;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  gstRateBasisPoints?: number | null;
  gstInPaise?: number | null;
  discountInPaise?: number | null;
  advanceInPaise?: number | null;
  payments?: Array<{ _id: Types.ObjectId; amountInPaise: number; paymentDate: string }> | null;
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
  }));
  if (advanceInPaise > 0) {
    recordedPayments.unshift({ id: 'advance', amountInPaise: advanceInPaise, paymentDate: invoiceDate });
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
    ...invoice,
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
