import { Router } from 'express';
import { Types } from 'mongoose';
import PDFDocument from 'pdfkit';
import { protectAdmin } from '../middleware/authMiddleware';
import { BillingClient, ClientBill } from '../models/ClientBilling';
import { createClientInvoicePdf } from '../services/clientInvoicePdf';
import { getInstitutionSettings } from '../services/dataStore';
import {
  calculateGstInPaise,
  isInvoiceDate,
  MAX_SERVICE_AMOUNT_IN_PAISE,
  MAX_SERVICE_ITEMS,
  nextInvoiceNumber,
  parseServiceItems,
  presentClientInvoice,
} from '../services/clientInvoiceService';

const router = Router();
router.use(protectAdmin);

const formatAmount = (paise: number) => `INR ${(paise / 100).toFixed(2)}`;

router.get('/', async (_req, res, next) => {
  try {
    const [clients, bills] = await Promise.all([
      BillingClient.find().sort({ name: 1 }).lean(),
      ClientBill.find().sort({ createdAt: -1, _id: -1 }).lean(),
    ]);
    res.json({ success: true, data: { clients, bills: bills.map(presentClientInvoice) } });
  } catch (error) {
    next(error);
  }
});

router.post('/clients', async (req, res, next) => {
  try {
    const { name, email, phone, address } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      res.status(400).json({ success: false, message: 'Enter a client name.' });
      return;
    }
    if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ success: false, message: 'Enter a valid email address.' });
      return;
    }
    if (typeof phone !== 'string' || phone.trim().length > 32 || !/^\+?[\d ().-]+$/.test(phone.trim()) ||
        !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) {
      res.status(400).json({ success: false, message: 'Enter a valid phone number with 7 to 15 digits.' });
      return;
    }
    if (address !== undefined && (typeof address !== 'string' || address.trim().length > 500)) {
      res.status(400).json({ success: false, message: 'The address must be 500 characters or fewer.' });
      return;
    }

    const client = await BillingClient.create({ name, email, phone, address: address?.trim() || undefined });
    res.status(201).json({ success: true, data: client });
  } catch (error) {
    next(error);
  }
});

router.post('/bills', async (req, res, next) => {
  try {
    const {
      clientId,
      description,
      amountInPaise: legacyAmount,
      items: inputItems,
      invoiceDate = new Date().toISOString().slice(0, 10),
      gstRateBasisPoints = 0,
      discountInPaise = 0,
      advanceInPaise = 0,
    } = req.body ?? {};
    if (typeof clientId !== 'string' || !Types.ObjectId.isValid(clientId) || !isInvoiceDate(invoiceDate)) {
      res.status(400).json({
        success: false,
        message: 'Choose a client and enter a valid invoice date.',
      });
      return;
    }
    const items = parseServiceItems(inputItems === undefined
      ? [{ description, quantity: 1, unitPriceInPaise: legacyAmount }]
      : inputItems);
    if (!items) {
      res.status(400).json({
        success: false,
        message: `Enter 1 to ${MAX_SERVICE_ITEMS} service items with a description, a whole-number quantity, and a valid unit price.`,
      });
      return;
    }
    const amountInPaise = items.reduce((sum, item) => sum + item.quantity * item.unitPriceInPaise, 0);
    if (!Number.isSafeInteger(amountInPaise) || amountInPaise < 1 || amountInPaise > MAX_SERVICE_AMOUNT_IN_PAISE) {
      res.status(400).json({ success: false, message: 'The service subtotal must be between INR 0.01 and INR 99,99,99,999.99.' });
      return;
    }
    if (!Number.isSafeInteger(gstRateBasisPoints) || gstRateBasisPoints < 0 || gstRateBasisPoints > 10000) {
      res.status(400).json({ success: false, message: 'Enter a GST rate from 0% to 100%.' });
      return;
    }
    if (!Number.isSafeInteger(discountInPaise) || discountInPaise < 0 || discountInPaise > amountInPaise) {
      res.status(400).json({ success: false, message: 'Discount must be between zero and the service amount.' });
      return;
    }

    const taxableInPaise = amountInPaise - discountInPaise;
    const gstInPaise = calculateGstInPaise(taxableInPaise, gstRateBasisPoints);
    if (!Number.isSafeInteger(advanceInPaise) || advanceInPaise < 0 || advanceInPaise > taxableInPaise + gstInPaise) {
      res.status(400).json({ success: false, message: 'Advance payment must be between zero and the invoice total.' });
      return;
    }

    const client = await BillingClient.findById(clientId);
    if (!client) {
      res.status(404).json({ success: false, message: 'Client not found.' });
      return;
    }

    const bill = await ClientBill.create({
      clientId,
      clientName: client.name,
      clientEmail: client.email,
      items,
      amountInPaise,
      invoiceNumber: await nextInvoiceNumber(),
      invoiceDate,
      gstRateBasisPoints,
      gstInPaise,
      discountInPaise,
      advanceInPaise,
    });
    res.status(201).json({ success: true, data: presentClientInvoice(bill.toObject()) });
  } catch (error) {
    next(error);
  }
});

