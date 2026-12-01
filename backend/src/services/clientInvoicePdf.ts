import {
  billingPdfTheme,
  createClientBillingPdf,
  formatBillingPdfAmount as amount,
  formatBillingPdfDate,
} from './clientBillingPdf';
import type { ClientBillingBranding } from './clientBillingPdf';
import type { presentClientInvoice, StoredInvoice } from './clientInvoiceService';

type Invoice = ReturnType<typeof presentClientInvoice<StoredInvoice>> & {
  clientName: string;
  clientEmail?: string | null;
};

export function createClientInvoicePdf(invoice: Invoice, branding: ClientBillingBranding) {
  const { ink, muted, margin } = billingPdfTheme;
  const { doc, contentWidth, pageLimit, line, drawHeader, drawContinuationHeader, drawTotals, drawFooter } =
    createClientBillingPdf(`Invoice ${invoice.invoiceNumber}`, branding);

  const tableTop = drawHeader({
    title: 'INVOICE',
    fromLabel: 'BILL FROM',
    toLabel: 'BILL TO',
    recipient: [invoice.clientName, invoice.clientEmail].filter(Boolean).join('\n'),
    metadata: `Number: ${invoice.invoiceNumber}\nIssue date: ${formatBillingPdfDate(invoice.invoiceDate)}\nAmount due: ${amount(invoice.balanceInPaise)}`,
  });

  const columns = [
    { label: 'DESCRIPTION', x: margin + 6, width: 220, align: 'left' },
    { label: 'QTY', x: margin + 231, width: 46, align: 'center' },
    { label: 'PRICE', x: margin + 282, width: 107, align: 'right' },
    { label: 'TOTAL', x: margin + 397, width: contentWidth - 403, align: 'right' },
  ] as const;

  const tableHeader = (top: number) => {
    line(top, ink, 1.6);
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(9);
    columns.forEach(({ label, x, width, align }) => {
      doc.text(label, x, top + 15, { width, align });
    });
    line(top + 36);
  };

  const descriptionOptions = { width: columns[0].width, lineGap: 3 };
  tableHeader(tableTop);
  let rowTop = tableTop + 47;
  let rowBottom = rowTop;
  invoice.items.forEach((item, index) => {
    doc.fillColor(ink).font('Helvetica').fontSize(10.5);
    const rowHeight = doc.heightOfString(item.description, descriptionOptions);
    if (index > 0 && rowTop + rowHeight + 9 > pageLimit) {
      doc.addPage();
      rowTop = doc.y;
    }
    const values = [String(item.quantity), amount(item.unitPriceInPaise), amount(item.lineTotalInPaise)];
    values.forEach((value, column) => {
      const { x, width, align } = columns[column + 1];
      doc.text(value, x, rowTop, { width, align });
    });
    doc.text(item.description, columns[0].x, rowTop, descriptionOptions);
    rowBottom = Math.min(doc.y + 9, pageLimit);
    rowTop = rowBottom + 11;
    if (index < invoice.items.length - 1) line(rowBottom);
  });

  const lastServicePage = doc.bufferedPageRange().count - 1;
  const tableBottom = Math.max(rowBottom, lastServicePage === 0 ? 523 : 0);
  for (let y = rowBottom; y < tableBottom - 8; y += 34) line(y);
  line(tableBottom, ink, 1.6);

  const totals = [
    ['Subtotal', invoice.amountInPaise],
    ...(invoice.discountInPaise > 0
      ? [['Discount', -invoice.discountInPaise], ['Taxable amount', invoice.taxableInPaise]] as const
      : []),
    [`GST (${invoice.gstRateBasisPoints / 100}%)`, invoice.gstInPaise],
    ['Invoice total', invoice.totalInPaise],
    ...(invoice.advanceInPaise > 0 ? [['Advance payment', -invoice.advanceInPaise] as const] : []),
    ...(invoice.paidInPaise > invoice.advanceInPaise
      ? [['Payments received', invoice.advanceInPaise - invoice.paidInPaise] as const] : []),
  ] as const;

  let totalsTop = tableBottom + 24;
  if (totalsTop + totals.length * 22 + 30 > pageLimit) {
    doc.addPage();
    totalsTop = doc.y;
    line(totalsTop);
    totalsTop += 20;
  }

  doc.fillColor(ink).font('Helvetica-Bold').fontSize(10).text('PAYMENT STATUS', margin + 6, totalsTop);
  doc.fillColor(muted).font('Helvetica').fontSize(11).text(invoice.paymentStatus, margin + 6, totalsTop + 21);

  drawTotals(totalsTop, totals, 'AMOUNT DUE', invoice.balanceInPaise);

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    if (page > 0) {
      drawContinuationHeader(`INVOICE ${invoice.invoiceNumber}`);
      if (page <= lastServicePage) tableHeader(92);
    }
    drawFooter(page, count);
  }

  return doc;
}
