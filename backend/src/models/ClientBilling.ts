import { model, Schema } from 'mongoose';

const billingClientSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 150 },
  email: { type: String, required: true, trim: true, maxlength: 254 },
  phone: { type: String, required: true, trim: true, maxlength: 32 },
  address: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true });

billingClientSchema.index({ name: 1, _id: 1 }, { collation: { locale: 'en', strength: 2 } });

export const BillingClient = model('BillingClient', billingClientSchema);

export const MAX_TRANSACTION_ID_LENGTH = 100;

const paymentSchema = new Schema({
  amountInPaise: { type: Number, required: true, min: 1 },
  paymentDate: { type: String, required: true },
  transactionId: { type: String, trim: true, maxlength: MAX_TRANSACTION_ID_LENGTH },
  createdAt: Date,
});

const serviceItemSchema = new Schema({
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  quantity: { type: Number, required: true, min: 1, max: 999999 },
  unitPriceInPaise: { type: Number, required: true, min: 0, max: 99999999999 },
}, { _id: false });

const clientBillSchema = new Schema({
  clientId: { type: Schema.Types.ObjectId, ref: 'BillingClient', required: true },
  clientName: { type: String, required: true },
  clientEmail: String,
  description: { type: String, trim: true, maxlength: 1000 },
  items: { type: [serviceItemSchema], default: undefined },
  amountInPaise: { type: Number, required: true, min: 1, max: 99999999999 },
  invoiceNumber: { type: String, unique: true, sparse: true },
  invoiceDate: String,
  gstRateBasisPoints: Number,
  gstInPaise: Number,
  discountInPaise: Number,
  advanceInPaise: Number,
  payments: { type: [paymentSchema], default: undefined },
}, { timestamps: true });

clientBillSchema.index({ createdAt: -1, _id: -1 });

export const ClientBill = model('ClientBill', clientBillSchema);

export const MAX_COMPANY_ADDRESS_LENGTH = 300;
export const MAX_COMPANY_NAME_LENGTH = 150;
export const CLIENT_BILLING_BRANCHES = ['Tirur', 'Calicut'] as const;
export type ClientBillingBranch = typeof CLIENT_BILLING_BRANCHES[number];

export interface ClientBillingContact {
  address: string;
  email: string;
  phone: string;
}

export interface ClientBillingDefaults {
  companyName: string;
  selectedBranch: ClientBillingBranch;
  branches: Record<ClientBillingBranch, ClientBillingContact & { website: string }>;
}

export interface ClientBillingSettings {
  defaults?: ClientBillingDefaults;
  companyName?: string;
  gstin?: string;
  logo: string;
  address: string;
  selectedBranch?: ClientBillingBranch;
  branches?: Partial<Record<ClientBillingBranch, Partial<ClientBillingContact>>>;
}

const branchContactSchema = new Schema<Partial<ClientBillingContact>>({
  address: { type: String, maxlength: MAX_COMPANY_ADDRESS_LENGTH },
  email: { type: String, maxlength: 254 },
  phone: { type: String, maxlength: 32 },
}, { _id: false });

const clientBillingSettingsSchema = new Schema<ClientBillingSettings & { _id: string }>({
  _id: { type: String, required: true },
  defaults: Schema.Types.Mixed,
  companyName: { type: String, maxlength: MAX_COMPANY_NAME_LENGTH },
  gstin: { type: String, match: /^(?:[A-Z0-9]{15})?$/ },
  logo: { type: String, default: '' },
  address: { type: String, default: '', maxlength: MAX_COMPANY_ADDRESS_LENGTH },
  selectedBranch: { type: String, enum: CLIENT_BILLING_BRANCHES },
  branches: {
    Tirur: branchContactSchema,
    Calicut: branchContactSchema,
  },
});

export const ClientBillingSettingsModel = model('ClientBillingSettings', clientBillingSettingsSchema);
