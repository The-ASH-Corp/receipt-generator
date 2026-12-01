import type { Request, RequestHandler, Response } from 'express';
import { ClientBillingError, clientBillingService } from '../services/clientBillingService';

const errorStatuses = { validation: 400, not_found: 404, conflict: 409 };

function handle(action: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return async (req, res, next) => {
    try {
      await action(req, res);
    } catch (error) {
      if (!(error instanceof ClientBillingError)) {
        next(error);
        return;
      }
      res.status(errorStatuses[error.kind]).json({
        success: false,
        message: error.message,
        data: error.data,
      });
    }
  };
}

function sendPdf(
  res: Response,
  { filename, document }: Awaited<ReturnType<typeof clientBillingService.getInvoicePdf>>,
): void {
  res.attachment(filename);
  document.on('error', (error) => res.destroy(error));
  document.pipe(res);
  document.end();
}

export const getBillingOverview = handle(async (_req, res) => {
  const data = await clientBillingService.getOverview();
  res.json({ success: true, data });
});

export const getClientBillingSettings = handle(async (_req, res) => {
  const data = await clientBillingService.getSettings();
  res.json({ success: true, data });
});

export const updateClientBillingSettings = handle(async (req, res) => {
  const data = await clientBillingService.updateSettings(req.body ?? {});
  res.json({ success: true, data });
});

export const listBillingClients = handle(async (req, res) => {
  const data = await clientBillingService.listClients(req.query);
  res.json({ success: true, data });
});

export const createBillingClient = handle(async (req, res) => {
  const data = await clientBillingService.createClient(req.body ?? {});
  res.status(201).json({ success: true, data });
});

export const listClientInvoices = handle(async (req, res) => {
  const data = await clientBillingService.listInvoices(req.query);
  res.json({ success: true, data });
});

export const createClientInvoice = handle(async (req, res) => {
  const data = await clientBillingService.createInvoice(req.body ?? {});
  res.status(201).json({ success: true, data });
});

export const recordClientPayment = handle(async (req, res) => {
  const { created, invoice } = await clientBillingService.recordPayment(req.params.id, req.body ?? {});
  res.status(created ? 201 : 200).json({ success: true, data: invoice });
});

export const downloadClientInvoice = handle(async (req, res) => {
  sendPdf(res, await clientBillingService.getInvoicePdf(req.params.id));
});

export const downloadClientReceipt = handle(async (req, res) => {
  sendPdf(res, await clientBillingService.getReceiptPdf(req.params.id, req.params.paymentId));
});
