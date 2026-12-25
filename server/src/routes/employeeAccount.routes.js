import { Router } from 'express';
import PayrollController from '../controllers/PayrollController.js';
import { InvoiceController, ProfileController, SettingsController } from '../controllers/EmployeeAccountController.js';
import { authenticateToken, effectiveDepartment, isHrDepartment, requirePermission } from '../middleware/auth.middleware.js';
import { isUserFinanceAdminOrHead } from './finance.routes.js';
import { createForbiddenError } from '../utils/apiError.js';

const requirePayrollOrInvoiceAdmin = (req, _res, next) => {
  const role = String(req.user?.role || '').trim().toLowerCase();
  const rbacKey = String(req.user?.rbacRoleKey || '').trim().toLowerCase();
  if (
    ['admin', 'super_admin'].includes(role) ||
    isHrDepartment(effectiveDepartment(req.user)) ||
    rbacKey.includes('hr') ||
    isUserFinanceAdminOrHead(req.user)
  ) {
    return next();
  }
  return next(createForbiddenError('Access denied: Finance Admin/Head, HR, or Administrator privileges required'));
};

export const payrollRouter = Router();
payrollRouter.use(authenticateToken);

// Summary & Aggregates
payrollRouter.get('/summary', requirePermission('finance', 'payroll', 'view'), PayrollController.summary);
payrollRouter.get('/attendance-summary', requirePermission('finance', 'payroll', 'view'), PayrollController.attendanceSummary);

// Batch Generation
payrollRouter.post('/generate', requirePermission('finance', 'payroll', 'create'), requirePayrollOrInvoiceAdmin, PayrollController.generate);

// Employee Salary Structure Config
payrollRouter.put('/employee-salary/:userId', requirePermission('finance', 'payroll', 'edit'), requirePayrollOrInvoiceAdmin, PayrollController.updateEmployeeSalary);

// Status Actions
payrollRouter.patch('/:id/process', requirePermission('finance', 'payroll', 'edit'), requirePayrollOrInvoiceAdmin, PayrollController.process);
payrollRouter.patch('/:id/pay', requirePermission('finance', 'payroll', 'edit'), requirePayrollOrInvoiceAdmin, PayrollController.pay);

// Payslip
payrollRouter.get('/:id/payslip', requirePermission('finance', 'payroll', 'view'), PayrollController.payslip);

// Standard Collection Routes
payrollRouter
  .route('/')
  .get(requirePermission('finance', 'payroll', 'view'), PayrollController.list)
  .post(requirePermission('finance', 'payroll', 'create'), requirePayrollOrInvoiceAdmin, PayrollController.create);

payrollRouter
  .route('/:id')
  .get(requirePermission('finance', 'payroll', 'view'), PayrollController.get)
  .put(requirePermission('finance', 'payroll', 'edit'), requirePayrollOrInvoiceAdmin, PayrollController.update)
  .patch(requirePermission('finance', 'payroll', 'edit'), requirePayrollOrInvoiceAdmin, PayrollController.update)
  .delete(requirePermission('finance', 'payroll', 'delete'), requirePayrollOrInvoiceAdmin, PayrollController.remove);

// Invoices
export const invoiceRouter = Router();
invoiceRouter.use(authenticateToken);
invoiceRouter
  .route('/')
  .get(requirePermission('finance', 'invoices', 'view'), InvoiceController.list)
  .post(requirePermission('finance', 'invoices', 'create'), requirePayrollOrInvoiceAdmin, InvoiceController.create);
invoiceRouter
  .route('/:id')
  .get(requirePermission('finance', 'invoices', 'view'), InvoiceController.get)
  .put(requirePermission('finance', 'invoices', 'edit'), requirePayrollOrInvoiceAdmin, InvoiceController.update)
  .patch(requirePermission('finance', 'invoices', 'edit'), requirePayrollOrInvoiceAdmin, InvoiceController.update)
  .delete(requirePermission('finance', 'invoices', 'delete'), requirePayrollOrInvoiceAdmin, InvoiceController.remove);

// Settings
export const settingsRouter = Router();
settingsRouter.use(authenticateToken);
settingsRouter.route('/').get(SettingsController.get).put(SettingsController.update).patch(SettingsController.update);

// Profile
export const profileRouter = Router();
profileRouter.use(authenticateToken);
profileRouter.patch('/', ProfileController.update);
