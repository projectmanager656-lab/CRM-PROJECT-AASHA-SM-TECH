import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router } from 'express';
import { FinanceController } from '../controllers/FinanceController.js';
import { authenticateToken, effectiveDepartment, isFinanceDepartment } from '../middleware/auth.middleware.js';
import { createForbiddenError } from '../utils/apiError.js';

const uploadDir = path.resolve('uploads/documents');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `PR-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`;
    cb(null, safeName);
  },
});

const uploadDoc = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
});

const router = Router();

// Middleware 1: ensure user is authenticated and is in Finance or Admin (and not module-restricted)
const requireFinanceOrAdmin = (req, res, next) => {
  const role = String(req.user?.role || '').trim().toLowerCase();
  if (['admin', 'super_admin'].includes(role)) {
    return next();
  }
  if (req.user?.accessStatus === 'Revoked') {
    return next(createForbiddenError('Account access has been revoked'));
  }
  const restricted = new Set((req.user?.restrictedModules || []).map((m) => String(m).trim().toLowerCase()));
  if (restricted.has('finance') || restricted.has('accounting') || restricted.has('payroll')) {
    return next(createForbiddenError('Access denied: Finance module access has been restricted'));
  }
  const dept = effectiveDepartment(req.user);
  const rbacKey = String(req.user?.rbacRoleKey || '').trim().toLowerCase();
  if (isFinanceDepartment(dept) || rbacKey.includes('finance')) {
    return next();
  }
  return next(createForbiddenError('Access denied: Finance department or Admin role required'));
};

// Middleware 2: verify user has Finance Admin / Head authorization (NEVER bypass for arbitrary Finance members)
export const isUserFinanceAdminOrHead = (user) => {
  if (!user) return false;
  const role = String(user.role || '').trim().toLowerCase();
  if (['admin', 'super_admin'].includes(role)) return true;

  const restricted = new Set((user.restrictedModules || []).map((m) => String(m).trim().toLowerCase()));
  if (restricted.has('finance') || restricted.has('finance.admin')) return false;

  const rbacKey = String(user.rbacRoleKey || '').trim().toLowerCase();
  if (['finance_admin', 'finance_head', 'admin', 'super_admin'].includes(rbacKey)) return true;

  const dept = effectiveDepartment(user);
  const designation = String(user.designation || '').trim().toLowerCase();
  if (
    isFinanceDepartment(dept) &&
    /\b(head|lead|manager|director|admin|controller|cfo|vp|chief)\b/i.test(designation)
  ) {
    return true;
  }

  if (user.customPermissions) {
    if (
      user.customPermissions.get?.('finance.admin') ||
      user.customPermissions['finance.admin'] ||
      user.customPermissions['finance.manage']
    ) {
      return true;
    }
  }

  return false;
};

const requireFinanceAdminOrHead = (req, res, next) => {
  if (isUserFinanceAdminOrHead(req.user)) {
    return next();
  }
  return next(createForbiddenError('Access denied: Finance Admin or Finance Head authorization required for this action'));
};

router.use(authenticateToken);
router.use(requireFinanceOrAdmin);

// 1. Dashboard & Analytics
router.get('/dashboard', FinanceController.getDashboardSummary);

// 2. Client Financial Master & Workspace
router.get('/clients', FinanceController.getClientFinancials);
router.post('/clients', FinanceController.createClient);
router.get('/clients/:id', FinanceController.getClientAccountDetails);
router.put('/clients/:id', FinanceController.updateClientFinancialProfile);
router.post('/clients/:id/followup', FinanceController.logClientFollowUp);
router.patch('/clients/:id/status', FinanceController.updateClientStatus);
router.post('/clients/:id/payment', FinanceController.recordClientDirectPayment);
router.post('/clients/:id/advance-adjust', FinanceController.adjustClientAdvance);
router.post('/clients/:id/expenses', FinanceController.createClientExpense);
router.post('/clients/:id/reminder', FinanceController.sendClientReminder);

