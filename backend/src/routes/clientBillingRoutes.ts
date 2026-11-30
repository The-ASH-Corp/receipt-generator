import { Router } from 'express';
import {
  createBillingClient,
  createClientInvoice,
  downloadClientInvoice,
  downloadClientReceipt,
  getBillingOverview,
  listBillingClients,
  listClientInvoices,
  recordClientPayment,
} from '../controllers/clientBillingController';
import { protectAdmin } from '../middleware/authMiddleware';

const router = Router();

router.use(protectAdmin);
router.get('/', getBillingOverview);
router.get('/clients', listBillingClients);
router.post('/clients', createBillingClient);
router.get('/bills', listClientInvoices);
router.post('/bills', createClientInvoice);
router.post('/bills/:id/payments', recordClientPayment);
router.get('/bills/:id/receipts/:paymentId/pdf', downloadClientReceipt);
router.get('/bills/:id/pdf', downloadClientInvoice);

export default router;
