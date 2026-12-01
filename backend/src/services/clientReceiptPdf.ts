import {
  billingPdfTheme,
  createClientBillingPdf,
  formatBillingPdfAmount,
  formatBillingPdfDate,
} from './clientBillingPdf';
import type { ClientBillingBranding } from './clientBillingPdf';
import type { presentClientInvoice, StoredInvoice } from './clientInvoiceService';

type Receipt = ReturnType<typeof presentClientInvoice<StoredInvoice>>['receipts'][number];
type ReceiptInvoice = { invoiceNumber: string; clientName: string; clientEmail?: string | null };

export function createClientReceiptPdf(invoice: ReceiptInvoice, receipt: Receipt, branding: ClientBillingBranding) {
  const { ink, muted, margin } = billingPdfTheme;
  const { doc, contentWidth, drawHeader, line, drawTotals, drawFooter } =
    createClientBillingPdf(`Payment Receipt ${receipt.receiptNumber}`, branding);

  const tableTop = drawHeader({
    title: 'RECEIPT',
    fromLabel: 'ISSUED BY',
    toLabel: 'RECEIVED FROM',
    recipient: [invoice.clientName, invoice.clientEmail].filter(Boolean).join('\n'),
    metadata: `Number: ${receipt.receiptNumber}\nInvoice: ${invoice.invoiceNumber}\nPayment date: ${formatBillingPdfDate(receipt.paymentDate)}`,
  });

  const descriptionX = margin + 6;
  const amountWidth = contentWidth - 12;
  line(tableTop, ink, 1.6);
  doc.fillColor(ink).font('Helvetica-Bold').fontSize(9)
    .text('DESCRIPTION', descriptionX, tableTop + 15, { width: 300 })
    .text('AMOUNT', descriptionX, tableTop + 15, { width: amountWidth, align: 'right' });
  line(tableTop + 36);

  doc.font('Helvetica').fontSize(10.5)
    .text(receipt.id === 'advance' ? 'Advance payment' : 'Invoice payment', descriptionX, tableTop + 47, { width: 300 })
    .text(formatBillingPdfAmount(receipt.amountInPaise), descriptionX, tableTop + 47, {
      width: amountWidth, align: 'right',
    });
  let detailsBottom = tableTop + 69;
  if (receipt.transactionId) {
    doc.font('Helvetica').fontSize(10).text(`Transaction ID: ${receipt.transactionId}`, descriptionX, detailsBottom, {
      width: amountWidth,
    });
    detailsBottom = doc.y + 8;
  }
  const tableBottom = Math.max(425, tableTop + 79, detailsBottom + 8);
  for (let y = detailsBottom; y < tableBottom - 8; y += 34) line(y);
  line(tableBottom, ink, 1.6);

  const totalsTop = tableBottom + 24;
  doc.fillColor(ink).font('Helvetica-Bold').fontSize(10).text('PAYMENT STATUS', descriptionX, totalsTop);
  doc.fillColor(muted).font('Helvetica').fontSize(11)
    .text(receipt.balanceAfterInPaise === 0 ? 'Paid in full' : 'Partial payment', descriptionX, totalsTop + 21);
  drawTotals(totalsTop, [
    ['Previous balance', receipt.balanceAfterInPaise + receipt.amountInPaise],
    ['Balance after payment', receipt.balanceAfterInPaise],
  ], 'AMOUNT RECEIVED', receipt.amountInPaise);

  drawFooter(0, 1);
  return doc;
}
