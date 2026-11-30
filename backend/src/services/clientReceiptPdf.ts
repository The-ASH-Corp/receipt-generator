import PDFDocument from 'pdfkit';
import { formatInvoiceAmount } from './clientInvoiceService';
import type { presentClientInvoice, StoredInvoice } from './clientInvoiceService';

type Receipt = ReturnType<typeof presentClientInvoice<StoredInvoice>>['receipts'][number];
type ReceiptInvoice = { invoiceNumber: string; clientName: string; clientEmail?: string | null };

export function createClientReceiptPdf(invoice: ReceiptInvoice, receipt: Receipt) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  doc.font('Helvetica-Bold').fontSize(23).text('ASH BILLING');
  doc.fontSize(15).text('Payment Receipt').moveDown();
  doc.font('Helvetica').fontSize(11)
    .text(`Receipt number: ${receipt.receiptNumber}`)
    .text(`Invoice number: ${invoice.invoiceNumber}`)
    .text(`Payment date: ${receipt.paymentDate}`).moveDown()
    .text(`Received from: ${invoice.clientName}`);
  if (invoice.clientEmail) doc.text(invoice.clientEmail);
  doc.moveDown().font('Helvetica-Bold').text(`Amount received: ${formatInvoiceAmount(receipt.amountInPaise)}`);
  doc.font('Helvetica').text(`Balance after payment: ${formatInvoiceAmount(receipt.balanceAfterInPaise)}`);
  return doc;
}
