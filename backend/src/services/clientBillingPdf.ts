import { existsSync } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

export const billingPdfTheme = {
  ink: '#1b2e30',
  muted: '#506064',
  rule: '#e2ebeb',
  accent: '#36747a',
  margin: 34,
  bottomMargin: 68,
} as const;

const logoPath = path.resolve(__dirname, '../../assets/ash-academy-logo.png');
const money = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export const formatBillingPdfAmount = (paise: number) => `INR ${money.format(paise / 100)}`;
export const formatBillingPdfDate = (value: string) => date.format(new Date(value));

interface HeaderDetails {
  title: string;
  fromLabel: string;
  toLabel: string;
  recipient: string;
  metadata: string;
}

export interface ClientBillingBranding {
  name: string;
  gstin?: string;
  logo: string;
  branch: string;
  address: string;
  phone?: string;
  email?: string;
  website?: string;
}

export function createClientBillingPdf(documentTitle: string, branding: ClientBillingBranding) {
  const { ink, muted, rule, accent, margin, bottomMargin } = billingPdfTheme;
  const { name: businessName, gstin, logo, branch, address, phone, email, website } = branding;
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 134, bottom: bottomMargin, left: margin, right: margin },
    bufferPages: true,
    info: { Title: documentTitle, Author: businessName },
  });
  const { width, height } = doc.page;
  const right = width - margin;
  const contentWidth = right - margin;

  const line = (y: number, colour: string = rule, weight = 0.7) => {
    doc.lineWidth(weight).strokeColor(colour).moveTo(margin, y).lineTo(right, y).stroke();
  };

  const band = (depth: number) => {
    doc.polygon([width * 0.34, 0], [width, 0], [width, depth], [width * 0.43, depth]).fill(ink);
  };

  const party = (label: string, details: string, x: number, columnWidth: number, height = 83) => {
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(10).text(label, x, 145, { width: columnWidth });
    doc.font('Helvetica').fontSize(10).text(details, x, 166, {
      width: columnWidth, height, lineGap: 2, ellipsis: true,
    });
  };

  const drawHeader = ({ title, fromLabel, toLabel, recipient, metadata }: HeaderDetails) => {
    band(70);
    if (logo || existsSync(logoPath)) {
      doc.image(logo || logoPath, margin, 31, { fit: [115, 62] });
    } else {
      doc.fillColor(ink).font('Helvetica-Bold').fontSize(14).text(businessName, margin, 45, {
        width: 150, height: 38, ellipsis: true,
      });
    }
    const sender = [businessName, `${branch} Branch`, gstin && `GSTIN: ${gstin}`, address, phone, email]
      .filter(Boolean).join('\n');
    const senderWidth = 168;
    const senderHeight = Math.min(290, Math.max(83, doc.font('Helvetica').fontSize(10)
      .heightOfString(sender, { width: senderWidth, lineGap: 2 }) + 1));
    party(fromLabel, sender, margin + 6, senderWidth, senderHeight);
    party(toLabel, recipient, margin + 195, 151);

    const detailsX = margin + 375;
    const detailsWidth = right - detailsX - 5;
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(31).text(title, detailsX, 124, { width: detailsWidth });
    doc.font('Helvetica').fontSize(10).text(metadata, detailsX, 168, { width: detailsWidth, lineGap: 2 });
    return Math.max(263, 166 + senderHeight + 14);
  };

  const drawContinuationHeader = (title: string) => {
    band(48);
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(10).text(title, margin, 68, { width: contentWidth });
  };

  const drawTotals = (top: number, rows: readonly (readonly [string, number])[], label: string, total: number) => {
    const totalsWidth = 225;
    const totalsX = right - totalsWidth;
    rows.forEach(([rowLabel, paise], index) => {
      const y = top + index * 22;
      const formatted = paise < 0 ? `-${formatBillingPdfAmount(-paise)}` : formatBillingPdfAmount(paise);
      doc.fillColor(ink).font(index === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
      doc.text(rowLabel, totalsX + 9, y, { width: 109 });
      doc.text(formatted, totalsX + 118, y, { width: totalsWidth - 127, align: 'right' });
    });

    const barTop = top + rows.length * 22;
    doc.rect(totalsX, barTop, totalsWidth, 29).fill(accent);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10);
    doc.text(label, totalsX + 9, barTop + 9, { width: 104 });
    doc.text(formatBillingPdfAmount(total), totalsX + 113, barTop + 9, {
      width: totalsWidth - 122, align: 'right',
    });
  };

  const contact = [phone, email].filter(Boolean).join('  |  ');
  const footer = [website, contact].filter(Boolean).join('\n');
  const drawFooter = (page: number, count: number) => {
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
  };

  return { doc, contentWidth, pageLimit: height - bottomMargin, line, drawHeader, drawContinuationHeader, drawTotals, drawFooter };
}
