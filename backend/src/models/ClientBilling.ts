import { model, Schema } from 'mongoose';

export const BillingClient = model('BillingClient', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 150 },
  email: { type: String, trim: true, maxlength: 254 },
}, { timestamps: true }));

export const ClientBill = model('ClientBill', new Schema({
  clientId: { type: Schema.Types.ObjectId, ref: 'BillingClient', required: true },
  clientName: { type: String, required: true },
  clientEmail: String,
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  amountInPaise: { type: Number, required: true, min: 1, max: 99999999999 },
}, { timestamps: true }));