// 3. Proposals / Quotations
router.get('/projects', FinanceController.listProjects);
router.get('/proposals', FinanceController.listProposals);
router.post('/proposals', FinanceController.createProposal);
router.get('/proposals/:id', FinanceController.getProposalDetails);
router.put('/proposals/:id', FinanceController.updateProposal);
router.post('/proposals/:id/approve', FinanceController.approveProposal);
router.post('/proposals/:id/send', FinanceController.sendProposal);
router.post('/proposals/:id/client-response', FinanceController.recordProposalClientResponse);
router.post('/proposals/:id/duplicate', FinanceController.duplicateProposal);
router.post('/proposals/:id/revise', FinanceController.reviseProposal);
router.post('/proposals/:id/convert-to-invoice', FinanceController.convertToInvoice);
router.post('/proposals/:id/cancel', FinanceController.cancelProposal);

// 4. Invoices & Receivables
router.get('/invoices', FinanceController.listInvoices);
router.get('/invoices/:id', FinanceController.getInvoiceDetails);
router.post('/invoices', FinanceController.createInvoice);
router.put('/invoices/:id', FinanceController.updateInvoice);
router.post('/invoices/:id/approve', requireFinanceAdminOrHead, FinanceController.approveInvoice);
router.post('/invoices/:id/reject', requireFinanceAdminOrHead, FinanceController.rejectInvoice);
router.post('/invoices/:id/issue', requireFinanceAdminOrHead, FinanceController.issueInvoice);
router.post('/invoices/:id/send', FinanceController.sendInvoice);
router.post('/invoices/:id/payment', FinanceController.recordInvoicePayment);
router.post('/invoices/:id/credit-note', requireFinanceAdminOrHead, FinanceController.createCreditNote);
router.post('/invoices/:id/cancel', requireFinanceAdminOrHead, FinanceController.cancelInvoice);
router.post('/invoices/:id/duplicate', FinanceController.duplicateInvoice);

// 5. Payment Recovery
router.get('/recovery', FinanceController.listRecovery);
router.get('/recovery/team', FinanceController.getRecoveryTeamMembers);
router.get('/recovery/:id', FinanceController.getRecoveryDetails);
router.post('/recovery/:id/followup', FinanceController.addRecoveryFollowUp);
router.post('/recovery/:id/schedule', FinanceController.scheduleRecoveryFollowUp);
router.post('/recovery/:id/promise', FinanceController.recordPromiseToPay);
router.post('/recovery/:id/promise/revise', FinanceController.revisePromiseToPay);
router.post('/recovery/:id/assign', FinanceController.assignRecoveryOwner);
router.post('/recovery/:id/dispute', FinanceController.recordDispute);
router.post('/recovery/:id/dispute/resolve', FinanceController.resolveDispute);
router.post('/recovery/:id/reminder', FinanceController.sendRecoveryReminder);
router.post('/recovery/:id/pay', FinanceController.recordRecoveryPayment);
router.post('/recovery/:id/close', FinanceController.closeRecoveryCase);
router.post('/recovery/:id/reopen', FinanceController.reopenRecoveryCase);

// 6. Expenses
router.get('/expenses/overview', FinanceController.getExpenseOverview);
router.get('/expenses/categories', FinanceController.getExpenseCategories);
router.post('/expenses/categories', FinanceController.createExpenseCategory);
router.put('/expenses/categories', FinanceController.updateExpenseCategory);
router.delete('/expenses/categories/:categoryName', requireFinanceAdminOrHead, FinanceController.deleteExpenseCategory);

router.get('/expenses/recurring', FinanceController.listRecurringExpenses);
router.post('/expenses/recurring', FinanceController.createRecurringExpense);
router.put('/expenses/recurring/:id', FinanceController.updateRecurringExpense);
router.patch('/expenses/recurring/:id/status', FinanceController.toggleRecurringExpenseStatus);
router.delete('/expenses/recurring/:id', requireFinanceAdminOrHead, FinanceController.deleteRecurringExpense);

router.get('/expenses/reimbursements', FinanceController.listReimbursements);
router.post('/expenses/reimbursements', FinanceController.createReimbursement);
router.put('/expenses/reimbursements/:id', FinanceController.updateReimbursement);
router.delete('/expenses/reimbursements/:id', requireFinanceAdminOrHead, FinanceController.deleteReimbursement);

