# Student Fee Manager & Client Billing

Manage student fees, issue client invoices, and record payments with downloadable PDF receipts. The application uses React, TypeScript, and Tailwind CSS on the frontend and Node.js, Express, MongoDB (Mongoose), and PDFKit on the backend.

---

## Project Architecture

```text
receipt-generator/
│
├── frontend/
│   ├── src/
│   │   ├── components/       # Payment forms, receipt previews, and shared controls
│   │   ├── pages/            # Student Billing and Client Billing pages
│   │   ├── layouts/          # AdminLayout (Responsive sidebar & top header)
│   │   ├── hooks/            # useAuth, useToast
│   │   ├── services/         # Axios API client & typed service endpoints
│   │   ├── types/            # Shared TypeScript interfaces
│   │   └── utils/            # Currency and date formatters
│   ├── public/
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/           # MongoDB (Mongoose) connection
│   │   ├── controllers/      # Request handlers
│   │   ├── models/           # Mongoose schemas for students, client invoices, payments, and settings
│   │   ├── repositories/     # Client Billing queries and payment writes
│   │   ├── routes/           # REST API routes
│   │   ├── middleware/       # JWT Admin authentication & centralized error handling
│   │   ├── services/         # Billing logic and PDF generation
│   │   ├── utils/            # Sequential Student ID / Receipt ID generator & fee breakdown calculator
│   │   └── server.ts         # Express server entry point
│   └── package.json
│
├── .gitignore
└── README.md
```

---

## Student Billing

1. **Admin Dashboard**:
   - Summary cards for **Total Students**, **Total Fees Collected**, **Pending Fees**, and **Total Transactions**.
   - **Recent Fee Payments** with instant receipt preview & PDF download.
   - **Recently Registered Students** with fee progress tracking.
   - Quick actions to **Add Student** and **Record Payment**.
2. **Student Management**:
   - Auto-generated unique Student IDs (e.g., `STU-2026-0001`).
   - Full CRUD (Add, Edit, View Profile) with country-code phone validation, course duration, start date, total course fee, registration date, and `Active` / `Inactive` status.
   - Search by name, email, or student ID; filter by course, student status, and fee payment status.
3. **Fee Payment Management & Data Integrity**:
   - Server-side fee calculation from immutable payment records (`Total Course Fee`, `Total Amount Paid`, `Remaining Balance`, and `Paid` / `Partially Paid` / `Pending` status).
   - Prevents overpayments exceeding the remaining balance unless explicitly authorized as an advance payment.
   - Atomic sequence generation for unique receipt numbers (`e51000`).
4. **Professional PDF Fee Receipt Generation**:
   - Powered by **PDFKit** on the backend (`GET /api/payments/:id/receipt`).
   - Includes Institution Header, Logo/Crest, Contact Info, Unique Receipt Number, Student & Course Info, Fee Summary Table (`Total Course Fee`, `Previous Amount Paid`, `Current Payment`, `Total Amount Paid`, `Remaining Balance`), Payment Acknowledgement, Institution Stamp Seal, Authorized Signature, and customizable Footer Message.
5. **Institution & Receipt Settings**
   - Configure Academy Name, Logo (PNG/JPEG upload), Address, Phone, Email, Receipt Prefix, Currency Symbol, and Receipt Footer Message.

## Client Billing

After signing in, use **Switch to Client Bill Generator** to open Client Billing. Use **Switch to Student Billing** to return.

1. Open **Clients** to add or find a client.
2. Use **Generate Invoice** to add service line items, set GST, apply a discount, or record an advance payment. You can download the invoice as a PDF.
3. In **Invoice History**, select **Record Payment** on an invoice with an outstanding balance. Enter the amount and payment date, then add an optional **Transaction ID** such as a bank or UPI reference. The ID is saved with the payment and printed on its receipt PDF.
4. Select **View Receipt** in Invoice History or **View** under **Recent Receipts** on the dashboard. The preview shows the client, invoice and receipt numbers, payment date, transaction ID if provided, amount received, payment status, and balances before and after the payment. You can download the PDF from the preview.

### Billing settings

Open **Client Billing → Settings** to edit the company name and upload a PNG or JPEG logo up to 1 MB. Both branches share the name and logo. **Tirur** and **Calicut** each have their own address, email, and phone number. Save with the branch you want to show on client invoices and payment receipts.

Set the optional **Company GSTIN** to show the same GST number in invoice details, receipt previews, and both PDFs for either branch.

Each section uses its own branding and contact settings. **Student Billing → Settings** applies to student fee receipts. **Client Billing → Settings** applies to client invoices and payment receipts. Clearing a client field restores its Client Billing default, and **Use default logo** restores the built-in logo.

---

## Prerequisites & Database Configuration

- **Node.js** v18.17+, v20.3+, or v22+.
- **MongoDB** must be reachable before the backend starts. The default URI is `mongodb://127.0.0.1:27017/student-fee-manager`.

---

## Installation & Execution Instructions

### 1. Install Backend Dependencies & Start Backend Server

Create `backend/.env` with your settings. The values below show the local database and port defaults. Set `JWT_SECRET` to a secret of your own.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/student-fee-manager
PORT=5000
JWT_SECRET=replace-with-your-own-secret
```

```bash
cd backend
npm install
npm run create-admin
npm run dev
```

The admin command prompts for the name, email, and password. Once the server starts, check it at `http://localhost:5000/api/health`.

### 2. Install Frontend Dependencies & Start Frontend Server

Open a new terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and uses `http://localhost:5000/api` by default. If your API runs elsewhere, set `VITE_API_URL` in `frontend/.env`.

### 3. Sign In

Open `http://localhost:5173/login` and sign in with the credentials you created in step 1.
