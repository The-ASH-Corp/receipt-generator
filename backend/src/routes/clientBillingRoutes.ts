import { Router } from 'express';
import { Types } from 'mongoose';
import PDFDocument from 'pdfkit';
import { protectAdmin } from '../middleware/authMiddleware';
import { BillingClient, ClientBill } from '../models/ClientBilling';

const router = Router();
router.use(protectAdmin);

router.get('/', async (_req, res, next) => {
  try {
    const [clients, bills] = await Promise.all([
      BillingClient.find().sort({ name: 1 }).lean(),
      ClientBill.find().sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ success: true, data: { clients, bills } });
  } catch (error) {
    next(error);
  }
});

router.post('/clients', async (req, res, next) => {
  try {
    const { name, email } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        (email !== undefined && (typeof email !== 'string' || email.length > 254 ||
          (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))))) {
      res.status(400).json({ success: false, message: 'Enter a client name and a valid optional email.' });
      return;
    }

    const client = await BillingClient.create({ name, email });
    res.status(201).json({ success: true, data: client });
  } catch (error) {
    next(error);
  }
});

router.post('/bills', async (req, res, next) => {
  try {
    const { clientId, description, amountInPaise } = req.body ?? {};
    if (typeof clientId !== 'string' || !Types.ObjectId.isValid(clientId) ||
        typeof description !== 'string' || !description.trim() || description.trim().length > 1000 ||
        !Number.isSafeInteger(amountInPaise) || amountInPaise < 1 || amountInPaise > 99999999999) {
      res.status(400).json({ success: false, message: 'Choose a client and enter a description and a valid amount.' });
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
      description,
      amountInPaise,
    });
    res.status(201).json({ success: true, data: bill });
  } catch (error) {
    next(error);
  }
});

router.get('/bills/:id/pdf', async (req, res, next) => {
  try {
    const bill = Types.ObjectId.isValid(req.params.id)
      ? await ClientBill.findById(req.params.id)
      : null;
    if (!bill) {
      res.status(404).json({ success: false, message: 'Bill not found.' });
      return;
    }

    const billNumber = bill.id.toUpperCase();
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    res.attachment(`bill-${billNumber}.pdf`);
    doc.on('error', (error) => res.destroy(error));
    doc.pipe(res);
    doc.font('Helvetica-Bold').fontSize(23).text('ASH BILLING');
    doc.fontSize(15).text('Client Bill').moveDown();
    doc.font('Helvetica').fontSize(11)
      .text(`Bill number: ${billNumber}`)
      .text(`Issued: ${bill.createdAt.toISOString().slice(0, 10)}`).moveDown()
      .text(`Bill to: ${bill.clientName}`);
    if (bill.clientEmail) doc.text(bill.clientEmail);
    doc.moveDown().text(bill.description).moveDown();
    doc.font('Helvetica-Bold').text(`Total: INR ${(bill.amountInPaise / 100).toFixed(2)}`);
    doc.end();
  } catch (error) {
    next(error);
  }
});

export default router;