router.post('/bills/:id/payments', async (req, res, next) => {
  try {
    const { paymentId, amountInPaise, paymentDate } = req.body ?? {};
    if (!Types.ObjectId.isValid(req.params.id) ||
        typeof paymentId !== 'string' || !Types.ObjectId.isValid(paymentId) ||
        !Number.isSafeInteger(amountInPaise) || amountInPaise <= 0 ||
        !isInvoiceDate(paymentDate)) {
      res.status(400).json({ success: false, message: 'Enter a valid payment amount and payment date.' });
      return;
    }

    const bill = await ClientBill.findById(req.params.id).lean();
    if (!bill) {
      res.status(404).json({ success: false, message: 'Invoice not found.' });
      return;
    }

    const invoice = presentClientInvoice(bill);
    const id = new Types.ObjectId(paymentId);
    // Apply the balance and duplicate-payment checks in the same write as the payment.
    const updatedBill = await ClientBill.findOneAndUpdate(
      {
        _id: bill._id,
        'payments._id': { $ne: id },
        $expr: {
          $lte: [
            { $add: [{ $sum: '$payments.amountInPaise' }, amountInPaise] },
            invoice.totalInPaise - invoice.advanceInPaise,
          ],
        },
      },
      { $push: { payments: { _id: id, amountInPaise, paymentDate, createdAt: new Date() } } },
      { new: true, runValidators: true },
    ).lean();

    if (updatedBill) {
      res.status(201).json({ success: true, data: presentClientInvoice(updatedBill) });
      return;
    }

    const currentBill = await ClientBill.findById(bill._id).lean();
    if (!currentBill) {
      res.status(404).json({ success: false, message: 'Invoice not found.' });
      return;
    }
    const currentInvoice = presentClientInvoice(currentBill);
    const existing = currentInvoice.receipts.find((receipt) => receipt.id === id.toHexString());
    if (existing && existing.amountInPaise === amountInPaise && existing.paymentDate === paymentDate) {
      res.json({ success: true, data: currentInvoice });
      return;
    }

    const message = existing
      ? 'This payment was already recorded. Close this form and review the invoice before adding another payment.'
      : `Payment exceeds the current balance of ${formatAmount(currentInvoice.balanceInPaise)}.`;
    res.status(409).json({ success: false, message, data: currentInvoice });
  } catch (error) {
    next(error);
  }
});

router.get('/bills/:id/receipts/:paymentId/pdf', async (req, res, next) => {
  try {
    const bill = Types.ObjectId.isValid(req.params.id) ? await ClientBill.findById(req.params.id).lean() : null;
    const invoice = bill && presentClientInvoice(bill);
    const receipt = invoice && invoice.receipts.find(({ id }) => id === req.params.paymentId);
    if (!invoice || !receipt) {
      res.status(404).json({ success: false, message: 'Payment receipt not found.' });
      return;
    }

    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    res.attachment(`receipt-${receipt.receiptNumber}.pdf`);
    doc.on('error', (error) => res.destroy(error));
    doc.pipe(res);
    doc.font('Helvetica-Bold').fontSize(23).text('ASH BILLING');
    doc.fontSize(15).text('Payment Receipt').moveDown();
    doc.font('Helvetica').fontSize(11)
      .text(`Receipt number: ${receipt.receiptNumber}`)
      .text(`Invoice number: ${invoice.invoiceNumber}`)
      .text(`Payment date: ${receipt.paymentDate}`).moveDown()
      .text(`Received from: ${invoice.clientName}`);
    if (invoice.clientEmail) doc.text(invoice.clientEmail);
    doc.moveDown().font('Helvetica-Bold').text(`Amount received: ${formatAmount(receipt.amountInPaise)}`);
    doc.font('Helvetica').text(`Balance after payment: ${formatAmount(receipt.balanceAfterInPaise)}`);
    doc.end();
  } catch (error) {
    next(error);
  }
});

router.get('/bills/:id/pdf', async (req, res, next) => {
  try {
    const bill = Types.ObjectId.isValid(req.params.id)
      ? await ClientBill.findById(req.params.id).lean()
      : null;
    if (!bill) {
      res.status(404).json({ success: false, message: 'Bill not found.' });
      return;
    }

    const invoice = presentClientInvoice(bill);
    const doc = createClientInvoicePdf(invoice, await getInstitutionSettings());
    res.attachment(`invoice-${invoice.invoiceNumber}.pdf`);
    doc.on('error', (error) => res.destroy(error));
    doc.pipe(res);
    doc.end();
  } catch (error) {
    next(error);
  }
});

export default router;