router.get('/expenses/reconciliation', FinanceController.listExpenseReconciliations);
router.post('/expenses/payments/:id/reconcile', FinanceController.reconcileExpensePayment);
router.put('/expenses/payments/:id', FinanceController.updateDebitPayment);
router.delete('/expenses/payments/:id', requireFinanceAdminOrHead, FinanceController.deleteDebitPayment);

router.get('/expenses', FinanceController.listExpenses);
router.post('/expenses', FinanceController.createExpense);
router.put('/expenses/:id', FinanceController.updateExpense);
router.delete('/expenses/:id', requireFinanceAdminOrHead, FinanceController.deleteExpense);
router.post('/expenses/:id/approve', requireFinanceAdminOrHead, FinanceController.approveExpense);
router.post('/expenses/:id/reject', requireFinanceAdminOrHead, FinanceController.rejectExpense);
router.post('/expenses/:id/pay', requireFinanceAdminOrHead, FinanceController.payExpense);

// 7. Bank Accounts
router.get('/bank-accounts', FinanceController.listBankAccounts);
router.post('/bank-accounts', requireFinanceAdminOrHead, FinanceController.createBankAccount);
router.get('/bank-accounts/:id/transactions', FinanceController.getAccountTransactions);

// 8. Vendors & Vendor Bills
router.get('/vendors', FinanceController.listVendors);
router.post('/vendors', FinanceController.createVendor);
router.get('/vendor-bills', FinanceController.listVendorBills);
router.post('/vendor-bills', FinanceController.createVendorBill);
router.put('/vendor-bills/:id', FinanceController.updateVendorBill);
router.delete('/vendor-bills/:id', requireFinanceAdminOrHead, FinanceController.deleteVendorBill);
router.post('/vendor-bills/:id/approve', requireFinanceAdminOrHead, FinanceController.approveVendorBill);
router.post('/vendor-bills/:id/pay', requireFinanceAdminOrHead, FinanceController.payVendorBill);
router.get('/vendor-payments', FinanceController.listVendorPayments);

// 9. Payment Requests
router.get('/payment-requests', FinanceController.listPaymentRequests);
router.post('/payment-requests', FinanceController.createPaymentRequest);
router.post('/payment-requests/upload', uploadDoc.single('file'), FinanceController.uploadPaymentRequestAttachment);
router.post('/payment-requests/:id/approve', requireFinanceAdminOrHead, FinanceController.approvePaymentRequest);
router.post('/payment-requests/:id/reject', requireFinanceAdminOrHead, FinanceController.rejectPaymentRequest);
router.post('/payment-requests/:id/pay', requireFinanceAdminOrHead, FinanceController.payPaymentRequest);
router.delete('/payment-requests/:id', requireFinanceAdminOrHead, FinanceController.deletePaymentRequest);

// 9b. Payments (Financial Transactions)
router.get('/payments', FinanceController.listPayments);
router.post('/payments', requireFinanceAdminOrHead, FinanceController.recordGeneralPayment);

// 10. Payroll & F&F Integration
router.get('/payroll', FinanceController.listPayroll);
router.get('/payroll/summary', FinanceController.getPayrollSummary);
router.post('/payroll/generate', requireFinanceAdminOrHead, FinanceController.generatePayroll);
router.post('/payroll/recalculate/:id', requireFinanceAdminOrHead, FinanceController.recalculatePayroll);
router.post('/payroll/:id/approve', requireFinanceAdminOrHead, FinanceController.approvePayroll);
router.post('/payroll/bulk-approve', requireFinanceAdminOrHead, FinanceController.bulkApprovePayroll);
router.post('/payroll/:id/pay', requireFinanceAdminOrHead, FinanceController.disburseSalary);
router.post('/payroll/bulk-pay', requireFinanceAdminOrHead, FinanceController.bulkDisburseSalary);
router.delete('/payroll/:id', requireFinanceAdminOrHead, FinanceController.deletePayroll);
router.get('/payroll/history', FinanceController.getPayrollHistorySummary);
router.get('/payroll/employee/:id/profile', FinanceController.getPayrollEmployeeProfile);
router.get('/payroll/:id/payslip', FinanceController.getPayslip);

