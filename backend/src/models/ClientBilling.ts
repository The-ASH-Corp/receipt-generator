import { model, Schema } from 'mongoose';

const billingClientSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 150 },
  email: { type: String, required: true, trim: true, maxlength: 254 },
  phone: { type: String, required: true, trim: true, maxlength: 32 },
  address: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true });

billingClientSchema.index({ name: 1, _id: 1 }, { collation: { locale: 'en', strength: 2 } });

export const BillingClient = model('BillingClient', billingClientSchema);

const paymentSchema = new Schema({
  amountInPaise: { type: Number, required: true, min: 1 },
  paymentDate: { type: String, required: true },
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
