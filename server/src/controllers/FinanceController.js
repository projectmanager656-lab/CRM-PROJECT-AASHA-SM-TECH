import mongoose from 'mongoose';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Expense from '../models/Expense.js';
import Payroll from '../models/Payroll.js';
import FullAndFinalSettlement from '../models/FullAndFinalSettlement.js';
import Client from '../models/Client.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import BankAccount from '../models/BankAccount.js';
import Vendor from '../models/Vendor.js';
import VendorBill from '../models/VendorBill.js';
import PaymentRequest from '../models/PaymentRequest.js';
import Proposal from '../models/Proposal.js';
import BankReconciliation from '../models/BankReconciliation.js';
import FinanceAudit from '../models/FinanceAudit.js';
import FinanceSetting from '../models/FinanceSetting.js';
import RecurringIncomePlan from '../models/RecurringIncomePlan.js';
import RecurringExpensePlan from '../models/RecurringExpensePlan.js';
import CompanySetting from '../models/CompanySetting.js';
import SalaryAdvance from '../models/SalaryAdvance.js';
import ExtraSalary from '../models/ExtraSalary.js';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import { createNotFoundError, createValidationError, createForbiddenError } from '../utils/apiError.js';
import { createdResponse, successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendProposalEmail, sendInvoiceEmail } from '../utils/emailService.js';

// Helper: audit logger
const logAudit = async ({ action, entityType, entityId, reference, performedBy, performedByName, previousValue, newValue, amount, reason }) => {
  try {
    await FinanceAudit.create({
      action,
      entityType,
      entityId,
      reference,
      performedBy,
      performedByName,
      previousValue,
      newValue,
      amount,
      reason,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error('Failed to write finance audit:', err.message);
  }
};

// Helper: resolve user display name
const getUserName = (user) => {
  if (!user) return 'System';
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email || 'User';
};

// Helper: get or create default finance settings
const getOrCreateFinanceSettings = async () => {
  let settings = await FinanceSetting.findOne({ key: 'finance_config' });
  if (!settings) {
    settings = await FinanceSetting.create({
      key: 'finance_config',
      approvalThreshold: 50000,
      fiscalYearStartMonth: 4,
      defaultPaymentTerms: 30,
      defaultTaxRate: 18,
      currency: 'INR',
      autoRecoveryReminders: true,
      overdueGraceDays: 3,
    });
  }
  return settings;
};

// Helper: recalculate bank account current balance accurately
const recalculateBankBalance = async (accountId) => {
  if (!accountId || !mongoose.Types.ObjectId.isValid(accountId)) return 0;
  const account = await BankAccount.findById(accountId);
  if (!account) return 0;

  const payments = await Payment.find({
    bankAccount: accountId,
    status: 'Completed',
  });

  let credits = 0;
  let debits = 0;
  payments.forEach((p) => {
    let amt = Number(p.amount) || 0;
    if (p.refund?.isRefunded && Number(p.refund?.refundAmount) > 0) {
      amt = Math.max(0, amt - Number(p.refund.refundAmount));
    }
    if (p.reversal?.isReversed) {
      amt = 0;
    }
    if (p.entryType === 'Credit' || p.transactionType === 'Income') {
      credits += amt;
    } else if (p.entryType === 'Debit' || p.transactionType === 'Expense') {
      debits += amt;
    }
  });

  account.currentBalance = Math.round((account.openingBalance + credits - debits) * 100) / 100;
  await account.save();
  return account.currentBalance;
};

// Helper: get next sequential receipt number (e.g. RCP-2026-1001) concurrency-safe
const getNextReceiptNumber = async () => {
  const currentYear = new Date().getFullYear();
  const settings = await FinanceSetting.findOneAndUpdate(
    { key: 'finance_config' },
    { $inc: { nextReceiptSequence: 1 } },
    { new: true, upsert: true }
  );
  const prefix = settings?.receiptPrefix || 'RCP';
  const seq = (settings?.nextReceiptSequence || 1001) - 1;
  return `${prefix}-${currentYear}-${String(seq).padStart(4, '0')}`;
};

// Helper: get next sequential recurring plan number (e.g. REC-2026-1001)
const getNextPlanNumber = async () => {
  const currentYear = new Date().getFullYear();
  const count = await RecurringIncomePlan.countDocuments();
  return `REC-${currentYear}-${String(count + 1).padStart(4, '0')}`;
};

// Helper: ensure at least one primary company bank account exists
const ensureDefaultBankAccount = async () => {
  const count = await BankAccount.countDocuments();
  if (count === 0) {
    await BankAccount.create({
      accountName: 'HDFC Corporate Operating A/C',
      bankName: 'HDFC Bank Ltd',
      accountNumber: '50200084729104',
      ifscCode: 'HDFC0001234',
      branch: 'Main City Corporate Branch',
      accountType: 'Current',
      openingBalance: 1500000,
      currentBalance: 1500000,
      currency: 'INR',
      isActive: true,
      notes: 'Primary Company Operating Current Account for Inflow/Outflow',
    });
  }
};

const round2 = (val) => Math.round((Number(val) || 0) * 100) / 100;

const parsePayrollPeriod = (periodStr) => {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  if (!periodStr || periodStr === 'All') {
    const now = new Date();
    const mIdx = now.getMonth();
    const y = now.getFullYear();
    return {
      monthName: months[mIdx],
      monthIndex: mIdx,
      year: y,
      displayPeriod: `${months[mIdx]} ${y}`,
      isoPrefix: `${y}-${String(mIdx + 1).padStart(2, '0')}`,
    };
  }

  const trimmed = String(periodStr).trim();
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    const [y, m] = trimmed.split('-').map(Number);
    const mIdx = Math.max(0, Math.min(11, m - 1));
    return {
      monthName: months[mIdx],
      monthIndex: mIdx,
      year: y,
      displayPeriod: `${months[mIdx]} ${y}`,
      isoPrefix: trimmed,
    };
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    const rawMonth = parts[0].toLowerCase();
    const y = Number(parts[1]) || new Date().getFullYear();
    const mIdx = months.findIndex((m) => m.toLowerCase().startsWith(rawMonth));
    const validMIdx = mIdx >= 0 ? mIdx : new Date().getMonth();
    return {
      monthName: months[validMIdx],
      monthIndex: validMIdx,
      year: y,
      displayPeriod: `${months[validMIdx]} ${y}`,
      isoPrefix: `${y}-${String(validMIdx + 1).padStart(2, '0')}`,
    };
  }

  const now = new Date();
  const mIdx = now.getMonth();
  const y = now.getFullYear();
  return {
    monthName: months[now.getMonth()],
    monthIndex: mIdx,
    year: y,
    displayPeriod: `${months[mIdx]} ${y}`,
    isoPrefix: `${y}-${String(mIdx + 1).padStart(2, '0')}`,
  };
};

export const FinanceController = {
  // ==========================================
  // 1. DASHBOARD & CONTROL CENTER
  // ==========================================
  getDashboardSummary: asyncHandler(async (req, res) => {
    await ensureDefaultBankAccount();
    await getOrCreateFinanceSettings();

    const { period = 'month', startDate, endDate } = req.query;
    const now = new Date();
    let dateFilter = {};

    if (startDate && endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter = { $gte: new Date(startDate), $lte: end };
    } else if (period === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      dateFilter = { $gte: start, $lte: end };
    } else if (period === 'week') {
      const day = now.getDay() || 7;
      const start = new Date(now);
      start.setDate(now.getDate() - day + 1);
      start.setHours(0, 0, 0, 0);
      dateFilter = { $gte: start, $lte: now };
    } else if (period === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      dateFilter = { $gte: start, $lte: now };
    } else if (period === 'quarter') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      const start = new Date(now.getFullYear(), qMonth, 1);
      dateFilter = { $gte: start, $lte: now };
    } else if (period === 'year') {
      // Fiscal year April 1
      const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      const start = new Date(fyStartYear, 3, 1);
      dateFilter = { $gte: start, $lte: now };
    }

    const txDateQuery = Object.keys(dateFilter).length ? { paymentDate: dateFilter } : {};

    // 1. Transactions in period (Income & Expense)
    const periodTransactions = await Payment.find({
      status: 'Completed',
      ...txDateQuery,
    });

    let totalIncome = 0;
    let totalExpense = 0;
    let paymentsReceivedCount = 0;
    let paymentsReceivedAmount = 0;
    const incomeCategoryMap = {};
    let periodIncomeTotal = 0;

    periodTransactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      const isIncome =
        tx.transactionType === 'Income' ||
        tx.entryType === 'Credit' ||
        (!tx.transactionType && !tx.entryType && !tx.expense && !tx.vendorBill && !tx.payroll && !tx.salaryAdvance && !tx.extraSalary);
      const isExpense =
        tx.transactionType === 'Expense' ||
        tx.entryType === 'Debit' ||
        Boolean(tx.expense || tx.vendorBill || tx.payroll || tx.salaryAdvance || tx.extraSalary);

      if (isIncome) {
        totalIncome += amt;
        periodIncomeTotal += amt;
        paymentsReceivedCount += 1;
        paymentsReceivedAmount += amt;

        if (amt > 0) {
          const cat = String(tx.incomeCategory || tx.category || 'Client Payment').trim();
          incomeCategoryMap[cat] = (incomeCategoryMap[cat] || 0) + amt;
        }
      } else if (isExpense) {
        totalExpense += amt;
      }
    });

    const categoryPalette = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#14b8a6', '#f97316'];
    const incomeCategories = Object.entries(incomeCategoryMap)
      .map(([category, amount], idx) => ({
        category,
        amount: Math.round(amount),
        percentage: periodIncomeTotal > 0 ? Math.round((amount / periodIncomeTotal) * 1000) / 10 : 0,
        color: categoryPalette[idx % categoryPalette.length],
      }))
      .sort((a, b) => b.amount - a.amount);

    const netCashFlow = Math.round((totalIncome - totalExpense) * 100) / 100;

    // 2. Receivables (Unpaid Invoices)
    const invoices = await Invoice.find({ status: { $ne: 'Cancelled' } });
    let receivables = 0;
    let pendingInvoicesCount = 0;
    let pendingInvoicesAmount = 0;
    let overdueInvoicesCount = 0;
    let overdueInvoicesAmount = 0;

    const agingReceivables = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };

    invoices.forEach((inv) => {
      const total =
        Number(inv.total) ||
        ((Number(inv.amount) || Number(inv.subtotal) || 0) +
          (Number(inv.cgst) || 0) +
          (Number(inv.sgst) || 0) +
          (Number(inv.igst) || 0) -
          (Number(inv.discount) || 0));
      const paid = Number(inv.paidAmount) || 0;
      const bal = inv.balance !== undefined && inv.balance !== null ? Number(inv.balance) : Math.max(0, total - paid);

      if (bal > 0) {
        receivables += bal;
        pendingInvoicesCount += 1;
        pendingInvoicesAmount += bal;

        const due = inv.dueDate ? new Date(inv.dueDate) : new Date(inv.issueDate || inv.createdAt);
        const diffDays = Math.floor((now - due) / (1000 * 60 * 60 * 24));

        if (diffDays > 0) {
          overdueInvoicesCount += 1;
          overdueInvoicesAmount += bal;
        }

        if (diffDays <= 30) agingReceivables['0-30'] += bal;
        else if (diffDays <= 60) agingReceivables['31-60'] += bal;
        else if (diffDays <= 90) agingReceivables['61-90'] += bal;
        else agingReceivables['90+'] += bal;
      }
    });

    receivables = Math.round(receivables * 100) / 100;

    // 3. Payables (Approved Unpaid Vendor Bills + Approved Unpaid Expenses)
    const vendorBills = await VendorBill.find({
      status: { $in: ['Pending', 'Approved', 'Partially Paid'] },
    });

    let payables = 0;
    let vendorOutstanding = 0;
    const agingPayables = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };

    vendorBills.forEach((b) => {
      const bal = Number(b.balance) || 0;
      if (bal > 0) {
        payables += bal;
        vendorOutstanding += bal;
        const due = b.dueDate ? new Date(b.dueDate) : new Date(b.billDate || b.createdAt);
        const diffDays = Math.floor((now - due) / (1000 * 60 * 60 * 24));

        if (diffDays <= 30) agingPayables['0-30'] += bal;
        else if (diffDays <= 60) agingPayables['31-60'] += bal;
        else if (diffDays <= 90) agingPayables['61-90'] += bal;
        else agingPayables['90+'] += bal;
      }
    });

    // Approved unpaid expenses
    const approvedExpenses = await Expense.find({ paymentStatus: 'Approved' });
    approvedExpenses.forEach((exp) => {
      const amt = Number(exp.amount) || 0;
      payables += amt;
    });

    payables = Math.round(payables * 100) / 100;

    // 4. Bank Balances (Calculate from all accounts)
    const bankAccounts = await BankAccount.find({ isActive: true });
    let totalBankBalance = 0;
    const bankSummaries = [];

    for (const acc of bankAccounts) {
      const bal = await recalculateBankBalance(acc._id);
      totalBankBalance += bal;
      bankSummaries.push({
        _id: acc._id,
        accountName: acc.accountName,
        bankName: acc.bankName,
        accountNumber: acc.maskedAccountNumber || acc.accountNumber,
        accountType: acc.accountType,
        currentBalance: bal,
        reconciliationStatus: acc.reconciliationStatus,
      });
    }

    totalBankBalance = Math.round(totalBankBalance * 100) / 100;

    // 5. Payroll Pending from real Payroll collection
    const pendingPayrolls = await Payroll.find({ status: 'Pending' });
    const payrollPendingCount = pendingPayrolls.length;
    const payrollPendingAmount = pendingPayrolls.reduce((sum, p) => sum + (Number(p.net) || 0), 0);

    // 6. Payment Requests Pending
    const pendingPaymentRequests = await PaymentRequest.find({ status: 'Submitted' });
    const paymentRequestsPendingCount = pendingPaymentRequests.length;
    const paymentRequestsPendingAmount = pendingPaymentRequests.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    // 7. Reconciliation Pending
    const pendingReconciliations = await BankReconciliation.countDocuments({ status: { $in: ['Pending', 'Discrepancy'] } });

    // 8. Monthly Trends (Last 6 months)
    const monthlyTrends = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mStart = new Date(d.getFullYear(), d.getMonth(), 1);
      const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      const mLabel = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });

      const mTx = await Payment.find({
        status: 'Completed',
        paymentDate: { $gte: mStart, $lte: mEnd },
      });

      let mIncome = 0;
      let mExpense = 0;
      mTx.forEach((t) => {
        const amt = Number(t.amount) || 0;
        if (t.transactionType === 'Income' || t.entryType === 'Credit') mIncome += amt;
        else if (t.transactionType === 'Expense' || t.entryType === 'Debit') mExpense += amt;
      });

      monthlyTrends.push({
        month: mLabel,
        income: Math.round(mIncome),
        expense: Math.round(mExpense),
        net: Math.round(mIncome - mExpense),
      });
    }

    // 9. Real Financial Alerts
    const alerts = [];
    if (overdueInvoicesCount > 0) {
      alerts.push({
        id: 'alt-overdue',
        type: 'danger',
        title: `${overdueInvoicesCount} Overdue Invoices`,
        message: `Outstanding overdue payments total ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(overdueInvoicesAmount)}. Immediate recovery action required.`,
        actionTab: 'recovery',
      });
    }

    if (paymentRequestsPendingCount > 0) {
      alerts.push({
        id: 'alt-requests',
        type: 'warning',
        title: `${paymentRequestsPendingCount} Payment Requests Awaiting Approval`,
        message: `Totaling ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paymentRequestsPendingAmount)}. Review and approve to proceed with disbursal.`,
        actionTab: 'requests',
      });
    }

    if (payrollPendingCount > 0) {
      alerts.push({
        id: 'alt-payroll',
        type: 'info',
        title: `${payrollPendingCount} Employee Payroll Slips Pending Disbursal`,
        message: `Disbursal total: ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(payrollPendingAmount)}.`,
        actionTab: 'payroll',
      });
    }

    if (totalBankBalance < 200000) {
      alerts.push({
        id: 'alt-low-balance',
        type: 'warning',
        title: 'Low Operating Bank Balance',
        message: `Total liquid bank balance is ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(totalBankBalance)}. Monitor cash flow closely.`,
        actionTab: 'banking',
      });
    }

    // 10. Cash Flow Breakdown (Actual vs Forecast)
    const expectedInflows = receivables;
    const expectedOutflows = payables + payrollPendingAmount + paymentRequestsPendingAmount;
    const projectedClosingCash = Math.round((totalBankBalance + expectedInflows - expectedOutflows) * 100) / 100;

    // 11. Vendor Summary
    const totalVendors = await Vendor.countDocuments();
    const activeVendors = await Vendor.countDocuments({ status: 'Active' });
    const pendingBillsCount = await VendorBill.countDocuments({ status: { $in: ['Pending', 'Approved', 'Partially Paid'] } });

    if (pendingBillsCount > 0) {
      alerts.push({
        id: 'alt-vendor-bills',
        type: 'warning',
        title: `${pendingBillsCount} Vendor Bills Pending Approval/Disbursal`,
        message: `Total vendor outstanding is ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(vendorOutstanding)}. Review and disburse.`,
        actionTab: 'vendors',
      });
    }

    if (pendingReconciliations > 0) {
      alerts.push({
        id: 'alt-recon-pending',
        type: 'info',
        title: `${pendingReconciliations} Bank Statements Awaiting Reconciliation`,
        message: 'Reconcile bank accounts with general ledger to ensure balance accuracy.',
        actionTab: 'reconciliation',
      });
    }

    // 12. Expense Category Breakdown
    const expenseBreakdown = {
      'Client Expenses': 0,
      'Office Expenses': 0,
      'Project Expenses': 0,
    };
    const recentExpenses = await Expense.find({ paymentStatus: 'Paid' }).sort({ expenseDate: -1 }).limit(100);
    recentExpenses.forEach((e) => {
      const type = e.categoryType || 'Office Expenses';
      expenseBreakdown[type] = (expenseBreakdown[type] || 0) + (Number(e.amount) || 0);
    });

    // 13. Top Pending Invoices for Dashboard Table
    const topPendingInvoices = await Invoice.find({
      status: { $in: ['Pending', 'Sent', 'Partially Paid'] },
    })
      .populate('client', 'name companyName')
      .sort({ dueDate: 1 })
      .limit(5)
      .lean();

    const pendingInvoicesFormatted = topPendingInvoices.map((inv) => ({
      _id: inv._id,
      invoiceNumber: inv.invoiceNumber,
      clientName: inv.client?.name || inv.clientName || 'Client',
      amount: inv.balance !== undefined && inv.balance !== null ? Number(inv.balance) : Number(inv.amount) || 0,
      totalAmount: Number(inv.amount) || 0,
      dueDate: inv.dueDate || inv.issueDate,
      status: inv.status,
    }));

    // 14. Top Payment Recovery Records
    const topRecoveryInvoices = await Invoice.find({
      status: { $ne: 'Cancelled' },
      balance: { $gt: 0 },
    })
      .populate('client', 'name companyName')
      .sort({ dueDate: 1 })
      .limit(5)
      .lean();

    const recoveryFormatted = topRecoveryInvoices.map((inv) => ({
      _id: inv._id,
      invoiceNumber: inv.invoiceNumber,
      clientName: inv.client?.name || inv.clientName || 'Client',
      amountDue: inv.balance !== undefined && inv.balance !== null ? Number(inv.balance) : Number(inv.amount) || 0,
      lastFollowUp: inv.recovery?.lastFollowUpDate || inv.recovery?.lastFollowUp || inv.updatedAt || inv.issueDate,
      status: inv.recovery?.status || (new Date(inv.dueDate) < now ? 'Overdue' : 'Pending'),
      notes: inv.recovery?.notes || '',
    }));

    // 15. Top Pending Payment Requests
    const topPaymentRequests = await PaymentRequest.find({ status: 'Submitted' })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    // 16. Reconciliation details
    const unreconciledCount = await Payment.countDocuments({ isReconciled: { $ne: true }, status: 'Completed' });

    res.json(
      successResponse(
        {
          kpis: {
            totalIncome: Math.round(totalIncome * 100) / 100,
            totalExpense: Math.round(totalExpense * 100) / 100,
            netCashFlow,
            receivables,
            payables,
            bankBalance: totalBankBalance,
            pendingInvoicesCount,
            pendingInvoicesAmount: Math.round(pendingInvoicesAmount),
            overdueInvoicesCount,
            overdueInvoicesAmount: Math.round(overdueInvoicesAmount),
            paymentsReceivedCount,
            paymentsReceivedAmount: Math.round(paymentsReceivedAmount),
            paymentsPendingCount: pendingInvoicesCount,
            vendorOutstanding: Math.round(vendorOutstanding),
            payrollPendingCount,
            payrollPendingAmount: Math.round(payrollPendingAmount),
            paymentRequestsPendingCount,
            paymentRequestsPendingAmount: Math.round(paymentRequestsPendingAmount),
            reconciliationPendingCount: pendingReconciliations,
          },
          monthlyTrends,
          incomeCategories,
          aging: {
            receivables: agingReceivables,
            payables: agingPayables,
          },
          cashFlow: {
            actual: {
              inflows: Math.round(totalIncome),
              outflows: Math.round(totalExpense),
              net: netCashFlow,
            },
            forecast: {
              openingCash: totalBankBalance,
              expectedInflows,
              expectedOutflows,
              projectedClosingCash,
            },
          },
          bankAccounts: bankSummaries,
          pendingInvoices: pendingInvoicesFormatted,
          paymentRecovery: recoveryFormatted,
          recentPaymentRequests: topPaymentRequests,
          reconciliationSummary: {
            pendingCount: pendingReconciliations,
            unreconciledTxCount: unreconciledCount,
            status: pendingReconciliations > 0 ? 'Action Required' : 'Up to Date',
          },
          alerts,
          vendorSummary: {
            totalVendors,
            activeVendors,
            pendingBillsCount,
            vendorOutstanding: Math.round(vendorOutstanding),
          },
          expenseSummary: expenseBreakdown,
          payrollSummary: {
            pendingCount: payrollPendingCount,
            pendingAmount: Math.round(payrollPendingAmount),
          },
        },
        'Finance dashboard summary calculated from MongoDB Atlas'
      )
    );
  }),

  // ==========================================
  // 2. CLIENT FINANCIAL MASTER & ACCOUNT WORKSPACE
  // ==========================================
  getClientFinancials: asyncHandler(async (req, res) => {
    const [clients, invoices, payments, projects, expenses] = await Promise.all([
      Client.find().sort({ name: 1 }),
      Invoice.find({ status: { $ne: 'Cancelled' } }),
      Payment.find({ status: 'Completed', transactionType: 'Income' }),
      Project.find(),
      Expense.find({ categoryType: 'Client Expenses', paymentStatus: { $ne: 'Rejected' } }),
    ]);

    let totalAllBilled = 0;
    let totalAllReceived = 0;
    let totalAllReceivables = 0;
    let totalAllOverdue = 0;
    let totalAllAdvance = 0;
    let totalAllExpenses = 0;
    const now = new Date();

    const clientData = clients.map((c) => {
      const cId = String(c._id);
      const cName = String(c.name || '').trim().toLowerCase();

      const clientInvoices = invoices.filter(
        (i) => String(i.client) === cId || String(i.clientName || '').trim().toLowerCase() === cName
      );

      const clientPayments = payments.filter(
        (p) => String(p.client) === cId || String(p.clientName || '').trim().toLowerCase() === cName
      );

      const clientProjects = projects.filter((p) => String(p.clientId) === cId);

      const clientExpenses = expenses.filter(
        (e) => String(e.client) === cId || String(e.clientName || '').trim().toLowerCase() === cName
      );

      let totalBilled = 0;
      let totalReceived = 0;
      let outstanding = 0;
      let overdue = 0;
      let latestNextFollowUp = c.nextFollowUp || null;

      clientInvoices.forEach((inv) => {
        const total = Number(inv.total) || ((Number(inv.amount) || 0) + (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0));
        const paid = Number(inv.paidAmount) || 0;
        const bal = inv.balance !== undefined ? Number(inv.balance) : Math.max(0, total - paid);
        totalBilled += total;
        totalReceived += paid;
        outstanding += bal;

        const due = inv.dueDate ? new Date(inv.dueDate) : new Date(inv.issueDate || inv.createdAt);
        if (bal > 0 && due < now) {
          overdue += bal;
        }

        if (inv.recovery?.nextFollowUp) {
          if (!latestNextFollowUp || new Date(inv.recovery.nextFollowUp) < new Date(latestNextFollowUp)) {
            latestNextFollowUp = inv.recovery.nextFollowUp;
          }
        }
      });

      // Client expenses total
      const totalClientExpenses = clientExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

      // Advance balance from client model
      const advanceBalance = Number(c.advanceBalance) || 0;
      totalAllBilled += totalBilled;
      totalAllReceived += totalReceived;
      totalAllReceivables += outstanding;
      totalAllOverdue += overdue;
      totalAllAdvance += advanceBalance;
      totalAllExpenses += totalClientExpenses;

      // Last payment
      let lastPayment = null;
      if (clientPayments.length > 0) {
        const sorted = [...clientPayments].sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));
        lastPayment = {
          amount: sorted[0].amount,
          date: sorted[0].paymentDate,
          method: sorted[0].paymentMethod,
          reference: sorted[0].transactionReference,
        };
      }

      let financialStatus = 'Clear';
      if (c.status === 'Inactive') financialStatus = 'Inactive';
      else if (overdue > 0) financialStatus = 'Overdue';
      else if (outstanding > 0) financialStatus = 'Outstanding';
      else if (advanceBalance > 0) financialStatus = 'Advance';

      // Profitability
      const netRevenue = Math.round((totalReceived - totalClientExpenses) * 100) / 100;
      const profitMargin = totalReceived > 0 ? Math.round((netRevenue / totalReceived) * 1000) / 10 : 0;

      // Ensure stable clientCode
      const clientCode = c.clientCode || `CLI-${String(c._id).slice(-4).toUpperCase()}`;

      return {
        _id: c._id,
        name: c.name,
        clientCode,
        company: c.company || '',
        email: c.email || '',
        phone: c.phone || '',
        contactPerson: c.contactPerson || '',
        gstin: c.gstin || '',
        pan: c.pan || '',
        billingAddress: c.billingAddress || c.address || '',
        paymentTerms: c.paymentTerms || 30,
        creditLimit: c.creditLimit || 0,
        status: c.status || 'Active',
        notes: c.notes || '',
        activeProjectsCount: clientProjects.length,
        projects: clientProjects.map((p) => ({ _id: p._id, name: p.name, status: p.status, category: p.category, budget: p.budget || 0 })),
        invoicesCount: clientInvoices.length,
        totalBilled: Math.round(totalBilled * 100) / 100,
        totalReceived: Math.round(totalReceived * 100) / 100,
        outstanding: Math.round(outstanding * 100) / 100,
        overdue: Math.round(overdue * 100) / 100,
        advanceBalance: Math.round(advanceBalance * 100) / 100,
        clientExpenses: Math.round(totalClientExpenses * 100) / 100,
        netRevenue,
        profitMargin,
        lastPayment,
        nextFollowUp: latestNextFollowUp,
        financialStatus,
      };
    });

    const summary = {
      totalClients: clients.length,
      totalBilled: Math.round(totalAllBilled * 100) / 100,
      totalReceived: Math.round(totalAllReceived * 100) / 100,
      totalReceivables: Math.round(totalAllReceivables * 100) / 100,
      overdueAmount: Math.round(totalAllOverdue * 100) / 100,
      advanceBalance: Math.round(totalAllAdvance * 100) / 100,
      clientExpenses: Math.round(totalAllExpenses * 100) / 100,
      netRevenue: Math.round((totalAllReceived - totalAllExpenses) * 100) / 100,
    };

    res.json(
      successResponse(
        {
          summary,
          clients: clientData,
        },
        'Client financial master records retrieved'
      )
    );
  }),

  // Get full account details for a single client
  getClientAccountDetails: asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw createValidationError('Invalid client ID');
    }

    const client = await Client.findById(id);
    if (!client) {
      throw createNotFoundError('Client not found');
    }

    // Fetch related records across all financial domains in parallel
    const [invoices, payments, projects, proposals, expenses, auditHistory] = await Promise.all([
      Invoice.find({
        $or: [{ client: client._id }, { clientName: new RegExp(`^${client.name}$`, 'i') }],
        status: { $ne: 'Cancelled' },
      }).sort({ issueDate: -1, createdAt: -1 }),
      Payment.find({
        $or: [{ client: client._id }, { clientName: new RegExp(`^${client.name}$`, 'i') }],
        status: 'Completed',
        transactionType: 'Income',
      }).sort({ paymentDate: -1, createdAt: -1 }),
      Project.find({ clientId: client._id }).sort({ createdAt: -1 }),
      Proposal.find({
        $or: [{ client: client._id }, { clientName: new RegExp(`^${client.name}$`, 'i') }],
      }).sort({ createdAt: -1 }),
      Expense.find({
        $or: [{ client: client._id }, { clientName: new RegExp(`^${client.name}$`, 'i') }],
      }).sort({ expenseDate: -1, createdAt: -1 }),
      FinanceAudit.find({
        $or: [
          { entityId: client._id },
          { reference: new RegExp(client.name, 'i') },
          ...(client.clientCode ? [{ reference: new RegExp(client.clientCode, 'i') }] : []),
        ],
      }).sort({ timestamp: -1 }).limit(50),
    ]);

    // Financial calculations
    let totalBilled = 0;
    let totalReceived = 0;
    let outstanding = 0;
    let overdue = 0;
    const now = new Date();
    const aging = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };

    invoices.forEach((inv) => {
      const total = Number(inv.total) || ((Number(inv.amount) || 0) + (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0));
      const paid = Number(inv.paidAmount) || 0;
      const bal = inv.balance !== undefined ? Number(inv.balance) : Math.max(0, total - paid);
      totalBilled += total;
      totalReceived += paid;
      outstanding += bal;

      const due = inv.dueDate ? new Date(inv.dueDate) : new Date(inv.issueDate || inv.createdAt);
      const diffDays = Math.floor((now - due) / (1000 * 60 * 60 * 24));
      if (bal > 0 && diffDays > 0) {
        overdue += bal;
      }
      if (bal > 0) {
        if (diffDays <= 30) aging['0-30'] += bal;
        else if (diffDays <= 60) aging['31-60'] += bal;
        else if (diffDays <= 90) aging['61-90'] += bal;
        else aging['90+'] += bal;
      }
    });

    const advanceBalance = Number(client.advanceBalance) || 0;

    // Client expenses calculations
    const validExpenses = expenses.filter((e) => e.paymentStatus !== 'Rejected');
    const totalExpenses = validExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const contractValue = projects.reduce((s, p) => s + (Number(p.budget) || 0), 0);
    const netProfit = Math.round((totalReceived - totalExpenses) * 100) / 100;
    const profitMargin = totalReceived > 0 ? Math.round(((totalReceived - totalExpenses) / totalReceived) * 1000) / 10 : 0;

    // Extract credit notes across all invoices
    const creditNotes = [];
    invoices.forEach((inv) => {
      if (inv.creditNotes && Array.isArray(inv.creditNotes)) {
        inv.creditNotes.forEach((cn) => {
          creditNotes.push({
            ...(cn.toObject ? cn.toObject() : cn),
            invoiceNumber: inv.invoiceNumber,
            invoiceId: inv._id,
          });
        });
      }
    });

    // Build Chronological Client Sub-Ledger
    const rawTransactions = [];

    invoices.forEach((inv) => {
      const total = Number(inv.total) || ((Number(inv.amount) || 0) + (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0));
      rawTransactions.push({
        id: `inv-${inv._id}`,
        type: 'Invoice',
        date: inv.issueDate || inv.createdAt,
        reference: inv.invoiceNumber,
        description: inv.description ? `Invoice: ${inv.description}` : `Billing for Invoice #${inv.invoiceNumber}`,
        debit: total,
        credit: 0,
        status: inv.status,
        invoiceId: inv._id,
      });
    });

    payments.forEach((p) => {
      rawTransactions.push({
        id: `pay-${p._id}`,
        type: 'Payment',
        date: p.paymentDate || p.createdAt,
        reference: p.paymentNumber || p.transactionReference || 'PAY-RECEIPT',
        description: p.notes || `Payment Received via ${p.paymentMethod}`,
        debit: 0,
        credit: Number(p.amount) || 0,
        status: p.status,
        paymentId: p._id,
      });
    });

    creditNotes.forEach((cn) => {
      rawTransactions.push({
        id: `cn-${cn._id || cn.creditNoteNumber}`,
        type: 'Credit Note',
        date: cn.issuedDate || cn.createdAt || now,
        reference: cn.creditNoteNumber,
        description: cn.reason ? `Credit Note: ${cn.reason}` : `Credit Note on #${cn.invoiceNumber}`,
        debit: 0,
        credit: Number(cn.amount) || 0,
        status: 'Applied',
        invoiceId: cn.invoiceId,
      });
    });

    rawTransactions.sort((a, b) => new Date(a.date) - new Date(b.date));

    let runningBal = 0;
    const ledger = rawTransactions.map((tx) => {
      runningBal = Math.round((runningBal + tx.debit - tx.credit) * 100) / 100;
      return {
        ...tx,
        balance: runningBal,
      };
    });

    // Detailed Receivables Aging breakdown
    const receivables = invoices
      .filter((inv) => (Number(inv.balance) || 0) > 0)
      .map((inv) => {
        const due = inv.dueDate ? new Date(inv.dueDate) : new Date(inv.issueDate || inv.createdAt);
        const daysOverdue = Math.max(0, Math.floor((now - due) / (1000 * 60 * 60 * 24)));
        let bucket = '0-30';
        if (daysOverdue > 90) bucket = '90+';
        else if (daysOverdue > 60) bucket = '61-90';
        else if (daysOverdue > 30) bucket = '31-60';
        return {
          invoiceId: inv._id,
          invoiceNumber: inv.invoiceNumber,
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          total: Number(inv.total) || ((Number(inv.amount) || 0) + (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0)),
          paidAmount: Number(inv.paidAmount) || 0,
          balance: Number(inv.balance) || 0,
          daysOverdue,
          bucket,
          status: inv.status,
        };
      });

    // Project financial breakdown
    const projectFinancials = projects.map((p) => {
      const pInvoices = invoices.filter((i) => String(i.project) === String(p._id));
      const pExpenses = validExpenses.filter((e) => String(e.project) === String(p._id));
      const pBilled = pInvoices.reduce((s, i) => s + (Number(i.total) || (Number(i.amount) || 0) + (Number(i.cgst) || 0) + (Number(i.sgst) || 0)), 0);
      const pReceived = pInvoices.reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);
      const pOutstanding = pInvoices.reduce((s, i) => s + (Number(i.balance) || 0), 0);
      const pCost = pExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const pNet = Math.round((pReceived - pCost) * 100) / 100;
      const pMargin = pReceived > 0 ? Math.round((pNet / pReceived) * 1000) / 10 : 0;
      return {
        ...p.toObject(),
        billed: Math.round(pBilled * 100) / 100,
        received: Math.round(pReceived * 100) / 100,
        outstanding: Math.round(pOutstanding * 100) / 100,
        expenses: Math.round(pCost * 100) / 100,
        netProfit: pNet,
        profitMargin: pMargin,
      };
    });

    // Collection follow-ups aggregation
    const followUps = [];
    invoices.forEach((inv) => {
      if (inv.recovery?.notes && Array.isArray(inv.recovery.notes)) {
        inv.recovery.notes.forEach((n) => {
          followUps.push({
            date: n.date,
            note: n.note,
            followUpBy: n.followUpBy || 'Finance Staff',
            status: inv.recovery.status || 'In Progress',
            invoiceNumber: inv.invoiceNumber,
            invoiceId: inv._id,
            promiseToPayDate: inv.recovery.promiseToPayDate || null,
          });
        });
      }
    });
    followUps.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Linked documents
    const documents = [
      ...invoices.map((i) => ({
        id: i._id,
        type: 'Invoice',
        number: i.invoiceNumber,
        date: i.issueDate,
        amount: Number(i.total) || ((Number(i.amount) || 0) + (Number(i.cgst) || 0) + (Number(i.sgst) || 0)),
        status: i.status,
        fileUrl: `/invoices/${i._id}`,
      })),
      ...payments.map((p) => ({
        id: p._id,
        type: 'Payment Receipt',
        number: p.paymentNumber || p.transactionReference,
        date: p.paymentDate,
        amount: Number(p.amount) || 0,
        status: p.status,
        fileUrl: `/payments/${p._id}`,
      })),
      ...proposals.map((pr) => ({
        id: pr._id,
        type: 'Proposal / Quotation',
        number: pr.proposalNumber,
        date: pr.createdAt,
        amount: pr.totalAmount || 0,
        status: pr.status,
        fileUrl: `/proposals/${pr._id}`,
      })),
      ...expenses.map((e) => ({
        id: e._id,
        type: 'Expense Bill',
        number: e.receiptNumber || `EXP-${String(e._id).slice(-4)}`,
        date: e.expenseDate,
        amount: e.amount || 0,
        status: e.paymentStatus,
        fileUrl: e.receiptDocument || `/expenses/${e._id}`,
      })),
    ];

    res.json(
      successResponse(
        {
          client: {
            ...client.toObject(),
            clientCode: client.clientCode || `CLI-${String(client._id).slice(-4).toUpperCase()}`,
          },
          financials: {
            totalBilled: Math.round(totalBilled * 100) / 100,
            totalReceived: Math.round(totalReceived * 100) / 100,
            outstanding: Math.round(outstanding * 100) / 100,
            overdue: Math.round(overdue * 100) / 100,
            advanceBalance: Math.round(advanceBalance * 100) / 100,
            clientExpenses: Math.round(totalExpenses * 100) / 100,
            netRevenue: Math.round((totalReceived - totalExpenses) * 100) / 100,
            netProfit,
            profitMargin,
            contractValue: Math.round(contractValue * 100) / 100,
            aging,
          },
          invoices,
          payments,
          projects: projectFinancials,
          proposals,
          expenses,
          creditNotes,
          receivables,
          advances: payments.filter((p) => p.notes?.toLowerCase().includes('advance') || p.category?.toLowerCase().includes('advance')),
          ledger,
          followUps,
          documents,
          profitability: {
            contractValue: Math.round(contractValue * 100) / 100,
            revenue: Math.round(totalReceived * 100) / 100,
            billedRevenue: Math.round(totalBilled * 100) / 100,
            expenses: Math.round(totalExpenses * 100) / 100,
            netProfit,
            profitMargin,
            projectBreakdown: projectFinancials,
          },
          auditHistory,
        },
        'Client account details loaded'
      )
    );
  }),

  // Update client financial profile
  updateClientFinancialProfile: asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw createValidationError('Invalid client ID');
    }

    const client = await Client.findById(id);
    if (!client) {
      throw createNotFoundError('Client not found');
    }

    const oldData = client.toObject();
    const {
      name,
      company,
      email,
      phone,
      contactPerson,
      clientCode,
      billingAddress,
      address,
      gstin,
      pan,
      paymentTerms,
      creditLimit,
      status,
      notes,
    } = req.body;

    if (name) client.name = name.trim();
    if (company !== undefined) client.company = company.trim();
    if (email) client.email = email.trim();
    if (phone !== undefined) client.phone = phone.trim();
    if (contactPerson !== undefined) client.contactPerson = contactPerson.trim();
    if (clientCode !== undefined) client.clientCode = clientCode.trim();
    if (billingAddress !== undefined) client.billingAddress = billingAddress.trim();
    if (address !== undefined) client.address = address.trim();
    if (gstin !== undefined) client.gstin = gstin.trim();
    if (pan !== undefined) client.pan = pan.trim();
    if (paymentTerms !== undefined) client.paymentTerms = Number(paymentTerms) || 30;
    if (creditLimit !== undefined) client.creditLimit = Number(creditLimit) || 0;
    if (status) client.status = status;
    if (notes !== undefined) client.notes = notes;

    await client.save();

    await logAudit({
      action: 'Client Profile Updated',
      entityType: 'Client',
      entityId: client._id,
      reference: client.clientCode || client.name,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      previousValue: oldData,
      newValue: client.toObject(),
      reason: 'Finance head updated client financial master details',
    });

    res.json(successResponse(client, 'Client financial profile updated successfully'));
  }),

  // Log collection follow-up
  logClientFollowUp: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { note, status, nextFollowUpDate, promiseToPayDate, invoiceId } = req.body;

    if (!note || !note.trim()) {
      throw createValidationError('Follow-up note is required');
    }

    const client = await Client.findById(id);
    if (!client) {
      throw createNotFoundError('Client not found');
    }

    const staffName = getUserName(req.user);

    if (nextFollowUpDate) {
      client.nextFollowUp = new Date(nextFollowUpDate);
      await client.save();
    }

    // Attach to specific invoice or latest open invoice
    let targetInvoice = null;
    if (invoiceId && mongoose.Types.ObjectId.isValid(invoiceId)) {
      targetInvoice = await Invoice.findById(invoiceId);
    }
    if (!targetInvoice) {
      targetInvoice = await Invoice.findOne({
        $or: [{ client: client._id }, { clientName: client.name }],
        balance: { $gt: 0 },
        status: { $ne: 'Cancelled' },
      }).sort({ dueDate: 1 });
    }

    if (targetInvoice) {
      if (!targetInvoice.recovery) {
        targetInvoice.recovery = { notes: [] };
      }
      targetInvoice.recovery.lastFollowUp = new Date();
      if (status) targetInvoice.recovery.status = status;
      if (nextFollowUpDate) targetInvoice.recovery.nextFollowUp = new Date(nextFollowUpDate);
      if (promiseToPayDate) targetInvoice.recovery.promiseToPayDate = new Date(promiseToPayDate);

      targetInvoice.recovery.notes.push({
        date: new Date(),
        note: note.trim(),
        followUpBy: staffName,
      });

      await targetInvoice.save();
    }

    await logAudit({
      action: 'Collection Follow-up Logged',
      entityType: 'Client',
      entityId: client._id,
      reference: client.name,
      performedBy: req.user?.userId,
      performedByName: staffName,
      newValue: { note, status, nextFollowUpDate, promiseToPayDate, targetInvoice: targetInvoice?.invoiceNumber },
      reason: 'Receivables collection follow-up recorded',
    });

    res.json(successResponse({ success: true }, 'Collection follow-up logged successfully'));
  }),

  // Toggle client status (Active / Inactive)
  updateClientStatus: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    if (!['Active', 'Inactive', 'Prospect'].includes(status)) {
      throw createValidationError('Valid status is required (Active, Inactive, Prospect)');
    }

    const client = await Client.findById(id);
    if (!client) {
      throw createNotFoundError('Client not found');
    }

    const oldStatus = client.status;
    client.status = status;
    await client.save();

    await logAudit({
      action: `Client Status Changed to ${status}`,
      entityType: 'Client',
      entityId: client._id,
      reference: client.name,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      previousValue: { status: oldStatus },
      newValue: { status },
      reason: `Client account ${status === 'Inactive' ? 'deactivated' : 'activated'} by finance`,
    });

    res.json(successResponse(client, `Client account status updated to ${status}`));
  }),

  // Create new client directly from Finance
  createClient: asyncHandler(async (req, res) => {
    const {
      name,
      company,
      email,
      phone,
      contactPerson,
      clientCode,
      billingAddress,
      address,
      gstin,
      pan,
      paymentTerms,
      creditLimit,
      status,
      notes,
    } = req.body;

    if (!name || !name.trim()) {
      throw createValidationError('Client name is required');
    }
    if (!email || !email.trim()) {
      throw createValidationError('Client email is required');
    }

    const currentYear = new Date().getFullYear();
    const count = await Client.countDocuments();
    const generatedCode = (clientCode && clientCode.trim()) || `CLI-${currentYear}-${String(count + 1).padStart(4, '0')}`;

    const newClient = await Client.create({
      name: name.trim(),
      company: (company || '').trim(),
      email: email.trim().toLowerCase(),
      phone: (phone || '').trim(),
      contactPerson: (contactPerson || '').trim(),
      clientCode: generatedCode,
      billingAddress: (billingAddress || address || '').trim(),
      address: (address || billingAddress || '').trim(),
      gstin: (gstin || '').trim(),
      pan: (pan || '').trim(),
      paymentTerms: Number(paymentTerms) || 30,
      creditLimit: Number(creditLimit) || 0,
      status: status || 'Active',
      notes: (notes || '').trim(),
      owner: req.user?.userId,
    });

    await logAudit({
      action: 'Client Created',
      entityType: 'Client',
      entityId: newClient._id,
      reference: newClient.clientCode,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Client ${newClient.name} registered by finance`,
    });

    res.status(201).json(createdResponse(newClient, 'Client registered successfully'));
  }),

  // Record client-level payment with invoice allocation and advance handling
  recordClientDirectPayment: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');

    const {
      amount,
      paymentDate,
      paymentMethod,
      bankAccountId,
      transactionReference,
      notes,
      allocations, // [{ invoiceId, amount }]
      isAdvance,
    } = req.body;

    const payAmount = Number(amount);
    if (!payAmount || payAmount <= 0) {
      throw createValidationError('Valid payment amount is required');
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
      if (!bankAccount.isActive) throw createValidationError('Selected Bank Account is inactive');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const receiptNumber = `RCPT-${new Date().getFullYear()}-${String(payCount + 1).padStart(4, '0')}`;
    const paymentNumber = `PAY-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    // Process invoice allocations if provided
    let totalAllocated = 0;
    const updatedInvoices = [];

    if (Array.isArray(allocations) && allocations.length > 0) {
      for (const alloc of allocations) {
        const allocAmt = Number(alloc.amount);
        if (!allocAmt || allocAmt <= 0) continue;

        const inv = await Invoice.findById(alloc.invoiceId);
        if (!inv) continue;

        const invTotal = Number(inv.total) || ((Number(inv.amount) || 0) + (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0));
        const currentBal = inv.balance !== undefined ? Number(inv.balance) : Math.max(0, invTotal - (Number(inv.paidAmount) || 0));

        if (allocAmt > currentBal + 0.01) {
          throw createValidationError(`Allocation of ₹${allocAmt} exceeds invoice ${inv.invoiceNumber} balance of ₹${currentBal}`);
        }

        inv.paidAmount = Math.round(((Number(inv.paidAmount) || 0) + allocAmt) * 100) / 100;
        inv.paymentHistory.push({
          paymentNumber,
          amount: allocAmt,
          paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
          paymentMethod: paymentMethod || 'Bank Transfer',
          transactionReference: transactionReference || `UTR-${Date.now()}`,
          bankAccount: bankAccount?._id || null,
          recordedBy: req.user?.userId || null,
        });

        await inv.save();
        updatedInvoices.push(inv);
        totalAllocated += allocAmt;
      }
    }

    // Remaining payment amount goes to client's advance balance
    const unallocated = Math.max(0, Math.round((payAmount - totalAllocated) * 100) / 100);
    if (unallocated > 0 || isAdvance) {
      client.advanceBalance = Math.round(((Number(client.advanceBalance) || 0) + (isAdvance ? payAmount : unallocated)) * 100) / 100;
      await client.save();
    }

    // 1. Create Payment record in MongoDB
    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Income',
      entryType: 'Credit',
      category: isAdvance || totalAllocated === 0 ? 'Client Advance' : 'Client Payment',
      source: 'Client',
      client: client._id,
      clientName: client.name,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: payAmount,
      currency: 'INR',
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference || `UTR-${Date.now()}`,
      status: 'Completed',
      notes: notes || (isAdvance ? `Advance payment received` : `Payment allocated: ₹${totalAllocated}, Advance: ₹${unallocated}`),
      receiptNumber,
      recordedBy: req.user?.userId || null,
    });

    // 2. Recalculate Bank Balance
    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    // 3. Audit Log
    await logAudit({
      action: isAdvance ? 'Client Advance Recorded' : 'Client Payment Recorded',
      entityType: 'Client',
      entityId: client._id,
      reference: paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payAmount,
      reason: `Recorded payment of ₹${payAmount.toLocaleString('en-IN')} (Allocated: ₹${totalAllocated}, Advance: ₹${unallocated}) via ${paymentMethod}`,
    });

    res.json(
      successResponse(
        {
          payment,
          receiptNumber,
          totalAllocated,
          unallocatedAdvance: unallocated,
          clientAdvanceBalance: client.advanceBalance,
          updatedInvoicesCount: updatedInvoices.length,
        },
        'Payment recorded and allocated successfully'
      )
    );
  }),

  // Adjust / apply client advance balance to invoice or refund
  adjustClientAdvance: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');

    const { actionType, invoiceId, amount, notes } = req.body; // actionType: 'ApplyToInvoice' | 'Refund'
    const adjustAmt = Number(amount);
    if (!adjustAmt || adjustAmt <= 0) {
      throw createValidationError('Valid adjustment amount is required');
    }

    const currentAdvance = Number(client.advanceBalance) || 0;
    if (adjustAmt > currentAdvance) {
      throw createValidationError(`Adjustment amount (₹${adjustAmt}) exceeds available advance balance (₹${currentAdvance})`);
    }

    if (actionType === 'ApplyToInvoice') {
      if (!invoiceId) throw createValidationError('Invoice ID is required to apply advance');
      const inv = await Invoice.findById(invoiceId);
      if (!inv) throw createNotFoundError('Invoice not found');

      const invTotal = Number(inv.total) || ((Number(inv.amount) || 0) + (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0));
      const currentBal = inv.balance !== undefined ? Number(inv.balance) : Math.max(0, invTotal - (Number(inv.paidAmount) || 0));

      if (adjustAmt > currentBal + 0.01) {
        throw createValidationError(`Adjustment amount (₹${adjustAmt}) exceeds invoice balance (₹${currentBal})`);
      }

      client.advanceBalance = Math.round((currentAdvance - adjustAmt) * 100) / 100;
      await client.save();

      inv.paidAmount = Math.round(((Number(inv.paidAmount) || 0) + adjustAmt) * 100) / 100;
      inv.paymentHistory.push({
        paymentNumber: `ADV-ADJ-${Date.now().toString().slice(-6)}`,
        amount: adjustAmt,
        paymentDate: new Date(),
        paymentMethod: 'Advance Adjustment',
        transactionReference: `ADJ-FROM-ADVANCE`,
        recordedBy: req.user?.userId || null,
      });
      await inv.save();

      await logAudit({
        action: 'Advance Applied to Invoice',
        entityType: 'Client',
        entityId: client._id,
        reference: inv.invoiceNumber,
        performedBy: req.user?.userId,
        performedByName: getUserName(req.user),
        amount: adjustAmt,
        reason: `Applied ₹${adjustAmt} from advance balance to Invoice #${inv.invoiceNumber}`,
      });

      res.json(successResponse({ client, invoice: inv }, `Advance of ₹${adjustAmt} applied to Invoice #${inv.invoiceNumber}`));
    } else if (actionType === 'Refund') {
      client.advanceBalance = Math.round((currentAdvance - adjustAmt) * 100) / 100;
      await client.save();

      // Create refund transaction
      await Payment.create({
        paymentNumber: `REF-${Date.now().toString().slice(-6)}`,
        transactionType: 'Expense',
        entryType: 'Debit',
        category: 'Client Refund',
        source: 'Client Advance Refund',
        client: client._id,
        clientName: client.name,
        amount: adjustAmt,
        currency: 'INR',
        paymentDate: new Date(),
        paymentMethod: 'Bank Transfer',
        transactionReference: `REF-${Date.now()}`,
        status: 'Completed',
        notes: notes || `Refund of unallocated client advance`,
        recordedBy: req.user?.userId || null,
      });

      await logAudit({
        action: 'Client Advance Refunded',
        entityType: 'Client',
        entityId: client._id,
        reference: client.clientCode,
        performedBy: req.user?.userId,
        performedByName: getUserName(req.user),
        amount: adjustAmt,
        reason: `Refunded ₹${adjustAmt} from advance balance to client`,
      });

      res.json(successResponse({ client }, `Advance refund of ₹${adjustAmt} processed`));
    } else {
      throw createValidationError('Invalid adjustment action type');
    }
  }),

  // Record an expense against client/project
  createClientExpense: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');

    const {
      title,
      category,
      amount,
      expenseDate,
      paymentMethod,
      paymentStatus,
      project,
      vendorName,
      description,
      bankAccountId,
    } = req.body;

    if (!title || !title.trim()) throw createValidationError('Expense title is required');
    const expAmt = Number(amount);
    if (!expAmt || expAmt <= 0) throw createValidationError('Valid amount is required');

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
    }

    let projectDoc = null;
    if (project && mongoose.Types.ObjectId.isValid(project)) {
      projectDoc = await Project.findById(project);
    }

    const newExpense = await Expense.create({
      title: title.trim(),
      category: category || 'Client Operations',
      categoryType: 'Client Expenses',
      department: 'Finance',
      amount: expAmt,
      currency: 'INR',
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      paymentStatus: paymentStatus || 'Paid',
      client: client._id,
      clientName: client.name,
      project: projectDoc?._id || null,
      projectName: projectDoc?.name || '',
      vendorName: vendorName || '',
      bankAccount: bankAccount?._id || null,
      receiptNumber: `EXP-${Date.now().toString().slice(-6)}`,
      notes: description || '',
      recordedBy: req.user?.userId || null,
    });

    if (newExpense.paymentStatus === 'Paid' && bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    await logAudit({
      action: 'Client Expense Recorded',
      entityType: 'Expense',
      entityId: newExpense._id,
      reference: newExpense.receiptNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: expAmt,
      reason: `Client expense "${newExpense.title}" of ₹${expAmt.toLocaleString('en-IN')} recorded for ${client.name}`,
    });

    res.status(201).json(createdResponse(newExpense, 'Client expense recorded successfully'));
  }),

  // Send payment reminder for overdue invoices
  sendClientReminder: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');

    const overdueInvoices = await Invoice.find({
      $or: [{ client: client._id }, { clientName: client.name }],
      balance: { $gt: 0 },
      status: { $in: ['Overdue', 'Sent', 'Partially Paid'] },
    });

    const totalOverdue = overdueInvoices.reduce((s, i) => s + (Number(i.balance) || 0), 0);
    const invoiceNumbers = overdueInvoices.map((i) => i.invoiceNumber).join(', ');

    // Log follow-up recovery
    if (overdueInvoices.length > 0) {
      for (const inv of overdueInvoices) {
        inv.recovery = inv.recovery || { notes: [], followUps: [] };
        inv.recovery.notes = inv.recovery.notes || [];
        inv.recovery.notes.push({
          date: new Date(),
          followUpBy: getUserName(req.user),
          note: `Automated payment reminder sent for ₹${inv.balance} outstanding.`,
        });
        inv.recovery.lastFollowUp = new Date();
        await inv.save();
      }
    }

    await logAudit({
      action: 'Payment Reminder Sent',
      entityType: 'Client',
      entityId: client._id,
      reference: client.clientCode,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: totalOverdue,
      reason: `Payment reminder sent to ${client.email} for invoices: ${invoiceNumbers || 'None'}`,
    });

    res.json(
      successResponse(
        { client, overdueInvoicesCount: overdueInvoices.length, totalOverdue },
        `Payment reminder sent to ${client.name} (${client.email}) for ${overdueInvoices.length} invoices`
      )
    );
  }),
  listProjects: asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.client && mongoose.Types.ObjectId.isValid(req.query.client)) {
      filter.clientId = req.query.client;
    }
    const projects = await Project.find(filter)
      .populate('clientId', 'name company clientCode')
      .populate('owner', 'firstName lastName')
      .sort({ createdAt: -1 });

    res.json(successResponse(projects, 'Projects retrieved'));
  }),

  listProposals: asyncHandler(async (req, res) => {
    // Auto-update expired proposals where validUntil has passed and status is Sent or Pending Approval
    const now = new Date();
    await Proposal.updateMany(
      {
        validUntil: { $ne: null, $lt: now },
        status: { $in: ['Sent', 'Pending Approval'] },
      },
      { $set: { status: 'Expired' } }
    );

    const proposals = await Proposal.find()
      .populate('client', 'name email company gstin phone address clientCode')
      .populate('project', 'name status')
      .populate('convertedInvoice', 'invoiceNumber issueDate status amount paidAmount balance')
      .populate('createdBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    let awaitingResponse = 0;
    let accepted = 0;
    let totalQuotedValue = 0;

    proposals.forEach((p) => {
      totalQuotedValue += Number(p.total) || 0;
      if (p.status === 'Sent' || p.status === 'Pending Approval') {
        awaitingResponse += 1;
      }
      if (p.status === 'Accepted' || p.status === 'Converted to Invoice') {
        accepted += 1;
      }
    });

    const summary = {
      totalProposals: proposals.length,
      awaitingResponse,
      accepted,
      totalQuotedValue: Math.round(totalQuotedValue * 100) / 100,
    };

    res.json(successResponse({ summary, proposals }, 'Proposals retrieved'));
  }),

  getProposalDetails: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id)
      .populate('client', 'name email company phone gstin billingAddress address clientCode')
      .populate('project', 'name status startDate dueDate')
      .populate('convertedInvoice', 'invoiceNumber issueDate dueDate amount paidAmount balance status')
      .populate('createdBy', 'firstName lastName email')
      .populate('approval.approvedBy', 'firstName lastName email');

    if (!prop) throw createNotFoundError('Proposal / Quotation not found');

    // Fetch audit history for this proposal
    const auditHistory = await FinanceAudit.find({
      $or: [
        { entityId: prop._id },
        { reference: prop.proposalNumber },
      ],
    }).sort({ timestamp: -1 });

    res.json(successResponse({ proposal: prop, auditHistory }, 'Proposal details retrieved'));
  }),

  createProposal: asyncHandler(async (req, res) => {
    const {
      client,
      clientName,
      clientCompany,
      clientEmail,
      clientPhone,
      clientAddress,
      clientGstin,
      project,
      projectName,
      title,
      items,
      tax,
      discount,
      validUntil,
      proposalDate,
      commercialTerms,
      notes,
      status,
      taxType,
      cgst,
      sgst,
      igst,
    } = req.body;

    let finalClientName = (clientName || '').trim();
    let finalCompany = clientCompany || '';
    let finalEmail = clientEmail || '';
    let finalPhone = clientPhone || '';
    let finalAddress = clientAddress || '';
    let finalGstin = clientGstin || '';

    // If client ID provided, pull missing fields from client master
    if (client && mongoose.Types.ObjectId.isValid(client)) {
      const cDoc = await Client.findById(client);
      if (cDoc) {
        if (!finalClientName) finalClientName = cDoc.name;
        if (!finalCompany) finalCompany = cDoc.company || '';
        if (!finalEmail) finalEmail = cDoc.email || '';
        if (!finalPhone) finalPhone = cDoc.phone || '';
        if (!finalAddress) finalAddress = cDoc.billingAddress || cDoc.address || '';
        if (!finalGstin) finalGstin = cDoc.gstin || '';
      }
    }

    if (!finalClientName) {
      throw createValidationError('Client name is required');
    }

    if (!Array.isArray(items) || items.length === 0) {
      throw createValidationError('At least one line item is required in the proposal');
    }

    // Generate unique proposal number
    const count = await Proposal.countDocuments();
    const currentYear = new Date().getFullYear();
    let proposalNumber = `PROP-${currentYear}-${String(count + 1).padStart(4, '0')}`;
    let exists = await Proposal.findOne({ proposalNumber });
    let increment = 1;
    while (exists) {
      proposalNumber = `PROP-${currentYear}-${String(count + 1 + increment).padStart(4, '0')}`;
      exists = await Proposal.findOne({ proposalNumber });
      increment++;
    }

    const newProp = new Proposal({
      proposalNumber,
      version: 1,
      title: title?.trim() || 'Commercial Quotation',
      client: client && mongoose.Types.ObjectId.isValid(client) ? client : null,
      clientName: finalClientName,
      clientCompany: finalCompany,
      clientEmail: finalEmail,
      clientPhone: finalPhone,
      clientAddress: finalAddress,
      clientGstin: finalGstin,
      project: project && mongoose.Types.ObjectId.isValid(project) ? project : null,
      projectName: projectName || '',
      items,
      tax: Number(tax) || 0,
      taxType: taxType || 'INTRA_STATE',
      cgst: Number(cgst) || 0,
      sgst: Number(sgst) || 0,
      igst: Number(igst) || 0,
      discount: Number(discount) || 0,
      proposalDate: proposalDate ? new Date(proposalDate) : new Date(),
      validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      commercialTerms: commercialTerms || {},
      notes: notes || '',
      createdBy: req.user?.userId || null,
      createdByName: getUserName(req.user),
      status: status || 'Draft',
    });

    await newProp.save();

    await logAudit({
      action: 'Proposal Created',
      entityType: 'Invoice',
      entityId: newProp._id,
      reference: newProp.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      newValue: newProp.toJSON(),
      amount: newProp.total,
      reason: `Proposal created in status ${newProp.status}`,
    });

    res.status(201).json(createdResponse(newProp, 'Proposal created successfully'));
  }),

  updateProposal: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id);
    if (!prop) throw createNotFoundError('Proposal not found');

    if (prop.status === 'Converted to Invoice') {
      throw createValidationError('Cannot modify a proposal that has already been converted to an invoice');
    }

    const {
      title,
      client,
      clientName,
      clientCompany,
      clientEmail,
      clientPhone,
      clientAddress,
      clientGstin,
      project,
      projectName,
      items,
      tax,
      taxType,
      cgst,
      sgst,
      igst,
      discount,
      proposalDate,
      validUntil,
      commercialTerms,
      notes,
      status,
    } = req.body;

    if (title !== undefined) prop.title = title.trim();
    if (client !== undefined) prop.client = client && mongoose.Types.ObjectId.isValid(client) ? client : null;
    if (clientName) prop.clientName = clientName.trim();
    if (clientCompany !== undefined) prop.clientCompany = clientCompany;
    if (clientEmail !== undefined) prop.clientEmail = clientEmail;
    if (clientPhone !== undefined) prop.clientPhone = clientPhone;
    if (clientAddress !== undefined) prop.clientAddress = clientAddress;
    if (clientGstin !== undefined) prop.clientGstin = clientGstin;
    if (project !== undefined) prop.project = project && mongoose.Types.ObjectId.isValid(project) ? project : null;
    if (projectName !== undefined) prop.projectName = projectName;
    if (Array.isArray(items) && items.length > 0) prop.items = items;
    if (tax !== undefined) prop.tax = Number(tax) || 0;
    if (taxType !== undefined) prop.taxType = taxType;
    if (cgst !== undefined) prop.cgst = Number(cgst) || 0;
    if (sgst !== undefined) prop.sgst = Number(sgst) || 0;
    if (igst !== undefined) prop.igst = Number(igst) || 0;
    if (discount !== undefined) prop.discount = Number(discount) || 0;
    if (proposalDate) prop.proposalDate = new Date(proposalDate);
    if (validUntil) prop.validUntil = new Date(validUntil);
    if (commercialTerms) prop.commercialTerms = { ...prop.commercialTerms, ...commercialTerms };
    if (notes !== undefined) prop.notes = notes;
    if (status && status !== prop.status) prop.status = status;

    await prop.save();

    await logAudit({
      action: 'Proposal Updated',
      entityType: 'Invoice',
      entityId: prop._id,
      reference: prop.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: prop.total,
      reason: 'Proposal details updated',
    });

    res.json(successResponse(prop, 'Proposal updated successfully'));
  }),

  approveProposal: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id);
    if (!prop) throw createNotFoundError('Proposal not found');

    const { decision, comments } = req.body; // decision: 'Approved' | 'Rejected'
    const isApproved = decision === 'Approved';

    prop.approval = {
      status: isApproved ? 'Approved' : 'Rejected',
      approvedBy: req.user?.userId || null,
      approvedByName: getUserName(req.user),
      approvalDate: new Date(),
      comments: comments || '',
    };

    if (isApproved) {
      prop.status = 'Sent'; // Ready and approved to proceed
    } else {
      prop.status = 'Draft'; // Returned for revisions
    }

    await prop.save();

    await logAudit({
      action: isApproved ? 'Proposal Approved' : 'Proposal Approval Rejected',
      entityType: 'Invoice',
      entityId: prop._id,
      reference: prop.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: prop.total,
      reason: comments || (isApproved ? 'Proposal approved by Finance Head' : 'Proposal returned for revision'),
    });

    res.json(successResponse(prop, `Proposal ${isApproved ? 'approved' : 'returned for changes'}`));
  }),

  sendProposal: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id);
    if (!prop) throw createNotFoundError('Proposal not found');

    const { recipientEmail, customMessage } = req.body;
    const targetEmail = recipientEmail || prop.clientEmail;

    prop.status = 'Sent';
    prop.sentAt = new Date();
    prop.sentTo = targetEmail || 'Client';

    await prop.save();

    let emailSent = false;
    let emailError = null;

    if (targetEmail) {
      try {
        await sendProposalEmail(targetEmail, prop, prop.clientName, 'Aasha SM Technologies', customMessage);
        emailSent = true;
      } catch (err) {
        console.warn('Email dispatch warning (SMTP might not be configured):', err.message);
        emailError = err.message;
      }
    }

    await logAudit({
      action: 'Proposal Sent',
      entityType: 'Invoice',
      entityId: prop._id,
      reference: prop.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: prop.total,
      reason: `Quotation sent to ${prop.sentTo}${emailSent ? ' via SMTP' : ''}`,
    });

    res.json(successResponse({ proposal: prop, emailSent, emailError }, 'Proposal marked as sent'));
  }),

  recordProposalClientResponse: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id);
    if (!prop) throw createNotFoundError('Proposal not found');

    const { status, responseDate, contactPerson, reason, notes, nextFollowUpDate } = req.body;

    if (!['Accepted', 'Rejected', 'Changes Requested', 'Awaiting Response'].includes(status)) {
      throw createValidationError('Invalid client response status');
    }

    prop.clientResponse = {
      status,
      responseDate: responseDate ? new Date(responseDate) : new Date(),
      contactPerson: contactPerson || prop.clientName,
      reason: reason || '',
      notes: notes || '',
    };

    if (status === 'Accepted') {
      prop.status = 'Accepted';
    } else if (status === 'Rejected') {
      prop.status = 'Rejected';
    } else if (status === 'Changes Requested') {
      prop.status = 'Draft';
    }

    if (notes || nextFollowUpDate) {
      prop.followUps.push({
        date: new Date(),
        followUpBy: getUserName(req.user),
        status: status === 'Accepted' ? 'Accepted' : status === 'Rejected' ? 'Rejected' : 'Followed Up',
        nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
        note: notes || `Client response: ${status}`,
      });
    }

    await prop.save();

    await logAudit({
      action: `Proposal Response: ${status}`,
      entityType: 'Invoice',
      entityId: prop._id,
      reference: prop.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: prop.total,
      reason: reason || `Client response recorded: ${status}`,
    });

    res.json(successResponse(prop, `Client response '${status}' recorded successfully`));
  }),

  duplicateProposal: asyncHandler(async (req, res) => {
    const source = await Proposal.findById(req.params.id);
    if (!source) throw createNotFoundError('Source proposal not found');

    const count = await Proposal.countDocuments();
    const currentYear = new Date().getFullYear();
    let proposalNumber = `PROP-${currentYear}-${String(count + 1).padStart(4, '0')}`;
    let exists = await Proposal.findOne({ proposalNumber });
    let increment = 1;
    while (exists) {
      proposalNumber = `PROP-${currentYear}-${String(count + 1 + increment).padStart(4, '0')}`;
      exists = await Proposal.findOne({ proposalNumber });
      increment++;
    }

    const cloned = new Proposal({
      proposalNumber,
      version: 1,
      title: `Copy of ${source.title || 'Quotation'}`,
      client: source.client,
      clientName: source.clientName,
      clientCompany: source.clientCompany,
      clientEmail: source.clientEmail,
      clientPhone: source.clientPhone,
      clientAddress: source.clientAddress,
      clientGstin: source.clientGstin,
      project: source.project,
      projectName: source.projectName,
      items: source.items.map((it) => ({
        name: it.name,
        description: it.description,
        qty: it.qty,
        unit: it.unit,
        rate: it.rate,
        discount: it.discount,
        taxRate: it.taxRate,
        taxAmount: it.taxAmount,
        amount: it.amount,
      })),
      tax: source.tax,
      discount: source.discount,
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      commercialTerms: source.commercialTerms || {},
      notes: source.notes,
      createdBy: req.user?.userId,
      createdByName: getUserName(req.user),
      status: 'Draft',
    });

    await cloned.save();

    await logAudit({
      action: 'Proposal Duplicated',
      entityType: 'Invoice',
      entityId: cloned._id,
      reference: cloned.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: cloned.total,
      reason: `Duplicated from ${source.proposalNumber}`,
    });

    res.status(201).json(createdResponse(cloned, 'Proposal duplicated as new draft'));
  }),

  reviseProposal: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id);
    if (!prop) throw createNotFoundError('Proposal not found');

    const { reason, items, title, commercialTerms, validUntil, status, tax, discount, taxType, cgst, sgst, igst } = req.body;

    // Snapshot current version
    prop.revisions.push({
      version: prop.version || 1,
      revisedAt: new Date(),
      revisedBy: getUserName(req.user),
      reason: reason || 'Commercial terms or item revision',
      total: prop.total,
      itemsCount: prop.items.length,
      snapshot: prop.toJSON(),
    });

    prop.version = (prop.version || 1) + 1;
    if (title) prop.title = title.trim();
    if (Array.isArray(items) && items.length > 0) prop.items = items;
    if (tax !== undefined) prop.tax = Number(tax) || 0;
    if (discount !== undefined) prop.discount = Number(discount) || 0;
    if (taxType !== undefined) prop.taxType = taxType;
    if (cgst !== undefined) prop.cgst = Number(cgst) || 0;
    if (sgst !== undefined) prop.sgst = Number(sgst) || 0;
    if (igst !== undefined) prop.igst = Number(igst) || 0;
    if (commercialTerms) prop.commercialTerms = { ...prop.commercialTerms, ...commercialTerms };
    if (validUntil) prop.validUntil = new Date(validUntil);
    prop.status = status || 'Draft';
    prop.clientResponse = { status: 'Awaiting Response', responseDate: null, contactPerson: '', reason: '', notes: '' };
    prop.approval = { status: 'Not Required', approvedBy: null, approvedByName: '', approvalDate: null, comments: '' };

    await prop.save();

    await logAudit({
      action: 'Proposal Revised',
      entityType: 'Invoice',
      entityId: prop._id,
      reference: prop.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: prop.total,
      reason: `Created revision v${prop.version}: ${reason || 'Terms updated'}`,
    });

    res.json(successResponse(prop, `Proposal revision v${prop.version} created`));
  }),

  convertToInvoice: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id);
    if (!prop) throw createNotFoundError('Proposal not found');

    if (prop.status === 'Converted to Invoice' || prop.convertedInvoice) {
      throw createValidationError(`Proposal ${prop.proposalNumber} has already been converted to an invoice`);
    }

    if (prop.status !== 'Accepted') {
      throw createValidationError(`Proposal ${prop.proposalNumber} must be in 'Accepted' status to convert to invoice. Current status: '${prop.status}'.`);
    }

    const invCount = await Invoice.countDocuments();
    const currentYear = new Date().getFullYear();
    const invoiceNumber = `INV-${currentYear}-${String(invCount + 1).padStart(4, '0')}`;

    const newInvoice = await Invoice.create({
      user: req.user?.userId,
      invoiceNumber,
      client: prop.client,
      clientName: prop.clientName,
      address: prop.clientAddress || '',
      gstin: prop.clientGstin || '',
      mobileNo: prop.clientPhone || '',
      email: prop.clientEmail || '',
      project: prop.project,
      proposal: prop._id,
      issueDate: new Date(),
      dueDate: prop.validUntil || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      amount: prop.taxableAmount || prop.subtotal,
      subtotal: prop.subtotal,
      discount: prop.discount || 0,
      taxType: prop.taxType === 'INTER_STATE' || prop.igst > 0 ? 'IGST' : 'GST',
      cgst: prop.taxType === 'INTER_STATE' ? 0 : (prop.cgst || Math.round((prop.tax / 2) * 100) / 100),
      sgst: prop.taxType === 'INTER_STATE' ? 0 : (prop.sgst || Math.round((prop.tax / 2) * 100) / 100),
      igst: prop.taxType === 'INTER_STATE' ? (prop.igst || prop.tax) : (prop.igst || 0),
      totalTax: prop.tax || 0,
      total: prop.total,
      qty: prop.items.reduce((s, it) => s + (Number(it.qty) || 1), 0),
      items: prop.items.map((it) => ({
        name: it.name || '',
        description: it.description,
        qty: it.qty,
        unit: it.unit || 'Unit',
        rate: it.rate,
        discount: it.discount || 0,
        taxRate: it.taxRate || 18,
        taxAmount: it.taxAmount || 0,
        amount: it.amount,
      })),
      status: 'Sent',
      paymentTerms: prop.commercialTerms?.paymentTerms || 'Net 30',
      paymentInstructions: prop.commercialTerms?.paymentMilestones ? `Milestones: ${prop.commercialTerms.paymentMilestones}` : '',
      clientNotes: prop.commercialTerms?.clientNotes || '',
      internalNotes: '',
      description: prop.title ? `${prop.title} (Quotation ${prop.proposalNumber})` : `Generated from Proposal ${prop.proposalNumber}`,
    });

    prop.status = 'Converted to Invoice';
    prop.convertedInvoice = newInvoice._id;
    await prop.save();

    await logAudit({
      action: 'Proposal Converted to Invoice',
      entityType: 'Invoice',
      entityId: newInvoice._id,
      reference: newInvoice.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: newInvoice.amount,
      reason: `Converted from Proposal ${prop.proposalNumber}`,
    });

    res.json(successResponse({ proposal: prop, invoice: newInvoice }, 'Proposal successfully converted to invoice'));
  }),

  cancelProposal: asyncHandler(async (req, res) => {
    const prop = await Proposal.findById(req.params.id);
    if (!prop) throw createNotFoundError('Proposal not found');

    if (prop.status === 'Converted to Invoice') {
      throw createValidationError('Cannot cancel a proposal that has already been converted to an active invoice');
    }

    const { reason } = req.body;
    prop.status = 'Cancelled';
    if (reason) {
      prop.notes = (prop.notes ? prop.notes + '\n' : '') + `Cancellation reason: ${reason}`;
    }

    await prop.save();

    await logAudit({
      action: 'Proposal Cancelled',
      entityType: 'Invoice',
      entityId: prop._id,
      reference: prop.proposalNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: prop.total,
      reason: reason || 'Proposal cancelled by user',
    });

    res.json(successResponse(prop, 'Proposal cancelled successfully'));
  }),

  // ==========================================
  // ==========================================
  // 4. INVOICES & RECEIVABLES WORKSPACE
  // ==========================================
  listInvoices: asyncHandler(async (req, res) => {
    const { search, status, client, startDate, endDate, paymentStatus } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }

    if (client && client !== 'All' && mongoose.Types.ObjectId.isValid(client)) {
      filter.client = client;
    }

    if (paymentStatus && paymentStatus !== 'All') {
      if (paymentStatus === 'Unpaid') {
        filter.paidAmount = { $lte: 0 };
        filter.balance = { $gt: 0 };
      } else if (paymentStatus === 'Partially Paid') {
        filter.paidAmount = { $gt: 0 };
        filter.balance = { $gt: 0 };
      } else if (paymentStatus === 'Paid') {
        filter.balance = { $lte: 0 };
      }
    }

    if (startDate || endDate) {
      filter.issueDate = {};
      if (startDate) filter.issueDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.issueDate.$lte = end;
      }
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { clientName: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
      ];
    }

    // 1. Fetch Invoices
    const invoices = await Invoice.find(filter)
      .populate('client', 'name email company phone gstin')
      .populate('project', 'name')
      .populate('proposal', 'proposalNumber title version')
      .populate('user', 'firstName lastName email')
      .populate('paymentHistory.bankAccount', 'bankName accountName')
      .sort({ issueDate: -1, createdAt: -1 });

    // 2. Dynamically Evaluate Overdue Status
    const now = new Date();
    for (const inv of invoices) {
      if (
        inv.status !== 'Cancelled' &&
        inv.status !== 'Draft' &&
        inv.status !== 'Pending Approval' &&
        inv.status !== 'Paid' &&
        inv.status !== 'Credited'
      ) {
        if (inv.dueDate && new Date(inv.dueDate) < now && (Number(inv.balance) || 0) > 0) {
          if (inv.status !== 'Overdue') {
            inv.status = 'Overdue';
            await Invoice.findByIdAndUpdate(inv._id, { status: 'Overdue' });
          }
        }
      }
    }

    // 3. Compute Real Authoritative Metrics for KPI Cards
    const allInvoices = await Invoice.find({}).lean();
    let totalInvoiced = 0;
    let totalInvoicedCount = 0;
    let outstanding = 0;
    let outstandingCount = 0;
    let overdue = 0;
    let overdueCount = 0;
    let paymentsReceived = 0;
    let draftCount = 0;
    let draftValue = 0;
    let pendingApprovalCount = 0;
    let approvedCount = 0;
    let issuedCount = 0;
    let sentCount = 0;
    let partiallyPaidCount = 0;
    let partiallyPaidBalance = 0;
    let paidCount = 0;
    let cancelledCount = 0;
    let creditedCount = 0;

    for (const inv of allInvoices) {
      const tot = Number(inv.total) || (Number(inv.amount) || 0) + (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0) - (Number(inv.discount) || 0);
      const paid = Number(inv.paidAmount) || 0;
      const bal = inv.balance !== undefined ? Number(inv.balance) : Math.max(0, tot - paid);

      if (inv.status === 'Draft') {
        draftCount += 1;
        draftValue += tot;
      } else if (inv.status === 'Pending Approval') {
        pendingApprovalCount += 1;
        draftValue += tot;
      } else if (inv.status === 'Approved') {
        approvedCount += 1;
        totalInvoiced += tot;
        totalInvoicedCount += 1;
      } else if (inv.status === 'Issued') {
        issuedCount += 1;
        totalInvoiced += tot;
        totalInvoicedCount += 1;
      } else if (inv.status === 'Sent') {
        sentCount += 1;
        totalInvoiced += tot;
        totalInvoicedCount += 1;
      } else if (inv.status === 'Partially Paid') {
        partiallyPaidCount += 1;
        partiallyPaidBalance += bal;
        totalInvoiced += tot;
        totalInvoicedCount += 1;
      } else if (inv.status === 'Paid') {
        paidCount += 1;
        totalInvoiced += tot;
        totalInvoicedCount += 1;
      } else if (inv.status === 'Cancelled') {
        cancelledCount += 1;
      } else if (inv.status === 'Credited') {
        creditedCount += 1;
      }

      if (inv.status !== 'Cancelled') {
        paymentsReceived += paid;

        if (bal > 0 && inv.status !== 'Draft' && inv.status !== 'Pending Approval') {
          outstanding += bal;
          outstandingCount += 1;

          if (inv.dueDate && new Date(inv.dueDate) < now) {
            overdue += bal;
            overdueCount += 1;
          }
        }
      }
    }

    const summary = {
      totalInvoiced: Math.round(totalInvoiced * 100) / 100,
      totalInvoicedCount,
      outstanding: Math.round(outstanding * 100) / 100,
      outstandingCount,
      overdue: Math.round(overdue * 100) / 100,
      overdueCount,
      paymentsReceived: Math.round(paymentsReceived * 100) / 100,
      draftCount,
      draftValue: Math.round(draftValue * 100) / 100,
      pendingApprovalCount,
      approvedCount,
      issuedCount,
      sentCount,
      partiallyPaidCount,
      partiallyPaidBalance: Math.round(partiallyPaidBalance * 100) / 100,
      paidCount,
      cancelledCount,
      creditedCount,
    };

    res.json(successResponse({ summary, invoices }, 'Invoices retrieved successfully with summary metrics'));
  }),

  getInvoiceDetails: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id)
      .populate('client', 'name email company phone gstin address city state')
      .populate('project', 'name client')
      .populate('proposal', 'proposalNumber title version total subtotal validUntil')
      .populate('user', 'firstName lastName email')
      .populate('paymentHistory.bankAccount', 'bankName accountName accountNumber ifscCode')
      .populate('paymentHistory.recordedBy', 'firstName lastName')
      .populate('creditNotes.issuedBy', 'firstName lastName');

    if (!inv) throw createNotFoundError('Invoice not found');

    const auditLogs = await FinanceAudit.find({
      entityType: 'Invoice',
      entityId: inv._id,
    }).sort({ timestamp: -1 });

    res.json(successResponse({ invoice: inv, auditLogs }, 'Invoice details retrieved successfully'));
  }),

  createInvoice: asyncHandler(async (req, res) => {
    const {
      client,
      clientName,
      project,
      proposal,
      mobileNo,
      email,
      gstin,
      address,
      issueDate,
      dueDate,
      paymentTerms,
      paymentInstructions,
      clientNotes,
      internalNotes,
      status,
      items,
      discount,
      taxType,
    } = req.body;

    if (!clientName || !String(clientName).trim()) {
      throw createValidationError('Client name is required');
    }

    const itemsList = Array.isArray(items) && items.length > 0 ? items : [
      { name: 'Professional IT Services', description: '', qty: 1, unit: 'Unit', rate: Number(req.body.amount) || 0, discount: 0, taxRate: 18, taxAmount: 0, amount: Number(req.body.amount) || 0 }
    ];

    // Compute line amounts and taxes server-side
    let calculatedSubtotal = 0;
    let calculatedItemDiscounts = 0;
    let calculatedTaxTotal = 0;

    const validatedItems = itemsList.map((item) => {
      const q = Math.max(0, Number(item.qty) || 1);
      const r = Math.max(0, Number(item.rate) || 0);
      const d = Math.max(0, Math.min(100, Number(item.discount) || 0));
      const tRate = Math.max(0, Number(item.taxRate) || 0);

      const lineBase = q * r;
      const lineDiscAmt = Math.round((lineBase * (d / 100)) * 100) / 100;
      const taxableLine = lineBase - lineDiscAmt;
      const lineTax = Math.round((taxableLine * (tRate / 100)) * 100) / 100;
      const lineTotal = Math.round((taxableLine + lineTax) * 100) / 100;

      calculatedSubtotal += taxableLine;
      calculatedItemDiscounts += lineDiscAmt;
      calculatedTaxTotal += lineTax;

      return {
        name: item.name || 'Service Item',
        description: item.description || '',
        qty: q,
        unit: item.unit || 'Unit',
        rate: r,
        discount: d,
        taxRate: tRate,
        taxAmount: lineTax,
        amount: lineTotal,
      };
    });

    const invDiscount = Math.max(0, Number(discount) || 0);
    const selectedTaxType = taxType === 'IGST' ? 'IGST' : 'GST';

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (selectedTaxType === 'IGST') {
      igst = Math.round(calculatedTaxTotal * 100) / 100;
    } else {
      cgst = Math.round((calculatedTaxTotal / 2) * 100) / 100;
      sgst = Math.round((calculatedTaxTotal / 2) * 100) / 100;
    }

    const grandTotal = Math.max(0, Math.round((calculatedSubtotal + calculatedTaxTotal - invDiscount) * 100) / 100);

    let invoiceNumber = req.body.invoiceNumber;
    if (!invoiceNumber) {
      const currentYear = new Date().getFullYear();
      const prefix = `INV-${currentYear}-`;
      const lastInvoice = await Invoice.findOne({ invoiceNumber: { $regex: `^${prefix}` } }).sort({ createdAt: -1 });
      let seq = 1;
      if (lastInvoice && lastInvoice.invoiceNumber) {
        const parts = lastInvoice.invoiceNumber.split('-');
        const lastNum = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(lastNum)) seq = lastNum + 1;
      } else {
        const count = await Invoice.countDocuments();
        seq = count + 1;
      }
      invoiceNumber = `${prefix}${String(seq).padStart(4, '0')}`;
    }

    const parsedIssueDate = issueDate ? new Date(issueDate) : new Date();
    const parsedDueDate = dueDate ? new Date(dueDate) : new Date(parsedIssueDate.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (parsedDueDate < parsedIssueDate) {
      throw createValidationError('Due date cannot be earlier than invoice issue date');
    }

    const validStatuses = ['Draft', 'Pending Approval', 'Approved', 'Issued', 'Sent'];
    const initialStatus = validStatuses.includes(status) ? status : 'Draft';

    const approvalData = initialStatus === 'Pending Approval'
      ? {
          status: 'Pending',
          submittedBy: req.user?.userId || null,
          submittedByName: getUserName(req.user),
          submittedAt: new Date(),
        }
      : initialStatus === 'Approved'
      ? {
          status: 'Approved',
          approvedBy: req.user?.userId || null,
          approvedByName: getUserName(req.user),
          approvedAt: new Date(),
        }
      : { status: 'Not Required' };

    const newInvoice = await Invoice.create({
      user: req.user?.userId,
      invoiceNumber,
      client: client && mongoose.Types.ObjectId.isValid(client) ? client : null,
      clientName: clientName.trim(),
      project: project && mongoose.Types.ObjectId.isValid(project) ? project : null,
      proposal: proposal && mongoose.Types.ObjectId.isValid(proposal) ? proposal : null,
      mobileNo: mobileNo || '',
      email: email || '',
      gstin: gstin || '',
      address: address || '',
      issueDate: parsedIssueDate,
      dueDate: parsedDueDate,
      amount: Math.round(calculatedSubtotal * 100) / 100,
      subtotal: Math.round(calculatedSubtotal * 100) / 100,
      discount: invDiscount,
      taxType: selectedTaxType,
      cgst,
      sgst,
      igst,
      totalTax: Math.round(calculatedTaxTotal * 100) / 100,
      total: grandTotal,
      balance: grandTotal,
      paidAmount: 0,
      qty: 1,
      items: validatedItems,
      milestones: Array.isArray(req.body.milestones) ? req.body.milestones : [],
      paymentTerms: paymentTerms || 'Net 30',
      paymentInstructions: paymentInstructions || '',
      clientNotes: clientNotes || '',
      internalNotes: internalNotes || '',
      status: initialStatus,
      approval: approvalData,
      sentAt: initialStatus === 'Sent' ? new Date() : null,
      description: req.body.description || `Invoice for ${clientName}`,
    });

    // If linked to proposal, update proposal conversion
    if (proposal && mongoose.Types.ObjectId.isValid(proposal)) {
      await Proposal.findByIdAndUpdate(proposal, {
        status: 'Converted to Invoice',
        convertedInvoice: newInvoice._id,
      });
    }

    await logAudit({
      action: 'Invoice Created',
      entityType: 'Invoice',
      entityId: newInvoice._id,
      reference: newInvoice.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      newValue: newInvoice.toJSON(),
      amount: newInvoice.total,
      reason: `Created ${initialStatus} invoice for ${clientName}`,
    });

    res.status(201).json(createdResponse(newInvoice, 'Invoice created successfully in Atlas'));
  }),

  updateInvoice: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (inv.status === 'Paid' || inv.status === 'Cancelled') {
      throw createValidationError(`Cannot edit an invoice with status ${inv.status}`);
    }

    const {
      client,
      clientName,
      project,
      mobileNo,
      email,
      gstin,
      address,
      issueDate,
      dueDate,
      paymentTerms,
      paymentInstructions,
      clientNotes,
      internalNotes,
      status,
      items,
      milestones,
      discount,
      taxType,
    } = req.body;

    const previousValue = inv.toJSON();

    if (clientName) inv.clientName = clientName.trim();
    if (client && mongoose.Types.ObjectId.isValid(client)) inv.client = client;
    if (project && mongoose.Types.ObjectId.isValid(project)) inv.project = project;
    if (mobileNo !== undefined) inv.mobileNo = mobileNo;
    if (email !== undefined) inv.email = email;
    if (gstin !== undefined) inv.gstin = gstin;
    if (address !== undefined) inv.address = address;
    if (issueDate) inv.issueDate = new Date(issueDate);
    if (dueDate) {
      const parsedDue = new Date(dueDate);
      if (parsedDue < inv.issueDate) {
        throw createValidationError('Due date cannot be earlier than invoice issue date');
      }
      inv.dueDate = parsedDue;
    }
    if (paymentTerms !== undefined) inv.paymentTerms = paymentTerms;
    if (paymentInstructions !== undefined) inv.paymentInstructions = paymentInstructions;
    if (clientNotes !== undefined) inv.clientNotes = clientNotes;
    if (internalNotes !== undefined) inv.internalNotes = internalNotes;
    if (status) inv.status = status;
    if (Array.isArray(milestones)) inv.milestones = milestones;

    if (Array.isArray(items) && items.length > 0) {
      let calculatedSubtotal = 0;
      let calculatedTaxTotal = 0;

      inv.items = items.map((item) => {
        const q = Math.max(0, Number(item.qty) || 1);
        const r = Math.max(0, Number(item.rate) || 0);
        const d = Math.max(0, Math.min(100, Number(item.discount) || 0));
        const tRate = Math.max(0, Number(item.taxRate) || 0);

        const lineBase = q * r;
        const lineDiscAmt = Math.round((lineBase * (d / 100)) * 100) / 100;
        const taxableLine = lineBase - lineDiscAmt;
        const lineTax = Math.round((taxableLine * (tRate / 100)) * 100) / 100;
        const lineTotal = Math.round((taxableLine + lineTax) * 100) / 100;

        calculatedSubtotal += taxableLine;
        calculatedTaxTotal += lineTax;

        return {
          name: item.name || 'Service Item',
          description: item.description || '',
          qty: q,
          unit: item.unit || 'Unit',
          rate: r,
          discount: d,
          taxRate: tRate,
          taxAmount: lineTax,
          amount: lineTotal,
        };
      });

      const invDiscount = Math.max(0, Number(discount !== undefined ? discount : inv.discount) || 0);
      const selectedTaxType = (taxType || inv.taxType) === 'IGST' ? 'IGST' : 'GST';

      inv.subtotal = Math.round(calculatedSubtotal * 100) / 100;
      inv.amount = inv.subtotal;
      inv.discount = invDiscount;
      inv.taxType = selectedTaxType;
      inv.totalTax = Math.round(calculatedTaxTotal * 100) / 100;

      if (selectedTaxType === 'IGST') {
        inv.igst = inv.totalTax;
        inv.cgst = 0;
        inv.sgst = 0;
      } else {
        inv.cgst = Math.round((inv.totalTax / 2) * 100) / 100;
        inv.sgst = Math.round((inv.totalTax / 2) * 100) / 100;
        inv.igst = 0;
      }

      inv.total = Math.max(0, Math.round((inv.subtotal + inv.totalTax - invDiscount) * 100) / 100);
      inv.balance = Math.max(0, Math.round((inv.total - (inv.paidAmount || 0)) * 100) / 100);
    }

    await inv.save();

    await logAudit({
      action: 'Invoice Updated',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      previousValue,
      newValue: inv.toJSON(),
      amount: inv.total,
      reason: req.body.updateReason || 'Updated invoice details',
    });

    res.json(successResponse(inv, 'Invoice updated successfully'));
  }),

  approveInvoice: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    inv.approval = {
      status: 'Approved',
      approvedBy: req.user?.userId || null,
      approvedByName: getUserName(req.user),
      approvedAt: new Date(),
      rejectionReason: '',
    };
    inv.status = 'Approved';
    await inv.save();

    await logAudit({
      action: 'Invoice Approved',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: inv.total,
      reason: req.body.comments || 'Invoice approved by finance governance',
    });

    res.json(successResponse(inv, 'Invoice approved and ready for issue'));
  }),

  issueInvoice: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (inv.status === 'Cancelled') {
      throw createValidationError('Cannot issue a cancelled invoice');
    }
    if (inv.status === 'Paid') {
      throw createValidationError('Invoice is already paid');
    }
    if (inv.status === 'Issued' || inv.status === 'Sent') {
      throw createValidationError(`Invoice is already ${inv.status.toLowerCase()}`);
    }

    if (inv.approval?.status === 'Pending') {
      throw createValidationError('Invoice is currently pending approval. Please approve before issuing.');
    }
    if (inv.approval?.status === 'Rejected') {
      throw createValidationError('Invoice was rejected by governance. Please revise and get approval before issuing.');
    }

    inv.status = 'Issued';
    if (req.body.issueDate) {
      inv.issueDate = new Date(req.body.issueDate);
    }
    await inv.save();

    await logAudit({
      action: 'Invoice Issued',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: inv.total,
      reason: req.body.notes || 'Invoice formally issued by finance',
    });

    res.json(successResponse(inv, 'Invoice formally issued successfully'));
  }),

  rejectInvoice: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    const { reason } = req.body;
    inv.approval = {
      status: 'Rejected',
      approvedBy: req.user?.userId || null,
      approvedByName: getUserName(req.user),
      approvedAt: new Date(),
      rejectionReason: reason || 'Returned for revisions',
    };
    inv.status = 'Draft';
    await inv.save();

    await logAudit({
      action: 'Invoice Rejected',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: inv.total,
      reason: reason || 'Invoice rejected by approver',
    });

    res.json(successResponse(inv, 'Invoice returned to draft for revision'));
  }),

  sendInvoice: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id).populate('client');
    if (!inv) throw createNotFoundError('Invoice not found');

    if (inv.status === 'Draft' || inv.status === 'Pending Approval') {
      throw createValidationError(`Cannot send an invoice with status '${inv.status}'. Please approve and issue the invoice first.`);
    }

    const recipientEmail = req.body.recipientEmail || inv.email || inv.client?.email;
    const customMessage = req.body.customMessage || '';

    if (inv.status !== 'Partially Paid' && inv.status !== 'Paid' && inv.status !== 'Cancelled') {
      inv.status = 'Sent';
    }
    inv.sentAt = new Date();
    await inv.save();

    let emailSent = false;
    if (recipientEmail) {
      try {
        await sendInvoiceEmail(
          recipientEmail,
          inv,
          inv.clientName,
          'Aasha SM Technologies'
        );
        emailSent = true;
      } catch (err) {
        console.error('Invoice dispatch notice:', err.message);
      }
    }

    await logAudit({
      action: 'Invoice Sent',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: inv.total,
      reason: emailSent
        ? `Invoice formally sent and emailed to ${recipientEmail}`
        : 'Invoice marked as sent to client',
    });

    res.json(
      successResponse(
        { invoice: inv, emailSent, recipientEmail },
        emailSent ? 'Invoice emailed to client successfully' : 'Invoice marked as sent to client'
      )
    );
  }),

  recordInvoicePayment: asyncHandler(async (req, res) => {
    const { amount, paymentMethod, transactionReference, paymentDate, bankAccountId, notes } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    const payAmount = Number(amount);
    if (!payAmount || payAmount <= 0) {
      throw createValidationError('Payment amount must be greater than 0');
    }

    const currentBalance = Number(inv.balance) || 0;
    if (payAmount > currentBalance + 0.01) {
      throw createValidationError(`Payment amount (${payAmount}) cannot exceed outstanding balance (${currentBalance})`);
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
      if (!bankAccount.isActive) throw createValidationError('Selected Bank Account is inactive');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const currentYear = new Date().getFullYear();
    const paymentNumber = `PAY-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;
    const receiptNumber = `RCPT-${currentYear}-${String(payCount + 1).padStart(4, '0')}`;

    // 1. Create Transaction in Payment collection
    const payment = await Payment.create({
      paymentNumber,
      receiptNumber,
      transactionType: 'Income',
      entryType: 'Credit',
      category: 'Client Payment',
      source: 'Client',
      invoice: inv._id,
      client: inv.client,
      clientName: inv.clientName,
      project: inv.project,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: payAmount,
      currency: inv.currency || 'INR',
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference || `UTR-${Date.now()}`,
      status: 'Completed',
      notes: notes || `Payment received for Invoice ${inv.invoiceNumber}`,
      recordedBy: req.user?.userId || null,
    });

    // 2. Update Invoice
    inv.paidAmount = Math.round(((Number(inv.paidAmount) || 0) + payAmount) * 100) / 100;
    inv.paymentHistory.push({
      payment: payment._id,
      paymentNumber: payment.paymentNumber,
      receiptNumber,
      amount: payAmount,
      paymentDate: payment.paymentDate,
      paymentMethod: payment.paymentMethod,
      transactionReference: payment.transactionReference,
      bankAccount: bankAccount?._id || null,
      recordedBy: req.user?.userId || null,
    });

    await inv.save();

    // 3. Recalculate Bank Balance
    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    // 4. Audit Log
    await logAudit({
      action: 'Payment Recorded',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payAmount,
      reason: `Client payment of ₹${payAmount.toLocaleString('en-IN')} recorded via ${payment.paymentMethod}. Receipt #${receiptNumber}`,
    });

    res.json(
      successResponse(
        { invoice: inv, payment, receiptNumber, updatedBankBalance: bankAccount?.currentBalance },
        `Payment of ₹${payAmount.toLocaleString('en-IN')} recorded successfully. Receipt #${receiptNumber} generated.`
      )
    );
  }),

  createCreditNote: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    const { amount, taxAdjusted, reason, notes } = req.body;
    const creditAmt = Number(amount);
    if (!creditAmt || creditAmt <= 0) {
      throw createValidationError('Credit note amount must be greater than 0');
    }

    const currentBalance = Number(inv.balance) || 0;
    if (creditAmt > currentBalance + 0.01) {
      throw createValidationError(`Credit note amount (₹${creditAmt}) cannot exceed outstanding balance (₹${currentBalance})`);
    }

    const cnCount = (inv.creditNotes || []).length + 1;
    const creditNoteNumber = `CN-${new Date().getFullYear()}-${inv.invoiceNumber.slice(-4)}-${String(cnCount).padStart(2, '0')}`;

    const newCreditNote = {
      creditNoteNumber,
      date: new Date(),
      amount: creditAmt,
      taxAdjusted: Number(taxAdjusted) || 0,
      reason: reason || 'Adjustment / Credit Note',
      notes: notes || '',
      issuedBy: req.user?.userId || null,
      issuedByName: getUserName(req.user),
    };

    inv.creditNotes = inv.creditNotes || [];
    inv.creditNotes.push(newCreditNote);

    await inv.save();

    await logAudit({
      action: 'Credit Note Created',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: creditNoteNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: creditAmt,
      reason: reason || 'Credit Note issued against invoice',
    });

    res.json(successResponse({ invoice: inv, creditNote: newCreditNote }, 'Credit note created successfully'));
  }),

  cancelInvoice: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (inv.paidAmount > 0) {
      throw createValidationError('Cannot cancel an invoice with recorded payments. Reverse payments first or issue a credit note.');
    }

    const { reason } = req.body;
    if (!reason || !String(reason).trim()) {
      throw createValidationError('Cancellation reason is mandatory');
    }

    inv.status = 'Cancelled';
    inv.balance = 0;
    inv.internalNotes = (inv.internalNotes ? inv.internalNotes + '\n' : '') + `[Cancelled on ${new Date().toLocaleDateString('en-IN')}]: ${reason}`;
    await inv.save();

    await logAudit({
      action: 'Invoice Cancelled',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: inv.total,
      reason: reason || 'Invoice cancelled by authorized finance head',
    });

    res.json(successResponse(inv, 'Invoice cancelled successfully'));
  }),

  duplicateInvoice: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    const invCount = await Invoice.countDocuments();
    const newInvoiceNumber = `INV-${new Date().getFullYear()}-${String(invCount + 101).padStart(4, '0')}`;

    const clonedInvoice = await Invoice.create({
      user: req.user?.userId,
      invoiceNumber: newInvoiceNumber,
      client: inv.client,
      clientName: inv.clientName,
      project: inv.project,
      mobileNo: inv.mobileNo,
      email: inv.email,
      gstin: inv.gstin,
      address: inv.address,
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      amount: inv.amount,
      subtotal: inv.subtotal,
      discount: inv.discount,
      taxType: inv.taxType,
      cgst: inv.cgst,
      sgst: inv.sgst,
      igst: inv.igst,
      totalTax: inv.totalTax,
      total: inv.total,
      balance: inv.total,
      paidAmount: 0,
      qty: 1,
      items: (inv.items || []).map((it) => ({
        name: it.name,
        description: it.description,
        qty: it.qty,
        unit: it.unit,
        rate: it.rate,
        discount: it.discount,
        taxRate: it.taxRate,
        taxAmount: it.taxAmount,
        amount: it.amount,
      })),
      paymentTerms: inv.paymentTerms,
      paymentInstructions: inv.paymentInstructions,
      clientNotes: inv.clientNotes,
      internalNotes: `Duplicated from ${inv.invoiceNumber}`,
      status: 'Draft',
      approval: { status: 'Not Required' },
      description: inv.description,
    });

    await logAudit({
      action: 'Invoice Duplicated',
      entityType: 'Invoice',
      entityId: clonedInvoice._id,
      reference: newInvoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: clonedInvoice.total,
      reason: `Duplicated from Invoice ${inv.invoiceNumber}`,
    });

    res.status(201).json(createdResponse(clonedInvoice, `Invoice duplicated as draft ${newInvoiceNumber}`));
  }),

  // ==========================================
  // 5. PAYMENT RECOVERY MANAGEMENT MODULE
  // ==========================================
  listRecovery: asyncHandler(async (req, res) => {
    const { search, client, status, owner, priority, agingFilter } = req.query;

    // Fetch all non-draft, non-cancelled invoices or cases actively tracked in recovery
    const filter = {
      status: { $nin: ['Draft', 'Pending Approval', 'Cancelled'] },
    };

    if (client && mongoose.Types.ObjectId.isValid(client)) {
      filter.client = client;
    }
    if (owner && mongoose.Types.ObjectId.isValid(owner)) {
      filter['recovery.owner'] = owner;
    }
    if (priority && priority !== 'All') {
      filter['recovery.priority'] = priority;
    }
    if (status && status !== 'All') {
      if (status === 'Closed') {
        filter['recovery.status'] = 'Closed';
      } else if (status === 'Disputed') {
        filter['recovery.status'] = 'Disputed / On Hold';
      } else {
        filter['recovery.status'] = status;
      }
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { clientName: { $regex: q, $options: 'i' } },
        { clientEmail: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
        { 'recovery.ownerName': { $regex: q, $options: 'i' } },
      ];
    }

    const allInvoices = await Invoice.find(filter)
      .populate('client', 'name email phone company')
      .populate('recovery.owner', 'firstName lastName email')
      .populate('recovery.followUps.assignedTo', 'firstName lastName email')
      .sort({ dueDate: 1, createdAt: -1 });

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Compute live metrics across database records
    let totalOutstanding = 0;
    let overdueAmount = 0;
    let dueSoonAmount = 0;
    let followUpsDue = 0;
    let promiseToPayTotal = 0;

    const aging = {
      notDue: 0,
      days1_30: 0,
      days31_60: 0,
      days61_90: 0,
      days90Plus: 0,
    };

    allInvoices.forEach((inv) => {
      const bal = Number(inv.balance) || 0;
      if (bal > 0) {
        totalOutstanding += bal;

        const due = inv.dueDate ? new Date(inv.dueDate) : null;
        if (due) {
          if (due < startOfToday) {
            overdueAmount += bal;
            const diffDays = Math.floor((startOfToday - due) / (1000 * 60 * 60 * 24));
            if (diffDays <= 30) aging.days1_30 += bal;
            else if (diffDays <= 60) aging.days31_60 += bal;
            else if (diffDays <= 90) aging.days61_90 += bal;
            else aging.days90Plus += bal;
          } else {
            aging.notDue += bal;
            const next7Days = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);
            if (due <= next7Days) {
              dueSoonAmount += bal;
            }
          }
        }

        // Check if follow-up is due
        const nextFup = inv.recovery?.nextFollowUp ? new Date(inv.recovery.nextFollowUp) : null;
        if (
          inv.recovery?.status !== 'Closed' &&
          (inv.recovery?.status === 'Follow-up Required' || (nextFup && nextFup <= endOfToday))
        ) {
          followUpsDue += 1;
        }

        // Check active promise to pay
        if (
          inv.recovery?.promiseToPay?.status === 'Active' &&
          (inv.recovery.promiseToPay.amount || 0) > 0
        ) {
          promiseToPayTotal += Number(inv.recovery.promiseToPay.amount) || 0;
        }
      }
    });

    // Calculate actual collected amount this period from Payment collection
    const paymentsThisMonth = await Payment.find({
      paymentDate: { $gte: startOfMonth },
    });
    const collectedPeriod = paymentsThisMonth.reduce(
      (sum, p) => sum + (Number(p.amount) || 0),
      0
    );

    // Fetch team members eligible for assignment
    const teamMembers = await User.find(
      {
        isActive: { $ne: false },
        $or: [
          { department: 'Finance' },
          { role: { $in: ['admin', 'super_admin'] } },
        ],
      },
      'firstName lastName email department role'
    ).sort({ firstName: 1 });

    // Apply client aging filter if requested
    let filteredInvoices = allInvoices;
    if (agingFilter && agingFilter !== 'All') {
      filteredInvoices = allInvoices.filter((inv) => {
        const bal = Number(inv.balance) || 0;
        if (bal <= 0) return false;
        const due = inv.dueDate ? new Date(inv.dueDate) : null;
        if (!due) return false;
        const diffDays = Math.floor((startOfToday - due) / (1000 * 60 * 60 * 24));
        if (agingFilter === 'notDue') return due >= startOfToday;
        if (agingFilter === 'days1_30') return diffDays >= 1 && diffDays <= 30;
        if (agingFilter === 'days31_60') return diffDays >= 31 && diffDays <= 60;
        if (agingFilter === 'days61_90') return diffDays >= 61 && diffDays <= 90;
        if (agingFilter === 'days90Plus') return diffDays > 90;
        return true;
      });
    }

    res.json(
      successResponse(
        {
          summary: {
            totalOutstanding: Math.round(totalOutstanding * 100) / 100,
            overdueAmount: Math.round(overdueAmount * 100) / 100,
            dueSoonAmount: Math.round(dueSoonAmount * 100) / 100,
            collectedPeriod: Math.round(collectedPeriod * 100) / 100,
            followUpsDue,
            promiseToPay: Math.round(promiseToPayTotal * 100) / 100,
            totalCases: allInvoices.length,
          },
          aging: {
            notDue: Math.round(aging.notDue * 100) / 100,
            days1_30: Math.round(aging.days1_30 * 100) / 100,
            days31_60: Math.round(aging.days31_60 * 100) / 100,
            days61_90: Math.round(aging.days61_90 * 100) / 100,
            days90Plus: Math.round(aging.days90Plus * 100) / 100,
          },
          invoices: filteredInvoices,
          teamMembers,
        },
        'Payment recovery cases retrieved successfully'
      )
    );
  }),

  getRecoveryDetails: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id)
      .populate('client', 'name email phone company billingAddress taxId')
      .populate('recovery.owner', 'firstName lastName email department')
      .populate('recovery.followUps.assignedTo', 'firstName lastName email')
      .populate('recovery.followUps.followUpById', 'firstName lastName email');

    if (!inv) throw createNotFoundError('Invoice not found');

    const payments = await Payment.find({ invoice: inv._id }).sort({ paymentDate: -1 });
    const auditLogs = await FinanceAudit.find({ entityId: inv._id }).sort({ timestamp: -1 });

    res.json(
      successResponse(
        {
          invoice: inv,
          payments,
          auditLogs,
        },
        'Recovery case details retrieved successfully'
      )
    );
  }),

  addRecoveryFollowUp: asyncHandler(async (req, res) => {
    const {
      contactMethod,
      contactedPerson,
      outcome,
      clientResponse,
      note,
      promisedAmount,
      promisedDate,
      nextFollowUpDate,
      assignedTo,
      status,
    } = req.body;

    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (!note || !String(note).trim()) {
      throw createValidationError('Follow-up note is required');
    }

    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }
    if (!Array.isArray(inv.recovery.followUps)) inv.recovery.followUps = [];
    if (!Array.isArray(inv.recovery.notes)) inv.recovery.notes = [];

    const now = new Date();
    inv.recovery.lastFollowUp = now;

    if (nextFollowUpDate) {
      inv.recovery.nextFollowUp = new Date(nextFollowUpDate);
    }

    // Handle outcome: Promise to Pay
    if (outcome === 'Promise to pay' && promisedAmount && Number(promisedAmount) > 0) {
      if (inv.recovery.promiseToPay && inv.recovery.promiseToPay.status === 'Active') {
        if (!Array.isArray(inv.recovery.promiseToPay.history)) {
          inv.recovery.promiseToPay.history = [];
        }
        inv.recovery.promiseToPay.history.push({
          amount: inv.recovery.promiseToPay.amount,
          promisedDate: inv.recovery.promiseToPay.promisedDate,
          status: 'Revised',
          archivedAt: now,
          commitment: inv.recovery.promiseToPay.commitment,
        });
      }

      inv.recovery.promiseToPay = {
        amount: Number(promisedAmount),
        promisedDate: promisedDate ? new Date(promisedDate) : new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
        commitment: clientResponse || note.trim(),
        status: 'Active',
        recordedBy: req.user?.userId || null,
        recordedByName: getUserName(req.user),
        recordedAt: now,
        notes: note.trim(),
        history: inv.recovery.promiseToPay?.history || [],
      };
      inv.recovery.promiseToPayDate = inv.recovery.promiseToPay.promisedDate;
      inv.recovery.status = 'Promise to Pay';
    } else if (outcome === 'Dispute raised') {
      inv.recovery.dispute = {
        isDisputed: true,
        category: 'Dispute Raised in Follow-up',
        reason: note.trim(),
        dateRaised: now,
        status: 'Open',
        assignedTo: assignedTo && mongoose.Types.ObjectId.isValid(assignedTo) ? assignedTo : inv.recovery.owner,
        assignedToName: inv.recovery.ownerName,
      };
      inv.recovery.status = 'Disputed / On Hold';
    } else if (outcome === 'Payment received') {
      inv.recovery.status = inv.balance === 0 ? 'Recovered' : 'Partially Recovered';
    } else if (status) {
      inv.recovery.status = status;
    } else if (inv.recovery.status === 'Not Started' || inv.recovery.status === 'Follow-up Required') {
      inv.recovery.status = 'Contacted';
    }

    if (assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)) {
      inv.recovery.owner = assignedTo;
      const u = await User.findById(assignedTo);
      if (u) inv.recovery.ownerName = getUserName(u);
    }

    const followUpEntry = {
      date: now,
      contactMethod: contactMethod || 'Call',
      contactedPerson: contactedPerson ? contactedPerson.trim() : '',
      outcome: outcome || 'Connected',
      clientResponse: clientResponse ? clientResponse.trim() : '',
      note: note.trim(),
      promisedAmount: Number(promisedAmount) || 0,
      promisedDate: promisedDate ? new Date(promisedDate) : null,
      nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
      assignedTo: assignedTo && mongoose.Types.ObjectId.isValid(assignedTo) ? assignedTo : null,
    };

    inv.recovery.followUps.push(followUpEntry);
    inv.recovery.notes.push({
      date: now,
      note: `[${followUpEntry.contactMethod}] ${followUpEntry.outcome}: ${note.trim()}`,
      followUpBy: getUserName(req.user),
    });

    await inv.save();

    await logAudit({
      action: 'Recovery Follow-up Logged',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Follow-up via ${followUpEntry.contactMethod} (${followUpEntry.outcome}). Status: ${inv.recovery.status}. Note: ${note.trim()}`,
    });

    res.json(successResponse(inv, 'Recovery follow-up logged successfully'));
  }),

  scheduleRecoveryFollowUp: asyncHandler(async (req, res) => {
    const { nextFollowUpDate, priority, assignedTo, instructions, activityType } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (!nextFollowUpDate) {
      throw createValidationError('Scheduled follow-up date is required');
    }

    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }

    inv.recovery.nextFollowUp = new Date(nextFollowUpDate);
    if (priority) inv.recovery.priority = priority;

    if (assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)) {
      inv.recovery.owner = assignedTo;
      const u = await User.findById(assignedTo);
      if (u) inv.recovery.ownerName = getUserName(u);
    }

    if (inv.recovery.status === 'Not Started') {
      inv.recovery.status = 'Follow-up Required';
    }

    const scheduledDateFmt = new Date(nextFollowUpDate).toLocaleString('en-IN');
    const noteText = instructions
      ? `Scheduled ${activityType || 'Follow-up'} for ${scheduledDateFmt}: ${instructions.trim()}`
      : `Scheduled ${activityType || 'Follow-up'} for ${scheduledDateFmt}`;

    inv.recovery.followUps.push({
      date: new Date(),
      contactMethod: activityType || 'Other',
      outcome: 'Follow-up required',
      note: noteText,
      nextFollowUpDate: new Date(nextFollowUpDate),
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
      assignedTo: inv.recovery.owner,
    });

    await inv.save();

    await logAudit({
      action: 'Recovery Follow-up Scheduled',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Follow-up scheduled for ${scheduledDateFmt} (Priority: ${inv.recovery.priority})`,
    });

    res.json(successResponse(inv, 'Follow-up successfully scheduled'));
  }),

  recordPromiseToPay: asyncHandler(async (req, res) => {
    const { amount, promisedDate, commitment, notes } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    const promisedVal = Number(amount);
    if (!promisedVal || promisedVal <= 0) {
      throw createValidationError('A valid promised amount is required');
    }
    if (!promisedDate) {
      throw createValidationError('Promised payment date is required');
    }

    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }

    const now = new Date();
    if (inv.recovery.promiseToPay && inv.recovery.promiseToPay.status === 'Active') {
      if (!Array.isArray(inv.recovery.promiseToPay.history)) {
        inv.recovery.promiseToPay.history = [];
      }
      inv.recovery.promiseToPay.history.push({
        amount: inv.recovery.promiseToPay.amount,
        promisedDate: inv.recovery.promiseToPay.promisedDate,
        status: 'Revised',
        archivedAt: now,
        commitment: inv.recovery.promiseToPay.commitment,
      });
    }

    inv.recovery.promiseToPay = {
      amount: promisedVal,
      promisedDate: new Date(promisedDate),
      commitment: commitment ? commitment.trim() : `Client promised to pay ₹${promisedVal.toLocaleString('en-IN')}`,
      status: 'Active',
      recordedBy: req.user?.userId || null,
      recordedByName: getUserName(req.user),
      recordedAt: now,
      notes: notes ? notes.trim() : '',
      history: inv.recovery.promiseToPay?.history || [],
    };
    inv.recovery.promiseToPayDate = new Date(promisedDate);
    inv.recovery.status = 'Promise to Pay';

    inv.recovery.followUps.push({
      date: now,
      contactMethod: 'Other',
      outcome: 'Promise to pay',
      note: `Recorded Promise to Pay of ₹${promisedVal.toLocaleString('en-IN')} by ${new Date(promisedDate).toLocaleDateString('en-IN')}. Notes: ${notes || 'None'}`,
      promisedAmount: promisedVal,
      promisedDate: new Date(promisedDate),
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    await inv.save();

    await logAudit({
      action: 'Promise to Pay Recorded',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: promisedVal,
      reason: `Client committed to pay ₹${promisedVal.toLocaleString('en-IN')} on ${new Date(promisedDate).toLocaleDateString('en-IN')}`,
    });

    res.json(successResponse(inv, 'Promise to Pay recorded successfully'));
  }),

  revisePromiseToPay: asyncHandler(async (req, res) => {
    const { status, newAmount, newDate, reason } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (!inv.recovery?.promiseToPay) {
      throw createValidationError('No active Promise to Pay to revise');
    }

    const now = new Date();
    if (!Array.isArray(inv.recovery.promiseToPay.history)) {
      inv.recovery.promiseToPay.history = [];
    }

    inv.recovery.promiseToPay.history.push({
      amount: inv.recovery.promiseToPay.amount,
      promisedDate: inv.recovery.promiseToPay.promisedDate,
      status: inv.recovery.promiseToPay.status,
      archivedAt: now,
      reason: reason || 'Commitment status revised',
    });

    if (newAmount && newDate) {
      inv.recovery.promiseToPay.amount = Number(newAmount);
      inv.recovery.promiseToPay.promisedDate = new Date(newDate);
      inv.recovery.promiseToPay.status = 'Active';
      inv.recovery.promiseToPayDate = new Date(newDate);
      inv.recovery.status = 'Promise to Pay';
    } else if (status) {
      inv.recovery.promiseToPay.status = status;
      if (status === 'Missed') {
        inv.recovery.status = 'Follow-up Required';
      } else if (status === 'Cancelled') {
        inv.recovery.status = 'Follow-up Required';
      }
    }

    inv.recovery.followUps.push({
      date: now,
      contactMethod: 'Other',
      outcome: 'Follow-up required',
      note: `Promise to pay revised (${status || 'Updated'}): ${reason || 'Commitment updated'}`,
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    await inv.save();

    await logAudit({
      action: 'Promise to Pay Revised',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Promise status set to ${inv.recovery.promiseToPay.status}. Reason: ${reason || 'None'}`,
    });

    res.json(successResponse(inv, 'Promise to Pay revised successfully'));
  }),

  assignRecoveryOwner: asyncHandler(async (req, res) => {
    const { ownerId, notes } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (!ownerId || !mongoose.Types.ObjectId.isValid(ownerId)) {
      throw createValidationError('Valid recovery owner user ID is required');
    }

    const assignedUser = await User.findById(ownerId);
    if (!assignedUser) throw createNotFoundError('User not found');

    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }
    if (!Array.isArray(inv.recovery.assignmentHistory)) {
      inv.recovery.assignmentHistory = [];
    }

    const prevOwnerName = inv.recovery.ownerName || 'Unassigned';
    inv.recovery.owner = assignedUser._id;
    inv.recovery.ownerName = getUserName(assignedUser);

    inv.recovery.assignmentHistory.push({
      owner: assignedUser._id,
      ownerName: getUserName(assignedUser),
      assignedAt: new Date(),
      assignedBy: getUserName(req.user),
      notes: notes ? notes.trim() : '',
    });

    await inv.save();

    await logAudit({
      action: 'Recovery Case Reassigned',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      previousValue: prevOwnerName,
      newValue: getUserName(assignedUser),
      reason: `Recovery owner assigned to ${getUserName(assignedUser)}. Note: ${notes || 'None'}`,
    });

    res.json(successResponse(inv, 'Recovery owner assigned successfully'));
  }),

  recordDispute: asyncHandler(async (req, res) => {
    const { category, reason, notes } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (!reason || !String(reason).trim()) {
      throw createValidationError('Dispute reason is required');
    }

    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }

    const now = new Date();
    inv.recovery.dispute = {
      isDisputed: true,
      category: category || 'Billing / Scope Dispute',
      reason: reason.trim(),
      dateRaised: now,
      assignedTo: inv.recovery.owner || req.user?.userId || null,
      assignedToName: inv.recovery.ownerName || getUserName(req.user),
      status: 'Open',
      resolutionNotes: notes ? notes.trim() : '',
    };
    inv.recovery.status = 'Disputed / On Hold';

    inv.recovery.followUps.push({
      date: now,
      contactMethod: 'Other',
      outcome: 'Dispute raised',
      note: `Dispute flagged (${category || 'General'}): ${reason.trim()}`,
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    await inv.save();

    await logAudit({
      action: 'Receivable Dispute Flagged',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Invoice flagged as Disputed: ${reason.trim()} (${category || 'General'})`,
    });

    res.json(successResponse(inv, 'Dispute recorded and case placed on hold'));
  }),

  resolveDispute: asyncHandler(async (req, res) => {
    const { resolutionNotes, actionTaken } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (!inv.recovery?.dispute?.isDisputed) {
      throw createValidationError('No active dispute found for this invoice');
    }

    const now = new Date();
    inv.recovery.dispute.status = 'Resolved';
    inv.recovery.dispute.isDisputed = false;
    inv.recovery.dispute.resolutionNotes = resolutionNotes ? resolutionNotes.trim() : 'Dispute resolved';
    inv.recovery.dispute.resolvedDate = now;
    inv.recovery.dispute.resolvedBy = req.user?.userId || null;
    inv.recovery.dispute.resolvedByName = getUserName(req.user);

    inv.recovery.status = inv.balance === 0 ? 'Recovered' : 'Follow-up Required';

    inv.recovery.followUps.push({
      date: now,
      contactMethod: 'Other',
      outcome: 'Follow-up required',
      note: `Dispute Resolved: ${resolutionNotes ? resolutionNotes.trim() : 'Resolved'} (Action: ${actionTaken || 'None'})`,
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    await inv.save();

    await logAudit({
      action: 'Receivable Dispute Resolved',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Dispute resolved. Status restored to ${inv.recovery.status}. Notes: ${resolutionNotes || 'None'}`,
    });

    res.json(successResponse(inv, 'Dispute resolved successfully'));
  }),

  sendRecoveryReminder: asyncHandler(async (req, res) => {
    const { recipientEmail, reminderType, message } = req.body;
    const inv = await Invoice.findById(req.params.id).populate('client');
    if (!inv) throw createNotFoundError('Invoice not found');

    const emailTo = recipientEmail || inv.clientEmail || inv.client?.email;
    if (!emailTo) {
      throw createValidationError('No recipient email address available for this client');
    }

    const noteMessage = message
      ? message.trim()
      : `Payment reminder (${reminderType || 'Follow-up'}) sent for outstanding balance of ₹${(inv.balance || 0).toLocaleString('en-IN')}`;

    try {
      await sendInvoiceEmail(emailTo, {
        ...inv.toObject(),
        clientNotes: `${reminderType ? `[${reminderType}] ` : ''}${noteMessage}`,
      });
    } catch (err) {
      console.warn('Reminder email dispatch issue (continuing log):', err.message);
    }

    const now = new Date();
    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }

    inv.recovery.lastFollowUp = now;
    inv.recovery.followUps.push({
      date: now,
      contactMethod: 'Email',
      outcome: 'Follow-up required',
      contactedPerson: emailTo,
      note: `Dispatched ${reminderType || 'Payment Reminder'} to ${emailTo}. Message: ${noteMessage}`,
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    await inv.save();

    await logAudit({
      action: 'Payment Recovery Reminder Dispatched',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Reminder sent to ${emailTo} (${reminderType || 'Payment Reminder'})`,
    });

    res.json(successResponse(inv, 'Payment reminder dispatched successfully'));
  }),

  recordRecoveryPayment: asyncHandler(async (req, res) => {
    const {
      amount,
      paymentMethod,
      transactionReference,
      bankAccountId,
      paymentDate,
      notes,
    } = req.body;

    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    const paymentAmount = Number(amount);
    if (!paymentAmount || paymentAmount <= 0) {
      throw createValidationError('Payment amount must be greater than 0');
    }

    const currentBalance = inv.balance !== undefined ? Number(inv.balance) : Math.max(0, (Number(inv.amount) || 0) - (Number(inv.paidAmount) || 0));
    if (paymentAmount > currentBalance) {
      throw createValidationError(
        `Payment amount (₹${paymentAmount.toLocaleString('en-IN')}) exceeds current balance due (₹${currentBalance.toLocaleString('en-IN')})`
      );
    }

    const paymentDateObj = paymentDate ? new Date(paymentDate) : new Date();

    const payment = await Payment.create({
      invoice: inv._id,
      client: inv.client,
      amount: paymentAmount,
      paymentDate: paymentDateObj,
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference ? transactionReference.trim() : `PAY-${Date.now().toString().slice(-6)}`,
      status: 'Completed',
      notes: notes ? notes.trim() : 'Payment allocated via Recovery Management',
      bankAccount: bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId) ? bankAccountId : null,
      recordedBy: req.user?.userId || null,
      recordedByName: getUserName(req.user),
    });

    inv.paidAmount = (Number(inv.paidAmount) || 0) + paymentAmount;
    if (!Array.isArray(inv.paymentHistory)) inv.paymentHistory = [];
    inv.paymentHistory.push({
      paymentId: payment._id,
      amount: paymentAmount,
      date: paymentDateObj,
      method: payment.paymentMethod,
      reference: payment.transactionReference,
    });

    // Check if there is an active Promise to Pay and update fulfillment
    if (inv.recovery?.promiseToPay && inv.recovery.promiseToPay.status === 'Active') {
      const promisedVal = Number(inv.recovery.promiseToPay.amount) || 0;
      if (paymentAmount >= promisedVal) {
        inv.recovery.promiseToPay.status = 'Fulfilled';
      } else {
        inv.recovery.promiseToPay.status = 'Partially Fulfilled';
      }
    }

    // Update recovery status
    const remainingAfter = Math.max(0, currentBalance - paymentAmount);
    if (remainingAfter === 0) {
      inv.recovery.status = 'Recovered';
    } else {
      inv.recovery.status = 'Partially Recovered';
    }

    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }
    inv.recovery.lastFollowUp = new Date();
    inv.recovery.followUps.push({
      date: new Date(),
      contactMethod: 'Other',
      outcome: 'Payment received',
      note: `Payment of ₹${paymentAmount.toLocaleString('en-IN')} received via ${payment.paymentMethod} (Ref: ${payment.transactionReference}). Remaining balance: ₹${remainingAfter.toLocaleString('en-IN')}`,
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    // Update bank balance
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      const bank = await BankAccount.findById(bankAccountId);
      if (bank) {
        bank.currentBalance = (Number(bank.currentBalance) || 0) + paymentAmount;
        bank.transactions = bank.transactions || [];
        bank.transactions.push({
          date: paymentDateObj,
          type: 'Credit',
          amount: paymentAmount,
          description: `Payment for Invoice ${inv.invoiceNumber} (Recovery)`,
          reference: payment.transactionReference,
          balanceAfter: bank.currentBalance,
        });
        await bank.save();
      }
    }

    await inv.save();

    await logAudit({
      action: 'Payment Allocated (Recovery)',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: paymentAmount,
      reason: `Recovery payment allocated of ₹${paymentAmount.toLocaleString('en-IN')}. New balance: ₹${remainingAfter.toLocaleString('en-IN')}`,
    });

    res.status(201).json(
      createdResponse(
        { invoice: inv, payment },
        'Payment successfully recorded and allocated'
      )
    );
  }),

  closeRecoveryCase: asyncHandler(async (req, res) => {
    const { closureReason } = req.body;
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if (!closureReason || !String(closureReason).trim()) {
      throw createValidationError('Closure reason is required to close a recovery case');
    }

    const now = new Date();
    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }

    inv.recovery.caseClosure = {
      isClosed: true,
      closedAt: now,
      closedBy: req.user?.userId || null,
      closedByName: getUserName(req.user),
      closureReason: closureReason.trim(),
    };
    inv.recovery.status = 'Closed';

    inv.recovery.followUps.push({
      date: now,
      contactMethod: 'Other',
      outcome: 'Other',
      note: `Case Closed: ${closureReason.trim()}`,
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    await inv.save();

    await logAudit({
      action: 'Recovery Case Closed',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Case closed. Reason: ${closureReason.trim()}`,
    });

    res.json(successResponse(inv, 'Recovery case closed successfully'));
  }),

  reopenRecoveryCase: asyncHandler(async (req, res) => {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw createNotFoundError('Invoice not found');

    if ((Number(inv.balance) || 0) <= 0) {
      throw createValidationError('Cannot reopen a fully paid invoice');
    }

    const now = new Date();
    if (!inv.recovery) {
      inv.recovery = { followUps: [], notes: [], assignmentHistory: [] };
    }

    inv.recovery.caseClosure = {
      isClosed: false,
      closedAt: null,
      closedBy: null,
      closedByName: '',
      closureReason: '',
    };
    inv.recovery.status = 'Follow-up Required';

    inv.recovery.followUps.push({
      date: now,
      contactMethod: 'Other',
      outcome: 'Follow-up required',
      note: 'Recovery case reopened for active follow-up',
      followUpBy: getUserName(req.user),
      followUpById: req.user?.userId || null,
    });

    await inv.save();

    await logAudit({
      action: 'Recovery Case Reopened',
      entityType: 'Invoice',
      entityId: inv._id,
      reference: inv.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Case reopened for invoice ${inv.invoiceNumber}`,
    });

    res.json(successResponse(inv, 'Recovery case successfully reopened'));
  }),

  getRecoveryTeamMembers: asyncHandler(async (req, res) => {
    const users = await User.find(
      {
        isActive: { $ne: false },
        $or: [
          { department: 'Finance' },
          { role: { $in: ['admin', 'super_admin'] } },
        ],
      },
      'firstName lastName email department role'
    ).sort({ firstName: 1 });

    res.json(successResponse(users, 'Recovery team members retrieved'));
  }),

  // ==========================================
  // 6. EXPENSES MANAGEMENT CONTROLLERS
  // ==========================================
  getExpenseOverview: asyncHandler(async (req, res) => {
    const { period = 'month', startDate, endDate } = req.query;
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), 1);
    let end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    if (period === 'today') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === 'week') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      start = new Date(now.setDate(diff));
      start.setHours(0, 0, 0, 0);
      end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000 + 86399999);
    } else if (period === 'quarter') {
      const q = Math.floor(now.getMonth() / 3);
      start = new Date(now.getFullYear(), q * 3, 1);
      end = new Date(now.getFullYear(), (q + 1) * 3, 0, 23, 59, 59, 999);
    } else if (period === 'year') {
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    }

    if (startDate) start = new Date(startDate);
    if (endDate) end = new Date(new Date(endDate).setHours(23, 59, 59, 999));

    const [allExpenses, allVendorBills, allDebitPayments, allRecurringPlans, allPaymentRequests] = await Promise.all([
      Expense.find().populate('vendor', 'companyName').populate('employee', 'firstName lastName email').populate('bankAccount', 'accountName bankName'),
      VendorBill.find().populate('vendor', 'companyName'),
      Payment.find({ transactionType: 'Expense' }),
      RecurringExpensePlan.find(),
      PaymentRequest.find({ paymentType: 'Employee' }),
    ]);

    const periodExpenses = allExpenses.filter((e) => {
      const d = new Date(e.expenseDate || e.createdAt);
      return d >= start && d <= end;
    });

    const periodPayments = allDebitPayments.filter((p) => {
      const d = new Date(p.paymentDate || p.createdAt);
      return d >= start && d <= end && p.status === 'Completed';
    });

    const totalExpenses =
      allExpenses.reduce((sum, e) => sum + (Number(e.paidAmount) || (e.paymentStatus === 'Paid' ? Number(e.amount) || 0 : 0)), 0) +
      allVendorBills.reduce((sum, b) => sum + (Number(b.paidAmount) || 0), 0);

    const expensesThisMonth =
      periodExpenses.reduce((sum, e) => sum + (Number(e.paidAmount) || (e.paymentStatus === 'Paid' ? Number(e.amount) || 0 : 0)), 0) +
      periodPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const pendingExpenses = allExpenses.filter((e) => e.paymentStatus === 'Pending');
    const pendingBills = allVendorBills.filter((b) => b.approvalStatus === 'Pending');
    const pendingApprovalCount = pendingExpenses.length + pendingBills.length;
    const pendingApprovalAmount =
      pendingExpenses.reduce((sum, e) => sum + (Number(e.total) || Number(e.amount) || 0), 0) +
      pendingBills.reduce((sum, b) => sum + (Number(b.totalAmount) || Number(b.amount) || 0), 0);

    const approvedExpenses = allExpenses.filter((e) => e.paymentStatus === 'Approved' && (Number(e.balance) > 0 || !e.paidAmount));
    const approvedBills = allVendorBills.filter((b) => b.approvalStatus === 'Approved' && Number(b.balance) > 0);
    const approvedExpensesCount = approvedExpenses.length + approvedBills.length;
    const approvedExpensesAmount =
      approvedExpenses.reduce((sum, e) => sum + (Number(e.balance) || Number(e.amount) || 0), 0) +
      approvedBills.reduce((sum, b) => sum + (Number(b.balance) || 0), 0);

    const paidExpensesList = allExpenses.filter((e) => e.paymentStatus === 'Paid');
    const paidExpensesCount = paidExpensesList.length;
    const paidExpensesAmount = paidExpensesList.reduce(
      (sum, e) => sum + (Number(e.paidAmount) || Number(e.total) || Number(e.amount) || 0),
      0
    );

    const unpaidExpensesList = allExpenses.filter((e) => e.paymentStatus !== 'Paid' && e.paymentStatus !== 'Rejected');
    const unpaidExpensesCount = unpaidExpensesList.length;
    const unpaidExpensesAmount = unpaidExpensesList.reduce(
      (sum, e) => sum + (Number(e.balance) || Number(e.amount) || 0),
      0
    );

    const outstandingPayables = approvedExpensesAmount;

    const overdueExpensesList = allExpenses.filter(
      (e) => e.dueDate && new Date(e.dueDate) < now && (Number(e.balance) > 0 || e.paymentStatus !== 'Paid')
    );
    const overdueBillsList = allVendorBills.filter((b) => b.dueDate && new Date(b.dueDate) < now && Number(b.balance) > 0);
    const overdueExpensesCount = overdueExpensesList.length + overdueBillsList.length;
    const overdueExpensesAmount =
      overdueExpensesList.reduce((sum, e) => sum + (Number(e.balance) || Number(e.amount) || 0), 0) +
      overdueBillsList.reduce((sum, b) => sum + (Number(b.balance) || 0), 0);

    const activeRecurringPlans = allRecurringPlans.filter((p) => p.status === 'Active');
    const recurringExpensesCount = activeRecurringPlans.length;
    const recurringExpensesAmount = activeRecurringPlans.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const pendingReimbursements = allPaymentRequests.filter((r) => ['Submitted', 'Pending'].includes(r.status));
    const reimbursementsPendingCount = pendingReimbursements.length;
    const reimbursementsPendingAmount = pendingReimbursements.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    const pendingReconciliations = allDebitPayments.filter((p) => !p.isReconciled && p.status === 'Completed');
    const reconciliationPendingCount = pendingReconciliations.length;
    const reconciliationPendingAmount = pendingReconciliations.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    // Monthly Trend (Last 12 Months)
    const monthlyTrends = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mStart = new Date(d.getFullYear(), d.getMonth(), 1);
      const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      const label = mStart.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

      const mExpenses = allExpenses.filter((e) => {
        const ed = new Date(e.expenseDate || e.createdAt);
        return ed >= mStart && ed <= mEnd;
      });
      const mPayments = allDebitPayments.filter((p) => {
        const pd = new Date(p.paymentDate || p.createdAt);
        return pd >= mStart && pd <= mEnd && p.status === 'Completed';
      });

      const totalBilled = mExpenses.reduce((s, e) => s + (Number(e.total) || Number(e.amount) || 0), 0);
      const totalPaid = mPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);

      monthlyTrends.push({
        month: label,
        total: Math.round(totalBilled),
        paid: Math.round(totalPaid),
      });
    }

    // Expense by Category
    const categoryMap = {};
    allExpenses.forEach((e) => {
      const cat = e.category || 'Office Expenses';
      const amt = Number(e.total) || Number(e.amount) || 0;
      if (!categoryMap[cat]) categoryMap[cat] = { category: cat, amount: 0, count: 0 };
      categoryMap[cat].amount += amt;
      categoryMap[cat].count += 1;
    });
    const categoryBreakdown = Object.values(categoryMap)
      .sort((a, b) => b.amount - a.amount)
      .map((item) => ({
        ...item,
        percentage: totalExpenses > 0 ? Math.round((item.amount / totalExpenses) * 100) : 0,
      }));

    // Expense by Vendor / Payee (Top 8)
    const vendorMap = {};
    allExpenses.forEach((e) => {
      const v = e.vendorName || e.employeeName || 'Internal Operations';
      const amt = Number(e.total) || Number(e.amount) || 0;
      if (!vendorMap[v]) vendorMap[v] = { vendorName: v, amount: 0, count: 0 };
      vendorMap[v].amount += amt;
      vendorMap[v].count += 1;
    });
    const vendorBreakdown = Object.values(vendorMap)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);

    // Paid vs Unpaid
    const paidVsUnpaid = {
      paid: Math.round(paidExpensesAmount),
      unpaid: Math.round(unpaidExpensesAmount),
      outstandingPayables: Math.round(outstandingPayables),
    };

    // Expense by Type
    const typeMap = { 'Office Expenses': 0, 'Project Expenses': 0, 'Client Expenses': 0 };
    allExpenses.forEach((e) => {
      const t = e.categoryType || 'Office Expenses';
      const amt = Number(e.total) || Number(e.amount) || 0;
      if (typeMap[t] !== undefined) typeMap[t] += amt;
      else typeMap[t] = amt;
    });
    const typeBreakdown = Object.entries(typeMap).map(([type, amount]) => ({
      type,
      amount: Math.round(amount),
    }));

    res.json(
      successResponse(
        {
          kpis: {
            totalExpenses: Math.round(totalExpenses),
            expensesThisMonth: Math.round(expensesThisMonth),
            pendingApprovalCount,
            pendingApprovalAmount: Math.round(pendingApprovalAmount),
            approvedExpensesCount,
            approvedExpensesAmount: Math.round(approvedExpensesAmount),
            paidExpensesCount,
            paidExpensesAmount: Math.round(paidExpensesAmount),
            unpaidExpensesCount,
            unpaidExpensesAmount: Math.round(unpaidExpensesAmount),
            outstandingPayables: Math.round(outstandingPayables),
            overdueExpensesCount,
            overdueExpensesAmount: Math.round(overdueExpensesAmount),
            recurringExpensesCount,
            recurringExpensesAmount: Math.round(recurringExpensesAmount),
            reimbursementsPendingCount,
            reimbursementsPendingAmount: Math.round(reimbursementsPendingAmount),
            reconciliationPendingCount,
            reconciliationPendingAmount: Math.round(reconciliationPendingAmount),
          },
          charts: {
            monthlyTrends,
            categoryBreakdown,
            vendorBreakdown,
            paidVsUnpaid,
            typeBreakdown,
            topCategories: categoryBreakdown.slice(0, 5),
            topVendors: vendorBreakdown.slice(0, 5),
          },
        },
        'Expense overview and metrics retrieved'
      )
    );
  }),

  listExpenses: asyncHandler(async (req, res) => {
    const { categoryType, category, status, paymentStatus, vendorName, search, startDate, endDate } = req.query;
    const filter = {};

    if (categoryType && categoryType !== 'All') {
      filter.categoryType = categoryType;
    }
    if (category && category !== 'All') {
      filter.category = category;
    }

    const st = status || paymentStatus;
    if (st && st !== 'All') {
      filter.paymentStatus = st;
    }

    if (vendorName && vendorName !== 'All') {
      filter.vendorName = { $regex: vendorName, $options: 'i' };
    }

    if (startDate || endDate) {
      filter.expenseDate = {};
      if (startDate) filter.expenseDate.$gte = new Date(startDate);
      if (endDate) filter.expenseDate.$lte = new Date(new Date(endDate).setHours(23, 59, 59, 999));
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { title: { $regex: q, $options: 'i' } },
        { vendorName: { $regex: q, $options: 'i' } },
        { employeeName: { $regex: q, $options: 'i' } },
        { receiptNumber: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
      ];
    }

    const expenses = await Expense.find(filter)
      .populate('employee', 'firstName lastName email department designation')
      .populate('recordedBy', 'firstName lastName email')
      .populate('approvedBy', 'firstName lastName email')
      .populate('vendor', 'companyName name')
      .populate('client', 'name company')
      .populate('project', 'name')
      .populate('bankAccount', 'accountName bankName accountNumber')
      .sort({ expenseDate: -1, createdAt: -1 });

    res.json(successResponse(expenses, 'Expenses retrieved successfully'));
  }),

  createExpense: asyncHandler(async (req, res) => {
    const {
      title,
      category,
      categoryType,
      department,
      amount,
      tax,
      expenseDate,
      dueDate,
      paymentMethod,
      vendorName,
      vendor,
      client,
      clientName,
      project,
      projectName,
      description,
      receiptNumber,
      receiptUrl,
      notes,
    } = req.body;

    if (!title || !category || amount === undefined || amount === null) {
      throw createValidationError('Title, category, and valid amount are required');
    }

    const baseAmount = Number(amount) || 0;
    const taxVal = Number(tax) || 0;
    const totalVal = Math.round((baseAmount + taxVal) * 100) / 100;

    const newExp = await Expense.create({
      title: title.trim(),
      category: category.trim(),
      categoryType: categoryType || 'Office Expenses',
      department: department || 'Finance',
      amount: baseAmount,
      tax: taxVal,
      total: totalVal,
      balance: totalVal,
      paidAmount: 0,
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
      dueDate: dueDate ? new Date(dueDate) : null,
      paymentMethod: paymentMethod || 'Bank Transfer',
      paymentStatus: 'Pending',
      vendor: vendor && mongoose.Types.ObjectId.isValid(vendor) ? vendor : null,
      vendorName: vendorName ? vendorName.trim() : '',
      client: client && mongoose.Types.ObjectId.isValid(client) ? client : null,
      clientName: clientName || '',
      project: project && mongoose.Types.ObjectId.isValid(project) ? project : null,
      projectName: projectName || '',
      receiptNumber: receiptNumber || `REC-${Date.now().toString().slice(-6)}`,
      receiptUrl: receiptUrl || '',
      description: description || notes || '',
      recordedBy: req.user?.userId || null,
      employee: req.user?.userId || null,
      employeeName: getUserName(req.user),
    });

    await logAudit({
      action: 'Expense Created',
      entityType: 'Expense',
      entityId: newExp._id,
      reference: newExp.title,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: newExp.total,
      reason: `New expense submitted for ${newExp.categoryType}`,
    });

    res.status(201).json(createdResponse(newExp, 'Expense created successfully'));
  }),

  updateExpense: asyncHandler(async (req, res) => {
    const exp = await Expense.findById(req.params.id);
    if (!exp) throw createNotFoundError('Expense record not found');

    const previousValue = exp.toJSON();
    const {
      title,
      category,
      categoryType,
      department,
      amount,
      tax,
      expenseDate,
      dueDate,
      paymentMethod,
      vendorName,
      vendor,
      client,
      clientName,
      project,
      projectName,
      description,
      receiptNumber,
      receiptUrl,
      notes,
    } = req.body;

    if (title) exp.title = title.trim();
    if (category) exp.category = category.trim();
    if (categoryType) exp.categoryType = categoryType;
    if (department) exp.department = department;
    if (amount !== undefined) exp.amount = Number(amount) || 0;
    if (tax !== undefined) exp.tax = Number(tax) || 0;
    if (expenseDate) exp.expenseDate = new Date(expenseDate);
    if (dueDate) exp.dueDate = new Date(dueDate);
    if (paymentMethod) exp.paymentMethod = paymentMethod;
    if (vendorName !== undefined) exp.vendorName = vendorName;
    if (vendor && mongoose.Types.ObjectId.isValid(vendor)) exp.vendor = vendor;
    if (clientName !== undefined) exp.clientName = clientName;
    if (client && mongoose.Types.ObjectId.isValid(client)) exp.client = client;
    if (projectName !== undefined) exp.projectName = projectName;
    if (project && mongoose.Types.ObjectId.isValid(project)) exp.project = project;
    if (receiptNumber) exp.receiptNumber = receiptNumber;
    if (receiptUrl !== undefined) exp.receiptUrl = receiptUrl;
    if (description !== undefined) exp.description = description;

    await exp.save();

    await logAudit({
      action: 'Expense Updated',
      entityType: 'Expense',
      entityId: exp._id,
      reference: exp.title,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      previousValue,
      newValue: exp.toJSON(),
      amount: exp.total,
      reason: req.body.updateReason || 'Expense details updated',
    });

    res.json(successResponse(exp, 'Expense updated successfully'));
  }),

  deleteExpense: asyncHandler(async (req, res) => {
    const exp = await Expense.findById(req.params.id);
    if (!exp) throw createNotFoundError('Expense not found');

    if (exp.paymentStatus === 'Paid') {
      throw createValidationError('Cannot delete an expense that is already paid');
    }

    await Expense.findByIdAndDelete(req.params.id);

    await logAudit({
      action: 'Expense Deleted',
      entityType: 'Expense',
      entityId: exp._id,
      reference: exp.title,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: exp.total,
      reason: 'Expense record deleted',
    });

    res.json(successResponse({ id: req.params.id }, 'Expense deleted successfully'));
  }),

  approveExpense: asyncHandler(async (req, res) => {
    const exp = await Expense.findById(req.params.id);
    if (!exp) throw createNotFoundError('Expense not found');

    exp.paymentStatus = 'Approved';
    exp.approvedBy = req.user?.userId || null;
    await exp.save();

    await logAudit({
      action: 'Expense Approved',
      entityType: 'Expense',
      entityId: exp._id,
      reference: exp.title,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: exp.total || exp.amount,
      reason: 'Expense approved for disbursal',
    });

    res.json(successResponse(exp, 'Expense approved successfully. Ready for payment.'));
  }),

  rejectExpense: asyncHandler(async (req, res) => {
    const exp = await Expense.findById(req.params.id);
    if (!exp) throw createNotFoundError('Expense not found');

    exp.paymentStatus = 'Rejected';
    if (req.body.reason) {
      exp.description = exp.description ? `${exp.description} [Rejected: ${req.body.reason}]` : `Rejected: ${req.body.reason}`;
    }
    await exp.save();

    await logAudit({
      action: 'Expense Rejected',
      entityType: 'Expense',
      entityId: exp._id,
      reference: exp.title,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: exp.total || exp.amount,
      reason: req.body.reason || 'Expense rejected by Finance',
    });

    res.json(successResponse(exp, 'Expense rejected'));
  }),

  payExpense: asyncHandler(async (req, res) => {
    const { amount, bankAccountId, paymentMethod, transactionReference, notes } = req.body;
    const exp = await Expense.findById(req.params.id);
    if (!exp) throw createNotFoundError('Expense not found');

    if (exp.paymentStatus === 'Paid') {
      throw createValidationError('This expense has already been paid in full');
    }

    const currentBal = exp.balance !== undefined && exp.balance !== null ? Number(exp.balance) : (Number(exp.total) || Number(exp.amount));
    const payAmount = Number(amount) || currentBal;

    if (payAmount <= 0) throw createValidationError('Payment amount must be greater than 0');
    if (payAmount > currentBal + 0.01) {
      throw createValidationError(`Payment amount (₹${payAmount}) exceeds remaining balance (₹${currentBal})`);
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
      if (!bankAccount.isActive) throw createValidationError('Selected Bank Account is inactive');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const paymentNumber = `PAY-EXP-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    // 1. Financial Debit Transaction
    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: exp.category || exp.categoryType || 'Office Expenses',
      source: 'Company',
      expense: exp._id,
      vendor: exp.vendor || null,
      vendorName: exp.vendorName || '',
      employee: exp.employee || null,
      employeeName: exp.employeeName || '',
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: payAmount,
      currency: exp.currency || 'INR',
      paymentDate: new Date(),
      paymentMethod: paymentMethod || exp.paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference || `UTR-EXP-${Date.now()}`,
      status: 'Completed',
      notes: notes || `Payment for expense: ${exp.title}`,
      recordedBy: req.user?.userId || null,
    });

    // 2. Increment paidAmount and trigger pre('save') hook
    exp.paidAmount = Math.round(((Number(exp.paidAmount) || 0) + payAmount) * 100) / 100;
    exp.bankAccount = bankAccount?._id || null;
    exp.payment = payment._id;
    await exp.save();

    // 3. Update Bank Balance
    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    // 4. Audit
    await logAudit({
      action: 'Expense Payment Recorded',
      entityType: 'Expense',
      entityId: exp._id,
      reference: exp.title,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payAmount,
      reason: `Disbursed payment of ₹${payAmount}. Remaining balance: ₹${exp.balance}`,
    });

    res.json(successResponse({ expense: exp, payment }, 'Expense payment recorded successfully'));
  }),

  // Recurring Expenses
  listRecurringExpenses: asyncHandler(async (req, res) => {
    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.status = status;
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { planNumber: { $regex: q, $options: 'i' } },
        { expenseTitle: { $regex: q, $options: 'i' } },
        { vendorName: { $regex: q, $options: 'i' } },
        { category: { $regex: q, $options: 'i' } },
      ];
    }

    const plans = await RecurringExpensePlan.find(filter)
      .populate('vendor', 'companyName name')
      .populate('createdBy', 'firstName lastName email')
      .sort({ nextDueDate: 1 });

    const activePlans = await RecurringExpensePlan.find({ status: 'Active' });
    const totalMonthlyProjection = activePlans.reduce((sum, p) => {
      const amt = Number(p.amount) || 0;
      if (p.billingFrequency === 'Yearly' || p.billingFrequency === 'Annually') return sum + amt / 12;
      if (p.billingFrequency === 'Quarterly') return sum + amt / 3;
      if (p.billingFrequency === 'Weekly') return sum + amt * 4.33;
      return sum + amt;
    }, 0);

    res.json(
      successResponse(
        {
          plans,
          stats: {
            activeCount: activePlans.length,
            totalMonthlyProjection: Math.round(totalMonthlyProjection),
          },
        },
        'Recurring expenses retrieved'
      )
    );
  }),

  createRecurringExpense: asyncHandler(async (req, res) => {
    const {
      expenseTitle,
      vendor,
      vendorName,
      category,
      categoryType,
      billingFrequency,
      amount,
      tax,
      startDate,
      nextDueDate,
      endDate,
      paymentMethod,
      notes,
    } = req.body;

    if (!expenseTitle || amount === undefined || amount === null) {
      throw createValidationError('Expense title and valid amount are required');
    }

    const planCount = await RecurringExpensePlan.countDocuments();
    const planNumber = `REC-EXP-${String(planCount + 1).padStart(4, '0')}`;

    const plan = await RecurringExpensePlan.create({
      planNumber,
      expenseTitle: expenseTitle.trim(),
      vendor: vendor && mongoose.Types.ObjectId.isValid(vendor) ? vendor : null,
      vendorName: vendorName || '',
      category: category || 'Software & Subscriptions',
      categoryType: categoryType || 'Office Expenses',
      billingFrequency: billingFrequency || 'Monthly',
      amount: Number(amount) || 0,
      tax: Number(tax) || 0,
      startDate: startDate ? new Date(startDate) : new Date(),
      nextDueDate: nextDueDate ? new Date(nextDueDate) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      endDate: endDate ? new Date(endDate) : null,
      paymentMethod: paymentMethod || 'Bank Transfer',
      notes: notes || '',
      status: 'Active',
      createdBy: req.user?.userId || null,
    });

    await logAudit({
      action: 'Recurring Expense Created',
      entityType: 'RecurringExpensePlan',
      entityId: plan._id,
      reference: plan.planNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: plan.amount,
      reason: `Recurring expense plan created for ${plan.expenseTitle}`,
    });

    res.status(201).json(createdResponse(plan, 'Recurring expense plan created successfully'));
  }),

  updateRecurringExpense: asyncHandler(async (req, res) => {
    const plan = await RecurringExpensePlan.findById(req.params.id);
    if (!plan) throw createNotFoundError('Recurring expense plan not found');

    const allowed = [
      'expenseTitle',
      'vendorName',
      'vendor',
      'category',
      'categoryType',
      'billingFrequency',
      'amount',
      'tax',
      'startDate',
      'nextDueDate',
      'endDate',
      'paymentMethod',
      'notes',
      'status',
    ];

    allowed.forEach((f) => {
      if (req.body[f] !== undefined) plan[f] = req.body[f];
    });

    await plan.save();

    res.json(successResponse(plan, 'Recurring expense plan updated successfully'));
  }),

  toggleRecurringExpenseStatus: asyncHandler(async (req, res) => {
    const plan = await RecurringExpensePlan.findById(req.params.id);
    if (!plan) throw createNotFoundError('Recurring expense plan not found');

    const { status } = req.body;
    if (status) {
      plan.status = status;
    } else {
      plan.status = plan.status === 'Active' ? 'Paused' : 'Active';
    }
    await plan.save();

    res.json(successResponse(plan, `Recurring plan status updated to ${plan.status}`));
  }),

  deleteRecurringExpense: asyncHandler(async (req, res) => {
    const plan = await RecurringExpensePlan.findByIdAndDelete(req.params.id);
    if (!plan) throw createNotFoundError('Recurring expense plan not found');

    res.json(successResponse({ id: req.params.id }, 'Recurring expense plan deleted'));
  }),

  // Employee Reimbursements
  listReimbursements: asyncHandler(async (req, res) => {
    const { status, search } = req.query;
    const filter = { paymentType: 'Employee' };
    if (status && status !== 'All') filter.status = status;
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { requestNumber: { $regex: q, $options: 'i' } },
        { payeeName: { $regex: q, $options: 'i' } },
        { reason: { $regex: q, $options: 'i' } },
      ];
    }

    const reimbursements = await PaymentRequest.find(filter)
      .populate('employee', 'firstName lastName email department designation')
      .populate('requester', 'firstName lastName email')
      .populate('approvedBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    res.json(successResponse(reimbursements, 'Reimbursements retrieved'));
  }),

  createReimbursement: asyncHandler(async (req, res) => {
    const { employeeId, amount, reason, requiredDate, supportingDocumentUrl, priority = 'Medium' } = req.body;
    if (!amount || !reason) {
      throw createValidationError('Amount and reason are required');
    }

    let empUser = null;
    if (employeeId && mongoose.Types.ObjectId.isValid(employeeId)) {
      empUser = await User.findById(employeeId);
    }
    if (!empUser && req.user?.userId) {
      empUser = await User.findById(req.user.userId);
    }

    const payeeName = empUser
      ? [empUser.firstName, empUser.lastName].filter(Boolean).join(' ').trim() || empUser.email
      : 'Employee';

    const reqCount = await PaymentRequest.countDocuments();
    const requestNumber = `REIMB-${new Date().getFullYear()}-${String(reqCount + 1).padStart(4, '0')}`;

    const newReq = await PaymentRequest.create({
      requestNumber,
      requester: req.user?.userId || empUser?._id,
      requesterName: getUserName(req.user),
      department: empUser?.department || 'Operations',
      paymentType: 'Employee',
      payeeName,
      employee: empUser?._id || null,
      amount: Number(amount) || 0,
      reason: reason.trim(),
      priority,
      requiredDate: requiredDate ? new Date(requiredDate) : null,
      supportingDocumentUrl: supportingDocumentUrl || '',
      status: 'Submitted',
    });

    await logAudit({
      action: 'Reimbursement Request Submitted',
      entityType: 'PaymentRequest',
      entityId: newReq._id,
      reference: newReq.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: newReq.amount,
      reason: `Reimbursement submitted for ${payeeName}`,
    });

    res.status(201).json(createdResponse(newReq, 'Reimbursement request submitted successfully'));
  }),

  updateReimbursement: asyncHandler(async (req, res) => {
    const request = await PaymentRequest.findById(req.params.id);
    if (!request) throw createNotFoundError('Reimbursement request not found');

    if (request.status === 'Paid') {
      throw createValidationError('Cannot edit a reimbursement that has already been paid');
    }

    const { amount, reason, requiredDate, priority, department, supportingDocumentUrl, employeeId } = req.body;

    if (employeeId && mongoose.Types.ObjectId.isValid(employeeId)) {
      const emp = await User.findById(employeeId);
      if (emp) {
        request.employee = emp._id;
        request.payeeName = [emp.firstName, emp.lastName].filter(Boolean).join(' ') || emp.email;
        if (emp.department) request.department = emp.department;
      }
    }

    if (amount !== undefined) request.amount = Number(amount) || 0;
    if (reason !== undefined) request.reason = reason.trim();
    if (requiredDate) request.requiredDate = new Date(requiredDate);
    if (priority) request.priority = priority;
    if (department) request.department = department;
    if (supportingDocumentUrl !== undefined) request.supportingDocumentUrl = supportingDocumentUrl;

    await request.save();

    await logAudit({
      action: 'Reimbursement Request Updated',
      entityType: 'PaymentRequest',
      entityId: request._id,
      reference: request.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: request.amount,
      reason: 'Reimbursement details updated',
    });

    res.json(successResponse(request, 'Reimbursement updated successfully'));
  }),

  deleteReimbursement: asyncHandler(async (req, res) => {
    const request = await PaymentRequest.findById(req.params.id);
    if (!request) throw createNotFoundError('Reimbursement request not found');

    if (request.status === 'Paid') {
      throw createValidationError('Cannot delete a reimbursement that has already been paid and disbursed');
    }

    await PaymentRequest.findByIdAndDelete(req.params.id);

    await logAudit({
      action: 'Reimbursement Request Deleted',
      entityType: 'PaymentRequest',
      entityId: request._id,
      reference: request.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: request.amount,
      reason: 'Reimbursement request deleted',
    });

    res.json(successResponse({ id: req.params.id }, 'Reimbursement deleted successfully'));
  }),

  // Expense Reconciliation
  listExpenseReconciliations: asyncHandler(async (req, res) => {
    const { status, bankAccountId, search } = req.query;
    const filter = { transactionType: 'Expense', status: 'Completed' };

    if (status === 'Reconciled') filter.isReconciled = true;
    else if (status === 'Unreconciled' || status === 'Pending') filter.isReconciled = false;

    if (bankAccountId && bankAccountId !== 'All' && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      filter.bankAccount = new mongoose.Types.ObjectId(bankAccountId);
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { paymentNumber: { $regex: q, $options: 'i' } },
        { vendorName: { $regex: q, $options: 'i' } },
        { transactionReference: { $regex: q, $options: 'i' } },
        { notes: { $regex: q, $options: 'i' } },
      ];
    }

    const transactions = await Payment.find(filter)
      .populate('bankAccount', 'bankName accountName accountNumber')
      .populate('vendor', 'companyName')
      .populate('expense', 'title category')
      .populate('reconciledBy', 'firstName lastName')
      .sort({ paymentDate: -1 })
      .limit(100);

    const stats = {
      totalDebitPayments: await Payment.countDocuments({ transactionType: 'Expense', status: 'Completed' }),
      reconciledCount: await Payment.countDocuments({ transactionType: 'Expense', status: 'Completed', isReconciled: true }),
      pendingCount: await Payment.countDocuments({ transactionType: 'Expense', status: 'Completed', isReconciled: false }),
    };

    res.json(successResponse({ transactions, stats }, 'Expense reconciliations retrieved'));
  }),

  reconcileExpensePayment: asyncHandler(async (req, res) => {
    const { isReconciled, notes } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw createNotFoundError('Payment record not found');

    const newReconStatus = isReconciled !== undefined ? Boolean(isReconciled) : !payment.isReconciled;
    payment.isReconciled = newReconStatus;
    payment.reconciledAt = newReconStatus ? new Date() : null;
    payment.reconciledBy = newReconStatus ? req.user?.userId || null : null;
    if (notes) {
      payment.notes = payment.notes ? `${payment.notes} | [Recon: ${notes}]` : `[Recon: ${notes}]`;
    }
    await payment.save();

    if (payment.expense) {
      await Expense.findByIdAndUpdate(payment.expense, {
        isReconciled: newReconStatus,
        reconciledAt: payment.reconciledAt,
        reconciledBy: payment.reconciledBy,
        reconciliationNotes: notes || '',
      });
    }

    await logAudit({
      action: newReconStatus ? 'Expense Payment Reconciled' : 'Expense Payment Reconciliation Reversed',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payment.amount,
      reason: notes || (newReconStatus ? 'Matched with bank statement' : 'Reconciliation un-matched'),
    });

    res.json(
      successResponse(
        payment,
        newReconStatus ? 'Payment matched and marked as Reconciled' : 'Reconciliation status cleared'
      )
    );
  }),

  updateDebitPayment: asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw createNotFoundError('Payment record not found');

    const { paymentMethod, transactionReference, notes, paymentDate } = req.body;
    if (paymentMethod) payment.paymentMethod = paymentMethod;
    if (transactionReference !== undefined) payment.transactionReference = transactionReference;
    if (notes !== undefined) payment.notes = notes;
    if (paymentDate) payment.paymentDate = new Date(paymentDate);

    await payment.save();

    await logAudit({
      action: 'Debit Payment Updated',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payment.amount,
      reason: 'Payment details updated',
    });

    res.json(successResponse(payment, 'Payment updated successfully'));
  }),

  deleteDebitPayment: asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw createNotFoundError('Payment record not found');

    if (payment.isReconciled) {
      throw createValidationError('Cannot delete a reconciled payment. Please unreconcile the transaction first.');
    }

    // Revert against linked expense if present
    if (payment.expense) {
      const exp = await Expense.findById(payment.expense);
      if (exp) {
        exp.paidAmount = Math.max(0, Math.round(((Number(exp.paidAmount) || 0) - Number(payment.amount)) * 100) / 100);
        if (exp.paidAmount === 0) exp.paymentStatus = 'Pending';
        else if (exp.paidAmount < (exp.total || exp.amount)) exp.paymentStatus = 'Partially Paid';
        await exp.save();
      }
    }

    // Revert against linked vendor bill if present
    if (payment.vendorBill) {
      const bill = await VendorBill.findById(payment.vendorBill);
      if (bill) {
        bill.paidAmount = Math.max(0, Math.round(((Number(bill.paidAmount) || 0) - Number(payment.amount)) * 100) / 100);
        if (bill.paidAmount === 0) bill.status = 'Pending';
        else if (bill.paidAmount < bill.totalAmount) bill.status = 'Partially Paid';
        await bill.save();
      }
    }

    // Revert against linked payment request / reimbursement if present
    if (payment.paymentRequest) {
      const reqDoc = await PaymentRequest.findById(payment.paymentRequest);
      if (reqDoc) {
        reqDoc.status = 'Approved';
        await reqDoc.save();
      }
    }

    const bankAccountId = payment.bankAccount;
    await Payment.findByIdAndDelete(payment._id);

    if (bankAccountId) {
      await recalculateBankBalance(bankAccountId);
    }

    await logAudit({
      action: 'Debit Payment Deleted',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payment.amount,
      reason: 'Debit payment deleted and balances safely restored',
    });

    res.json(successResponse({ id: req.params.id }, 'Payment deleted and associated balances restored'));
  }),

  // Expense Categories Master
  getExpenseCategories: asyncHandler(async (req, res) => {
    const settings = await getOrCreateFinanceSettings();
    const categories = settings.expenseCategories && settings.expenseCategories.length > 0
      ? settings.expenseCategories
      : [
          'Office Expenses',
          'Infrastructure',
          'Software & Subscriptions',
          'Cloud / Server',
          'Travel',
          'Marketing',
          'Client Expenses',
          'Employee Expenses',
          'Utilities',
          'Rent',
          'Professional Services',
          'Miscellaneous',
        ];
    res.json(successResponse(categories, 'Expense categories retrieved'));
  }),

  createExpenseCategory: asyncHandler(async (req, res) => {
    const { name } = req.body;
    if (!name || !name.trim()) {
      throw createValidationError('Category name is required');
    }
    const catName = name.trim();
    const settings = await getOrCreateFinanceSettings();
    if (!settings.expenseCategories) settings.expenseCategories = [];

    if (settings.expenseCategories.some((c) => c.toLowerCase() === catName.toLowerCase())) {
      throw createValidationError('Category already exists');
    }

    settings.expenseCategories.push(catName);
    await settings.save();

    res.status(201).json(createdResponse(settings.expenseCategories, 'Category added successfully'));
  }),

  updateExpenseCategory: asyncHandler(async (req, res) => {
    const { oldName, newName } = req.body;
    if (!oldName || !newName || !newName.trim()) {
      throw createValidationError('Old name and new name are required');
    }
    const settings = await getOrCreateFinanceSettings();
    if (!settings.expenseCategories) settings.expenseCategories = [];

    const idx = settings.expenseCategories.findIndex((c) => c.toLowerCase() === oldName.toLowerCase());
    if (idx === -1) throw createNotFoundError('Category not found');

    settings.expenseCategories[idx] = newName.trim();
    await settings.save();

    // Update existing expenses with old category name
    await Expense.updateMany({ category: oldName }, { category: newName.trim() });

    res.json(successResponse(settings.expenseCategories, 'Category updated successfully'));
  }),

  deleteExpenseCategory: asyncHandler(async (req, res) => {
    const { categoryName } = req.params;
    const settings = await getOrCreateFinanceSettings();
    if (!settings.expenseCategories) settings.expenseCategories = [];

    const inUse = await Expense.countDocuments({ category: categoryName });
    if (inUse > 0) {
      throw createValidationError(`Cannot delete category "${categoryName}" as it is currently used by ${inUse} active expense(s)`);
    }

    settings.expenseCategories = settings.expenseCategories.filter((c) => c !== categoryName);
    await settings.save();

    res.json(successResponse(settings.expenseCategories, 'Category deleted successfully'));
  }),

  // ==========================================
  // 7. BANK ACCOUNTS & BANK TRANSACTIONS
  // ==========================================
  listBankAccounts: asyncHandler(async (req, res) => {
    await ensureDefaultBankAccount();
    const accounts = await BankAccount.find().sort({ createdAt: -1 });

    // Recalculate each live
    const enriched = [];
    for (const acc of accounts) {
      const liveBal = await recalculateBankBalance(acc._id);
      enriched.push({
        ...acc.toObject(),
        currentBalance: liveBal,
      });
    }

    res.json(successResponse(enriched, 'Bank accounts retrieved'));
  }),

  createBankAccount: asyncHandler(async (req, res) => {
    const { accountName, bankName, accountNumber, ifscCode, branch, accountType, openingBalance, currency, notes } = req.body;
    if (!accountName || !bankName || !accountNumber) {
      throw createValidationError('Account name, bank name, and account number are required');
    }

    const openBal = Number(openingBalance) || 0;
    const account = await BankAccount.create({
      accountName: accountName.trim(),
      bankName: bankName.trim(),
      accountNumber: accountNumber.trim(),
      ifscCode: ifscCode || '',
      branch: branch || '',
      accountType: accountType || 'Current',
      openingBalance: openBal,
      currentBalance: openBal,
      currency: currency || 'INR',
      notes: notes || '',
      isActive: true,
    });

    await logAudit({
      action: 'Bank Account Created',
      entityType: 'BankAccount',
      entityId: account._id,
      reference: account.accountName,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: openBal,
      reason: `New bank account created with opening balance of ${openBal}`,
    });

    res.status(201).json(createdResponse(account, 'Bank account created successfully'));
  }),

  getAccountTransactions: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const transactions = await Payment.find({ bankAccount: id, status: 'Completed' })
      .sort({ paymentDate: -1 })
      .limit(200);

    res.json(successResponse(transactions, 'Bank account transactions retrieved'));
  }),

  // ==========================================
  // 8. VENDORS & VENDOR BILLS
  // ==========================================
  listVendors: asyncHandler(async (req, res) => {
    const vendors = await Vendor.find().sort({ companyName: 1 });
    const bills = await VendorBill.find();

    const vendorSummaries = vendors.map((v) => {
      const vId = String(v._id);
      const vBills = bills.filter((b) => String(b.vendor) === vId);
      const totalBilled = vBills.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0);
      const totalPaid = vBills.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0);
      const outstanding = Math.max(0, Math.round((totalBilled - totalPaid) * 100) / 100);

      return {
        ...v.toObject(),
        totalBilled: Math.round(totalBilled * 100) / 100,
        totalPaid: Math.round(totalPaid * 100) / 100,
        outstanding,
        billsCount: vBills.length,
      };
    });

    res.json(successResponse(vendorSummaries, 'Vendors retrieved'));
  }),

  createVendor: asyncHandler(async (req, res) => {
    const { name, companyName, email, phone, category, gstin, pan, address, bankDetails, notes } = req.body;
    if (!name || !companyName) {
      throw createValidationError('Contact person name and company name are required');
    }

    const vendor = await Vendor.create({
      name: name.trim(),
      companyName: companyName.trim(),
      email: email || '',
      phone: phone || '',
      category: category || 'Software & IT',
      gstin: gstin || '',
      pan: pan || '',
      address: address || '',
      bankDetails: bankDetails || {},
      notes: notes || '',
      status: 'Active',
    });

    await logAudit({
      action: 'Vendor Created',
      entityType: 'Vendor',
      entityId: vendor._id,
      reference: vendor.companyName,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: 'New vendor registered in Vendor Master',
    });

    res.status(201).json(createdResponse(vendor, 'Vendor registered successfully'));
  }),

  listVendorBills: asyncHandler(async (req, res) => {
    const bills = await VendorBill.find()
      .populate('vendor', 'companyName name email')
      .populate('approvedBy', 'firstName lastName email')
      .sort({ billDate: -1, createdAt: -1 });

    res.json(successResponse(bills, 'Vendor bills retrieved'));
  }),

  createVendorBill: asyncHandler(async (req, res) => {
    const { vendor, billNumber, billDate, dueDate, category, amount, tax, description, receiptUrl } = req.body;
    if (!vendor || amount === undefined || amount === null) {
      throw createValidationError('Vendor and amount are required');
    }

    const vDoc = await Vendor.findById(vendor);
    if (!vDoc) throw createNotFoundError('Vendor not found');

    const generatedNumber = billNumber || `BILL-${Date.now().toString().slice(-6)}`;

    const newBill = await VendorBill.create({
      billNumber: generatedNumber,
      vendor: vDoc._id,
      vendorName: vDoc.companyName || vDoc.name,
      billDate: billDate ? new Date(billDate) : new Date(),
      dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      category: category || 'Software & IT',
      amount: Number(amount) || 0,
      tax: Number(tax) || 0,
      description: description || '',
      receiptUrl: receiptUrl || '',
      approvalStatus: 'Pending',
      status: 'Pending',
    });

    await logAudit({
      action: 'Vendor Bill Created',
      entityType: 'VendorBill',
      entityId: newBill._id,
      reference: newBill.billNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: newBill.totalAmount,
      reason: `Vendor bill created for ${vDoc.companyName}`,
    });

    res.status(201).json(createdResponse(newBill, 'Vendor bill created successfully'));
  }),

  approveVendorBill: asyncHandler(async (req, res) => {
    const bill = await VendorBill.findById(req.params.id);
    if (!bill) throw createNotFoundError('Vendor bill not found');

    bill.approvalStatus = 'Approved';
    bill.approvedBy = req.user?.userId || null;
    bill.approvedAt = new Date();
    await bill.save();

    await logAudit({
      action: 'Vendor Bill Approved',
      entityType: 'VendorBill',
      entityId: bill._id,
      reference: bill.billNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: bill.totalAmount,
      reason: 'Vendor bill approved for payment (funds not moved yet)',
    });

    res.json(successResponse(bill, 'Vendor bill approved. Payable is now ready for payment.'));
  }),

  payVendorBill: asyncHandler(async (req, res) => {
    const { amount, bankAccountId, paymentMethod, transactionReference } = req.body;
    const bill = await VendorBill.findById(req.params.id);
    if (!bill) throw createNotFoundError('Vendor bill not found');

    if (bill.approvalStatus !== 'Approved') {
      throw createValidationError('Cannot pay an unapproved vendor bill');
    }

    const payAmount = Number(amount) || Number(bill.balance);
    if (payAmount <= 0) throw createValidationError('Payment amount must be greater than 0');
    if (payAmount > Number(bill.balance) + 0.01) {
      throw createValidationError(`Amount exceeds bill balance of ${bill.balance}`);
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
      if (!bankAccount.isActive) throw createValidationError('Selected Bank Account is inactive');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const paymentNumber = `PAY-VEND-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    // 1. Transaction Debit
    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: 'Vendor Bill Payment',
      source: 'Company',
      vendor: bill.vendor,
      vendorName: bill.vendorName,
      vendorBill: bill._id,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: payAmount,
      currency: 'INR',
      paymentDate: new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference || `UTR-VEND-${Date.now()}`,
      status: 'Completed',
      notes: `Disbursal for Vendor Bill ${bill.billNumber}`,
      recordedBy: req.user?.userId || null,
    });

    // 2. Update Bill
    bill.paidAmount = Math.round(((Number(bill.paidAmount) || 0) + payAmount) * 100) / 100;
    await bill.save();

    // 3. Update Bank Balance
    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    // 4. Audit
    await logAudit({
      action: 'Vendor Bill Paid',
      entityType: 'VendorBill',
      entityId: bill._id,
      reference: bill.billNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payAmount,
      reason: `Disbursed ${payAmount} for vendor bill ${bill.billNumber}`,
    });

    res.json(successResponse({ bill, payment }, 'Vendor payment recorded successfully'));
  }),

  updateVendorBill: asyncHandler(async (req, res) => {
    const bill = await VendorBill.findById(req.params.id);
    if (!bill) throw createNotFoundError('Vendor bill not found');

    const { vendor, billNumber, billDate, dueDate, category, amount, tax, description, receiptUrl } = req.body;

    if (bill.status === 'Paid' && (amount !== undefined || vendor !== undefined)) {
      throw createValidationError('Cannot alter amount or vendor on a paid vendor bill');
    }

    if (vendor && String(vendor) !== String(bill.vendor)) {
      const vDoc = await Vendor.findById(vendor);
      if (vDoc) {
        bill.vendor = vDoc._id;
        bill.vendorName = vDoc.companyName || vDoc.name;
      }
    }

    if (billNumber) bill.billNumber = billNumber;
    if (billDate) bill.billDate = new Date(billDate);
    if (dueDate) bill.dueDate = new Date(dueDate);
    if (category) bill.category = category;
    if (amount !== undefined) bill.amount = Number(amount) || 0;
    if (tax !== undefined) bill.tax = Number(tax) || 0;
    if (description !== undefined) bill.description = description;
    if (receiptUrl !== undefined) bill.receiptUrl = receiptUrl;

    await bill.save();

    await logAudit({
      action: 'Vendor Bill Updated',
      entityType: 'VendorBill',
      entityId: bill._id,
      reference: bill.billNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: bill.totalAmount,
      reason: 'Vendor bill details updated',
    });

    res.json(successResponse(bill, 'Vendor bill updated successfully'));
  }),

  deleteVendorBill: asyncHandler(async (req, res) => {
    const bill = await VendorBill.findById(req.params.id);
    if (!bill) throw createNotFoundError('Vendor bill not found');

    if (Number(bill.paidAmount) > 0 || bill.status === 'Paid') {
      throw createValidationError('Cannot delete a vendor bill that has payments recorded against it');
    }

    await VendorBill.findByIdAndDelete(req.params.id);

    await logAudit({
      action: 'Vendor Bill Deleted',
      entityType: 'VendorBill',
      entityId: bill._id,
      reference: bill.billNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: bill.totalAmount,
      reason: 'Vendor bill record deleted',
    });

    res.json(successResponse({ id: req.params.id }, 'Vendor bill deleted successfully'));
  }),

  listVendorPayments: asyncHandler(async (req, res) => {
    const { vendorId, startDate, endDate, status } = req.query;
    const filter = {
      $or: [
        { category: 'Vendor Bill Payment' },
        { vendor: { $exists: true, $ne: null } },
        { vendorBill: { $exists: true, $ne: null } },
      ],
    };

    if (vendorId && mongoose.Types.ObjectId.isValid(vendorId)) {
      filter.vendor = new mongoose.Types.ObjectId(vendorId);
    }
    if (status && status !== 'All') {
      filter.status = status;
    }
    if (startDate || endDate) {
      filter.paymentDate = {};
      if (startDate) filter.paymentDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.paymentDate.$lte = end;
      }
    }

    const payments = await Payment.find(filter)
      .populate('vendor', 'companyName name email phone category')
      .populate('vendorBill', 'billNumber totalAmount amount balance')
      .populate('bankAccount', 'accountName bankName accountNumber')
      .populate('recordedBy', 'firstName lastName email')
      .sort({ paymentDate: -1, createdAt: -1 });

    res.json(successResponse(payments, 'Vendor payments retrieved successfully'));
  }),

  // ==========================================
  // 9. PAYMENT REQUESTS
  // ==========================================
  listPaymentRequests: asyncHandler(async (req, res) => {
    const { employee, paymentType, status, priority, search } = req.query;
    const filter = {};
    if (employee && mongoose.Types.ObjectId.isValid(employee)) {
      filter.employee = employee;
    }
    if (paymentType && paymentType !== 'All') {
      filter.paymentType = paymentType;
    }
    if (status && status !== 'All') {
      filter.status = status;
    }
    if (priority && priority !== 'All') {
      filter.priority = priority;
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { requestNumber: { $regex: q, $options: 'i' } },
        { payeeName: { $regex: q, $options: 'i' } },
        { reason: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
        { referenceNumber: { $regex: q, $options: 'i' } },
        { department: { $regex: q, $options: 'i' } },
      ];
    }
    const requests = await PaymentRequest.find(filter)
      .populate('requester', 'firstName lastName email department')
      .populate('vendor', 'companyName name email phone category')
      .populate('vendorBill', 'billNumber totalAmount balance status billDate dueDate')
      .populate('employee', 'firstName lastName department jobDetails email')
      .populate('client', 'name')
      .populate('project', 'name')
      .populate('approvedBy', 'firstName lastName')
      .populate('bankAccount', 'bankName accountName')
      .sort({ createdAt: -1 });

    res.json(successResponse(requests, 'Payment requests retrieved'));
  }),

  createPaymentRequest: asyncHandler(async (req, res) => {
    const {
      paymentType,
      payeeName,
      amount,
      reason,
      priority,
      requiredDate,
      project,
      vendor,
      vendorBill,
      vendorBillNumber,
      employee,
      client,
      supportingDocumentUrl,
      department,
      requester,
      requesterName,
      description,
      expenseCategory,
      expenseDate,
      paymentMethod,
      preferredPaymentDate,
      referenceNumber,
      repaymentPlan,
      installments,
      notes,
    } = req.body;

    const reqAmount = Number(amount);
    if (!reqAmount || reqAmount <= 0) {
      throw createValidationError('A valid positive amount is required');
    }

    // Resolve Payee Name dynamically if not passed directly
    let finalPayeeName = (payeeName || '').trim();
    if (!finalPayeeName && vendor && mongoose.Types.ObjectId.isValid(vendor)) {
      const vend = await Vendor.findById(vendor).lean();
      if (vend) finalPayeeName = vend.companyName || vend.name || 'Vendor';
    }
    if (!finalPayeeName && employee && mongoose.Types.ObjectId.isValid(employee)) {
      const emp = await User.findById(employee).lean();
      if (emp) finalPayeeName = [emp.firstName, emp.lastName].filter(Boolean).join(' ') || emp.email || 'Employee';
    }
    if (!finalPayeeName) {
      throw createValidationError('Payee name is required');
    }

    const finalReason = (reason || req.body.purpose || description || '').trim();
    if (!finalReason) {
      throw createValidationError('Payment purpose / reason is required');
    }

    // Resolve Requester
    let finalRequesterId = req.user?.userId || null;
    let finalRequesterName = getUserName(req.user);
    if (requester && mongoose.Types.ObjectId.isValid(requester)) {
      finalRequesterId = requester;
      if (requesterName) {
        finalRequesterName = requesterName.trim();
      } else {
        const reqUser = await User.findById(requester).lean();
        if (reqUser) finalRequesterName = [reqUser.firstName, reqUser.lastName].filter(Boolean).join(' ') || reqUser.email;
      }
    }

    // Resolve Vendor Bill Number if vendorBill is given
    let finalBillNum = vendorBillNumber || '';
    if (vendorBill && mongoose.Types.ObjectId.isValid(vendorBill) && !finalBillNum) {
      const bill = await VendorBill.findById(vendorBill).lean();
      if (bill) finalBillNum = bill.billNumber || '';
    }

    const settings = await getOrCreateFinanceSettings();
    const requiresSuperAdmin = reqAmount > Number(settings.approvalThreshold);

    const reqCount = await PaymentRequest.countDocuments();
    const requestNumber = req.body.requestNumber || `REQ-${new Date().getFullYear()}-${String(reqCount + 1).padStart(4, '0')}`;

    const newReq = await PaymentRequest.create({
      requestNumber,
      requester: finalRequesterId,
      requesterName: finalRequesterName,
      department: department || req.user?.department || 'Finance',
      paymentType: paymentType || 'Vendor Payment',
      payeeName: finalPayeeName,
      amount: reqAmount,
      reason: finalReason,
      purpose: finalReason,
      description: (description || '').trim(),
      priority: priority || 'Medium',
      requiredDate: requiredDate ? new Date(requiredDate) : null,
      project: project && mongoose.Types.ObjectId.isValid(project) ? project : null,
      vendor: vendor && mongoose.Types.ObjectId.isValid(vendor) ? vendor : null,
      vendorBill: vendorBill && mongoose.Types.ObjectId.isValid(vendorBill) ? vendorBill : null,
      vendorBillNumber: finalBillNum,
      employee: employee && mongoose.Types.ObjectId.isValid(employee) ? employee : null,
      client: client && mongoose.Types.ObjectId.isValid(client) ? client : null,
      expenseCategory: expenseCategory || '',
      expenseDate: expenseDate ? new Date(expenseDate) : null,
      paymentMethod: paymentMethod || 'Bank Transfer',
      preferredPaymentDate: preferredPaymentDate ? new Date(preferredPaymentDate) : null,
      referenceNumber: referenceNumber || '',
      repaymentPlan: repaymentPlan || '',
      installments: Number(installments) || 1,
      notes: notes || '',
      supportingDocumentUrl: supportingDocumentUrl || '',
      approvalThreshold: settings.approvalThreshold,
      requiresSuperAdmin,
      status: 'Submitted',
    });

    await logAudit({
      action: 'Payment Request Created',
      entityType: 'PaymentRequest',
      entityId: newReq._id,
      reference: newReq.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: newReq.amount,
      reason: `Payment request submitted for ${newReq.payeeName} [${newReq.paymentType}] (Requires SuperAdmin: ${requiresSuperAdmin})`,
    });

    res.status(201).json(createdResponse(newReq, 'Payment request submitted successfully'));
  }),

  uploadPaymentRequestAttachment: asyncHandler(async (req, res) => {
    if (!req.file) {
      throw createValidationError('No file attached');
    }
    const fileUrl = `/uploads/documents/${req.file.filename}`;
    res.json(successResponse({ url: fileUrl, filename: req.file.originalname }, 'Attachment uploaded successfully'));
  }),

  approvePaymentRequest: asyncHandler(async (req, res) => {
    const request = await PaymentRequest.findById(req.params.id);
    if (!request) throw createNotFoundError('Payment request not found');

    if (request.requiresSuperAdmin && req.user?.role !== 'super_admin') {
      throw createForbiddenError(`Amounts above ${request.approvalThreshold} require SuperAdmin approval`);
    }

    request.status = 'Approved';
    request.approvedBy = req.user?.userId || null;
    request.approvedByName = getUserName(req.user);
    request.approvedAt = new Date();
    await request.save();

    await logAudit({
      action: 'Payment Request Approved',
      entityType: 'PaymentRequest',
      entityId: request._id,
      reference: request.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: request.amount,
      reason: 'Payment request approved for disbursal',
    });

    res.json(successResponse(request, 'Payment request approved'));
  }),

  rejectPaymentRequest: asyncHandler(async (req, res) => {
    const request = await PaymentRequest.findById(req.params.id);
    if (!request) throw createNotFoundError('Payment request not found');

    request.status = 'Rejected';
    request.rejectionReason = req.body.reason || 'Rejected by Finance/Management';
    await request.save();

    await logAudit({
      action: 'Payment Request Rejected',
      entityType: 'PaymentRequest',
      entityId: request._id,
      reference: request.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: request.amount,
      reason: request.rejectionReason,
    });

    res.json(successResponse(request, 'Payment request rejected'));
  }),

  payPaymentRequest: asyncHandler(async (req, res) => {
    const { bankAccountId, paymentMethod, transactionReference } = req.body;
    const request = await PaymentRequest.findById(req.params.id);
    if (!request) throw createNotFoundError('Payment request not found');

    if (request.status !== 'Approved') {
      throw createValidationError('Cannot pay a request that is not Approved');
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Bank account not found');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const paymentNumber = `PAY-REQ-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    // 1. Transaction
    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: 'Payment Request Disbursal',
      source: 'Company',
      paymentRequest: request._id,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: request.amount,
      currency: 'INR',
      paymentDate: new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference || `UTR-REQ-${Date.now()}`,
      status: 'Completed',
      notes: `Payment for Request ${request.requestNumber} to ${request.payeeName}`,
      recordedBy: req.user?.userId || null,
    });

    // 2. Mark Request Paid
    request.status = 'Paid';
    request.paidAt = new Date();
    request.payment = payment._id;
    request.bankAccount = bankAccount?._id || null;
    await request.save();

    // 3. Bank balance recalculate
    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    // 4. Audit
    await logAudit({
      action: 'Payment Request Disbursed',
      entityType: 'PaymentRequest',
      entityId: request._id,
      reference: request.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: request.amount,
      reason: `Disbursed ${request.amount} to ${request.payeeName}`,
    });

    res.json(successResponse({ request, payment }, 'Payment request disbursed successfully'));
  }),

  deletePaymentRequest: asyncHandler(async (req, res) => {
    const request = await PaymentRequest.findById(req.params.id);
    if (!request) throw createNotFoundError('Payment request not found');
    if (request.status === 'Paid') {
      throw createValidationError('Cannot delete a payment request that has already been paid');
    }
    await PaymentRequest.findByIdAndDelete(req.params.id);
    await logAudit({
      action: 'Payment Request Deleted',
      entityType: 'PaymentRequest',
      entityId: request._id,
      reference: request.requestNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: request.amount,
      reason: 'Deleted by finance administrator',
    });
    res.json(successResponse(null, 'Payment request deleted successfully'));
  }),

  recordGeneralPayment: asyncHandler(async (req, res) => {
    const {
      paymentReference,
      payee,
      payeeName,
      paymentType,
      amount,
      paymentDate,
      paymentMethod,
      bankAccountId,
      transactionReference,
      relatedPaymentRequest,
      relatedPayroll,
      relatedVendorBill,
      relatedInvoice,
      notes,
      status,
      employeeId,
      vendorId,
    } = req.body;

    const payAmt = Number(amount);
    if (!payAmt || payAmt <= 0) {
      throw createValidationError('Payment amount must be greater than 0');
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const finalPayNumber = (paymentReference && String(paymentReference).trim()) || `PAY-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;
    const effectivePayee = (payee || payeeName || '').trim();

    // Create payment entry in MongoDB
    const payment = await Payment.create({
      paymentNumber: finalPayNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: paymentType || 'General Payment',
      source: 'Company',
      paymentRequest: relatedPaymentRequest && mongoose.Types.ObjectId.isValid(relatedPaymentRequest) ? relatedPaymentRequest : null,
      payroll: relatedPayroll && mongoose.Types.ObjectId.isValid(relatedPayroll) ? relatedPayroll : null,
      vendorBill: relatedVendorBill && mongoose.Types.ObjectId.isValid(relatedVendorBill) ? relatedVendorBill : null,
      invoice: relatedInvoice && mongoose.Types.ObjectId.isValid(relatedInvoice) ? relatedInvoice : null,
      employee: employeeId && mongoose.Types.ObjectId.isValid(employeeId) ? employeeId : null,
      employeeName: effectivePayee,
      vendor: vendorId && mongoose.Types.ObjectId.isValid(vendorId) ? vendorId : null,
      vendorName: effectivePayee,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: payAmt,
      currency: 'INR',
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference || `UTR-${Date.now()}`,
      status: status || 'Completed',
      notes: notes || `Payment of ₹${payAmt} recorded to ${effectivePayee}`,
      recordedBy: req.user?.userId || null,
    });

    // Link and update related records where applicable
    if (relatedPaymentRequest && mongoose.Types.ObjectId.isValid(relatedPaymentRequest)) {
      const pr = await PaymentRequest.findById(relatedPaymentRequest);
      if (pr) {
        pr.status = 'Paid';
        pr.paidAt = new Date();
        pr.payment = payment._id;
        pr.bankAccount = bankAccount?._id || null;
        await pr.save();
      }
    }

    if (relatedPayroll && mongoose.Types.ObjectId.isValid(relatedPayroll)) {
      const prl = await Payroll.findById(relatedPayroll);
      if (prl) {
        prl.status = 'Paid';
        prl.paymentStatus = 'Paid';
        prl.disbursementDate = new Date();
        prl.paidAmount = prl.net;
        prl.pendingAmount = 0;
        prl.payment = payment._id;
        prl.bankAccount = bankAccount?._id || null;
        await prl.save();
      }
    }

    if (relatedVendorBill && mongoose.Types.ObjectId.isValid(relatedVendorBill)) {
      const vb = await VendorBill.findById(relatedVendorBill);
      if (vb) {
        vb.status = 'Paid';
        vb.paymentStatus = 'Paid';
        vb.paidAmount = vb.totalAmount || payAmt;
        vb.outstandingAmount = 0;
        await vb.save();
      }
    }

    if (relatedInvoice && mongoose.Types.ObjectId.isValid(relatedInvoice)) {
      const inv = await Invoice.findById(relatedInvoice);
      if (inv) {
        inv.paidAmount = (Number(inv.paidAmount) || 0) + payAmt;
        inv.status = inv.paidAmount >= inv.totalAmount ? 'Paid' : 'Partially Paid';
        await inv.save();
      }
    }

    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    await logAudit({
      action: 'Payment Recorded',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payAmt,
      reason: `Recorded payment of ₹${payAmt} to ${effectivePayee || 'Beneficiary'}`,
    });

    res.status(201).json(createdResponse(payment, 'Payment recorded successfully'));
  }),

  listPayments: asyncHandler(async (req, res) => {
    const { limit = 100, type, status, search } = req.query;
    const filter = {};
    if (type && type !== 'All') filter.category = type;
    if (status && status !== 'All') filter.status = status;
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { paymentNumber: { $regex: q, $options: 'i' } },
        { employeeName: { $regex: q, $options: 'i' } },
        { vendorName: { $regex: q, $options: 'i' } },
        { transactionReference: { $regex: q, $options: 'i' } },
      ];
    }
    const payments = await Payment.find(filter)
      .populate('bankAccount', 'accountName bankName accountNumber')
      .sort({ paymentDate: -1, createdAt: -1 })
      .limit(Number(limit));
    res.json(successResponse(payments, 'Payments retrieved successfully'));
  }),

  // ==========================================
  // 10. PAYROLL & F&F SETTLEMENT INTEGRATION
  // ==========================================
  listPayroll: asyncHandler(async (req, res) => {
    const { month, payPeriod, department, status, paymentStatus, search } = req.query;
    const filter = {};

    if (month || payPeriod) {
      const period = parsePayrollPeriod(payPeriod || month);
      filter.$or = [
        { payPeriod: period.displayPeriod },
        { payPeriod: period.isoPrefix },
        { month: period.displayPeriod },
        { month: period.isoPrefix },
      ];
    }

    if (status && status !== 'All') {
      filter.status = status;
    }

    if (paymentStatus && paymentStatus !== 'All') {
      if (paymentStatus === 'Paid') filter.status = 'Paid';
      else if (paymentStatus === 'Pending') filter.status = { $ne: 'Paid' };
    }

    let records = await Payroll.find(filter)
      .populate('user', 'firstName lastName email phone department designation jobDetails bankDetails salaryDetails')
      .populate('bankAccount', 'bankName accountName accountNumber')
      .populate('approvedBy', 'firstName lastName email')
      .populate('paidBy', 'firstName lastName email')
      .sort({ payPeriod: -1, createdAt: -1 });

    if (department && department !== 'All') {
      const depQ = String(department).trim().toLowerCase();
      records = records.filter((r) => {
        const d = r.user?.department || r.user?.jobDetails?.department || '';
        return d.toLowerCase() === depQ;
      });
    }

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      records = records.filter((r) => {
        const name = `${r.user?.firstName || ''} ${r.user?.lastName || ''}`.toLowerCase();
        const email = (r.user?.email || '').toLowerCase();
        const empId = (r.user?.jobDetails?.employeeId || '').toLowerCase();
        const desig = (r.user?.designation || r.user?.jobDetails?.designation || '').toLowerCase();
        return name.includes(q) || email.includes(q) || empId.includes(q) || desig.includes(q);
      });
    }

    res.json(successResponse(records, 'Payroll records retrieved successfully'));
  }),

  getPayrollSummary: asyncHandler(async (req, res) => {
    const { month, payPeriod } = req.query;
    const period = parsePayrollPeriod(payPeriod || month);

    const [allMonthRecords, totalActiveEmployees, distinctPeriods] = await Promise.all([
      Payroll.find({
        $or: [
          { payPeriod: period.displayPeriod },
          { payPeriod: period.isoPrefix },
          { month: period.displayPeriod },
          { month: period.isoPrefix },
        ],
      }),
      User.countDocuments({
        isActive: { $ne: false },
        employmentStatus: { $nin: ['Terminated', 'Exited'] },
      }),
      Payroll.distinct('payPeriod'),
    ]);

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    let paidCount = 0;
    let pendingCount = 0;

    allMonthRecords.forEach((r) => {
      const gross = Number(r.gross) || 0;
      const ded = Number(r.totalDeduction) || Number(r.deductions) || 0;
      const net = Number(r.net) || 0;

      totalGross += gross;
      totalDeductions += ded;
      totalNet += net;

      if (r.status === 'Paid') {
        paidAmount += net;
        paidCount++;
      } else {
        pendingAmount += net;
        pendingCount++;
      }
    });

    const monthsList = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const curYear = new Date().getFullYear();
    const availableSet = new Set(distinctPeriods.filter(Boolean));
    monthsList.forEach((m) => {
      availableSet.add(`${m} ${curYear}`);
      availableSet.add(`${m} ${curYear - 1}`);
    });

    res.json(
      successResponse(
        {
          selectedPeriod: period.displayPeriod,
          isoPrefix: period.isoPrefix,
          totalEmployees: totalActiveEmployees,
          employeesIncluded: allMonthRecords.length,
          payrollGenerated: allMonthRecords.length,
          pendingPayroll: pendingCount,
          paidPayroll: paidCount,
          grossPayroll: round2(totalGross),
          totalDeductions: round2(totalDeductions),
          netPayroll: round2(totalNet),
          paidAmount: round2(paidAmount),
          pendingAmount: round2(pendingAmount),
          availableMonths: Array.from(availableSet),
        },
        'Payroll dashboard summary retrieved successfully'
      )
    );
  }),

  generatePayroll: asyncHandler(async (req, res) => {
    const { payPeriod, month, userId, employeeId, department } = req.body;
    const period = parsePayrollPeriod(payPeriod || month);
    const { displayPeriod, isoPrefix, year, monthIndex } = period;

    const totalDaysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const startOfMonth = new Date(year, monthIndex, 1, 0, 0, 0);
    const endOfMonth = new Date(year, monthIndex, totalDaysInMonth, 23, 59, 59);

    let standardWorkingDays = 0;
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const cur = new Date(year, monthIndex, d);
      if (cur.getDay() !== 0) standardWorkingDays++;
    }

    const empFilter = {
      isActive: { $ne: false },
      employmentStatus: { $nin: ['Terminated', 'Exited'] },
    };

    const targetId = userId || (employeeId && employeeId !== 'All' ? employeeId : null);
    if (targetId && mongoose.Types.ObjectId.isValid(targetId)) {
      empFilter._id = targetId;
    }
    if (department && department !== 'All') {
      empFilter.department = department;
    }

    const activeEmployees = await User.find(empFilter);
    if (!activeEmployees || activeEmployees.length === 0) {
      throw createValidationError('No eligible active employees found for the selected scope');
    }

    const existingRecords = await Payroll.find({
      $or: [
        { payPeriod: displayPeriod },
        { payPeriod: isoPrefix },
        { month: displayPeriod },
        { month: isoPrefix },
      ],
    }).select('user');
    const existingUserIds = new Set(existingRecords.map((r) => String(r.user)));

    if (targetId && existingUserIds.has(String(targetId))) {
      const existingEmp = activeEmployees.find((e) => String(e._id) === String(targetId));
      throw createValidationError(
        `Payroll already generated for ${existingEmp ? `${existingEmp.firstName} ${existingEmp.lastName}` : 'this employee'} for ${displayPeriod}. You can view or recalculate it.`
      );
    }

    const createdRecords = [];
    const skipped = [];

    for (const emp of activeEmployees) {
      if (existingUserIds.has(String(emp._id))) {
        skipped.push({
          userId: emp._id,
          name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email,
          reason: `Payroll already generated for ${displayPeriod}`,
        });
        continue;
      }

      const sal = emp.salaryDetails || {};
      const basicSalary = Number(sal.basicSalary) || 0;
      const allowances = Number(sal.allowances) || 0;
      const standardDeductions = Number(sal.deductions) || 0;

      const hra = Number(sal.hra) || (basicSalary > 0 ? Math.round(basicSalary * 0.4) : 0);
      const conveyance = Number(sal.conveyance) || 0;
      const medical = Number(sal.medicalAllowance) || 0;
      const special = Number(sal.specialAllowance) || 0;
      const otherAllowances = Math.max(0, allowances - (hra + conveyance + medical + special));

      const pf = Number(sal.pf) || (basicSalary > 0 ? Math.round(Math.min(basicSalary, 15000) * 0.12) : 0);
      const professionalTax = Number(sal.professionalTax) || (basicSalary > 15000 ? 200 : 0);
      const tds = Number(sal.tds) || 0;

      let presentDays = 0, lateDays = 0, halfDays = 0, absentDays = 0;
      const attendanceDates = new Set();
      try {
        const attRecords = await Attendance.find({
          user: emp._id,
          date: { $regex: `^${isoPrefix}` },
        }).lean();

        attRecords.forEach((a) => {
          if (a.status === 'Present') presentDays++;
          else if (a.status === 'Late') { lateDays++; presentDays++; }
          else if (a.status === 'Half Day') { halfDays++; presentDays += 0.5; }
          else if (a.status === 'Absent') {
            absentDays++;
            attendanceDates.add(a.date);
          }
        });
      } catch (_) {}

      let paidLeaveCount = 0;
      let unpaidLeaveCount = 0;
      const unpaidLeaveDates = new Set();
      try {
        const leaves = await LeaveRequest.find({
          user: emp._id,
          status: 'Approved',
          startDate: { $lte: endOfMonth },
          endDate: { $gte: startOfMonth },
        }).lean();

        leaves.forEach((lv) => {
          const lvS = new Date(Math.max(new Date(lv.startDate), startOfMonth));
          const lvE = new Date(Math.min(new Date(lv.endDate), endOfMonth));
          const cur = new Date(lvS); cur.setHours(0, 0, 0, 0);
          const eN = new Date(lvE); eN.setHours(0, 0, 0, 0);
          while (cur <= eN) {
            if (cur.getDay() !== 0) {
              if (lv.type === 'Unpaid') {
                unpaidLeaveDates.add(cur.toISOString().slice(0, 10));
              } else {
                paidLeaveCount++;
              }
            }
            cur.setDate(cur.getDate() + 1);
          }
        });
        unpaidLeaveCount = unpaidLeaveDates.size;
      } catch (_) {}

      const allLopDates = new Set([...unpaidLeaveDates, ...attendanceDates]);
      const lopDays = allLopDates.size + (halfDays * 0.5);
      const perDayRate = totalDaysInMonth > 0 ? basicSalary / totalDaysInMonth : basicSalary / 30;
      const lopDeduction = round2(perDayRate * lopDays);

      let bonusAmount = 0;
      let incentiveAmount = 0;
      try {
        const extraRecs = await ExtraSalary.find({
          employee: emp._id,
          status: 'Approved',
          paymentStatus: 'Pending',
          $or: [{ month: displayPeriod }, { month: isoPrefix }],
        }).lean();

        extraRecs.forEach((ex) => {
          if (ex.type === 'Incentive') incentiveAmount += (Number(ex.amount) || 0);
          else bonusAmount += (Number(ex.amount) || 0);
        });
      } catch (_) {}

      let advanceRecovery = 0;
      try {
        const activeAdv = await SalaryAdvance.findOne({
          employee: emp._id,
          status: { $in: ['Disbursed', 'Recovering', 'In Recovery'] },
          $or: [{ outstandingBalance: { $gt: 0 } }, { balanceOutstanding: { $gt: 0 } }],
        });
        if (activeAdv) {
          const outBal = Number(activeAdv.outstandingBalance ?? activeAdv.balanceOutstanding) || 0;
          advanceRecovery = Math.min(
            Number(activeAdv.monthlyDeduction) || outBal,
            outBal
          );
        }
      } catch (_) {}

      const gross = round2(basicSalary + allowances + bonusAmount + incentiveAmount);
      const totalDeductions = round2(standardDeductions + pf + professionalTax + tds + advanceRecovery + lopDeduction);
      const net = round2(Math.max(0, gross - totalDeductions));

      const b = emp.bankDetails || {};
      const isBankComplete = !!(b.accountNumber && b.ifscCode && b.bankName);

      try {
        const newRecord = await Payroll.create({
          user: emp._id,
          month: displayPeriod,
          payPeriod: displayPeriod,
          effectiveDate: endOfMonth,
          basicSalary,
          allowances,
          bonus: bonusAmount,
          incentive: incentiveAmount,
          overtime: 0,
          salaryAdvance: advanceRecovery,
          lopDays,
          lopDeductions: lopDeduction,
          gross,
          deductions: standardDeductions,
          totalDeduction: totalDeductions,
          net,
          currency: sal.currency || 'INR',
          status: 'Pending',
          workflowStatus: 'Calculated',
          earnings: {
            basic: basicSalary,
            hra,
            conveyance,
            medical,
            special,
            bonus: bonusAmount,
            incentive: incentiveAmount,
            overtime: 0,
            other: otherAllowances,
          },
          deductionsBreakdown: {
            pf,
            professionalTax,
            tds,
            loanRecovery: 0,
            advanceRecovery,
            lopDeduction,
            other: standardDeductions,
          },
          attendanceSummary: {
            totalDays: totalDaysInMonth,
            workingDays: standardWorkingDays,
            presentDays: Math.min(standardWorkingDays, Math.round(presentDays)),
            absentDays: absentDays + unpaidLeaveCount,
            halfDays,
            paidLeaves: paidLeaveCount,
            unpaidLeaves: unpaidLeaveCount,
            lopDays,
          },
          bankDetailsSnapshot: {
            accountHolderName: b.accountHolderName || `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
            bankName: b.bankName || '',
            accountNumber: b.accountNumber || '',
            ifscCode: b.ifscCode || '',
            branchName: b.branchName || '',
            isComplete: isBankComplete,
          },
          notes: `Generated payroll for ${displayPeriod}`,
        });

        createdRecords.push(newRecord);
      } catch (createErr) {
        skipped.push({
          userId: emp._id,
          name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email,
          reason: createErr.message,
        });
      }
    }

    await logAudit({
      action: 'Payroll Generated',
      entityType: 'Payroll',
      reference: displayPeriod,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: createdRecords.reduce((s, r) => s + r.net, 0),
      reason: `Generated ${createdRecords.length} payroll records for ${displayPeriod}`,
    });

    res.status(201).json(
      createdResponse(
        {
          generatedCount: createdRecords.length,
          skippedCount: skipped.length,
          skipped,
          payPeriod: displayPeriod,
        },
        `Successfully generated ${createdRecords.length} payroll records for ${displayPeriod}`
      )
    );
  }),

  recalculatePayroll: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const payr = await Payroll.findById(id).populate('user');
    if (!payr) throw createNotFoundError('Payroll record not found');

    if (payr.status === 'Paid') {
      throw createValidationError('Cannot recalculate a finalized and paid payroll record');
    }

    const emp = payr.user;
    if (!emp) throw createNotFoundError('Associated employee record not found');

    const period = parsePayrollPeriod(payr.payPeriod || payr.month);
    const { displayPeriod, isoPrefix, year, monthIndex } = period;
    const totalDaysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const startOfMonth = new Date(year, monthIndex, 1, 0, 0, 0);
    const endOfMonth = new Date(year, monthIndex, totalDaysInMonth, 23, 59, 59);

    let standardWorkingDays = 0;
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const cur = new Date(year, monthIndex, d);
      if (cur.getDay() !== 0) standardWorkingDays++;
    }

    const sal = emp.salaryDetails || {};
    const basicSalary = Number(sal.basicSalary) || 0;
    const allowances = Number(sal.allowances) || 0;
    const standardDeductions = Number(sal.deductions) || 0;

    const hra = Number(sal.hra) || (basicSalary > 0 ? Math.round(basicSalary * 0.4) : 0);
    const conveyance = Number(sal.conveyance) || 0;
    const medical = Number(sal.medicalAllowance) || 0;
    const special = Number(sal.specialAllowance) || 0;
    const otherAllowances = Math.max(0, allowances - (hra + conveyance + medical + special));

    const pf = Number(sal.pf) || (basicSalary > 0 ? Math.round(Math.min(basicSalary, 15000) * 0.12) : 0);
    const professionalTax = Number(sal.professionalTax) || (basicSalary > 15000 ? 200 : 0);
    const tds = Number(sal.tds) || 0;

    let presentDays = 0, lateDays = 0, halfDays = 0, absentDays = 0;
    const attendanceDates = new Set();
    try {
      const attRecords = await Attendance.find({
        user: emp._id,
        date: { $regex: `^${isoPrefix}` },
      }).lean();
      attRecords.forEach((a) => {
        if (a.status === 'Present') presentDays++;
        else if (a.status === 'Late') { lateDays++; presentDays++; }
        else if (a.status === 'Half Day') { halfDays++; presentDays += 0.5; }
        else if (a.status === 'Absent') { absentDays++; attendanceDates.add(a.date); }
      });
    } catch (_) {}

    let paidLeaveCount = 0;
    const unpaidLeaveDates = new Set();
    try {
      const leaves = await LeaveRequest.find({
        user: emp._id,
        status: 'Approved',
        startDate: { $lte: endOfMonth },
        endDate: { $gte: startOfMonth },
      }).lean();
      leaves.forEach((lv) => {
        const lvS = new Date(Math.max(new Date(lv.startDate), startOfMonth));
        const lvE = new Date(Math.min(new Date(lv.endDate), endOfMonth));
        const cur = new Date(lvS); cur.setHours(0, 0, 0, 0);
        const eN = new Date(lvE); eN.setHours(0, 0, 0, 0);
        while (cur <= eN) {
          if (cur.getDay() !== 0) {
            if (lv.type === 'Unpaid') unpaidLeaveDates.add(cur.toISOString().slice(0, 10));
            else paidLeaveCount++;
          }
          cur.setDate(cur.getDate() + 1);
        }
      });
    } catch (_) {}

    const allLopDates = new Set([...unpaidLeaveDates, ...attendanceDates]);
    const lopDays = allLopDates.size + (halfDays * 0.5);
    const perDayRate = totalDaysInMonth > 0 ? basicSalary / totalDaysInMonth : basicSalary / 30;
    const lopDeduction = round2(perDayRate * lopDays);

    let bonusAmount = 0;
    let incentiveAmount = 0;
    try {
      const extraRecs = await ExtraSalary.find({
        employee: emp._id,
        status: 'Approved',
        paymentStatus: 'Pending',
        $or: [{ month: displayPeriod }, { month: isoPrefix }],
      }).lean();
      extraRecs.forEach((ex) => {
        if (ex.type === 'Incentive') incentiveAmount += (Number(ex.amount) || 0);
        else bonusAmount += (Number(ex.amount) || 0);
      });
    } catch (_) {}

    let advanceRecovery = 0;
    try {
      const activeAdv = await SalaryAdvance.findOne({
        employee: emp._id,
        status: { $in: ['Disbursed', 'Recovering', 'In Recovery'] },
        $or: [{ outstandingBalance: { $gt: 0 } }, { balanceOutstanding: { $gt: 0 } }],
      });
      if (activeAdv) {
        const outBal = Number(activeAdv.outstandingBalance ?? activeAdv.balanceOutstanding) || 0;
        advanceRecovery = Math.min(
          Number(activeAdv.monthlyDeduction) || outBal,
          outBal
        );
      }
    } catch (_) {}

    const gross = round2(basicSalary + allowances + bonusAmount + incentiveAmount);
    const totalDeductions = round2(standardDeductions + pf + professionalTax + tds + advanceRecovery + lopDeduction);
    const net = round2(Math.max(0, gross - totalDeductions));

    const b = emp.bankDetails || {};
    const isBankComplete = !!(b.accountNumber && b.ifscCode && b.bankName);

    payr.basicSalary = basicSalary;
    payr.allowances = allowances;
    payr.bonus = bonusAmount;
    payr.incentive = incentiveAmount;
    payr.salaryAdvance = advanceRecovery;
    payr.lopDays = lopDays;
    payr.lopDeductions = lopDeduction;
    payr.gross = gross;
    payr.deductions = standardDeductions;
    payr.totalDeduction = totalDeductions;
    payr.net = net;
    payr.workflowStatus = 'Calculated';

    payr.earnings = {
      basic: basicSalary,
      hra,
      conveyance,
      medical,
      special,
      bonus: bonusAmount,
      incentive: incentiveAmount,
      overtime: 0,
      other: otherAllowances,
    };

    payr.deductionsBreakdown = {
      pf,
      professionalTax,
      tds,
      loanRecovery: 0,
      advanceRecovery,
      lopDeduction,
      other: standardDeductions,
    };

    payr.attendanceSummary = {
      totalDays: totalDaysInMonth,
      workingDays: standardWorkingDays,
      presentDays: Math.min(standardWorkingDays, Math.round(presentDays)),
      absentDays: absentDays + unpaidLeaveDates.size,
      halfDays,
      paidLeaves: paidLeaveCount,
      unpaidLeaves: unpaidLeaveDates.size,
      lopDays,
    };

    payr.bankDetailsSnapshot = {
      accountHolderName: b.accountHolderName || `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
      bankName: b.bankName || '',
      accountNumber: b.accountNumber || '',
      ifscCode: b.ifscCode || '',
      branchName: b.branchName || '',
      isComplete: isBankComplete,
    };

    payr.notes = `Recalculated on ${new Date().toLocaleDateString()}`;
    await payr.save();

    res.json(successResponse(payr, `Payroll recalculated for ${emp.firstName} ${emp.lastName}`));
  }),

  approvePayroll: asyncHandler(async (req, res) => {
    const payr = await Payroll.findById(req.params.id).populate('user', 'firstName lastName email');
    if (!payr) throw createNotFoundError('Payroll record not found');

    if (payr.status === 'Paid') {
      throw createValidationError('Cannot approve an already paid payroll');
    }

    payr.workflowStatus = 'Approved';
    payr.approvedBy = req.user?.userId || null;
    payr.approvedByName = getUserName(req.user);
    payr.approvedAt = new Date();
    await payr.save();

    await logAudit({
      action: 'Payroll Approved',
      entityType: 'Payroll',
      entityId: payr._id,
      reference: `${payr.user?.firstName || ''} ${payr.user?.lastName || ''} - ${payr.payPeriod}`,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payr.net,
      reason: `Payroll approved for ${payr.payPeriod}`,
    });

    res.json(successResponse(payr, 'Payroll approved for payment'));
  }),

  bulkApprovePayroll: asyncHandler(async (req, res) => {
    const { payPeriod, month } = req.body;
    const period = parsePayrollPeriod(payPeriod || month);

    const filter = {
      $or: [
        { payPeriod: period.displayPeriod },
        { payPeriod: period.isoPrefix },
        { month: period.displayPeriod },
        { month: period.isoPrefix },
      ],
      status: { $ne: 'Paid' },
    };

    const payrolls = await Payroll.find(filter);
    if (!payrolls || payrolls.length === 0) {
      throw createValidationError(`No pending payroll records found to approve for ${period.displayPeriod}`);
    }

    const approvedByName = getUserName(req.user);
    const approvedAt = new Date();

    await Payroll.updateMany(filter, {
      $set: {
        workflowStatus: 'Approved',
        approvedBy: req.user?.userId || null,
        approvedByName,
        approvedAt,
      },
    });

    await logAudit({
      action: 'Bulk Payroll Approved',
      entityType: 'Payroll',
      reference: period.displayPeriod,
      performedBy: req.user?.userId,
      performedByName: approvedByName,
      amount: payrolls.reduce((s, r) => s + r.net, 0),
      reason: `Bulk approved ${payrolls.length} payroll records for ${period.displayPeriod}`,
    });

    res.json(successResponse({ count: payrolls.length, payPeriod: period.displayPeriod }, `Approved ${payrolls.length} payroll records`));
  }),

  disburseSalary: asyncHandler(async (req, res) => {
    const { bankAccountId, paymentMethod, transactionReference, notes } = req.body;
    const payr = await Payroll.findById(req.params.id).populate('user', 'firstName lastName email department designation');
    if (!payr) throw createNotFoundError('Payroll slip not found');

    if (payr.status === 'Paid') {
      throw createValidationError('This payroll slip has already been disbursed/paid');
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected bank account not found');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const empName = payr.user ? `${payr.user.firstName || ''} ${payr.user.lastName || ''}`.trim() : 'Employee';
    const paymentNumber = `PAY-SAL-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;
    const txRef = transactionReference || `SAL-UTR-${Date.now()}`;

    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: 'Salary Disbursal',
      source: 'Company',
      payroll: payr._id,
      employee: payr.user?._id || null,
      employeeName: empName,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: payr.net,
      currency: payr.currency || 'INR',
      paymentDate: new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: txRef,
      status: 'Completed',
      notes: notes || `Salary disbursal for ${empName} (${payr.payPeriod})`,
      recordedBy: req.user?.userId || null,
    });

    const recoveryAmt = payr.deductionsBreakdown?.advanceRecovery || payr.salaryAdvance || 0;
    if (recoveryAmt > 0 && payr.user?._id) {
      try {
        const adv = await SalaryAdvance.findOne({
          employee: payr.user._id,
          status: { $in: ['Disbursed', 'Recovering', 'In Recovery'] },
          $or: [{ outstandingBalance: { $gt: 0 } }, { balanceOutstanding: { $gt: 0 } }],
        });
        if (adv) {
          adv.recoveredAmount = round2((adv.recoveredAmount || 0) + recoveryAmt);
          const nextBal = Math.max(0, round2((adv.disbursedAmount || 0) - adv.recoveredAmount));
          adv.outstandingBalance = nextBal;
          adv.balanceOutstanding = nextBal;
          if (nextBal === 0) {
            adv.status = 'Recovered';
          } else {
            adv.status = 'In Recovery';
          }
          if (!adv.recoveryHistory) adv.recoveryHistory = [];
          adv.recoveryHistory.push({
            payroll: payr._id,
            payPeriod: payr.payPeriod,
            amount: recoveryAmt,
            recoveryDate: new Date(),
            notes: `Recovered via payroll ${payr.payPeriod}`,
          });
          await adv.save();
        }
      } catch (advRecErr) {
        console.error('Error recording advance recovery in SalaryAdvance:', advRecErr.message);
      }
    }

    if (payr.user?._id) {
      try {
        await ExtraSalary.updateMany(
          {
            employee: payr.user._id,
            status: 'Approved',
            paymentStatus: 'Pending',
            $or: [{ month: payr.payPeriod }, { month: payr.month }],
          },
          {
            $set: {
              paymentStatus: 'Paid',
              disbursedAt: new Date(),
              disbursedBy: req.user?.userId || null,
              transactionReference: txRef,
              payment: payment._id,
            },
          }
        );
      } catch (_) {}
    }

    payr.status = 'Paid';
    payr.workflowStatus = 'Paid';
    payr.paymentDate = new Date();
    payr.paidBy = req.user?.userId || null;
    payr.paidAt = new Date();
    payr.paymentMethod = paymentMethod || 'Bank Transfer';
    payr.paymentReference = txRef;
    payr.bankAccount = bankAccount?._id || null;
    payr.paymentRecord = payment._id;
    await payr.save();

    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    await logAudit({
      action: 'Salary Disbursed',
      entityType: 'Payroll',
      entityId: payr._id,
      reference: `${empName} - ${payr.payPeriod}`,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payr.net,
      reason: `Salary disbursed for ${payr.payPeriod}`,
    });

    res.json(successResponse({ payroll: payr, payment }, 'Salary disbursed successfully'));
  }),

  bulkDisburseSalary: asyncHandler(async (req, res) => {
    const { payPeriod, month, bankAccountId, paymentMethod, transactionReference } = req.body;
    const period = parsePayrollPeriod(payPeriod || month);

    const filter = {
      $or: [
        { payPeriod: period.displayPeriod },
        { payPeriod: period.isoPrefix },
        { month: period.displayPeriod },
        { month: period.isoPrefix },
      ],
      status: { $ne: 'Paid' },
    };

    const payrolls = await Payroll.find(filter).populate('user');
    if (!payrolls || payrolls.length === 0) {
      throw createValidationError(`No pending payroll records found to disburse for ${period.displayPeriod}`);
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    let totalDisbursedAmount = 0;
    let successCount = 0;

    for (const payr of payrolls) {
      const payCount = await Payment.countDocuments();
      const empName = payr.user ? `${payr.user.firstName || ''} ${payr.user.lastName || ''}`.trim() : 'Employee';
      const paymentNumber = `PAY-SAL-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;
      const txRef = transactionReference || `BULK-SAL-${Date.now().toString().slice(-6)}`;

      const payment = await Payment.create({
        paymentNumber,
        transactionType: 'Expense',
        entryType: 'Debit',
        category: 'Salary Disbursal',
        source: 'Company',
        payroll: payr._id,
        employee: payr.user?._id || null,
        employeeName: empName,
        bankAccount: bankAccount?._id || null,
        bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
        amount: payr.net,
        currency: payr.currency || 'INR',
        paymentDate: new Date(),
        paymentMethod: paymentMethod || 'Bank Transfer',
        transactionReference: txRef,
        status: 'Completed',
        notes: `Bulk salary disbursal for ${empName} (${payr.payPeriod})`,
        recordedBy: req.user?.userId || null,
      });

      const recoveryAmt = payr.deductionsBreakdown?.advanceRecovery || payr.salaryAdvance || 0;
      if (recoveryAmt > 0 && payr.user?._id) {
        try {
          const adv = await SalaryAdvance.findOne({
            employee: payr.user._id,
            status: { $in: ['Disbursed', 'Recovering', 'In Recovery'] },
            $or: [{ outstandingBalance: { $gt: 0 } }, { balanceOutstanding: { $gt: 0 } }],
          });
          if (adv) {
            adv.recoveredAmount = round2((adv.recoveredAmount || 0) + recoveryAmt);
            const nextBal = Math.max(0, round2((adv.disbursedAmount || 0) - adv.recoveredAmount));
            adv.outstandingBalance = nextBal;
            adv.balanceOutstanding = nextBal;
            if (nextBal === 0) adv.status = 'Recovered';
            else adv.status = 'In Recovery';
            if (!adv.recoveryHistory) adv.recoveryHistory = [];
            adv.recoveryHistory.push({
              payroll: payr._id,
              payPeriod: payr.payPeriod,
              amount: recoveryAmt,
              recoveryDate: new Date(),
              notes: `Recovered via payroll ${payr.payPeriod}`,
            });
            await adv.save();
          }
        } catch (_) {}
      }

      payr.status = 'Paid';
      payr.workflowStatus = 'Paid';
      payr.paymentDate = new Date();
      payr.paidBy = req.user?.userId || null;
      payr.paidAt = new Date();
      payr.paymentMethod = paymentMethod || 'Bank Transfer';
      payr.paymentReference = txRef;
      payr.bankAccount = bankAccount?._id || null;
      payr.paymentRecord = payment._id;
      await payr.save();

      totalDisbursedAmount += payr.net;
      successCount++;
    }

    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    await logAudit({
      action: 'Bulk Salary Disbursed',
      entityType: 'Payroll',
      reference: period.displayPeriod,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: totalDisbursedAmount,
      reason: `Bulk disbursed ${successCount} payroll records for ${period.displayPeriod}`,
    });

    res.json(
      successResponse(
        { count: successCount, totalAmount: round2(totalDisbursedAmount), payPeriod: period.displayPeriod },
        `Disbursed ${successCount} payroll records totaling ₹${round2(totalDisbursedAmount).toLocaleString('en-IN')}`
      )
    );
  }),

  deletePayroll: asyncHandler(async (req, res) => {
    const slip = await Payroll.findById(req.params.id);
    if (!slip) throw createNotFoundError('Payroll slip not found');
    if (slip.status === 'Paid') {
      throw createValidationError('Cannot delete a paid payroll slip');
    }
    await Payroll.findByIdAndDelete(req.params.id);
    await logAudit({
      action: 'Payroll Slip Deleted',
      entityType: 'Payroll',
      entityId: slip._id,
      reference: slip.payPeriod,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: slip.net,
      reason: 'Deleted by finance administrator',
    });
    res.json(successResponse(null, 'Payroll record deleted successfully'));
  }),

  getPayrollHistorySummary: asyncHandler(async (req, res) => {
    const allPayrolls = await Payroll.find().sort({ createdAt: -1 });
    const periodMap = {};

    allPayrolls.forEach((p) => {
      const period = p.payPeriod || p.month || 'Unknown';
      if (!periodMap[period]) {
        periodMap[period] = {
          payPeriod: period,
          employeesCount: 0,
          gross: 0,
          deductions: 0,
          net: 0,
          paid: 0,
          pending: 0,
          paidCount: 0,
          pendingCount: 0,
          status: 'Pending',
        };
      }
      const item = periodMap[period];
      item.employeesCount++;
      item.gross += Number(p.gross) || 0;
      item.deductions += Number(p.totalDeduction) || Number(p.deductions) || 0;
      item.net += Number(p.net) || 0;

      if (p.status === 'Paid') {
        item.paid += Number(p.net) || 0;
        item.paidCount++;
      } else {
        item.pending += Number(p.net) || 0;
        item.pendingCount++;
      }
    });

    const history = Object.values(periodMap).map((item) => {
      item.gross = round2(item.gross);
      item.deductions = round2(item.deductions);
      item.net = round2(item.net);
      item.paid = round2(item.paid);
      item.pending = round2(item.pending);
      item.status = item.pendingCount === 0 ? 'Fully Paid' : item.paidCount > 0 ? 'Partially Paid' : 'Pending Payment';
      return item;
    });

    res.json(successResponse(history, 'Payroll history aggregated summary retrieved'));
  }),

  getPayrollEmployeeProfile: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { month, payPeriod } = req.query;
    const period = parsePayrollPeriod(payPeriod || month);

    const employee = await User.findById(id).select('-password');
    if (!employee) throw createNotFoundError('Employee not found');

    const [currentPayroll, employeePayrolls, activeAdvances, recentAttendance, extraSalaries, paymentRequests] = await Promise.all([
      Payroll.findOne({
        user: employee._id,
        $or: [
          { payPeriod: period.displayPeriod },
          { payPeriod: period.isoPrefix },
          { month: period.displayPeriod },
          { month: period.isoPrefix },
        ],
      })
        .populate('bankAccount', 'bankName accountName')
        .populate('approvedBy', 'firstName lastName')
        .populate('paidBy', 'firstName lastName'),
      Payroll.find({ user: employee._id }).sort({ payPeriod: -1 }),
      SalaryAdvance.find({
        employee: employee._id,
        status: { $in: ['Disbursed', 'Recovering', 'In Recovery', 'Pending', 'Approved', 'Paused'] },
      }).sort({ createdAt: -1 }),
      Attendance.find({
        user: employee._id,
        date: { $regex: `^${period.isoPrefix}` },
      }).lean(),
      ExtraSalary.find({
        employee: employee._id,
        $or: [{ periodMonth: period.displayPeriod }, { periodMonth: period.isoPrefix }],
      }).sort({ createdAt: -1 }),
      PaymentRequest.find({
        employee: employee._id,
      }).sort({ createdAt: -1 }),
    ]);

    let present = 0, late = 0, halfDay = 0, absent = 0;
    recentAttendance.forEach((a) => {
      if (a.status === 'Present') present++;
      else if (a.status === 'Late') late++;
      else if (a.status === 'Half Day') halfDay++;
      else if (a.status === 'Absent') absent++;
    });

    const b = employee.bankDetails || {};
    const isBankComplete = !!(b.accountNumber && b.ifscCode && b.bankName);

    res.json(
      successResponse(
        {
          employee: {
            _id: employee._id,
            employeeId: employee.jobDetails?.employeeId || `EMP-${String(employee._id).slice(-4).toUpperCase()}`,
            name: `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || employee.email,
            email: employee.email,
            phone: employee.phone,
            department: employee.department || employee.jobDetails?.department || 'General',
            designation: employee.designation || employee.jobDetails?.designation || 'Staff',
            employmentStatus: employee.employmentStatus || (employee.isActive ? 'Active' : 'Inactive'),
            joiningDate: employee.jobDetails?.joiningDate,
          },
          bankDetails: {
            accountHolderName: b.accountHolderName || '',
            bankName: b.bankName || '',
            accountNumber: b.accountNumber ? `••••${b.accountNumber.slice(-4)}` : '',
            rawAccountNumber: b.accountNumber || '',
            ifscCode: b.ifscCode || '',
            branchName: b.branchName || '',
            isComplete: isBankComplete,
            statusLabel: isBankComplete ? 'Verified / Ready' : 'Pending Bank Setup',
          },
          salaryStructure: employee.salaryDetails || {},
          currentPayroll,
          attendanceStats: {
            payPeriod: period.displayPeriod,
            present,
            late,
            halfDay,
            absent,
            totalLogs: recentAttendance.length,
          },
          activeAdvances,
          extraSalaries,
          paymentRequests,
          payrollHistory: employeePayrolls,
        },
        'Employee payroll profile retrieved'
      )
    );
  }),

  getPayslip: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const record = await Payroll.findById(id)
      .populate('user', 'firstName lastName email department designation jobDetails bankDetails personalInfo')
      .populate('bankAccount', 'bankName accountName accountNumber')
      .populate('approvedBy', 'firstName lastName')
      .populate('paidBy', 'firstName lastName');

    if (!record) throw createNotFoundError('Payroll record not found');

    const companySetting = await CompanySetting.findOne({ key: 'company' }).catch(() => null);
    const companyName = companySetting?.companyName || 'Aasha SM Technologies';
    const companyAddress = companySetting?.address || 'IT Park, Cyber City, Phase 2';

    const empName = record.user ? `${record.user.firstName || ''} ${record.user.lastName || ''}`.trim() : 'Employee';
    const empId = record.user?.jobDetails?.employeeId || `EMP-${String(record.user?._id || '').slice(-4).toUpperCase()}`;
    const dept = record.user?.department || record.user?.jobDetails?.department || 'General';
    const desig = record.user?.designation || record.user?.jobDetails?.designation || 'Staff';

    const b = record.bankDetailsSnapshot || record.user?.bankDetails || {};
    const maskedAcc = b.accountNumber ? `••••••••${b.accountNumber.slice(-4)}` : '—';

    const earnings = record.earnings || {
      basic: record.basicSalary || 0,
      hra: Math.round((record.basicSalary || 0) * 0.4),
      conveyance: 0,
      medical: 0,
      special: 0,
      bonus: record.bonus || 0,
      incentive: record.incentive || 0,
      overtime: record.overtime || 0,
      other: record.allowances || 0,
    };

    const deductions = record.deductionsBreakdown || {
      pf: Math.round(Math.min(record.basicSalary || 0, 15000) * 0.12),
      professionalTax: (record.basicSalary || 0) > 15000 ? 200 : 0,
      tds: 0,
      loanRecovery: 0,
      advanceRecovery: record.salaryAdvance || 0,
      lopDeduction: record.lopDeductions || 0,
      other: record.deductions || 0,
    };

    const att = record.attendanceSummary || {
      totalDays: 30,
      workingDays: 26,
      presentDays: 26,
      absentDays: 0,
      lopDays: record.lopDays || 0,
    };

    const formatInr = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Payslip - ${empName} (${record.payPeriod})</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: #f1f5f9; padding: 30px 15px; color: #0f172a; }
    .payslip-card { max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.06); padding: 36px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #ea580c; padding-bottom: 20px; margin-bottom: 24px; }
    .company-title { font-size: 24px; font-weight: 800; color: #ea580c; }
    .company-sub { font-size: 13px; color: #64748b; margin-top: 4px; }
    .payslip-badge { background: #fff7ed; border: 1px solid #ffedd5; color: #c2410c; padding: 6px 14px; border-radius: 20px; font-size: 13px; font-weight: 700; text-align: right; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin-bottom: 24px; font-size: 13px; }
    .meta-row { display: flex; justify-content: space-between; padding: 4px 0; }
    .meta-label { color: #64748b; font-weight: 500; }
    .meta-val { font-weight: 700; color: #0f172a; }
    .tables-wrap { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #f8fafc; text-align: left; padding: 10px 12px; font-size: 11px; font-weight: 700; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; }
    td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; }
    .amt { text-align: right; font-weight: 600; }
    .tot-row td { font-weight: 800; background: #f8fafc; border-top: 1px solid #cbd5e1; color: #0f172a; }
    .net-banner { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
    .net-label { font-size: 15px; font-weight: 700; color: #166534; }
    .net-val { font-size: 28px; font-weight: 800; color: #15803d; }
    .footer { border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; align-items: center; }
    .print-bar { max-width: 820px; margin: 0 auto 16px auto; display: flex; justify-content: flex-end; }
    .print-btn { background: #ea580c; color: #ffffff; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 700; cursor: pointer; }
    @media print { .print-bar { display: none; } body { background: white; padding: 0; } .payslip-card { border: none; box-shadow: none; padding: 0; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>
  <div class="payslip-card">
    <div class="header">
      <div>
        <div class="company-title">${companyName}</div>
        <div class="company-sub">${companyAddress}</div>
      </div>
      <div class="payslip-badge">
        <div>PAYSLIP</div>
        <div style="font-size: 11px; font-weight: normal; color: #9a3412;">${record.payPeriod}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div>
        <div class="meta-row"><span class="meta-label">Employee Name:</span><span class="meta-val">${empName}</span></div>
        <div class="meta-row"><span class="meta-label">Employee ID:</span><span class="meta-val">${empId}</span></div>
        <div class="meta-row"><span class="meta-label">Department:</span><span class="meta-val">${dept}</span></div>
        <div class="meta-row"><span class="meta-label">Designation:</span><span class="meta-val">${desig}</span></div>
      </div>
      <div>
        <div class="meta-row"><span class="meta-label">Bank Name:</span><span class="meta-val">${b.bankName || '—'}</span></div>
        <div class="meta-row"><span class="meta-label">Account No:</span><span class="meta-val">${maskedAcc}</span></div>
        <div class="meta-row"><span class="meta-label">IFSC Code:</span><span class="meta-val">${b.ifscCode || '—'}</span></div>
        <div class="meta-row"><span class="meta-label">Payment Status:</span><span class="meta-val" style="color: ${record.status === 'Paid' ? '#16a34a' : '#ea580c'}">${record.status}</span></div>
      </div>
    </div>

    <div class="tables-wrap">
      <div>
        <table>
          <thead>
            <tr><th>Earnings</th><th class="amt">Amount</th></tr>
          </thead>
          <tbody>
            <tr><td>Basic Salary</td><td class="amt">${formatInr(earnings.basic)}</td></tr>
            <tr><td>House Rent Allowance (HRA)</td><td class="amt">${formatInr(earnings.hra)}</td></tr>
            <tr><td>Conveyance Allowance</td><td class="amt">${formatInr(earnings.conveyance)}</td></tr>
            <tr><td>Medical Allowance</td><td class="amt">${formatInr(earnings.medical)}</td></tr>
            <tr><td>Special / Other Allowances</td><td class="amt">${formatInr((earnings.special || 0) + (earnings.other || 0))}</td></tr>
            <tr><td>Performance Bonus / Incentives</td><td class="amt">${formatInr((earnings.bonus || 0) + (earnings.incentive || 0))}</td></tr>
            <tr class="tot-row"><td>Total Gross Salary</td><td class="amt">${formatInr(record.gross)}</td></tr>
          </tbody>
        </table>
      </div>
      <div>
        <table>
          <thead>
            <tr><th>Deductions</th><th class="amt">Amount</th></tr>
          </thead>
          <tbody>
            <tr><td>Provident Fund (PF)</td><td class="amt">${formatInr(deductions.pf)}</td></tr>
            <tr><td>Professional Tax (PT)</td><td class="amt">${formatInr(deductions.professionalTax)}</td></tr>
            <tr><td>Tax Deducted at Source (TDS)</td><td class="amt">${formatInr(deductions.tds)}</td></tr>
            <tr><td>Salary Advance / Loan Recovery</td><td class="amt">${formatInr(deductions.advanceRecovery || deductions.loanRecovery)}</td></tr>
            <tr><td>Loss of Pay (LOP: ${att.lopDays || 0} days)</td><td class="amt">${formatInr(deductions.lopDeduction)}</td></tr>
            <tr><td>Other Deductions</td><td class="amt">${formatInr(deductions.other)}</td></tr>
            <tr class="tot-row"><td>Total Deductions</td><td class="amt">${formatInr(record.totalDeduction)}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="net-banner">
      <div>
        <div class="net-label">NET PAYABLE SALARY</div>
        <div style="font-size: 12px; color: #166534; margin-top: 2px;">Working Days: ${att.workingDays || 26} | Present: ${att.presentDays || 0} | LOP Days: ${att.lopDays || 0}</div>
      </div>
      <div class="net-val">${formatInr(record.net)}</div>
    </div>

    <div class="footer">
      <div>Generated on ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} | Ref: ${record.paymentReference || record._id}</div>
      <div>Confidential - Computer Generated Document</div>
    </div>
  </div>
</body>
</html>`;

    if (req.headers?.accept?.includes('text/html') || req.query?.format === 'html') {
      return res.send(html);
    }

    res.json(successResponse({ record, html }, 'Payslip generated successfully'));
  }),

  listFnfSettlements: asyncHandler(async (req, res) => {
    const settlements = await FullAndFinalSettlement.find()
      .populate('user', 'firstName lastName email department designation')
      .sort({ createdAt: -1 });

    res.json(successResponse(settlements, 'Full & Final settlements retrieved'));
  }),

  disburseFnfSettlement: asyncHandler(async (req, res) => {
    const { bankAccountId, paymentMethod, transactionReference } = req.body;
    const fnf = await FullAndFinalSettlement.findById(req.params.id).populate('user', 'firstName lastName email');
    if (!fnf) throw createNotFoundError('Full & Final settlement not found');

    if (fnf.payment?.paymentStatus === 'Paid') {
      throw createValidationError('This Full & Final settlement has already been paid');
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Bank account not found');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    const payCount = await Payment.countDocuments();
    const empName = fnf.employeeSnapshot?.name || (fnf.user ? `${fnf.user.firstName || ''} ${fnf.user.lastName || ''}`.trim() : 'Employee');
    const paymentNumber = `PAY-FNF-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    // 1. Transaction
    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: 'F&F Settlement',
      source: 'Company',
      settlement: fnf._id,
      employee: fnf.user?._id || null,
      employeeName: empName,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: fnf.netPayable,
      currency: 'INR',
      paymentDate: new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: transactionReference || `FNF-UTR-${Date.now()}`,
      status: 'Completed',
      notes: `Full & Final Settlement payout for ${empName}`,
      recordedBy: req.user?.userId || null,
    });

    // 2. Update Settlement
    fnf.payment = {
      ...(fnf.payment || {}),
      paymentStatus: 'Paid',
      paidAt: new Date(),
      paidBy: req.user?.userId || null,
      paidByName: getUserName(req.user),
      paymentMethod: paymentMethod || 'Bank Transfer',
      paymentReference: payment.transactionReference,
    };

    if (fnf.clearance?.finance) {
      fnf.clearance.finance.status = 'Completed';
      fnf.clearance.finance.completedBy = getUserName(req.user);
      fnf.clearance.finance.completedDate = new Date();
    }

    fnf.history.push({
      action: 'Settlement Paid',
      previousStatus: fnf.status,
      newStatus: 'Paid',
      note: `Finance disbursed settlement payment of ${fnf.netPayable}`,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      at: new Date(),
    });

    fnf.status = 'Paid';
    fnf.settlementDate = new Date();
    await fnf.save();

    // 3. Bank balance recalculate
    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    // 4. Audit
    await logAudit({
      action: 'F&F Settlement Disbursed',
      entityType: 'Settlement',
      entityId: fnf._id,
      reference: empName,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: fnf.netPayable,
      reason: `Full and Final settlement paid for ${empName}`,
    });

    res.json(successResponse({ settlement: fnf, payment }, 'Full & Final Settlement disbursed successfully'));
  }),

  // ==========================================
  // 11. GENERAL LEDGER
  // ==========================================
  getLedger: asyncHandler(async (req, res) => {
    const { accountId, transactionType, category, startDate, endDate } = req.query;
    const filter = { status: 'Completed' };

    if (accountId && mongoose.Types.ObjectId.isValid(accountId)) {
      filter.bankAccount = accountId;
    }

    if (transactionType && transactionType !== 'All') {
      filter.transactionType = transactionType;
    }

    if (category && category !== 'All') {
      filter.category = category;
    }

    if (startDate || endDate) {
      filter.paymentDate = {};
      if (startDate) filter.paymentDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.paymentDate.$lte = end;
      }
    }

    const transactions = await Payment.find(filter)
      .populate('bankAccount', 'accountName bankName')
      .populate('client', 'name company')
      .populate('vendor', 'companyName')
      .populate('employee', 'firstName lastName')
      .populate('recordedBy', 'firstName lastName')
      .sort({ paymentDate: 1, createdAt: 1 });

    // Calculate running balance
    let runningBalance = 0;
    const ledgerEntries = transactions.map((t) => {
      const isCredit = t.transactionType === 'Income' || t.entryType === 'Credit';
      const debitAmt = isCredit ? 0 : Number(t.amount) || 0;
      const creditAmt = isCredit ? Number(t.amount) || 0 : 0;
      runningBalance = runningBalance + creditAmt - debitAmt;

      const party =
        t.clientName ||
        t.vendorName ||
        t.employeeName ||
        (t.client ? t.client.name : '') ||
        (t.vendor ? t.vendor.companyName : '') ||
        '—';

      return {
        _id: t._id,
        date: t.paymentDate,
        paymentNumber: t.paymentNumber,
        category: t.category,
        transactionType: t.transactionType,
        accountName: t.bankAccount ? `${t.bankAccount.bankName} - ${t.bankAccount.accountName}` : t.bankAccountName || 'General',
        party,
        reference: t.transactionReference,
        debit: debitAmt,
        credit: creditAmt,
        runningBalance: Math.round(runningBalance * 100) / 100,
        notes: t.notes,
      };
    });

    res.json(successResponse(ledgerEntries.reverse(), 'General ledger records retrieved'));
  }),

  // ==========================================
  // 12. BANK RECONCILIATION
  // ==========================================
  listReconciliations: asyncHandler(async (req, res) => {
    const records = await BankReconciliation.find()
      .populate('bankAccount', 'accountName bankName accountNumber')
      .populate('reconciledBy', 'firstName lastName email')
      .sort({ statementDate: -1 });

    res.json(successResponse(records, 'Bank reconciliations retrieved'));
  }),

  createReconciliation: asyncHandler(async (req, res) => {
    const { bankAccountId, statementDate, statementBalance, unmatchedTransactions, notes } = req.body;
    if (!bankAccountId || statementBalance === undefined || !statementDate) {
      throw createValidationError('Bank account, statement date, and statement balance are required');
    }

    const account = await BankAccount.findById(bankAccountId);
    if (!account) throw createNotFoundError('Bank account not found');

    const sDate = new Date(statementDate);
    sDate.setHours(23, 59, 59, 999);

    // Compute ledger balance up to statement date
    const tx = await Payment.find({
      bankAccount: bankAccountId,
      status: 'Completed',
      paymentDate: { $lte: sDate },
    });

    let credits = 0;
    let debits = 0;
    const matchedIds = [];
    tx.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.transactionType === 'Income' || t.entryType === 'Credit') credits += amt;
      else debits += amt;
      matchedIds.push(t._id);
    });

    const ledgerBalance = Math.round((account.openingBalance + credits - debits) * 100) / 100;
    const stmtBal = Number(statementBalance) || 0;

    const recon = await BankReconciliation.create({
      bankAccount: account._id,
      statementDate: new Date(statementDate),
      statementBalance: stmtBal,
      ledgerBalance,
      difference: Math.round((stmtBal - ledgerBalance) * 100) / 100,
      matchedTransactions: matchedIds,
      unmatchedTransactions: Array.isArray(unmatchedTransactions) ? unmatchedTransactions : [],
      notes: notes || '',
      reconciledBy: req.user?.userId || null,
      reconciledByName: getUserName(req.user),
      reconciledAt: new Date(),
    });

    account.lastReconciledDate = new Date();
    account.reconciliationStatus = recon.status;
    await account.save();

    await logAudit({
      action: 'Bank Reconciliation Created',
      entityType: 'Reconciliation',
      entityId: recon._id,
      reference: account.accountName,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: stmtBal,
      reason: `Reconciliation completed with status ${recon.status} (Difference: ${recon.difference})`,
    });

    res.status(201).json(createdResponse(recon, 'Reconciliation recorded successfully'));
  }),

  // ==========================================
  // 13. AUDIT HISTORY
  // ==========================================
  listAuditHistory: asyncHandler(async (req, res) => {
    const { entityType, action, search } = req.query;
    const filter = {};

    if (entityType && entityType !== 'All') {
      filter.entityType = entityType;
    }

    if (action && action !== 'All') {
      filter.action = action;
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { reference: { $regex: q, $options: 'i' } },
        { performedByName: { $regex: q, $options: 'i' } },
        { reason: { $regex: q, $options: 'i' } },
      ];
    }

    const audits = await FinanceAudit.find(filter)
      .sort({ timestamp: -1 })
      .limit(300);

    res.json(successResponse(audits, 'Finance audit history retrieved'));
  }),

  // ==========================================
  // 14. FINANCE CONFIGURATION
  // ==========================================
  getSettings: asyncHandler(async (req, res) => {
    const settings = await getOrCreateFinanceSettings();
    res.json(successResponse(settings, 'Finance configuration retrieved'));
  }),

  updateSettings: asyncHandler(async (req, res) => {
    const settings = await getOrCreateFinanceSettings();
    const allowed = [
      'approvalThreshold',
      'fiscalYearStartMonth',
      'defaultPaymentTerms',
      'defaultTaxRate',
      'currency',
      'autoRecoveryReminders',
      'overdueGraceDays',
    ];

    const prev = settings.toJSON();
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) settings[k] = req.body[k];
    });

    settings.updatedBy = req.user?.userId || null;
    await settings.save();

    await logAudit({
      action: 'Configuration Updated',
      entityType: 'Configuration',
      entityId: settings._id,
      reference: 'finance_config',
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      previousValue: prev,
      newValue: settings.toJSON(),
      reason: 'Finance settings and approval thresholds updated',
    });

    res.json(successResponse(settings, 'Finance configuration updated successfully'));
  }),

  // ==========================================
  // 15. INCOME MANAGEMENT MODULE
  // ==========================================

  // 15.1 Get Income Overview KPIs, Secondary Metrics & 6 Dynamic Charts
  getIncomeSummary: asyncHandler(async (req, res) => {
    const { period = 'month', startDate, endDate, clientId, category } = req.query;
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), 1);
    let end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    if (period === 'today') {
      start = new Date(now.setHours(0, 0, 0, 0));
      end = new Date(now.setHours(23, 59, 59, 999));
    } else if (period === 'week') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      start = new Date(new Date().setDate(diff));
      start.setHours(0, 0, 0, 0);
      end = new Date();
    } else if (period === 'quarter') {
      const q = Math.floor(now.getMonth() / 3);
      start = new Date(now.getFullYear(), q * 3, 1);
      end = new Date(now.getFullYear(), (q + 1) * 3, 0, 23, 59, 59, 999);
    } else if (period === 'year') {
      // Indian Financial Year: April 1 to March 31
      const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      start = new Date(startYear, 3, 1);
      end = new Date(startYear + 1, 2, 31, 23, 59, 59, 999);
    } else if (period === 'all') {
      start = new Date(2020, 0, 1);
      end = new Date(2035, 11, 31);
    }

    if (startDate) start = new Date(startDate);
    if (endDate) end = new Date(new Date(endDate).setHours(23, 59, 59, 999));

    // Base query for payments
    const paymentMatch = {
      $or: [
        { transactionType: 'Income' },
        { entryType: 'Credit' },
        { transactionType: { $exists: false }, expense: null, vendorBill: null, payroll: null },
      ],
      status: { $in: ['Completed', 'Pending'] },
    };
    if (clientId && clientId !== 'All' && mongoose.Types.ObjectId.isValid(clientId)) {
      paymentMatch.client = new mongoose.Types.ObjectId(clientId);
    }
    if (category && category !== 'All') {
      paymentMatch.$or = [{ incomeCategory: category }, { category }];
    }

    const allIncomePayments = await Payment.find(paymentMatch);
    const periodPayments = allIncomePayments.filter(
      (p) => new Date(p.paymentDate) >= start && new Date(p.paymentDate) <= end
    );

    // Current Month Range
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const currentMonthPayments = allIncomePayments.filter(
      (p) => new Date(p.paymentDate) >= startOfCurrentMonth && new Date(p.paymentDate) <= endOfCurrentMonth
    );

    // 1. Total Income in Period (net of refunds)
    const totalIncome = periodPayments.reduce((sum, p) => {
      let amt = Number(p.amount) || 0;
      if (p.refund?.isRefunded) amt = Math.max(0, amt - (Number(p.refund.refundAmount) || 0));
      return sum + amt;
    }, 0);

    // 2. Income This Month
    const incomeThisMonth = currentMonthPayments.reduce((sum, p) => {
      let amt = Number(p.amount) || 0;
      if (p.refund?.isRefunded) amt = Math.max(0, amt - (Number(p.refund.refundAmount) || 0));
      return sum + amt;
    }, 0);

    // Invoices base query
    const invoiceMatch = {
      status: { $nin: ['Draft', 'Cancelled'] },
    };
    if (clientId && clientId !== 'All' && mongoose.Types.ObjectId.isValid(clientId)) {
      invoiceMatch.client = new mongoose.Types.ObjectId(clientId);
    }

    const allInvoices = await Invoice.find(invoiceMatch);
    const periodInvoices = allInvoices.filter(
      (inv) => new Date(inv.issueDate) >= start && new Date(inv.issueDate) <= end
    );

    // 3. Total Invoiced in Period
    const totalInvoiced = periodInvoices.reduce((sum, inv) => {
      const tot =
        Number(inv.total) ||
        ((Number(inv.amount) || Number(inv.subtotal) || 0) +
          (Number(inv.cgst) || 0) +
          (Number(inv.sgst) || 0) +
          (Number(inv.igst) || 0) -
          (Number(inv.discount) || 0));
      return sum + tot;
    }, 0);

    // 4. Outstanding Receivables (all active valid invoices with balance > 0)
    const outstandingReceivables = allInvoices.reduce((sum, inv) => {
      const tot =
        Number(inv.total) ||
        ((Number(inv.amount) || Number(inv.subtotal) || 0) +
          (Number(inv.cgst) || 0) +
          (Number(inv.sgst) || 0) +
          (Number(inv.igst) || 0) -
          (Number(inv.discount) || 0));
      const bal = inv.balance !== undefined && inv.balance !== null ? Number(inv.balance) : Math.max(0, tot - (Number(inv.paidAmount) || 0));
      return sum + bal;
    }, 0);

    // 5. Overdue Income (invoices past due date with remaining balance)
    const overdueInvoices = allInvoices.filter((inv) => {
      const tot =
        Number(inv.total) ||
        ((Number(inv.amount) || Number(inv.subtotal) || 0) +
          (Number(inv.cgst) || 0) +
          (Number(inv.sgst) || 0) +
          (Number(inv.igst) || 0) -
          (Number(inv.discount) || 0));
      const bal = inv.balance !== undefined && inv.balance !== null ? Number(inv.balance) : Math.max(0, tot - (Number(inv.paidAmount) || 0));
      return bal > 0 && inv.dueDate && new Date(inv.dueDate) < now;
    });
    const overdueIncome = overdueInvoices.reduce((sum, inv) => {
      const tot =
        Number(inv.total) ||
        ((Number(inv.amount) || Number(inv.subtotal) || 0) +
          (Number(inv.cgst) || 0) +
          (Number(inv.sgst) || 0) +
          (Number(inv.igst) || 0) -
          (Number(inv.discount) || 0));
      const bal = inv.balance !== undefined && inv.balance !== null ? Number(inv.balance) : Math.max(0, tot - (Number(inv.paidAmount) || 0));
      return sum + bal;
    }, 0);

    // 6. Pending Income (valid invoices with remaining balance issued in period)
    const pendingIncome = periodInvoices.reduce((sum, inv) => sum + (Number(inv.balance) || 0), 0);

    // Secondary Operational Metrics
    const completedPeriodPayments = periodPayments.filter((p) => p.status === 'Completed');
    const paymentsReceivedCount = completedPeriodPayments.length;
    const paymentsReceivedSum = completedPeriodPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const pendingAllocations = allIncomePayments.filter((p) => (Number(p.unallocatedAmount) || 0) > 0);
    const pendingAllocationCount = pendingAllocations.length;
    const pendingAllocationSum = pendingAllocations.reduce((sum, p) => sum + (Number(p.unallocatedAmount) || 0), 0);

    const partiallyPaidInvoicesCount = allInvoices.filter((inv) => inv.status === 'Partially Paid').length;
    const overdueInvoicesCount = overdueInvoices.length;

    const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const upcomingDueInvoices = allInvoices.filter(
      (inv) => Number(inv.balance) > 0 && inv.dueDate && new Date(inv.dueDate) >= now && new Date(inv.dueDate) <= in7Days
    );
    const upcomingDueInvoicesCount = upcomingDueInvoices.length;

    // Recurring billing due in next 7 days
    const activeRecurringPlans = await RecurringIncomePlan.find({ status: 'Active' });
    const recurringDuePlans = activeRecurringPlans.filter(
      (rp) => rp.nextBillingDate && new Date(rp.nextBillingDate) <= in7Days
    );
    const recurringBillingDueCount = recurringDuePlans.length;
    const recurringBillingDueSum = recurringDuePlans.reduce((sum, rp) => sum + (Number(rp.contractAmount) || 0), 0);

    const refundedPayments = allIncomePayments.filter((p) => p.refund?.isRefunded);
    const refundsCount = refundedPayments.length;
    const refundsSum = refundedPayments.reduce((sum, p) => sum + (Number(p.refund.refundAmount) || 0), 0);

    const reconciliationPendingCount = allIncomePayments.filter((p) => !p.isReconciled && p.status === 'Completed').length;

    // ==========================================
    // 6 REAL-DATA CHART DATASETS
    // ==========================================

    // Chart 1: Monthly Income Trend (Last 12 Months)
    const monthlyTrends = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mStart = new Date(d.getFullYear(), d.getMonth(), 1);
      const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      const label = mStart.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

      const mPayments = allIncomePayments.filter(
        (p) => new Date(p.paymentDate) >= mStart && new Date(p.paymentDate) <= mEnd && p.status === 'Completed'
      );
      const mInvoices = allInvoices.filter(
        (inv) => new Date(inv.issueDate) >= mStart && new Date(inv.issueDate) <= mEnd
      );

      const received = mPayments.reduce((sum, p) => {
        let a = Number(p.amount) || 0;
        if (p.refund?.isRefunded) a = Math.max(0, a - (Number(p.refund.refundAmount) || 0));
        return sum + a;
      }, 0);

      const invoiced = mInvoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);

      monthlyTrends.push({
        month: label,
        received: Math.round(received),
        invoiced: Math.round(invoiced),
      });
    }

    // Chart 2: Income by Service / Category
    const categoryMap = {};
    periodPayments.forEach((p) => {
      const cat = p.incomeCategory || p.category || 'Other Services';
      let amt = Number(p.amount) || 0;
      if (p.refund?.isRefunded) amt = Math.max(0, amt - (Number(p.refund.refundAmount) || 0));
      if (!categoryMap[cat]) categoryMap[cat] = { category: cat, amount: 0, count: 0 };
      categoryMap[cat].amount += amt;
      categoryMap[cat].count += 1;
    });
    const categoryBreakdown = Object.values(categoryMap)
      .sort((a, b) => b.amount - a.amount)
      .map((item) => ({
        ...item,
        percentage: totalIncome > 0 ? Math.round((item.amount / totalIncome) * 100) : 0,
      }));

    // Chart 3: Income by Client (Top 8)
    const clientMap = {};
    periodPayments.forEach((p) => {
      const cName = p.clientName || 'Direct Client';
      let amt = Number(p.amount) || 0;
      if (p.refund?.isRefunded) amt = Math.max(0, amt - (Number(p.refund.refundAmount) || 0));
      if (!clientMap[cName]) clientMap[cName] = { clientName: cName, amount: 0, count: 0 };
      clientMap[cName].amount += amt;
      clientMap[cName].count += 1;
    });
    const clientBreakdown = Object.values(clientMap)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8)
      .map((item) => ({
        ...item,
        percentage: totalIncome > 0 ? Math.round((item.amount / totalIncome) * 100) : 0,
      }));

    // Chart 4: Received vs Outstanding Donut
    const receivedVsOutstanding = {
      totalReceived: Math.round(totalIncome),
      outstandingReceivables: Math.round(outstandingReceivables),
      overdueReceivables: Math.round(overdueIncome),
    };

    // Chart 5: Payment Method Breakdown
    const methodMap = {};
    periodPayments.forEach((p) => {
      const m = p.paymentMethod || 'Bank Transfer';
      let amt = Number(p.amount) || 0;
      if (p.refund?.isRefunded) amt = Math.max(0, amt - (Number(p.refund.refundAmount) || 0));
      if (!methodMap[m]) methodMap[m] = { method: m, amount: 0, count: 0 };
      methodMap[m].amount += amt;
      methodMap[m].count += 1;
    });
    const paymentMethodBreakdown = Object.values(methodMap)
      .sort((a, b) => b.amount - a.amount)
      .map((item) => ({
        ...item,
        percentage: totalIncome > 0 ? Math.round((item.amount / totalIncome) * 100) : 0,
      }));

    // Chart 6: Monthly Invoiced vs Collected (Last 6 Months)
    const invoicedVsCollected = monthlyTrends.slice(-6);

    res.json(
      successResponse(
        {
          kpis: {
            totalIncome: Math.round(totalIncome),
            incomeThisMonth: Math.round(incomeThisMonth),
            totalInvoiced: Math.round(totalInvoiced),
            outstandingReceivables: Math.round(outstandingReceivables),
            overdueIncome: Math.round(overdueIncome),
            pendingIncome: Math.round(pendingIncome),
          },
          operational: {
            paymentsReceivedCount,
            paymentsReceivedSum: Math.round(paymentsReceivedSum),
            pendingAllocationCount,
            pendingAllocationSum: Math.round(pendingAllocationSum),
            partiallyPaidInvoicesCount,
            overdueInvoicesCount,
            upcomingDueInvoicesCount,
            recurringBillingDueCount,
            recurringBillingDueSum: Math.round(recurringBillingDueSum),
            refundsCount,
            refundsSum: Math.round(refundsSum),
            reconciliationPendingCount,
          },
          charts: {
            monthlyTrends,
            categoryBreakdown,
            clientBreakdown,
            receivedVsOutstanding,
            paymentMethodBreakdown,
            invoicedVsCollected,
          },
          appliedFilter: { period, start, end },
        },
        'Income summary and chart metrics loaded'
      )
    );
  }),

  // 15.2 Income Register: Paginated, Multi-Filtered, Searchable
  listIncomeTransactions: asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const {
      search,
      category,
      paymentMethod,
      status,
      clientId,
      bankAccountId,
      startDate,
      endDate,
      sortBy = 'paymentDate',
      sortOrder = 'desc',
    } = req.query;

    const filter = { transactionType: 'Income' };

    if (clientId && clientId !== 'All' && mongoose.Types.ObjectId.isValid(clientId)) {
      filter.client = new mongoose.Types.ObjectId(clientId);
    }
    if (bankAccountId && bankAccountId !== 'All' && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      filter.bankAccount = new mongoose.Types.ObjectId(bankAccountId);
    }
    if (category && category !== 'All') {
      filter.$or = [{ incomeCategory: category }, { category }];
    }
    if (paymentMethod && paymentMethod !== 'All') {
      filter.paymentMethod = paymentMethod;
    }
    if (status && status !== 'All') {
      filter.status = status;
    }
    if (startDate || endDate) {
      filter.paymentDate = {};
      if (startDate) filter.paymentDate.$gte = new Date(startDate);
      if (endDate) filter.paymentDate.$lte = new Date(new Date(endDate).setHours(23, 59, 59, 999));
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { paymentNumber: { $regex: q, $options: 'i' } },
        { receiptNumber: { $regex: q, $options: 'i' } },
        { clientName: { $regex: q, $options: 'i' } },
        { transactionReference: { $regex: q, $options: 'i' } },
        { notes: { $regex: q, $options: 'i' } },
      ];
    }

    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [transactions, totalCount] = await Promise.all([
      Payment.find(filter)
        .populate('client', 'name companyName email phone')
        .populate('project', 'name code')
        .populate('invoice', 'invoiceNumber total balance status')
        .populate('bankAccount', 'bankName accountName accountNumber')
        .populate('recordedBy', 'firstName lastName email')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Payment.countDocuments(filter),
    ]);

    // Calculate total amount across all matching transactions
    const aggregateResult = await Payment.aggregate([
      { $match: filter },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    const totalAmount = aggregateResult[0]?.total || 0;

    res.json(
      successResponse(
        {
          transactions,
          pagination: {
            page,
            limit,
            total: totalCount,
            totalPages: Math.ceil(totalCount / limit) || 1,
            totalAmount: Math.round(totalAmount),
          },
        },
        'Income transactions retrieved'
      )
    );
  }),

  // 15.3 Receive Payment: End-to-End Dynamic Workflow with Concurrency-Safe Receipt Number
  recordIncomePayment: asyncHandler(async (req, res) => {
    const {
      clientId,
      invoiceId,
      allocations = [],
      amount,
      incomeCategory,
      paymentDate,
      paymentMethod = 'Bank Transfer',
      transactionReference,
      bankAccountId,
      notes,
      paymentProof,
    } = req.body;

    const payAmount = Number(amount);
    if (!payAmount || payAmount <= 0) {
      throw createValidationError('Payment amount must be greater than 0');
    }

    if (!clientId || !mongoose.Types.ObjectId.isValid(clientId)) {
      throw createValidationError('Valid client reference is required');
    }
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');

    // Duplicate transaction reference check (protect against accidental double-clicks or duplicates)
    if (transactionReference && String(transactionReference).trim()) {
      const existingTx = await Payment.findOne({
        transactionReference: String(transactionReference).trim(),
        transactionType: 'Income',
        status: { $ne: 'Cancelled' },
      });
      if (existingTx) {
        throw createValidationError(
          `A payment with reference "${transactionReference}" has already been recorded (#${existingTx.paymentNumber || existingTx.receiptNumber})`
        );
      }
    }

    // Process Bank Account
    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
      if (!bankAccount.isActive) throw createValidationError('Selected Bank Account is inactive');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
    }

    // Prepare Allocations Array
    let processedAllocations = [];
    if (Array.isArray(allocations) && allocations.length > 0) {
      for (const item of allocations) {
        const itemAmt = Number(item.amount);
        if (itemAmt > 0 && mongoose.Types.ObjectId.isValid(item.invoiceId || item.invoice)) {
          const invId = item.invoiceId || item.invoice;
          const inv = await Invoice.findById(invId);
          if (inv) {
            const currentBal = Number(inv.balance) || 0;
            if (itemAmt > currentBal + 0.01) {
              throw createValidationError(
                `Allocated amount (₹${itemAmt}) exceeds Invoice ${inv.invoiceNumber} balance (₹${currentBal})`
              );
            }
            processedAllocations.push({
              invoice: inv._id,
              invoiceNumber: inv.invoiceNumber,
              amount: itemAmt,
            });
          }
        }
      }
    } else if (invoiceId && mongoose.Types.ObjectId.isValid(invoiceId)) {
      const inv = await Invoice.findById(invoiceId);
      if (!inv) throw createNotFoundError('Selected Invoice not found');
      const currentBal = Number(inv.balance) || 0;
      const allocAmt = Math.min(payAmount, currentBal);
      if (payAmount > currentBal + 0.01) {
        throw createValidationError(
          `Payment amount (₹${payAmount}) exceeds invoice outstanding balance (₹${currentBal})`
        );
      }
      processedAllocations.push({
        invoice: inv._id,
        invoiceNumber: inv.invoiceNumber,
        amount: allocAmt,
      });
    }

    const allocatedAmount = processedAllocations.reduce((sum, a) => sum + a.amount, 0);
    if (allocatedAmount > payAmount + 0.01) {
      throw createValidationError(
        `Total allocated (₹${allocatedAmount}) cannot exceed received amount (₹${payAmount})`
      );
    }
    const unallocatedAmount = Math.max(0, Math.round((payAmount - allocatedAmount) * 100) / 100);

    // Concurrency-safe Receipt Number & Payment Number
    const receiptNumber = await getNextReceiptNumber();
    const payCount = await Payment.countDocuments();
    const paymentNumber = `PAY-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    // 1. Create Payment Record in MongoDB Atlas
    const payment = await Payment.create({
      paymentNumber,
      receiptNumber,
      transactionType: 'Income',
      entryType: 'Credit',
      category: incomeCategory || 'Client Payment',
      incomeCategory: incomeCategory || 'Website Development',
      source: 'Client',
      client: client._id,
      clientName: client.name || client.companyName || 'Client',
      project: client.projects?.[0] || null,
      invoice: processedAllocations[0]?.invoice || null,
      bankAccount: bankAccount?._id || null,
      bankAccountName: bankAccount ? `${bankAccount.bankName} - ${bankAccount.accountName}` : '',
      amount: payAmount,
      allocations: processedAllocations,
      allocatedAmount: Math.round(allocatedAmount * 100) / 100,
      unallocatedAmount: Math.round(unallocatedAmount * 100) / 100,
      currency: client.currency || 'INR',
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      paymentMethod,
      transactionReference: transactionReference?.trim() || `UTR-${Date.now()}`,
      paymentProof: paymentProof || '',
      status: 'Completed',
      notes: notes || `Payment received for ${client.name || client.companyName}`,
      recordedBy: req.user?.userId || null,
    });

    // 2. Update each allocated Invoice
    const updatedInvoices = [];
    for (const alloc of processedAllocations) {
      const inv = await Invoice.findById(alloc.invoice);
      if (inv) {
        inv.paidAmount = Math.round(((Number(inv.paidAmount) || 0) + alloc.amount) * 100) / 100;
        inv.paymentHistory.push({
          payment: payment._id,
          paymentNumber: payment.paymentNumber,
          amount: alloc.amount,
          paymentDate: payment.paymentDate,
          paymentMethod: payment.paymentMethod,
          transactionReference: payment.transactionReference,
          bankAccount: bankAccount?._id || null,
          recordedBy: req.user?.userId || null,
        });

        // Recovery Module Sync
        if (inv.recovery) {
          const rem = Math.max(0, (Number(inv.total) || 0) - inv.paidAmount);
          if (rem <= 0.01) {
            inv.recovery.status = 'Recovered';
            inv.recovery.notes = inv.recovery.notes || [];
            inv.recovery.notes.push({
              date: new Date(),
              note: `Invoice settled in full via Receipt ${receiptNumber} (₹${alloc.amount}). Case closed.`,
              followUpBy: getUserName(req.user),
            });
            if (inv.recovery.promiseToPay && inv.recovery.promiseToPay.status === 'Active') {
              inv.recovery.promiseToPay.status = 'Fulfilled';
            }
          } else {
            inv.recovery.status = 'Partially Recovered';
            if (inv.recovery.promiseToPay && inv.recovery.promiseToPay.status === 'Active') {
              inv.recovery.promiseToPay.status = 'Partially Fulfilled';
            }
          }
        }

        await inv.save(); // triggers pre('save') updating balance and status automatically
        updatedInvoices.push({
          invoiceNumber: inv.invoiceNumber,
          paidAmount: inv.paidAmount,
          balance: inv.balance,
          status: inv.status,
        });
      }
    }

    // 3. Recalculate Bank Balance
    if (bankAccount) {
      await recalculateBankBalance(bankAccount._id);
    }

    // 4. Audit Log
    await logAudit({
      action: 'Income Payment Recorded',
      entityType: 'Payment',
      entityId: payment._id,
      reference: receiptNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payAmount,
      reason: `Receipt ${receiptNumber} generated for ${client.name || 'Client'}. Amount: ₹${payAmount}. Allocated: ₹${allocatedAmount}, Unallocated: ₹${unallocatedAmount}`,
    });

    res.json(
      createdResponse(
        {
          payment,
          receiptNumber,
          updatedInvoices,
          updatedBankBalance: bankAccount?.currentBalance,
        },
        `Payment receipt ${receiptNumber} successfully generated and recorded`
      )
    );
  }),

  // 15.4 Refund / Reversal Workflow
  refundIncomePayment: asyncHandler(async (req, res) => {
    const { refundAmount, refundReason, refundReference } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw createNotFoundError('Payment record not found');

    const refundAmt = Number(refundAmount);
    if (!refundAmt || refundAmt <= 0) {
      throw createValidationError('Refund amount must be greater than 0');
    }

    const currentRefunded = payment.refund?.isRefunded ? Number(payment.refund.refundAmount) || 0 : 0;
    const maxRefundable = payment.amount - currentRefunded;
    if (refundAmt > maxRefundable + 0.01) {
      throw createValidationError(
        `Refund amount (₹${refundAmt}) exceeds maximum refundable amount (₹${maxRefundable})`
      );
    }

    // Revert allocated invoices
    let remainingToReverse = refundAmt;
    if (Array.isArray(payment.allocations) && payment.allocations.length > 0) {
      for (const alloc of payment.allocations) {
        if (remainingToReverse <= 0) break;
        const inv = await Invoice.findById(alloc.invoice);
        if (inv) {
          const revAmt = Math.min(alloc.amount, remainingToReverse);
          inv.paidAmount = Math.max(0, Math.round(((Number(inv.paidAmount) || 0) - revAmt) * 100) / 100);
          inv.internalNotes = (inv.internalNotes ? inv.internalNotes + '\n' : '') +
            `[${new Date().toISOString()}] Refund of ₹${revAmt} processed on payment ${payment.receiptNumber || payment.paymentNumber}. Reason: ${refundReason || 'Client Refund'}`;
          
          if (inv.recovery && inv.recovery.status === 'Recovered') {
            inv.recovery.status = 'Follow-up Required';
          }
          await inv.save(); // triggers pre('save') which restores balance and changes status back!
          remainingToReverse -= revAmt;
        }
      }
    }

    // Update Payment Refund State
    payment.refund = {
      isRefunded: true,
      refundAmount: currentRefunded + refundAmt,
      refundDate: new Date(),
      refundReason: refundReason || 'Client Refund Processed',
      refundReference: refundReference || `REF-${Date.now()}`,
      refundedBy: req.user?.userId || null,
    };

    if (payment.refund.refundAmount >= payment.amount - 0.01) {
      payment.status = 'Cancelled';
    }

    await payment.save();

    if (payment.bankAccount) {
      await recalculateBankBalance(payment.bankAccount);
    }

    await logAudit({
      action: 'Income Payment Refunded',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.receiptNumber || payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: refundAmt,
      reason: `Refund of ₹${refundAmt} processed for ${payment.clientName}. Reason: ${refundReason || 'N/A'}`,
    });

    res.json(
      successResponse(
        { payment, refundedAmount: refundAmt },
        `Refund of ₹${refundAmt} successfully recorded. Invoice balances and bank accounts updated.`
      )
    );
  }),

  // 15.5 Authorized Payment Cancellation / Reversal
  cancelIncomePayment: asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw createNotFoundError('Payment record not found');
    if (payment.status === 'Cancelled') {
      throw createValidationError('Payment is already cancelled');
    }

    // Restore any allocated invoices
    if (Array.isArray(payment.allocations) && payment.allocations.length > 0) {
      for (const alloc of payment.allocations) {
        const inv = await Invoice.findById(alloc.invoice);
        if (inv) {
          inv.paidAmount = Math.max(0, Math.round(((Number(inv.paidAmount) || 0) - alloc.amount) * 100) / 100);
          inv.paymentHistory = inv.paymentHistory.filter(
            (ph) => String(ph.payment) !== String(payment._id)
          );
          if (inv.recovery && inv.recovery.status === 'Recovered') {
            inv.recovery.status = 'Follow-up Required';
          }
          await inv.save();
        }
      }
    }

    payment.status = 'Cancelled';
    payment.reversal = {
      isReversed: true,
      reversedAt: new Date(),
      reversalReason: reason || 'Cancelled by Finance Authority',
      reversedBy: req.user?.userId || null,
    };
    await payment.save();

    if (payment.bankAccount) {
      await recalculateBankBalance(payment.bankAccount);
    }

    await logAudit({
      action: 'Income Payment Reversed',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.receiptNumber || payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payment.amount,
      reason: `Payment receipt ${payment.receiptNumber || payment.paymentNumber} reversed. Reason: ${reason || 'N/A'}`,
    });

    res.json(
      successResponse(
        { payment },
        `Payment ${payment.receiptNumber || payment.paymentNumber} cancelled and reversed successfully`
      )
    );
  }),

  // 15.5.1 Update Income Payment Details
  updateIncomePayment: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const payment = await Payment.findById(id);
    if (!payment) throw createNotFoundError('Payment record not found');

    if (req.body.incomeCategory !== undefined) {
      payment.incomeCategory = req.body.incomeCategory;
      payment.category = req.body.incomeCategory;
    }
    if (req.body.paymentDate !== undefined) {
      payment.paymentDate = new Date(req.body.paymentDate);
    }
    if (req.body.paymentMethod !== undefined) {
      payment.paymentMethod = req.body.paymentMethod;
    }
    if (req.body.transactionReference !== undefined) {
      payment.transactionReference = req.body.transactionReference;
    }
    if (req.body.notes !== undefined) {
      payment.notes = req.body.notes;
    }
    if (req.body.bankAccountId && mongoose.Types.ObjectId.isValid(req.body.bankAccountId)) {
      const bAcc = await BankAccount.findById(req.body.bankAccountId);
      if (bAcc) {
        payment.bankAccount = bAcc._id;
        payment.bankAccountName = `${bAcc.bankName} - ${bAcc.accountName}`;
      }
    }

    await payment.save();

    await logAudit({
      action: 'Income Payment Updated',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.receiptNumber || payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: payment.amount,
      reason: `Income record ${payment.receiptNumber || payment.paymentNumber} details updated`,
    });

    res.json(successResponse(payment, 'Income record updated successfully'));
  }),

  // 15.5.2 Payment Allocation (Allocate Unallocated Payment to Invoice)
  allocateIncomePayment: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { invoiceId, amount } = req.body;

    const allocAmount = Number(amount);
    if (!allocAmount || allocAmount <= 0) {
      throw createValidationError('Allocation amount must be greater than 0');
    }

    const payment = await Payment.findById(id);
    if (!payment) throw createNotFoundError('Payment record not found');

    const currentUnallocated = Number(payment.unallocatedAmount) || 0;
    if (allocAmount > currentUnallocated + 0.01) {
      throw createValidationError(
        `Allocation amount (₹${allocAmount}) exceeds available unallocated payment balance (₹${currentUnallocated})`
      );
    }

    if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
      throw createValidationError('Valid invoice reference is required');
    }

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) throw createNotFoundError('Invoice not found');

    const currentBal = Number(invoice.balance) || 0;
    if (allocAmount > currentBal + 0.01) {
      throw createValidationError(
        `Allocation amount (₹${allocAmount}) exceeds invoice outstanding balance (₹${currentBal})`
      );
    }

    // 1. Update Payment record
    payment.allocatedAmount = Math.round(((Number(payment.allocatedAmount) || 0) + allocAmount) * 100) / 100;
    payment.unallocatedAmount = Math.max(0, Math.round((currentUnallocated - allocAmount) * 100) / 100);
    payment.allocations = payment.allocations || [];
    payment.allocations.push({
      invoice: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      amount: allocAmount,
    });
    if (!payment.invoice) {
      payment.invoice = invoice._id;
    }
    await payment.save();

    // 2. Update Invoice record
    invoice.paidAmount = Math.round(((Number(invoice.paidAmount) || 0) + allocAmount) * 100) / 100;
    invoice.paymentHistory = invoice.paymentHistory || [];
    invoice.paymentHistory.push({
      payment: payment._id,
      paymentNumber: payment.paymentNumber,
      receiptNumber: payment.receiptNumber,
      amount: allocAmount,
      paymentDate: new Date(),
      paymentMethod: payment.paymentMethod,
      transactionReference: payment.transactionReference,
      bankAccount: payment.bankAccount || null,
      recordedBy: req.user?.userId || null,
    });

    // 3. Recovery Module Sync
    if (invoice.recovery) {
      const rem = Math.max(0, (Number(invoice.total) || 0) - invoice.paidAmount);
      if (rem <= 0.01) {
        invoice.recovery.status = 'Recovered';
        invoice.recovery.notes = invoice.recovery.notes || [];
        invoice.recovery.notes.push({
          date: new Date(),
          note: `Allocated ₹${allocAmount} from Receipt ${payment.receiptNumber || payment.paymentNumber}. Invoice fully settled.`,
          followUpBy: getUserName(req.user),
        });
        if (invoice.recovery.promiseToPay && invoice.recovery.promiseToPay.status === 'Active') {
          invoice.recovery.promiseToPay.status = 'Fulfilled';
        }
      } else {
        invoice.recovery.status = 'Partially Recovered';
        if (invoice.recovery.promiseToPay && invoice.recovery.promiseToPay.status === 'Active') {
          invoice.recovery.promiseToPay.status = 'Partially Fulfilled';
        }
      }
    }

    await invoice.save(); // pre('save') recalculates balance & status (Paid / Partially Paid)

    // 4. Audit Log
    await logAudit({
      action: 'Payment Allocated',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.receiptNumber || payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: allocAmount,
      reason: `Allocated ₹${allocAmount} from ${payment.receiptNumber || payment.paymentNumber} to Invoice ${invoice.invoiceNumber}. Remaining unallocated: ₹${payment.unallocatedAmount}`,
    });

    res.json(
      successResponse(
        { payment, invoice },
        `₹${allocAmount} successfully allocated to Invoice ${invoice.invoiceNumber}`
      )
    );
  }),

  // 15.6 Recurring Income Plans: List with MRR/ARR Statistics
  listRecurringPlans: asyncHandler(async (req, res) => {
    const { status, clientId, frequency, search } = req.query;
    const filter = {};

    if (status && status !== 'All') filter.status = status;
    if (clientId && clientId !== 'All' && mongoose.Types.ObjectId.isValid(clientId)) {
      filter.client = new mongoose.Types.ObjectId(clientId);
    }
    if (frequency && frequency !== 'All') filter.billingFrequency = frequency;
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { planNumber: { $regex: q, $options: 'i' } },
        { planName: { $regex: q, $options: 'i' } },
        { clientName: { $regex: q, $options: 'i' } },
      ];
    }

    const plans = await RecurringIncomePlan.find(filter)
      .populate('client', 'name companyName email phone')
      .populate('project', 'name code')
      .sort({ nextBillingDate: 1 });

    // Compute Metrics: MRR and ARR from Active Plans
    const allActivePlans = await RecurringIncomePlan.find({ status: 'Active' });
    let mrr = 0;
    allActivePlans.forEach((p) => {
      const amt = Number(p.contractAmount) || 0;
      switch (p.billingFrequency) {
        case 'Weekly':
          mrr += amt * 4.33;
          break;
        case 'Bi-Weekly':
          mrr += amt * 2.16;
          break;
        case 'Monthly':
          mrr += amt;
          break;
        case 'Quarterly':
          mrr += amt / 3;
          break;
        case 'Semi-Annually':
          mrr += amt / 6;
          break;
        case 'Annually':
          mrr += amt / 12;
          break;
        default:
          mrr += amt;
      }
    });
    const arr = mrr * 12;

    const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const upcomingCount = allActivePlans.filter(
      (p) => p.nextBillingDate && new Date(p.nextBillingDate) <= in30Days
    ).length;

    res.json(
      successResponse(
        {
          plans,
          stats: {
            totalPlansCount: plans.length,
            activePlansCount: allActivePlans.length,
            mrr: Math.round(mrr),
            arr: Math.round(arr),
            upcomingCount,
          },
        },
        'Recurring income plans retrieved'
      )
    );
  }),

  // 15.7 Create Recurring Plan
  createRecurringPlan: asyncHandler(async (req, res) => {
    const {
      planName,
      clientId,
      projectId,
      category,
      billingFrequency,
      contractAmount,
      startDate,
      nextBillingDate,
      endDate,
      paymentTerms,
      notes,
    } = req.body;

    if (!planName || !String(planName).trim()) {
      throw createValidationError('Plan name is required');
    }
    if (!clientId || !mongoose.Types.ObjectId.isValid(clientId)) {
      throw createValidationError('Valid client is required');
    }
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');

    const amount = Number(contractAmount);
    if (!amount || amount <= 0) {
      throw createValidationError('Contract amount must be greater than 0');
    }
    if (!startDate) throw createValidationError('Start date is required');

    let projectDoc = null;
    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      projectDoc = await Project.findById(projectId);
    }

    const planNumber = await getNextPlanNumber();

    const plan = await RecurringIncomePlan.create({
      planNumber,
      planName: String(planName).trim(),
      client: client._id,
      clientName: client.name || client.companyName || 'Client',
      project: projectDoc?._id || null,
      projectName: projectDoc?.name || '',
      category: category || 'Website Maintenance / AMC',
      billingFrequency: billingFrequency || 'Monthly',
      contractAmount: amount,
      currency: client.currency || 'INR',
      startDate: new Date(startDate),
      nextBillingDate: nextBillingDate ? new Date(nextBillingDate) : new Date(startDate),
      endDate: endDate ? new Date(endDate) : null,
      paymentTerms: paymentTerms || 'Net 30',
      status: 'Active',
      notes: notes || '',
      createdBy: req.user?.userId || null,
    });

    await logAudit({
      action: 'Recurring Plan Created',
      entityType: 'RecurringIncomePlan',
      entityId: plan._id,
      reference: planNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount,
      reason: `Recurring billing plan ${planNumber} created for ${client.name || 'Client'} (${plan.billingFrequency}: ₹${amount})`,
    });

    res.json(createdResponse(plan, `Recurring plan ${planNumber} created successfully`));
  }),

  // 15.8 Update Recurring Plan
  updateRecurringPlan: asyncHandler(async (req, res) => {
    const plan = await RecurringIncomePlan.findById(req.params.id);
    if (!plan) throw createNotFoundError('Recurring plan not found');

    const allowed = [
      'planName',
      'category',
      'billingFrequency',
      'contractAmount',
      'nextBillingDate',
      'endDate',
      'paymentTerms',
      'notes',
    ];

    allowed.forEach((k) => {
      if (req.body[k] !== undefined) plan[k] = req.body[k];
    });

    await plan.save();

    await logAudit({
      action: 'Recurring Plan Updated',
      entityType: 'RecurringIncomePlan',
      entityId: plan._id,
      reference: plan.planNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: plan.contractAmount,
      reason: `Recurring plan ${plan.planNumber} details updated`,
    });

    res.json(successResponse(plan, 'Recurring plan updated successfully'));
  }),

  // 15.9 Toggle Recurring Plan Status (Pause / Resume / Complete / Cancel)
  toggleRecurringPlanStatus: asyncHandler(async (req, res) => {
    const { status } = req.body;
    const allowed = ['Active', 'Paused', 'Completed', 'Cancelled'];
    if (!allowed.includes(status)) {
      throw createValidationError(`Status must be one of: ${allowed.join(', ')}`);
    }

    const plan = await RecurringIncomePlan.findById(req.params.id);
    if (!plan) throw createNotFoundError('Recurring plan not found');

    const prev = plan.status;
    plan.status = status;
    await plan.save();

    await logAudit({
      action: 'Recurring Plan Status Changed',
      entityType: 'RecurringIncomePlan',
      entityId: plan._id,
      reference: plan.planNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: `Plan ${plan.planNumber} status changed from ${prev} to ${status}`,
    });

    res.json(successResponse(plan, `Plan status updated to ${status}`));
  }),

  // 15.10 Generate Invoice from Recurring Billing Schedule
  generateRecurringInvoice: asyncHandler(async (req, res) => {
    const plan = await RecurringIncomePlan.findById(req.params.id);
    if (!plan) throw createNotFoundError('Recurring plan not found');

    const invCount = await Invoice.countDocuments();
    const currentYear = new Date().getFullYear();
    const invoiceNumber = `INV-${currentYear}-${String(invCount + 1001).padStart(5, '0')}`;

    const client = await Client.findById(plan.client);
    const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const newInvoice = await Invoice.create({
      user: req.user?.userId || plan.createdBy,
      invoiceNumber,
      clientName: plan.clientName,
      client: plan.client,
      project: plan.project || null,
      issueDate: new Date(),
      dueDate,
      amount: plan.contractAmount,
      subtotal: plan.contractAmount,
      total: plan.contractAmount,
      balance: plan.contractAmount,
      paidAmount: 0,
      status: 'Sent',
      paymentTerms: plan.paymentTerms || 'Net 30',
      description: `Recurring billing for ${plan.planName} (${plan.billingFrequency})`,
      items: [
        {
          name: plan.planName,
          description: `Contract billing schedule: ${plan.billingFrequency}`,
          qty: 1,
          rate: plan.contractAmount,
          amount: plan.contractAmount,
        },
      ],
      internalNotes: `Auto-generated from Recurring Plan ${plan.planNumber}`,
    });

    // Advance next billing date based on frequency
    const currentNext = new Date(plan.nextBillingDate || new Date());
    let nextDate = new Date(currentNext);
    switch (plan.billingFrequency) {
      case 'Weekly':
        nextDate.setDate(nextDate.getDate() + 7);
        break;
      case 'Bi-Weekly':
        nextDate.setDate(nextDate.getDate() + 14);
        break;
      case 'Monthly':
        nextDate.setMonth(nextDate.getMonth() + 1);
        break;
      case 'Quarterly':
        nextDate.setMonth(nextDate.getMonth() + 3);
        break;
      case 'Semi-Annually':
        nextDate.setMonth(nextDate.getMonth() + 6);
        break;
      case 'Annually':
        nextDate.setFullYear(nextDate.getFullYear() + 1);
        break;
      default:
        nextDate.setMonth(nextDate.getMonth() + 1);
    }

    plan.nextBillingDate = nextDate;
    plan.generatedInvoicesCount = (plan.generatedInvoicesCount || 0) + 1;
    plan.totalInvoicedAmount = (plan.totalInvoicedAmount || 0) + plan.contractAmount;
    plan.billingHistory.push({
      billingDate: new Date(),
      amount: plan.contractAmount,
      invoice: newInvoice._id,
      invoiceNumber: newInvoice.invoiceNumber,
      status: 'Generated',
    });
    await plan.save();

    await logAudit({
      action: 'Invoice Generated from Recurring Plan',
      entityType: 'Invoice',
      entityId: newInvoice._id,
      reference: newInvoice.invoiceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: plan.contractAmount,
      reason: `Invoice ${newInvoice.invoiceNumber} created from recurring plan ${plan.planNumber}`,
    });

    res.json(
      createdResponse(
        { invoice: newInvoice, plan },
        `Invoice ${newInvoice.invoiceNumber} successfully generated for recurring plan ${plan.planNumber}`
      )
    );
  }),

  // 15.11 Branded Receipt Document Details
  getIncomeReceiptDetails: asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id)
      .populate('client')
      .populate('bankAccount')
      .populate('recordedBy', 'firstName lastName email');

    if (!payment) throw createNotFoundError('Payment record not found');

    const company = await CompanySetting.findOne();
    const invoiceIds = (payment.allocations || []).map((a) => a.invoice).filter(Boolean);
    const relatedInvoices = await Invoice.find({ _id: { $in: invoiceIds } });

    res.json(
      successResponse(
        {
          payment,
          company: {
            companyName: company?.companyName || 'Aasha SM Tech Pvt. Ltd.',
            email: company?.email || 'contact@aashasmtech.com',
            phone: company?.phone || '+91 98765 43210',
            address: company?.address || 'Corporate Financial Center, IT Hub',
            gstin: company?.gstin || '27AAAAA0000A1Z5',
            logoUrl: company?.logoUrl || '',
          },
          relatedInvoices,
        },
        'Receipt details retrieved'
      )
    );
  }),

  // 15.12 Comprehensive Income Reports (15 Exact Standardized Reports)
  getIncomeReports: asyncHandler(async (req, res) => {
    const { reportType = 'income_summary', startDate, endDate, clientId, category } = req.query;
    const now = new Date();
    let start = new Date(now.getFullYear(), 0, 1);
    let end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);

    if (startDate) start = new Date(startDate);
    if (endDate) end = new Date(new Date(endDate).setHours(23, 59, 59, 999));

    const paymentFilter = {
      transactionType: 'Income',
      paymentDate: { $gte: start, $lte: end },
    };
    if (clientId && clientId !== 'All' && mongoose.Types.ObjectId.isValid(clientId)) {
      paymentFilter.client = new mongoose.Types.ObjectId(clientId);
    }
    if (category && category !== 'All') {
      paymentFilter.$or = [{ incomeCategory: category }, { category }];
    }

    const payments = await Payment.find(paymentFilter)
      .populate('client', 'name companyName')
      .populate('bankAccount', 'bankName accountName');

    const invoiceFilter = {
      issueDate: { $gte: start, $lte: end },
      status: { $nin: ['Draft', 'Cancelled'] },
    };
    if (clientId && clientId !== 'All' && mongoose.Types.ObjectId.isValid(clientId)) {
      invoiceFilter.client = new mongoose.Types.ObjectId(clientId);
    }
    const invoices = await Invoice.find(invoiceFilter).populate('client', 'name companyName');

    let reportResponse = {};

    switch (reportType) {
      case 'income_summary': {
        const totalReceived = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const totalRefunded = payments.reduce(
          (sum, p) => sum + (p.refund?.isRefunded ? Number(p.refund.refundAmount) || 0 : 0),
          0
        );
        const netIncome = totalReceived - totalRefunded;
        const totalBilled = invoices.reduce((sum, i) => sum + (Number(i.total) || 0), 0);
        const totalOutstanding = invoices.reduce((sum, i) => sum + (Number(i.balance) || 0), 0);

        reportResponse = {
          title: 'Income Summary Report',
          summary: {
            totalReceived: Math.round(totalReceived),
            totalRefunded: Math.round(totalRefunded),
            netIncome: Math.round(netIncome),
            totalBilled: Math.round(totalBilled),
            totalOutstanding: Math.round(totalOutstanding),
            collectionEfficiency: totalBilled > 0 ? Math.round((totalReceived / totalBilled) * 100) : 0,
          },
          data: payments.map((p) => ({
            receiptNumber: p.receiptNumber || p.paymentNumber,
            date: p.paymentDate,
            client: p.clientName,
            category: p.incomeCategory || p.category,
            method: p.paymentMethod,
            amount: p.amount,
            status: p.status,
          })),
        };
        break;
      }

      case 'monthly_income': {
        const monthly = {};
        payments.forEach((p) => {
          const m = new Date(p.paymentDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
          if (!monthly[m]) monthly[m] = { month: m, received: 0, refunded: 0, transactionsCount: 0 };
          const a = Number(p.amount) || 0;
          const r = p.refund?.isRefunded ? Number(p.refund.refundAmount) || 0 : 0;
          monthly[m].received += a;
          monthly[m].refunded += r;
          monthly[m].transactionsCount += 1;
        });

        const data = Object.values(monthly).map((m) => ({
          ...m,
          net: m.received - m.refunded,
        }));

        reportResponse = {
          title: 'Monthly Income Report',
          summary: {
            totalMonths: data.length,
            totalReceived: data.reduce((s, d) => s + d.received, 0),
            totalNet: data.reduce((s, d) => s + d.net, 0),
          },
          data,
        };
        break;
      }

      case 'income_by_client': {
        const clientMap = {};
        payments.forEach((p) => {
          const c = p.clientName || 'Direct Client';
          if (!clientMap[c]) clientMap[c] = { client: c, received: 0, transactionsCount: 0 };
          clientMap[c].received += Number(p.amount) || 0;
          clientMap[c].transactionsCount += 1;
        });
        invoices.forEach((inv) => {
          const c = inv.clientName || 'Direct Client';
          if (!clientMap[c]) clientMap[c] = { client: c, received: 0, transactionsCount: 0 };
          clientMap[c].billed = (clientMap[c].billed || 0) + (Number(inv.total) || 0);
          clientMap[c].balance = (clientMap[c].balance || 0) + (Number(inv.balance) || 0);
        });

        const data = Object.values(clientMap).sort((a, b) => b.received - a.received);

        reportResponse = {
          title: 'Income by Client Report',
          summary: {
            clientsCount: data.length,
            totalReceived: data.reduce((s, d) => s + d.received, 0),
          },
          data,
        };
        break;
      }

      case 'income_by_project': {
        const projMap = {};
        payments.forEach((p) => {
          const proj = p.project?.name || 'General Operations';
          if (!projMap[proj]) projMap[proj] = { project: proj, received: 0, count: 0 };
          projMap[proj].received += Number(p.amount) || 0;
          projMap[proj].count += 1;
        });
        reportResponse = {
          title: 'Income by Project Report',
          summary: { totalProjects: Object.keys(projMap).length },
          data: Object.values(projMap).sort((a, b) => b.received - a.received),
        };
        break;
      }

      case 'income_by_category': {
        const catMap = {};
        payments.forEach((p) => {
          const cat = p.incomeCategory || p.category || 'Other Services';
          if (!catMap[cat]) catMap[cat] = { category: cat, received: 0, count: 0 };
          catMap[cat].received += Number(p.amount) || 0;
          catMap[cat].count += 1;
        });
        reportResponse = {
          title: 'Income by Service / Category Report',
          summary: { totalCategories: Object.keys(catMap).length },
          data: Object.values(catMap).sort((a, b) => b.received - a.received),
        };
        break;
      }

      case 'invoice_collection': {
        const data = invoices.map((inv) => ({
          invoiceNumber: inv.invoiceNumber,
          date: inv.issueDate,
          client: inv.clientName,
          total: inv.total,
          paid: inv.paidAmount,
          balance: inv.balance,
          status: inv.status,
          collectionPct: inv.total > 0 ? Math.round((inv.paidAmount / inv.total) * 100) : 0,
        }));
        reportResponse = {
          title: 'Invoice Collection Report',
          summary: {
            invoicesCount: data.length,
            totalBilled: data.reduce((s, d) => s + d.total, 0),
            totalCollected: data.reduce((s, d) => s + d.paid, 0),
            totalOutstanding: data.reduce((s, d) => s + d.balance, 0),
          },
          data,
        };
        break;
      }

      case 'received_vs_outstanding': {
        const billed = invoices.reduce((s, i) => s + (Number(i.total) || 0), 0);
        const received = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
        const outstanding = invoices.reduce((s, i) => s + (Number(i.balance) || 0), 0);
        reportResponse = {
          title: 'Received vs Outstanding Report',
          summary: { billed, received, outstanding },
          data: [
            { metric: 'Total Invoiced', amount: billed, percentage: '100%' },
            {
              metric: 'Total Collections',
              amount: received,
              percentage: billed > 0 ? `${Math.round((received / billed) * 100)}%` : '0%',
            },
            {
              metric: 'Outstanding Balance',
              amount: outstanding,
              percentage: billed > 0 ? `${Math.round((outstanding / billed) * 100)}%` : '0%',
            },
          ],
        };
        break;
      }

      case 'overdue_receivables': {
        const overdues = invoices.filter(
          (inv) => Number(inv.balance) > 0 && inv.dueDate && new Date(inv.dueDate) < now
        );
        const data = overdues.map((inv) => {
          const days = Math.floor((now - new Date(inv.dueDate)) / (24 * 60 * 60 * 1000));
          return {
            invoiceNumber: inv.invoiceNumber,
            client: inv.clientName,
            dueDate: inv.dueDate,
            daysOverdue: days,
            balance: inv.balance,
            recoveryOwner: inv.recovery?.ownerName || 'Unassigned',
            recoveryStatus: inv.recovery?.status || 'Follow-up Required',
          };
        });
        reportResponse = {
          title: 'Overdue Receivables Report',
          summary: {
            overdueCount: data.length,
            overdueTotal: data.reduce((s, d) => s + d.balance, 0),
          },
          data,
        };
        break;
      }

      case 'payment_method': {
        const mObj = {};
        payments.forEach((p) => {
          const m = p.paymentMethod || 'Bank Transfer';
          if (!mObj[m]) mObj[m] = { method: m, total: 0, count: 0 };
          mObj[m].total += Number(p.amount) || 0;
          mObj[m].count += 1;
        });
        reportResponse = {
          title: 'Payment Method Report',
          summary: { totalMethods: Object.keys(mObj).length },
          data: Object.values(mObj).sort((a, b) => b.total - a.total),
        };
        break;
      }

      case 'recurring_billing': {
        const plans = await RecurringIncomePlan.find();
        const data = plans.map((p) => ({
          planNumber: p.planNumber,
          planName: p.planName,
          client: p.clientName,
          frequency: p.billingFrequency,
          amount: p.contractAmount,
          status: p.status,
          nextBilling: p.nextBillingDate,
          invoicesGenerated: p.generatedInvoicesCount || 0,
          totalInvoiced: p.totalInvoicedAmount || 0,
        }));
        reportResponse = {
          title: 'Recurring Billing Report',
          summary: {
            totalPlans: data.length,
            activePlans: data.filter((d) => d.status === 'Active').length,
          },
          data,
        };
        break;
      }

      case 'payment_allocation': {
        const data = payments.map((p) => ({
          receiptNumber: p.receiptNumber || p.paymentNumber,
          client: p.clientName,
          date: p.paymentDate,
          totalAmount: p.amount,
          allocatedAmount: p.allocatedAmount || 0,
          unallocatedAmount: p.unallocatedAmount || 0,
          allocatedInvoices: (p.allocations || []).map((a) => `${a.invoiceNumber} (₹${a.amount})`).join(', ') || 'None',
        }));
        reportResponse = {
          title: 'Payment Allocation Report',
          summary: {
            totalPayments: data.length,
            totalAllocated: data.reduce((s, d) => s + d.allocatedAmount, 0),
            totalUnallocated: data.reduce((s, d) => s + d.unallocatedAmount, 0),
          },
          data,
        };
        break;
      }

      case 'unallocated_payments': {
        const unalloc = payments.filter((p) => (Number(p.unallocatedAmount) || 0) > 0);
        const data = unalloc.map((p) => ({
          receiptNumber: p.receiptNumber || p.paymentNumber,
          client: p.clientName,
          date: p.paymentDate,
          totalAmount: p.amount,
          unallocatedAmount: p.unallocatedAmount,
          method: p.paymentMethod,
          reference: p.transactionReference,
        }));
        reportResponse = {
          title: 'Unallocated Payments Report',
          summary: {
            count: data.length,
            totalUnallocated: data.reduce((s, d) => s + d.unallocatedAmount, 0),
          },
          data,
        };
        break;
      }

      case 'refunds_adjustments': {
        const refunds = payments.filter((p) => p.refund?.isRefunded || p.reversal?.isReversed);
        const data = refunds.map((p) => ({
          receiptNumber: p.receiptNumber || p.paymentNumber,
          client: p.clientName,
          originalAmount: p.amount,
          refundAmount: p.refund?.refundAmount || p.amount,
          refundDate: p.refund?.refundDate || p.reversal?.reversedAt || p.updatedAt,
          reason: p.refund?.refundReason || p.reversal?.reversalReason || 'N/A',
          reference: p.refund?.refundReference || 'N/A',
        }));
        reportResponse = {
          title: 'Refunds and Adjustments Report',
          summary: {
            count: data.length,
            totalRefunded: data.reduce((s, d) => s + d.refundAmount, 0),
          },
          data,
        };
        break;
      }

      case 'reconciliation_status': {
        const reconciled = payments.filter((p) => p.isReconciled);
        const unreconciled = payments.filter((p) => !p.isReconciled);
        reportResponse = {
          title: 'Bank Reconciliation Status Report',
          summary: {
            reconciledCount: reconciled.length,
            reconciledAmount: reconciled.reduce((s, p) => s + (Number(p.amount) || 0), 0),
            unreconciledCount: unreconciled.length,
            unreconciledAmount: unreconciled.reduce((s, p) => s + (Number(p.amount) || 0), 0),
          },
          data: payments.map((p) => ({
            receiptNumber: p.receiptNumber || p.paymentNumber,
            date: p.paymentDate,
            client: p.clientName,
            amount: p.amount,
            bankAccount: p.bankAccountName || 'Default Account',
            isReconciled: p.isReconciled ? 'Reconciled' : 'Pending',
            reconciledAt: p.reconciledAt || null,
          })),
        };
        break;
      }

      case 'recovery_collection': {
        const recoveryInvoices = invoices.filter((inv) => inv.recovery && inv.recovery.status !== 'Not Started');
        const data = recoveryInvoices.map((inv) => ({
          invoiceNumber: inv.invoiceNumber,
          client: inv.clientName,
          totalAmount: inv.total,
          recoveredAmount: inv.paidAmount,
          outstandingBalance: inv.balance,
          status: inv.recovery.status,
          owner: inv.recovery.ownerName || 'Unassigned',
          lastFollowUp: inv.recovery.lastFollowUp,
          promisedAmount: inv.recovery.promiseToPay?.amount || 0,
        }));
        reportResponse = {
          title: 'Payment Recovery Collection Report',
          summary: {
            totalCases: data.length,
            totalRecovered: data.reduce((s, d) => s + d.recoveredAmount, 0),
            totalOutstanding: data.reduce((s, d) => s + d.outstandingBalance, 0),
          },
          data,
        };
        break;
      }

      default:
        throw createValidationError(`Unsupported report type: ${reportType}`);
    }

    reportResponse.generatedAt = new Date();
    reportResponse.dateRange = { start, end };
    res.json(successResponse(reportResponse, `${reportResponse.title} generated successfully`));
  }),

  // 15.13 Income Settings Management
  getIncomeSettings: asyncHandler(async (req, res) => {
    const settings = await getOrCreateFinanceSettings();
    res.json(
      successResponse(
        {
          incomeCategories: settings.incomeCategories || [],
          receiptPrefix: settings.receiptPrefix || 'RCP',
          nextReceiptSequence: settings.nextReceiptSequence || 1001,
          defaultPaymentTerms: settings.defaultPaymentTerms || 30,
          currency: settings.currency || 'INR',
        },
        'Income settings retrieved'
      )
    );
  }),

  updateIncomeSettings: asyncHandler(async (req, res) => {
    const settings = await getOrCreateFinanceSettings();
    const { incomeCategories, receiptPrefix, nextReceiptSequence, defaultPaymentTerms } = req.body;

    if (Array.isArray(incomeCategories)) {
      settings.incomeCategories = incomeCategories.map((c) => String(c).trim()).filter(Boolean);
    }
    if (receiptPrefix && String(receiptPrefix).trim()) {
      settings.receiptPrefix = String(receiptPrefix).trim().toUpperCase();
    }
    if (nextReceiptSequence && Number(nextReceiptSequence) > 0) {
      settings.nextReceiptSequence = Number(nextReceiptSequence);
    }
    if (defaultPaymentTerms !== undefined && Number(defaultPaymentTerms) >= 0) {
      settings.defaultPaymentTerms = Number(defaultPaymentTerms);
    }

    settings.updatedBy = req.user?.userId || null;
    await settings.save();

    await logAudit({
      action: 'Income Settings Updated',
      entityType: 'Configuration',
      entityId: settings._id,
      reference: 'income_settings',
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: 'Income categories and receipt numbering sequence updated',
    });

    res.json(successResponse(settings, 'Income settings saved successfully'));
  }),

  // 15.14 Reconcile / Unmatch Single Payment
  reconcileIncomePayment: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const payment = await Payment.findById(id);
    if (!payment) throw createNotFoundError('Payment not found');

    const shouldReconcile = req.body.isReconciled !== undefined ? Boolean(req.body.isReconciled) : !payment.isReconciled;
    payment.isReconciled = shouldReconcile;
    payment.reconciledAt = shouldReconcile ? new Date() : null;
    payment.reconciledBy = shouldReconcile ? req.user?.userId || null : null;
    if (req.body.notes !== undefined) {
      payment.notes = req.body.notes;
    }
    await payment.save();

    await logAudit({
      action: shouldReconcile ? 'Payment Reconciled' : 'Payment Unreconciled',
      entityType: 'Payment',
      entityId: payment._id,
      reference: payment.receiptNumber || payment.paymentNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: shouldReconcile
        ? `Payment receipt ${payment.receiptNumber || payment.paymentNumber} marked as reconciled with bank`
        : `Payment receipt ${payment.receiptNumber || payment.paymentNumber} marked as pending reconciliation`,
    });

    res.json(successResponse(payment, shouldReconcile ? 'Payment marked as reconciled' : 'Payment marked as pending reconciliation'));
  }),

  // ==========================================
  // 16. SALARY MODULE: ADVANCE & EXTRA SALARY
  // ==========================================
  listSalaryEmployees: asyncHandler(async (req, res) => {
    const { search, department } = req.query;
    const filter = {
      isActive: { $ne: false },
      employmentStatus: { $nin: ['Terminated', 'Exited'] },
    };

    if (department && department !== 'All') {
      filter.department = department;
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { firstName: { $regex: q, $options: 'i' } },
        { lastName: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
        { 'jobDetails.employeeId': { $regex: q, $options: 'i' } },
        { designation: { $regex: q, $options: 'i' } },
      ];
    }

    const employees = await User.find(filter)
      .select('firstName lastName email phone department designation jobDetails bankDetails salaryDetails isActive employmentStatus')
      .sort({ firstName: 1 });

    const employeeIds = employees.map((e) => e._id);
    const activeAdvances = await SalaryAdvance.find({
      employee: { $in: employeeIds },
      status: { $in: ['Disbursed', 'In Recovery'] },
    });

    const advanceMap = {};
    activeAdvances.forEach((adv) => {
      const empId = String(adv.employee);
      advanceMap[empId] = (advanceMap[empId] || 0) + (adv.balanceOutstanding || 0);
    });

    const result = employees.map((emp) => {
      const sal = emp.salaryDetails || {};
      const basic = Number(sal.basicSalary) || 0;
      const allowances = Number(sal.allowances) || 0;
      const bonus = Number(sal.bonus) || 0;
      const deductions = Number(sal.deductions) || 0;
      const netSalary = Math.max(0, basic + allowances + bonus - deductions);
      const outstandingAdvance = advanceMap[String(emp._id)] || 0;

      const rawAcc = emp.bankDetails?.accountNumber || '';
      const maskedAccount = rawAcc.length > 4 ? `••••••••${rawAcc.slice(-4)}` : rawAcc || 'Not Provided';

      return {
        _id: emp._id,
        employeeId: emp.jobDetails?.employeeId || `EMP-${String(emp._id).slice(-4).toUpperCase()}`,
        name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email,
        email: emp.email,
        phone: emp.phone,
        department: emp.department || emp.jobDetails?.department || 'General',
        designation: emp.designation || emp.jobDetails?.designation || 'Staff',
        joiningDate: emp.jobDetails?.joiningDate || null,
        employmentType: emp.jobDetails?.employmentType || 'Full Time',
        salaryStructure: {
          basicSalary: basic,
          allowances,
          bonus,
          deductions,
          netSalary,
          currency: sal.currency || 'INR',
          effectiveDate: sal.effectiveDate || null,
        },
        bankDetails: {
          accountHolderName: emp.bankDetails?.accountHolderName || '',
          bankName: emp.bankDetails?.bankName || '',
          accountNumber: maskedAccount,
          rawAccountNumber: rawAcc,
          ifscCode: emp.bankDetails?.ifscCode || '',
          branchName: emp.bankDetails?.branchName || '',
        },
        outstandingAdvance,
      };
    });

    res.json(successResponse(result, 'Salary employee structures retrieved successfully'));
  }),

  updateSalaryStructure: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const {
      basicSalary,
      hra,
      conveyance,
      medicalAllowance,
      specialAllowance,
      allowances,
      bonus,
      pf,
      professionalTax,
      tds,
      deductions,
      bankDetails,
    } = req.body;

    const employee = await User.findById(id);
    if (!employee) throw createNotFoundError('Employee not found');

    const prevSalary = { ...(employee.salaryDetails ? employee.salaryDetails.toObject?.() || employee.salaryDetails : {}) };

    if (!employee.salaryDetails) employee.salaryDetails = {};
    if (basicSalary !== undefined) employee.salaryDetails.basicSalary = Math.max(0, Number(basicSalary) || 0);
    if (hra !== undefined) employee.salaryDetails.hra = Math.max(0, Number(hra) || 0);
    if (conveyance !== undefined) employee.salaryDetails.conveyance = Math.max(0, Number(conveyance) || 0);
    if (medicalAllowance !== undefined) employee.salaryDetails.medicalAllowance = Math.max(0, Number(medicalAllowance) || 0);
    if (specialAllowance !== undefined) employee.salaryDetails.specialAllowance = Math.max(0, Number(specialAllowance) || 0);
    if (allowances !== undefined) {
      employee.salaryDetails.allowances = Math.max(0, Number(allowances) || 0);
    } else if (hra !== undefined || conveyance !== undefined || medicalAllowance !== undefined || specialAllowance !== undefined) {
      employee.salaryDetails.allowances =
        (employee.salaryDetails.hra || 0) +
        (employee.salaryDetails.conveyance || 0) +
        (employee.salaryDetails.medicalAllowance || 0) +
        (employee.salaryDetails.specialAllowance || 0);
    }
    if (bonus !== undefined) employee.salaryDetails.bonus = Math.max(0, Number(bonus) || 0);
    if (pf !== undefined) employee.salaryDetails.pf = Math.max(0, Number(pf) || 0);
    if (professionalTax !== undefined) employee.salaryDetails.professionalTax = Math.max(0, Number(professionalTax) || 0);
    if (tds !== undefined) employee.salaryDetails.tds = Math.max(0, Number(tds) || 0);
    if (deductions !== undefined) {
      employee.salaryDetails.deductions = Math.max(0, Number(deductions) || 0);
    } else if (pf !== undefined || professionalTax !== undefined || tds !== undefined) {
      employee.salaryDetails.deductions =
        (employee.salaryDetails.pf || 0) +
        (employee.salaryDetails.professionalTax || 0) +
        (employee.salaryDetails.tds || 0);
    }
    employee.salaryDetails.effectiveDate = new Date();

    if (bankDetails && typeof bankDetails === 'object') {
      if (!employee.bankDetails) employee.bankDetails = {};
      if (bankDetails.accountHolderName !== undefined) employee.bankDetails.accountHolderName = String(bankDetails.accountHolderName).trim();
      if (bankDetails.bankName !== undefined) employee.bankDetails.bankName = String(bankDetails.bankName).trim();
      if (bankDetails.accountNumber !== undefined) employee.bankDetails.accountNumber = String(bankDetails.accountNumber).trim();
      if (bankDetails.ifscCode !== undefined) employee.bankDetails.ifscCode = String(bankDetails.ifscCode).trim().toUpperCase();
      if (bankDetails.branchName !== undefined) employee.bankDetails.branchName = String(bankDetails.branchName).trim();
    }

    await employee.save();

    await logAudit({
      action: 'Salary Structure Updated',
      entityType: 'Salary',
      entityId: employee._id,
      reference: employee.jobDetails?.employeeId || employee.email,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      previousValue: JSON.stringify(prevSalary),
      newValue: JSON.stringify(employee.salaryDetails),
      amount: employee.salaryDetails.basicSalary,
      reason: `Salary structure updated for ${employee.firstName} ${employee.lastName}`,
    });

    res.json(successResponse(employee, 'Salary structure updated successfully'));
  }),

  listSalaryAdvances: asyncHandler(async (req, res) => {
    const { status, employee, search } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }
    if (employee && mongoose.Types.ObjectId.isValid(employee)) {
      filter.employee = employee;
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$or = [
        { advanceNumber: { $regex: q, $options: 'i' } },
        { employeeName: { $regex: q, $options: 'i' } },
        { employeeId: { $regex: q, $options: 'i' } },
        { reason: { $regex: q, $options: 'i' } },
      ];
    }

    const advances = await SalaryAdvance.find(filter)
      .populate('employee', 'firstName lastName email department designation')
      .populate('bankAccount', 'accountName bankName accountNumber')
      .populate('approvedBy', 'firstName lastName email')
      .populate('disbursedBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    const totalRequested = advances.reduce((s, a) => s + (a.requestedAmount || 0), 0);
    const totalApproved = advances.filter(a => ['Approved', 'Disbursed', 'Recovering', 'In Recovery', 'Recovered', 'Fully Recovered', 'Completed'].includes(a.status)).reduce((s, a) => s + (a.approvedAmount || 0), 0);
    const totalDisbursed = advances.reduce((s, a) => s + (a.disbursedAmount || 0), 0);
    const totalRecovered = advances.reduce((s, a) => s + (a.recoveredAmount || 0), 0);
    const totalOutstanding = advances.reduce((s, a) => s + (a.outstandingBalance ?? a.balanceOutstanding ?? 0), 0);

    res.json(
      successResponse(
        {
          advances,
          summary: {
            totalRequested,
            totalApproved,
            totalDisbursed,
            totalRecovered,
            totalOutstanding,
            count: advances.length,
          },
        },
        'Salary advances retrieved successfully'
      )
    );
  }),

  createSalaryAdvance: asyncHandler(async (req, res) => {
    const { employeeId, requestedAmount, monthlyDeduction, totalInstallments, reason, urgency } = req.body;

    if (!employeeId || !mongoose.Types.ObjectId.isValid(employeeId)) {
      throw createValidationError('Valid employee ID is required');
    }
    const amt = Number(requestedAmount);
    if (!amt || amt <= 0) {
      throw createValidationError('Requested amount must be greater than 0');
    }

    const employee = await User.findById(employeeId);
    if (!employee) throw createNotFoundError('Employee not found');

    const count = await SalaryAdvance.countDocuments();
    const year = new Date().getFullYear();
    const advanceNumber = `ADV-${year}-${String(count + 1).padStart(4, '0')}`;

    const installments = Math.max(1, Number(totalInstallments) || 1);
    const deduction = Number(monthlyDeduction) > 0 ? Number(monthlyDeduction) : Math.round(amt / installments);
    const empName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || employee.email;

    const isDirectDisbursed = ['Disbursed', 'Recovering', 'In Recovery', 'Active'].includes(req.body.status);
    const isDirectApproved = req.body.status === 'Approved';
    const finalStatus = isDirectDisbursed ? 'Disbursed' : isDirectApproved ? 'Approved' : 'Pending';
    const appAmt = isDirectDisbursed || isDirectApproved ? amt : 0;
    const disbAmt = isDirectDisbursed ? amt : 0;
    const recAmt = Math.max(0, Number(req.body.recoveredAmount) || 0);
    const outBalance = isDirectDisbursed ? Math.max(0, amt - recAmt) : 0;

    const advance = await SalaryAdvance.create({
      advanceNumber,
      employee: employee._id,
      employeeName: empName,
      employeeId: employee.jobDetails?.employeeId || `EMP-${String(employee._id).slice(-4).toUpperCase()}`,
      department: employee.department || employee.jobDetails?.department || 'General',
      designation: employee.designation || employee.jobDetails?.designation || 'Staff',
      requestDate: req.body.startDate ? new Date(req.body.startDate) : new Date(),
      requestedAmount: amt,
      approvedAmount: appAmt,
      disbursedAmount: disbAmt,
      monthlyDeduction: deduction,
      totalInstallments: installments,
      remainingInstallments: installments,
      recoveredAmount: recAmt,
      balanceOutstanding: outBalance,
      advanceType: req.body.advanceType || 'Salary Advance',
      startMonth: req.body.startDate ? String(req.body.startDate).slice(0, 7) : '',
      endMonth: req.body.endDate ? String(req.body.endDate).slice(0, 7) : '',
      reason: reason || 'Personal / Emergency requirement',
      urgency: urgency || 'Normal',
      status: finalStatus,
    });

    await logAudit({
      action: 'Salary Advance Requested',
      entityType: 'SalaryAdvance',
      entityId: advance._id,
      reference: advanceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: amt,
      reason: `Salary advance requested by/for ${empName}: ${reason || 'Personal'}`,
    });

    res.status(201).json(createdResponse(advance, 'Salary advance request submitted successfully'));
  }),

  approveSalaryAdvance: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, approvedAmount, monthlyDeduction, totalInstallments, remarks } = req.body;

    const advance = await SalaryAdvance.findById(id);
    if (!advance) throw createNotFoundError('Salary advance record not found');

    if (advance.status !== 'Pending') {
      throw createValidationError(`Cannot approve/reject advance in '${advance.status}' status`);
    }

    if (status === 'Rejected') {
      advance.status = 'Rejected';
      advance.approvalRemarks = remarks || 'Rejected by Finance Authority';
      advance.approvedBy = req.user?.userId || null;
      advance.approvedAt = new Date();
      await advance.save();

      await logAudit({
        action: 'Salary Advance Rejected',
        entityType: 'SalaryAdvance',
        entityId: advance._id,
        reference: advance.advanceNumber,
        performedBy: req.user?.userId,
        performedByName: getUserName(req.user),
        reason: advance.approvalRemarks,
      });

      return res.json(successResponse(advance, 'Salary advance request rejected'));
    }

    const appAmt = Number(approvedAmount) > 0 ? Number(approvedAmount) : advance.requestedAmount;
    const installments = Math.max(1, Number(totalInstallments) || advance.totalInstallments || 1);
    const deduction = Number(monthlyDeduction) > 0 ? Number(monthlyDeduction) : Math.round(appAmt / installments);

    advance.status = 'Approved';
    advance.approvedAmount = appAmt;
    advance.totalInstallments = installments;
    advance.remainingInstallments = installments;
    advance.monthlyDeduction = deduction;
    advance.approvalRemarks = remarks || 'Approved by Finance Authority';
    advance.approvedBy = req.user?.userId || null;
    advance.approvedAt = new Date();

    await advance.save();

    await logAudit({
      action: 'Salary Advance Approved',
      entityType: 'SalaryAdvance',
      entityId: advance._id,
      reference: advance.advanceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: appAmt,
      reason: `Approved ₹${appAmt} with ₹${deduction}/mo deduction`,
    });

    res.json(successResponse(advance, 'Salary advance approved successfully'));
  }),

  disburseSalaryAdvance: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { bankAccountId, paymentMethod, paymentReference, remarks } = req.body;

    const advance = await SalaryAdvance.findById(id).populate('employee');
    if (!advance) throw createNotFoundError('Salary advance record not found');

    if (advance.status !== 'Approved') {
      throw createValidationError(`Advance must be in 'Approved' state to disburse. Current state: ${advance.status}`);
    }

    const disburseAmount = advance.approvedAmount || advance.requestedAmount;
    if (disburseAmount <= 0) {
      throw createValidationError('Approved disbursement amount must be greater than 0');
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
      if (!bankAccount) throw createValidationError('No active company bank account found for disbursement');
    }

    const payCount = await Payment.countDocuments();
    const paymentNumber = `PAY-ADV-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: 'Salary Advance',
      source: 'Company',
      salaryAdvance: advance._id,
      employee: advance.employee?._id || advance.employee,
      employeeName: advance.employeeName,
      bankAccount: bankAccount._id,
      bankAccountName: `${bankAccount.bankName} - ${bankAccount.accountName}`,
      amount: disburseAmount,
      currency: 'INR',
      paymentDate: new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: paymentReference || `ADV-DISB-${advance.advanceNumber}`,
      status: 'Completed',
      description: `Disbursement for Salary Advance ${advance.advanceNumber} to ${advance.employeeName}`,
      recordedBy: req.user?.userId || null,
      notes: remarks || '',
    });

    advance.status = 'Disbursed';
    advance.disbursedAmount = disburseAmount;
    advance.outstandingBalance = disburseAmount;
    advance.balanceOutstanding = disburseAmount;
    advance.disbursedBy = req.user?.userId || null;
    advance.disbursedAt = new Date();
    advance.bankAccount = bankAccount._id;
    advance.payment = payment._id;
    advance.paymentRecord = payment._id;
    advance.paymentMethod = paymentMethod || 'Bank Transfer';
    advance.disbursedPaymentMethod = paymentMethod || 'Bank Transfer';
    advance.paymentReference = paymentReference || paymentNumber;
    advance.disbursementReference = paymentReference || paymentNumber;
    await advance.save();

    await recalculateBankBalance(bankAccount._id);

    await logAudit({
      action: 'Salary Advance Disbursed',
      entityType: 'SalaryAdvance',
      entityId: advance._id,
      reference: advance.advanceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: disburseAmount,
      reason: `Disbursed ₹${disburseAmount} from ${bankAccount.bankName} (${paymentNumber})`,
    });

    res.json(successResponse({ advance, payment }, 'Salary advance disbursed successfully'));
  }),

  pauseSalaryAdvance: asyncHandler(async (req, res) => {
    const advance = await SalaryAdvance.findById(req.params.id);
    if (!advance) throw createNotFoundError('Salary advance record not found');
    advance.status = 'Paused';
    await advance.save();
    await logAudit({
      action: 'Salary Advance Paused',
      entityType: 'SalaryAdvance',
      entityId: advance._id,
      reference: advance.advanceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: 'Recovery paused by Finance Administrator',
    });
    res.json(successResponse(advance, 'Salary advance recovery paused'));
  }),

  resumeSalaryAdvance: asyncHandler(async (req, res) => {
    const advance = await SalaryAdvance.findById(req.params.id);
    if (!advance) throw createNotFoundError('Salary advance record not found');
    advance.status = 'In Recovery';
    await advance.save();
    await logAudit({
      action: 'Salary Advance Resumed',
      entityType: 'SalaryAdvance',
      entityId: advance._id,
      reference: advance.advanceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: 'Recovery resumed by Finance Administrator',
    });
    res.json(successResponse(advance, 'Salary advance recovery resumed'));
  }),

  completeSalaryAdvance: asyncHandler(async (req, res) => {
    const advance = await SalaryAdvance.findById(req.params.id);
    if (!advance) throw createNotFoundError('Salary advance record not found');
    advance.status = 'Completed';
    advance.outstandingBalance = 0;
    advance.balanceOutstanding = 0;
    advance.recoveredAmount = advance.disbursedAmount || advance.approvedAmount || advance.requestedAmount;
    await advance.save();
    await logAudit({
      action: 'Salary Advance Completed',
      entityType: 'SalaryAdvance',
      entityId: advance._id,
      reference: advance.advanceNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      reason: 'Marked as completed by Finance Administrator',
    });
    res.json(successResponse(advance, 'Salary advance marked as completed'));
  }),

  updateSalaryAdvance: asyncHandler(async (req, res) => {
    const advance = await SalaryAdvance.findById(req.params.id);
    if (!advance) throw createNotFoundError('Salary advance record not found');
    const { monthlyDeduction, recoveryInstallments, reason, advanceType } = req.body;
    if (monthlyDeduction !== undefined) advance.monthlyDeduction = Math.max(0, Number(monthlyDeduction));
    if (recoveryInstallments !== undefined) advance.recoveryInstallments = Math.max(1, Number(recoveryInstallments));
    if (reason) advance.reason = String(reason).trim();
    if (advanceType) advance.advanceType = advanceType;
    await advance.save();
    res.json(successResponse(advance, 'Salary advance recovery details updated'));
  }),

  deleteSalaryAdvance: asyncHandler(async (req, res) => {
    const advance = await SalaryAdvance.findById(req.params.id);
    if (!advance) throw createNotFoundError('Salary advance record not found');
    if ((advance.recoveredAmount || 0) > 0) {
      throw createValidationError('Cannot delete advance where recoveries have already been made');
    }
    await SalaryAdvance.findByIdAndDelete(req.params.id);
    res.json(successResponse(null, 'Salary advance deleted successfully'));
  }),

  listExtraSalaries: asyncHandler(async (req, res) => {
    const { type, status, employee, periodMonth, search } = req.query;
    const filter = {};

    if (type && type !== 'All') {
      filter.type = type;
    }
    if (status && status !== 'All') {
      filter.status = status;
    }
    if (employee && mongoose.Types.ObjectId.isValid(employee)) {
      filter.employee = employee;
    }
    if (periodMonth && String(periodMonth).trim()) {
      filter.$or = [{ periodMonth }, { month: periodMonth }];
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { extraSalaryNumber: { $regex: q, $options: 'i' } },
            { employeeName: { $regex: q, $options: 'i' } },
            { employeeId: { $regex: q, $options: 'i' } },
            { reason: { $regex: q, $options: 'i' } },
          ],
        },
      ];
    }

    const extraSalaries = await ExtraSalary.find(filter)
      .populate('employee', 'firstName lastName email department designation')
      .populate('bankAccount', 'accountName bankName accountNumber')
      .populate('approvedBy', 'firstName lastName email')
      .populate('disbursedBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    const totalBonus = extraSalaries.filter(e => e.type === 'Bonus').reduce((s, e) => s + (e.amount || 0), 0);
    const totalIncentive = extraSalaries.filter(e => e.type === 'Incentive').reduce((s, e) => s + (e.amount || 0), 0);
    const totalOvertime = extraSalaries.filter(e => e.type === 'Overtime').reduce((s, e) => s + (e.amount || 0), 0);
    const totalPaid = extraSalaries.filter(e => ['Paid', 'Disbursed'].includes(e.status) || e.paymentStatus === 'Paid').reduce((s, e) => s + (e.amount || 0), 0);
    const totalPending = extraSalaries.filter(e => ['Pending', 'Approved'].includes(e.status)).reduce((s, e) => s + (e.amount || 0), 0);

    res.json(
      successResponse(
        {
          extraSalaries,
          summary: {
            totalBonus,
            totalIncentive,
            totalOvertime,
            totalPaid,
            totalPending,
            count: extraSalaries.length,
          },
        },
        'Extra salary records retrieved successfully'
      )
    );
  }),

  createExtraSalary: asyncHandler(async (req, res) => {
    const { employeeId, type, amount, periodMonth, reason } = req.body;

    if (!employeeId || !mongoose.Types.ObjectId.isValid(employeeId)) {
      throw createValidationError('Valid employee ID is required');
    }
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      throw createValidationError('Amount must be greater than 0');
    }

    const employee = await User.findById(employeeId);
    if (!employee) throw createNotFoundError('Employee not found');

    const count = await ExtraSalary.countDocuments();
    const year = new Date().getFullYear();
    const extraSalaryNumber = `EXT-${year}-${String(count + 1).padStart(4, '0')}`;
    const empName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || employee.email;

    const now = new Date();
    const monthStr = periodMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const extra = await ExtraSalary.create({
      extraSalaryNumber,
      employee: employee._id,
      employeeName: empName,
      employeeId: employee.jobDetails?.employeeId || `EMP-${String(employee._id).slice(-4).toUpperCase()}`,
      department: employee.department || employee.jobDetails?.department || 'General',
      designation: employee.designation || employee.jobDetails?.designation || 'Staff',
      type: type || 'Bonus',
      amount: amt,
      month: monthStr,
      periodMonth: monthStr,
      reason: reason || `${type || 'Bonus'} for exceptional performance`,
      status: 'Pending',
    });

    await logAudit({
      action: 'Extra Salary Created',
      entityType: 'ExtraSalary',
      entityId: extra._id,
      reference: extraSalaryNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: amt,
      reason: `Extra salary (${type}) allocated to ${empName}`,
    });

    res.status(201).json(createdResponse(extra, 'Extra salary created successfully'));
  }),

  approveExtraSalary: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, remarks } = req.body;

    const extra = await ExtraSalary.findById(id);
    if (!extra) throw createNotFoundError('Extra salary record not found');

    if (extra.status !== 'Pending') {
      throw createValidationError(`Cannot approve/reject extra salary in '${extra.status}' status`);
    }

    if (status === 'Rejected') {
      extra.status = 'Rejected';
      extra.approvalRemarks = remarks || 'Rejected by Finance Authority';
      extra.approvedBy = req.user?.userId || null;
      extra.approvedAt = new Date();
      await extra.save();

      await logAudit({
        action: 'Extra Salary Rejected',
        entityType: 'ExtraSalary',
        entityId: extra._id,
        reference: extra.extraSalaryNumber,
        performedBy: req.user?.userId,
        performedByName: getUserName(req.user),
        reason: extra.approvalRemarks,
      });

      return res.json(successResponse(extra, 'Extra salary rejected'));
    }

    extra.status = 'Approved';
    extra.approvalRemarks = remarks || 'Approved by Finance Authority';
    extra.approvedBy = req.user?.userId || null;
    extra.approvedAt = new Date();
    await extra.save();

    await logAudit({
      action: 'Extra Salary Approved',
      entityType: 'ExtraSalary',
      entityId: extra._id,
      reference: extra.extraSalaryNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: extra.amount,
      reason: `Approved ₹${extra.amount} ${extra.type} for ${extra.employeeName}`,
    });

    res.json(successResponse(extra, 'Extra salary approved successfully'));
  }),

  disburseExtraSalary: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { bankAccountId, paymentMethod, paymentReference, remarks } = req.body;

    const extra = await ExtraSalary.findById(id).populate('employee');
    if (!extra) throw createNotFoundError('Extra salary record not found');

    if (extra.status !== 'Approved') {
      throw createValidationError(`Extra salary must be in 'Approved' state to disburse. Current state: ${extra.status}`);
    }

    let bankAccount = null;
    if (bankAccountId && mongoose.Types.ObjectId.isValid(bankAccountId)) {
      bankAccount = await BankAccount.findById(bankAccountId);
      if (!bankAccount) throw createNotFoundError('Selected Bank Account not found');
    } else {
      bankAccount = await BankAccount.findOne({ isActive: true });
      if (!bankAccount) throw createValidationError('No active company bank account found');
    }

    const payCount = await Payment.countDocuments();
    const paymentNumber = `PAY-EXT-${Date.now().toString().slice(-6)}-${String(payCount + 1).padStart(3, '0')}`;

    const payment = await Payment.create({
      paymentNumber,
      transactionType: 'Expense',
      entryType: 'Debit',
      category: 'Extra Salary',
      source: 'Company',
      extraSalary: extra._id,
      employee: extra.employee?._id || extra.employee,
      employeeName: extra.employeeName,
      bankAccount: bankAccount._id,
      bankAccountName: `${bankAccount.bankName} - ${bankAccount.accountName}`,
      amount: extra.amount,
      currency: 'INR',
      paymentDate: new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      transactionReference: paymentReference || `EXT-DISB-${extra.extraSalaryNumber}`,
      status: 'Completed',
      description: `Disbursement for Extra Salary (${extra.type}) ${extra.extraSalaryNumber} to ${extra.employeeName}`,
      recordedBy: req.user?.userId || null,
      notes: remarks || '',
    });

    extra.status = 'Disbursed';
    extra.paymentStatus = 'Paid';
    extra.disbursedBy = req.user?.userId || null;
    extra.paidBy = req.user?.userId || null;
    extra.disbursedAt = new Date();
    extra.paidAt = new Date();
    extra.bankAccount = bankAccount._id;
    extra.payment = payment._id;
    extra.paymentRecord = payment._id;
    extra.paymentDate = new Date();
    extra.paymentMethod = paymentMethod || 'Bank Transfer';
    extra.transactionReference = paymentReference || paymentNumber;
    extra.paymentReference = paymentReference || paymentNumber;
    await extra.save();

    await recalculateBankBalance(bankAccount._id);

    await logAudit({
      action: 'Extra Salary Disbursed',
      entityType: 'ExtraSalary',
      entityId: extra._id,
      reference: extra.extraSalaryNumber,
      performedBy: req.user?.userId,
      performedByName: getUserName(req.user),
      amount: extra.amount,
      reason: `Disbursed ₹${extra.amount} ${extra.type} from ${bankAccount.bankName} (${paymentNumber})`,
    });

    res.json(successResponse({ extra, payment }, 'Extra salary disbursed successfully'));
  }),

  updateExtraSalary: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { type, amount, reason, periodMonth } = req.body;
    const extra = await ExtraSalary.findById(id);
    if (!extra) throw createNotFoundError('Extra salary record not found');
    if (extra.status === 'Paid') throw createValidationError('Cannot edit a paid bonus/incentive');
    if (type) extra.type = type;
    if (amount !== undefined) extra.amount = Number(amount) || 0;
    if (reason !== undefined) extra.reason = reason;
    if (periodMonth) {
      extra.periodMonth = periodMonth;
      extra.month = periodMonth;
    }
    await extra.save();
    res.json(successResponse(extra, 'Extra salary updated successfully'));
  }),

  deleteExtraSalary: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const extra = await ExtraSalary.findById(id);
    if (!extra) throw createNotFoundError('Extra salary record not found');
    if (extra.status === 'Paid') throw createValidationError('Cannot delete a paid bonus/incentive');
    await ExtraSalary.findByIdAndDelete(id);
    res.json(successResponse(null, 'Extra salary deleted successfully'));
  }),

  getSalaryHistory: asyncHandler(async (req, res) => {
    const { employeeId, type, startDate, endDate } = req.query;

    const dateFilter = {};
    if (startDate) dateFilter.$gte = new Date(startDate);
    if (endDate) {
      const e = new Date(endDate);
      e.setHours(23, 59, 59, 999);
      dateFilter.$lte = e;
    }
    const hasDateFilter = Object.keys(dateFilter).length > 0;

    const payrollFilter = { status: 'Paid' };
    if (employeeId && mongoose.Types.ObjectId.isValid(employeeId)) {
      payrollFilter.user = employeeId;
    }
    if (hasDateFilter) payrollFilter.paymentDate = dateFilter;

    const payrolls = await Payroll.find(payrollFilter)
      .populate('user', 'firstName lastName email department designation jobDetails')
      .populate('paidBy', 'firstName lastName');

    const advanceFilter = { disbursedAmount: { $gt: 0 } };
    if (employeeId && mongoose.Types.ObjectId.isValid(employeeId)) {
      advanceFilter.employee = employeeId;
    }
    if (hasDateFilter) advanceFilter.disbursedAt = dateFilter;

    const advances = await SalaryAdvance.find(advanceFilter)
      .populate('employee', 'firstName lastName email department designation jobDetails')
      .populate('disbursedBy', 'firstName lastName');

    const extraFilter = { $or: [{ status: { $in: ['Paid', 'Disbursed'] } }, { paymentStatus: 'Paid' }] };
    if (employeeId && mongoose.Types.ObjectId.isValid(employeeId)) {
      extraFilter.employee = employeeId;
    }
    if (hasDateFilter) extraFilter.disbursedAt = dateFilter;

    const extras = await ExtraSalary.find(extraFilter)
      .populate('employee', 'firstName lastName email department designation jobDetails')
      .populate('disbursedBy', 'firstName lastName');

    const history = [];

    payrolls.forEach((p) => {
      const empName = p.user ? `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() : 'Employee';
      history.push({
        id: p._id,
        recordType: 'Payroll Disbursement',
        date: p.paymentDate || p.updatedAt,
        employeeName: empName,
        employeeId: p.user?.jobDetails?.employeeId || '',
        reference: p.paymentReference || `PAYROLL-${p.payPeriod}`,
        description: `Regular Salary for Period ${p.payPeriod}`,
        amount: p.net,
        breakdown: {
          basic: p.basicSalary,
          allowances: p.allowances,
          bonus: p.bonus,
          deductions: p.totalDeduction,
          advanceRecovered: p.salaryAdvance || 0,
        },
        paymentMethod: p.paymentMethod || 'Bank Transfer',
        status: 'Completed',
        disbursedByName: getUserName(p.paidBy),
      });
    });

    advances.forEach((a) => {
      history.push({
        id: a._id,
        recordType: 'Salary Advance',
        date: a.disbursedAt || a.updatedAt,
        employeeName: a.employeeName,
        employeeId: a.employeeId,
        reference: a.advanceNumber,
        description: `Salary Advance (${a.reason || 'Emergency'})`,
        amount: a.disbursedAmount,
        breakdown: {
          totalApproved: a.approvedAmount,
          outstanding: a.outstandingBalance ?? a.balanceOutstanding ?? 0,
          monthlyDeduction: a.monthlyDeduction,
          remainingInstallments: a.remainingInstallments,
        },
        paymentMethod: a.paymentMethod || 'Bank Transfer',
        status: a.status,
        disbursedByName: getUserName(a.disbursedBy),
      });
    });

    extras.forEach((e) => {
      history.push({
        id: e._id,
        recordType: `Extra Salary (${e.type})`,
        date: e.paidAt || e.updatedAt,
        employeeName: e.employeeName,
        employeeId: e.employeeId,
        reference: e.extraSalaryNumber,
        description: `${e.type}: ${e.reason || 'Special Performance Allowance'} (${e.periodMonth})`,
        amount: e.amount,
        breakdown: {
          type: e.type,
          periodMonth: e.periodMonth,
        },
        paymentMethod: e.paymentMethod || 'Bank Transfer',
        status: 'Completed',
        disbursedByName: getUserName(e.paidBy),
      });
    });

    history.sort((a, b) => new Date(b.date) - new Date(a.date));

    let filteredHistory = history;
    if (type && type !== 'All') {
      filteredHistory = history.filter((h) => h.recordType.toLowerCase().includes(type.toLowerCase()));
    }

    const totalSalaryDisbursed = payrolls.reduce((s, p) => s + (p.net || 0), 0);
    const totalAdvancesGiven = advances.reduce((s, a) => s + (a.disbursedAmount || 0), 0);
    const totalAdvancesRecovered = advances.reduce((s, a) => s + (a.recoveredAmount || 0), 0);
    const totalExtraSalaryPaid = extras.reduce((s, e) => s + (e.amount || 0), 0);

    res.json(
      successResponse(
        {
          history: filteredHistory,
          summary: {
            totalSalaryDisbursed,
            totalAdvancesGiven,
            totalAdvancesRecovered,
            totalExtraSalaryPaid,
            totalDisbursements: totalSalaryDisbursed + totalAdvancesGiven + totalExtraSalaryPaid,
            count: filteredHistory.length,
          },
        },
        'Salary history retrieved successfully'
      )
    );
  }),

  // ==========================================
  // 17. COMPREHENSIVE FINANCIAL REPORTS API
  // ==========================================
  getFinancialReports: asyncHandler(async (req, res) => {
    const { reportType, startDate, endDate, client, vendor, accountId, category } = req.query;

    const dateFilter = {};
    if (startDate) dateFilter.$gte = new Date(startDate);
    if (endDate) {
      const e = new Date(endDate);
      e.setHours(23, 59, 59, 999);
      dateFilter.$lte = e;
    }
    const hasDate = Object.keys(dateFilter).length > 0;

    let responsePayload = {
      reportType,
      generatedAt: new Date(),
      dateRange: { startDate: startDate || 'All Time', endDate: endDate || 'Present' },
      summary: {},
      columns: [],
      data: [],
    };

    switch (reportType) {
      case 'income_collections': {
        const pFilter = {
          $or: [
            { transactionType: 'Income' },
            { entryType: 'Credit' },
            { invoice: { $exists: true, $ne: null } },
            { client: { $exists: true, $ne: null } },
          ],
        };
        if (hasDate) pFilter.paymentDate = dateFilter;
        if (client && mongoose.Types.ObjectId.isValid(client)) pFilter.client = client;

        const payments = await Payment.find(pFilter)
          .populate('client', 'name company email')
          .populate('invoice', 'invoiceNumber total')
          .populate('bankAccount', 'accountName bankName')
          .sort({ paymentDate: -1 });

        const totalReceived = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
        responsePayload.summary = {
          totalTransactions: payments.length,
          totalCollected: totalReceived,
          averageTransaction: payments.length > 0 ? Math.round(totalReceived / payments.length) : 0,
        };
        responsePayload.columns = [
          { key: 'receiptNumber', label: 'Receipt / Payment No' },
          { key: 'date', label: 'Payment Date' },
          { key: 'client', label: 'Client / Payer' },
          { key: 'invoiceNumber', label: 'Invoice No' },
          { key: 'paymentMethod', label: 'Method' },
          { key: 'bankAccount', label: 'Bank Account' },
          { key: 'amount', label: 'Amount (₹)', align: 'right' },
          { key: 'status', label: 'Status' },
        ];
        responsePayload.data = payments.map((p) => ({
          receiptNumber: p.receiptNumber || p.paymentNumber,
          date: p.paymentDate,
          client: p.client?.name || p.clientName || 'General Client',
          invoiceNumber: p.invoice?.invoiceNumber || p.invoiceNumber || '—',
          paymentMethod: p.paymentMethod || 'Bank Transfer',
          bankAccount: p.bankAccountName || p.bankAccount?.bankName || 'Default Account',
          amount: p.amount,
          status: p.status,
        }));
        break;
      }

      case 'invoice_receivables': {
        const invFilter = {};
        if (hasDate) invFilter.issueDate = dateFilter;
        if (client && mongoose.Types.ObjectId.isValid(client)) invFilter.client = client;

        const invoices = await Invoice.find(invFilter)
          .populate('client', 'name company email phone')
          .sort({ dueDate: 1 });

        let totalInvoiced = 0;
        let totalPaid = 0;
        let totalOutstanding = 0;

        const now = new Date();
        const data = invoices.map((inv) => {
          const tot = Number(inv.total) || Number(inv.amount) || 0;
          const paid = inv.status === 'Paid' ? tot : Number(inv.paidAmount) || 0;
          const bal = inv.status === 'Paid' ? 0 : Math.max(0, tot - paid);

          totalInvoiced += tot;
          totalPaid += paid;
          totalOutstanding += bal;

          const due = inv.dueDate ? new Date(inv.dueDate) : null;
          let agingBucket = 'Current';
          if (due && bal > 0 && due < now) {
            const days = Math.floor((now - due) / (1000 * 60 * 60 * 24));
            if (days <= 30) agingBucket = '1-30 Days';
            else if (days <= 60) agingBucket = '31-60 Days';
            else if (days <= 90) agingBucket = '61-90 Days';
            else agingBucket = '90+ Days';
          }

          return {
            invoiceNumber: inv.invoiceNumber,
            client: inv.client?.name || inv.clientName || 'Client',
            issueDate: inv.issueDate,
            dueDate: inv.dueDate,
            total: tot,
            paidAmount: paid,
            balance: bal,
            status: inv.status,
            agingBucket,
          };
        });

        responsePayload.summary = {
          totalInvoices: invoices.length,
          totalInvoiced,
          totalPaid,
          totalOutstanding,
        };
        responsePayload.columns = [
          { key: 'invoiceNumber', label: 'Invoice No' },
          { key: 'client', label: 'Client' },
          { key: 'issueDate', label: 'Issue Date' },
          { key: 'dueDate', label: 'Due Date' },
          { key: 'total', label: 'Total (₹)', align: 'right' },
          { key: 'paidAmount', label: 'Paid (₹)', align: 'right' },
          { key: 'balance', label: 'Balance (₹)', align: 'right' },
          { key: 'status', label: 'Status' },
          { key: 'agingBucket', label: 'Aging' },
        ];
        responsePayload.data = data;
        break;
      }

      case 'receivables_aging': {
        const invoices = await Invoice.find({ status: { $nin: ['Draft', 'Cancelled', 'Paid'] } })
          .populate('client', 'name company');

        const now = new Date();
        const agingBuckets = { current: 0, days1_30: 0, days31_60: 0, days61_90: 0, days90Plus: 0 };
        const clientMap = {};

        invoices.forEach((inv) => {
          const tot = Number(inv.total) || Number(inv.amount) || 0;
          const paid = Number(inv.paidAmount) || 0;
          const bal = Math.max(0, tot - paid);
          if (bal <= 0) return;

          const clientName = inv.client?.name || inv.clientName || 'Unknown Client';
          if (!clientMap[clientName]) {
            clientMap[clientName] = { current: 0, days1_30: 0, days31_60: 0, days61_90: 0, days90Plus: 0, total: 0 };
          }
          clientMap[clientName].total += bal;

          const due = inv.dueDate ? new Date(inv.dueDate) : null;
          if (!due || due >= now) {
            agingBuckets.current += bal;
            clientMap[clientName].current += bal;
          } else {
            const days = Math.floor((now - due) / (1000 * 60 * 60 * 24));
            if (days <= 30) {
              agingBuckets.days1_30 += bal;
              clientMap[clientName].days1_30 += bal;
            } else if (days <= 60) {
              agingBuckets.days31_60 += bal;
              clientMap[clientName].days31_60 += bal;
            } else if (days <= 90) {
              agingBuckets.days61_90 += bal;
              clientMap[clientName].days61_90 += bal;
            } else {
              agingBuckets.days90Plus += bal;
              clientMap[clientName].days90Plus += bal;
            }
          }
        });

        const totalAging = Object.values(agingBuckets).reduce((s, v) => s + v, 0);
        responsePayload.summary = {
          totalOutstanding: totalAging,
          ...agingBuckets,
        };
        responsePayload.columns = [
          { key: 'client', label: 'Client Name' },
          { key: 'current', label: 'Not Due (₹)', align: 'right' },
          { key: 'days1_30', label: '1 - 30 Days (₹)', align: 'right' },
          { key: 'days31_60', label: '31 - 60 Days (₹)', align: 'right' },
          { key: 'days61_90', label: '61 - 90 Days (₹)', align: 'right' },
          { key: 'days90Plus', label: '90+ Days (₹)', align: 'right' },
          { key: 'total', label: 'Total Outstanding (₹)', align: 'right' },
        ];
        responsePayload.data = Object.keys(clientMap).map((k) => ({
          client: k,
          ...clientMap[k],
        }));
        break;
      }

      case 'expenses': {
        const expFilter = {};
        if (hasDate) expFilter.expenseDate = dateFilter;
        if (category && category !== 'All') expFilter.categoryType = category;

        const expenses = await Expense.find(expFilter)
          .populate('vendor', 'companyName name')
          .populate('client', 'name')
          .populate('project', 'name')
          .sort({ expenseDate: -1 });

        const totalAmount = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
        responsePayload.summary = {
          totalExpenses: expenses.length,
          totalAmount,
          approvedAmount: expenses.filter(e => e.status === 'Approved' || e.paymentStatus === 'Paid').reduce((s, e) => s + (Number(e.amount) || 0), 0),
          paidAmount: expenses.filter(e => e.paymentStatus === 'Paid').reduce((s, e) => s + (Number(e.amount) || 0), 0),
        };
        responsePayload.columns = [
          { key: 'title', label: 'Expense Title' },
          { key: 'categoryType', label: 'Category Type' },
          { key: 'category', label: 'Sub-Category' },
          { key: 'date', label: 'Date' },
          { key: 'vendor', label: 'Vendor / Payee' },
          { key: 'amount', label: 'Amount (₹)', align: 'right' },
          { key: 'status', label: 'Approval Status' },
          { key: 'paymentStatus', label: 'Payment Status' },
        ];
        responsePayload.data = expenses.map((e) => ({
          title: e.title,
          categoryType: e.categoryType || 'Office Expenses',
          category: e.category,
          date: e.expenseDate,
          vendor: e.vendorName || e.vendor?.companyName || '—',
          amount: e.amount,
          status: e.status,
          paymentStatus: e.paymentStatus,
        }));
        break;
      }

      case 'vendor_bills': {
        const billFilter = {};
        if (hasDate) billFilter.billDate = dateFilter;
        if (vendor && mongoose.Types.ObjectId.isValid(vendor)) billFilter.vendor = vendor;

        const bills = await VendorBill.find(billFilter)
          .populate('vendor', 'companyName name phone email')
          .sort({ dueDate: 1 });

        const totalBilled = bills.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0);
        const totalPaid = bills.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0);
        const totalBalance = bills.reduce((s, b) => s + (Number(b.balance) || 0), 0);

        responsePayload.summary = {
          totalBills: bills.length,
          totalBilled,
          totalPaid,
          totalBalance,
        };
        responsePayload.columns = [
          { key: 'billNumber', label: 'Bill No' },
          { key: 'vendor', label: 'Vendor Name' },
          { key: 'billDate', label: 'Bill Date' },
          { key: 'dueDate', label: 'Due Date' },
          { key: 'totalAmount', label: 'Total (₹)', align: 'right' },
          { key: 'paidAmount', label: 'Paid (₹)', align: 'right' },
          { key: 'balance', label: 'Balance (₹)', align: 'right' },
          { key: 'status', label: 'Status' },
        ];
        responsePayload.data = bills.map((b) => ({
          billNumber: b.billNumber,
          vendor: b.vendor?.companyName || b.vendor?.name || 'Vendor',
          billDate: b.billDate,
          dueDate: b.dueDate,
          totalAmount: b.totalAmount,
          paidAmount: b.paidAmount,
          balance: b.balance,
          status: b.status,
        }));
        break;
      }

      case 'payables_aging': {
        const bills = await VendorBill.find({ status: { $nin: ['Paid', 'Cancelled'] } })
          .populate('vendor', 'companyName name');

        const now = new Date();
        const agingBuckets = { current: 0, days1_30: 0, days31_60: 0, days61_90: 0, days90Plus: 0 };
        const vendorMap = {};

        bills.forEach((b) => {
          const bal = Number(b.balance) || 0;
          if (bal <= 0) return;

          const vendorName = b.vendor?.companyName || b.vendor?.name || 'Unknown Vendor';
          if (!vendorMap[vendorName]) {
            vendorMap[vendorName] = { current: 0, days1_30: 0, days31_60: 0, days61_90: 0, days90Plus: 0, total: 0 };
          }
          vendorMap[vendorName].total += bal;

          const due = b.dueDate ? new Date(b.dueDate) : null;
          if (!due || due >= now) {
            agingBuckets.current += bal;
            vendorMap[vendorName].current += bal;
          } else {
            const days = Math.floor((now - due) / (1000 * 60 * 60 * 24));
            if (days <= 30) {
              agingBuckets.days1_30 += bal;
              vendorMap[vendorName].days1_30 += bal;
            } else if (days <= 60) {
              agingBuckets.days31_60 += bal;
              vendorMap[vendorName].days31_60 += bal;
            } else if (days <= 90) {
              agingBuckets.days61_90 += bal;
              vendorMap[vendorName].days61_90 += bal;
            } else {
              agingBuckets.days90Plus += bal;
              vendorMap[vendorName].days90Plus += bal;
            }
          }
        });

        const totalAging = Object.values(agingBuckets).reduce((s, v) => s + v, 0);
        responsePayload.summary = {
          totalPayables: totalAging,
          ...agingBuckets,
        };
        responsePayload.columns = [
          { key: 'vendor', label: 'Vendor Name' },
          { key: 'current', label: 'Not Due (₹)', align: 'right' },
          { key: 'days1_30', label: '1 - 30 Days (₹)', align: 'right' },
          { key: 'days31_60', label: '31 - 60 Days (₹)', align: 'right' },
          { key: 'days61_90', label: '61 - 90 Days (₹)', align: 'right' },
          { key: 'days90Plus', label: '90+ Days (₹)', align: 'right' },
          { key: 'total', label: 'Total Payable (₹)', align: 'right' },
        ];
        responsePayload.data = Object.keys(vendorMap).map((k) => ({
          vendor: k,
          ...vendorMap[k],
        }));
        break;
      }

      case 'payroll_salary': {
        const payFilter = {};
        if (hasDate) payFilter.paymentDate = dateFilter;

        const payrolls = await Payroll.find(payFilter)
          .populate('user', 'firstName lastName email department designation')
          .sort({ payPeriod: -1 });

        const totalGross = payrolls.reduce((s, p) => s + (p.gross || 0), 0);
        const totalNet = payrolls.reduce((s, p) => s + (p.net || 0), 0);
        const totalDeductions = payrolls.reduce((s, p) => s + (p.totalDeduction || 0), 0);

        responsePayload.summary = {
          totalRecords: payrolls.length,
          totalGross,
          totalDeductions,
          totalNetDisbursed: totalNet,
        };
        responsePayload.columns = [
          { key: 'employee', label: 'Employee Name' },
          { key: 'department', label: 'Department' },
          { key: 'period', label: 'Pay Period' },
          { key: 'basic', label: 'Basic Salary (₹)', align: 'right' },
          { key: 'allowances', label: 'Allowances (₹)', align: 'right' },
          { key: 'deductions', label: 'Deductions (₹)', align: 'right' },
          { key: 'net', label: 'Net Payable (₹)', align: 'right' },
          { key: 'status', label: 'Status' },
        ];
        responsePayload.data = payrolls.map((p) => ({
          employee: p.user ? `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() : 'Employee',
          department: p.user?.department || '—',
          period: p.payPeriod,
          basic: p.basicSalary,
          allowances: p.allowances,
          deductions: p.totalDeduction,
          net: p.net,
          status: p.status,
        }));
        break;
      }

      case 'salary_advances': {
        const advances = await SalaryAdvance.find()
          .populate('employee', 'firstName lastName email department designation')
          .sort({ createdAt: -1 });

        responsePayload.summary = {
          totalAdvances: advances.length,
          totalApproved: advances.reduce((s, a) => s + (a.approvedAmount || 0), 0),
          totalDisbursed: advances.reduce((s, a) => s + (a.disbursedAmount || 0), 0),
          totalRecovered: advances.reduce((s, a) => s + (a.recoveredAmount || 0), 0),
          totalOutstanding: advances.reduce((s, a) => s + (a.outstandingBalance ?? a.balanceOutstanding ?? 0), 0),
        };
        responsePayload.columns = [
          { key: 'advanceNumber', label: 'Advance No' },
          { key: 'employee', label: 'Employee' },
          { key: 'date', label: 'Request Date' },
          { key: 'approvedAmount', label: 'Approved (₹)', align: 'right' },
          { key: 'disbursedAmount', label: 'Disbursed (₹)', align: 'right' },
          { key: 'recoveredAmount', label: 'Recovered (₹)', align: 'right' },
          { key: 'balanceOutstanding', label: 'Balance Outstanding (₹)', align: 'right' },
          { key: 'status', label: 'Status' },
        ];
        responsePayload.data = advances.map((a) => ({
          advanceNumber: a.advanceNumber,
          employee: a.employeeName,
          date: a.requestDate,
          approvedAmount: a.approvedAmount,
          disbursedAmount: a.disbursedAmount,
          recoveredAmount: a.recoveredAmount,
          balanceOutstanding: a.outstandingBalance ?? a.balanceOutstanding ?? 0,
          status: a.status,
        }));
        break;
      }

      case 'bank_transactions': {
        const pFilter = { status: 'Completed' };
        if (accountId && mongoose.Types.ObjectId.isValid(accountId)) pFilter.bankAccount = accountId;
        if (hasDate) pFilter.paymentDate = dateFilter;

        const payments = await Payment.find(pFilter)
          .populate('bankAccount', 'bankName accountName')
          .sort({ paymentDate: -1 });

        let totalCredits = 0;
        let totalDebits = 0;

        const data = payments.map((p) => {
          const amt = Number(p.amount) || 0;
          const isCredit = p.entryType === 'Credit' || p.transactionType === 'Income';
          if (isCredit) totalCredits += amt;
          else totalDebits += amt;

          return {
            paymentNumber: p.paymentNumber || p.receiptNumber,
            date: p.paymentDate,
            bankAccount: p.bankAccountName || p.bankAccount?.bankName || 'Bank',
            type: isCredit ? 'Credit (Inflow)' : 'Debit (Outflow)',
            category: p.category || 'General',
            reference: p.transactionReference || '—',
            amount: amt,
            credit: isCredit ? amt : 0,
            debit: !isCredit ? amt : 0,
          };
        });

        responsePayload.summary = {
          totalTransactions: payments.length,
          totalCredits,
          totalDebits,
          netFlow: totalCredits - totalDebits,
        };
        responsePayload.columns = [
          { key: 'paymentNumber', label: 'Transaction No' },
          { key: 'date', label: 'Date' },
          { key: 'bankAccount', label: 'Bank Account' },
          { key: 'category', label: 'Category' },
          { key: 'type', label: 'Type' },
          { key: 'credit', label: 'Credit (₹)', align: 'right' },
          { key: 'debit', label: 'Debit (₹)', align: 'right' },
        ];
        responsePayload.data = data;
        break;
      }

      case 'cash_flow': {
        const payments = await Payment.find({ status: 'Completed' })
          .sort({ paymentDate: 1 });

        let runningBal = 0;
        let totalInflows = 0;
        let totalOutflows = 0;

        const data = payments.map((p) => {
          const amt = Number(p.amount) || 0;
          const isCredit = p.entryType === 'Credit' || p.transactionType === 'Income';
          if (isCredit) {
            totalInflows += amt;
            runningBal += amt;
          } else {
            totalOutflows += amt;
            runningBal -= amt;
          }

          return {
            date: p.paymentDate,
            ref: p.paymentNumber || p.receiptNumber,
            description: p.description || `${p.category} - ${p.clientName || p.employeeName || 'Transaction'}`,
            inflow: isCredit ? amt : 0,
            outflow: !isCredit ? amt : 0,
            netChange: isCredit ? amt : -amt,
            balance: runningBal,
          };
        });

        responsePayload.summary = {
          totalInflows,
          totalOutflows,
          netCashFlow: totalInflows - totalOutflows,
        };
        responsePayload.columns = [
          { key: 'date', label: 'Date' },
          { key: 'ref', label: 'Reference' },
          { key: 'description', label: 'Description' },
          { key: 'inflow', label: 'Inflow (₹)', align: 'right' },
          { key: 'outflow', label: 'Outflow (₹)', align: 'right' },
          { key: 'balance', label: 'Balance (₹)', align: 'right' },
        ];
        responsePayload.data = data.reverse();
        break;
      }

      case 'ledger': {
        const ledgerPayments = await Payment.find({ status: 'Completed' })
          .populate('bankAccount', 'bankName accountName')
          .sort({ paymentDate: 1, createdAt: 1 });

        let bal = 0;
        const data = ledgerPayments.map((p) => {
          const amt = Number(p.amount) || 0;
          const isCredit = p.entryType === 'Credit' || p.transactionType === 'Income';
          if (isCredit) bal += amt;
          else bal -= amt;

          return {
            date: p.paymentDate,
            transactionNumber: p.paymentNumber || p.receiptNumber,
            account: p.bankAccountName || p.bankAccount?.bankName || 'Main Operating Account',
            party: p.clientName || p.employeeName || p.source || 'Company',
            category: p.category || 'General',
            debit: !isCredit ? amt : 0,
            credit: isCredit ? amt : 0,
            runningBalance: bal,
          };
        });

        responsePayload.summary = {
          totalPostings: data.length,
          finalBalance: bal,
        };
        responsePayload.columns = [
          { key: 'date', label: 'Date' },
          { key: 'transactionNumber', label: 'Txn No' },
          { key: 'account', label: 'Account' },
          { key: 'party', label: 'Party / Reference' },
          { key: 'category', label: 'Category' },
          { key: 'debit', label: 'Debit (₹)', align: 'right' },
          { key: 'credit', label: 'Credit (₹)', align: 'right' },
          { key: 'runningBalance', label: 'Running Bal (₹)', align: 'right' },
        ];
        responsePayload.data = data.reverse();
        break;
      }

      case 'client_financial_summary': {
        const clients = await Client.find().sort({ name: 1 });
        const clientIds = clients.map((c) => c._id);

        const [invoices, payments] = await Promise.all([
          Invoice.find({ client: { $in: clientIds } }),
          Payment.find({ client: { $in: clientIds }, status: 'Completed' }),
        ]);

        const clientData = clients.map((c) => {
          const cInvoices = invoices.filter((i) => String(i.client) === String(c._id));
          const cPayments = payments.filter((p) => String(p.client) === String(c._id));

          const totalInvoiced = cInvoices.reduce((s, i) => s + (Number(i.total) || Number(i.amount) || 0), 0);
          const totalCollected = cPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
          const totalOutstanding = Math.max(0, totalInvoiced - totalCollected);

          return {
            clientName: c.name,
            company: c.company || 'Individual',
            invoicesCount: cInvoices.length,
            totalInvoiced,
            totalCollected,
            totalOutstanding,
            recoveryStatus: totalOutstanding > 0 ? 'Outstanding' : 'Clear',
          };
        });

        responsePayload.summary = {
          totalClients: clients.length,
          totalInvoiced: clientData.reduce((s, c) => s + c.totalInvoiced, 0),
          totalCollected: clientData.reduce((s, c) => s + c.totalCollected, 0),
          totalOutstanding: clientData.reduce((s, c) => s + c.totalOutstanding, 0),
        };
        responsePayload.columns = [
          { key: 'clientName', label: 'Client Name' },
          { key: 'company', label: 'Company' },
          { key: 'invoicesCount', label: 'Invoices' },
          { key: 'totalInvoiced', label: 'Invoiced (₹)', align: 'right' },
          { key: 'totalCollected', label: 'Collected (₹)', align: 'right' },
          { key: 'totalOutstanding', label: 'Outstanding (₹)', align: 'right' },
          { key: 'recoveryStatus', label: 'Status' },
        ];
        responsePayload.data = clientData;
        break;
      }

      case 'vendor_financial_summary': {
        const vendors = await Vendor.find().sort({ companyName: 1 });
        const vendorIds = vendors.map((v) => v._id);

        const [bills, payments] = await Promise.all([
          VendorBill.find({ vendor: { $in: vendorIds } }),
          Payment.find({ vendor: { $in: vendorIds }, status: 'Completed' }),
        ]);

        const vendorData = vendors.map((v) => {
          const vBills = bills.filter((b) => String(b.vendor) === String(v._id));
          const vPayments = payments.filter((p) => String(p.vendor) === String(v._id));

          const totalBilled = vBills.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0);
          const totalPaid = vPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
          const totalOutstanding = Math.max(0, totalBilled - totalPaid);

          return {
            vendorName: v.companyName || v.name,
            billsCount: vBills.length,
            totalBilled,
            totalPaid,
            totalOutstanding,
            status: totalOutstanding > 0 ? 'Payable' : 'Settled',
          };
        });

        responsePayload.summary = {
          totalVendors: vendors.length,
          totalBilled: vendorData.reduce((s, v) => s + v.totalBilled, 0),
          totalPaid: vendorData.reduce((s, v) => s + v.totalPaid, 0),
          totalOutstanding: vendorData.reduce((s, v) => s + v.totalOutstanding, 0),
        };
        responsePayload.columns = [
          { key: 'vendorName', label: 'Vendor Name' },
          { key: 'billsCount', label: 'Bills' },
          { key: 'totalBilled', label: 'Billed (₹)', align: 'right' },
          { key: 'totalPaid', label: 'Paid (₹)', align: 'right' },
          { key: 'totalOutstanding', label: 'Outstanding (₹)', align: 'right' },
          { key: 'status', label: 'Status' },
        ];
        responsePayload.data = vendorData;
        break;
      }

      default: {
        responsePayload.summary = { note: 'Select a valid report type from the dropdown' };
        responsePayload.columns = [{ key: 'info', label: 'Information' }];
        responsePayload.data = [{ info: `Report type '${reportType || 'none'}' generated at ${new Date().toLocaleString()}` }];
      }
    }

    res.json(successResponse(responsePayload, 'Financial report generated successfully'));
  }),
};

export default FinanceController;