router.get('/fnf', FinanceController.listFnfSettlements);
router.post('/fnf/:id/pay', requireFinanceAdminOrHead, FinanceController.disburseFnfSettlement);

// 11. Salary Module: Structure, Advance, Extra Salary, History
router.get('/salary/employees', FinanceController.listSalaryEmployees);
router.put('/salary/employees/:id', requireFinanceAdminOrHead, FinanceController.updateSalaryStructure);
router.get('/salary/advances', FinanceController.listSalaryAdvances);
router.post('/salary/advances', FinanceController.createSalaryAdvance);
router.put('/salary/advances/:id', requireFinanceAdminOrHead, FinanceController.updateSalaryAdvance);
router.delete('/salary/advances/:id', requireFinanceAdminOrHead, FinanceController.deleteSalaryAdvance);
router.post('/salary/advances/:id/approve', requireFinanceAdminOrHead, FinanceController.approveSalaryAdvance);
router.post('/salary/advances/:id/disburse', requireFinanceAdminOrHead, FinanceController.disburseSalaryAdvance);
router.post('/salary/advances/:id/pause', requireFinanceAdminOrHead, FinanceController.pauseSalaryAdvance);
router.post('/salary/advances/:id/resume', requireFinanceAdminOrHead, FinanceController.resumeSalaryAdvance);
router.post('/salary/advances/:id/complete', requireFinanceAdminOrHead, FinanceController.completeSalaryAdvance);
router.get('/salary/extra', FinanceController.listExtraSalaries);
router.post('/salary/extra', FinanceController.createExtraSalary);
router.put('/salary/extra/:id', requireFinanceAdminOrHead, FinanceController.updateExtraSalary);
router.delete('/salary/extra/:id', requireFinanceAdminOrHead, FinanceController.deleteExtraSalary);
router.post('/salary/extra/:id/approve', requireFinanceAdminOrHead, FinanceController.approveExtraSalary);
router.post('/salary/extra/:id/disburse', requireFinanceAdminOrHead, FinanceController.disburseExtraSalary);
router.get('/salary/history', FinanceController.getSalaryHistory);

// 12. General Ledger
router.get('/ledger', FinanceController.getLedger);

// 13. Bank Reconciliation
router.get('/reconciliation', FinanceController.listReconciliations);
router.post('/reconciliation', FinanceController.createReconciliation);

// 14. Audit History
router.get('/audit', FinanceController.listAuditHistory);

// 15. Finance Settings
router.get('/settings', FinanceController.getSettings);
router.put('/settings', requireFinanceAdminOrHead, FinanceController.updateSettings);

// 16. Income Management
router.get('/income/summary', FinanceController.getIncomeSummary);
router.get('/income/register', FinanceController.listIncomeTransactions);
router.post('/income/payments', FinanceController.recordIncomePayment);
router.put('/income/payments/:id', FinanceController.updateIncomePayment);
router.post('/income/payments/:id/allocate', FinanceController.allocateIncomePayment);
router.post('/income/payments/:id/refund', requireFinanceAdminOrHead, FinanceController.refundIncomePayment);
router.post('/income/payments/:id/cancel', requireFinanceAdminOrHead, FinanceController.cancelIncomePayment);
router.get('/income/recurring', FinanceController.listRecurringPlans);
router.post('/income/recurring', FinanceController.createRecurringPlan);
router.put('/income/recurring/:id', FinanceController.updateRecurringPlan);
router.patch('/income/recurring/:id/status', FinanceController.toggleRecurringPlanStatus);
router.post('/income/recurring/:id/generate-invoice', FinanceController.generateRecurringInvoice);
router.get('/income/receipts/:id', FinanceController.getIncomeReceiptDetails);
router.get('/income/reports', FinanceController.getIncomeReports);
router.get('/income/settings', FinanceController.getIncomeSettings);
router.put('/income/settings', requireFinanceAdminOrHead, FinanceController.updateIncomeSettings);
router.post('/income/payments/:id/reconcile', FinanceController.reconcileIncomePayment);

// 17. Comprehensive Financial Reports
router.get('/reports', FinanceController.getFinancialReports);

export default router;
