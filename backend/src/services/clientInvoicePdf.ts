import { existsSync } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { ISettings } from '../models/Settings';
import type { presentClientInvoice, StoredInvoice } from './clientInvoiceService';

type Invoice = ReturnType<typeof presentClientInvoice<StoredInvoice>> & {
  clientName: string;
  clientEmail?: string | null;
};

const ink = '#1b2e30';
const muted = '#506064';
const rule = '#e2ebeb';
const accent = '#36747a';
const margin = 34;
const logoPath = path.resolve(__dirname, '../../assets/ash-academy-logo.png');
const money = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

const amount = (paise: number) => `INR ${money.format(paise / 100)}`;

export function createClientInvoicePdf(invoice: Invoice, settings: ISettings | null) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 134, bottom: 68, left: margin, right: margin },
    bufferPages: true,
    info: { Title: `Invoice ${invoice.invoiceNumber}`, Author: settings?.academyName || 'Ash Academy' },
  });
  const { width, height } = doc.page;
  const right = width - margin;
  const contentWidth = right - margin;
  const businessName = settings?.academyName || 'Ash Academy';
  const branch = settings?.selectedBranch ? settings.branches?.[settings.selectedBranch] : undefined;
  const address = branch?.address || settings?.address;
  const phone = branch?.phone || settings?.phone;
  const email = branch?.email || settings?.email;
  const website = branch?.website || settings?.website;

  const line = (y: number, colour = rule, weight = 0.7) => {
    doc.lineWidth(weight).strokeColor(colour).moveTo(margin, y).lineTo(right, y).stroke();
  };

  const band = (depth: number) => {
    doc.polygon([width * 0.34, 0], [width, 0], [width, depth], [width * 0.43, depth]).fill(ink);
  };

  const party = (label: string, details: string, x: number, columnWidth: number) => {
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(10).text(label, x, 145, { width: columnWidth });
    doc.font('Helvetica').fontSize(10).text(details, x, 166, {
      width: columnWidth, height: 83, lineGap: 2, ellipsis: true,
    });
  };

  band(70);
  if (existsSync(logoPath)) {
    doc.image(logoPath, margin, 31, { fit: [115, 62] });
  } else {
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(14).text(businessName, margin, 45, {
      width: 150, height: 38, ellipsis: true,
    });
  }

  party('BILL FROM', [businessName, address, phone, email].filter(Boolean).join('\n'), margin + 6, 168);
  party('BILL TO', [invoice.clientName, invoice.clientEmail].filter(Boolean).join('\n'), margin + 195, 151);

  const detailsX = margin + 375;
  const detailsWidth = right - detailsX - 5;
  doc.fillColor(ink).font('Helvetica-Bold').fontSize(31).text('INVOICE', detailsX, 124, { width: detailsWidth });
  doc.font('Helvetica').fontSize(10).text(
    `Number: ${invoice.invoiceNumber}\nIssue date: ${date.format(new Date(invoice.invoiceDate))}\nAmount due: ${amount(invoice.balanceInPaise)}`,
    detailsX, 168, { width: detailsWidth, lineGap: 2 },
  );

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

  const tableTop = 263;
  const pageLimit = height - 68;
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
  if (totalsTop + totals.length * 22 + 30 > height - 68) {
    doc.addPage();
    totalsTop = doc.y;
    line(totalsTop);
    totalsTop += 20;
  }

  doc.fillColor(ink).font('Helvetica-Bold').fontSize(10).text('PAYMENT STATUS', margin + 6, totalsTop);
  doc.fillColor(muted).font('Helvetica').fontSize(11).text(invoice.paymentStatus, margin + 6, totalsTop + 21);

  const totalsWidth = 225;
  const totalsX = right - totalsWidth;
  totals.forEach(([label, paise], index) => {
    const y = totalsTop + index * 22;
    const formatted = paise < 0 ? `-${amount(-paise)}` : amount(paise);
    doc.fillColor(ink).font(index === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
    doc.text(label, totalsX + 9, y, { width: 109 });
    doc.text(formatted, totalsX + 118, y, { width: totalsWidth - 127, align: 'right' });
  });

  const dueTop = totalsTop + totals.length * 22;
  doc.rect(totalsX, dueTop, totalsWidth, 29).fill(accent);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10);
  doc.text('AMOUNT DUE', totalsX + 9, dueTop + 9, { width: 104 });
  doc.text(amount(invoice.balanceInPaise), totalsX + 113, dueTop + 9, {
    width: totalsWidth - 122, align: 'right',
  });

  const { count } = doc.bufferedPageRange();
  const contact = [phone, email].filter(Boolean).join('  |  ');
  const footer = [website, contact].filter(Boolean).join('\n');
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    if (page > 0) {
      band(48);
      doc.fillColor(ink).font('Helvetica-Bold').fontSize(10).text(
        `INVOICE ${invoice.invoiceNumber}`, margin, 68, { width: contentWidth },
      );
      if (page <= lastServicePage) tableHeader(92);
    }
    if (footer) {
      doc.fillColor(muted).font('Helvetica').fontSize(8).text(footer, margin, height - 50, {
        width: contentWidth, height: 24, align: 'center',
      });
    }
    if (count > 1) {
      doc.fillColor(muted).font('Helvetica').fontSize(8).text(`${page + 1} / ${count}`, margin, height - 24, {
        width: contentWidth, height: 10, align: 'right',
      });
    }
  }

  return doc;
}
