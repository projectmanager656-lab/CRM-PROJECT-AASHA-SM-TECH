import crypto from 'crypto';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Admin from '../models/Admin.js';
import SuperAdmin from '../models/SuperAdmin.js';
import Project from '../models/Project.js';
import Lead from '../models/Lead.js';
import Client from '../models/Client.js';
import Task from '../models/Task.js';
import Department from '../models/Department.js';
import Role from '../models/Role.js';
import Module from '../models/Module.js';
import Announcement from '../models/Announcement.js';
import Notification from '../models/Notification.js';
import Invoice from '../models/Invoice.js';
import AccessAudit from '../models/AccessAudit.js';
import EmployeeHistory from '../models/EmployeeHistory.js';
import CompanySetting from '../models/CompanySetting.js';
import { getMaskedDbInfo } from '../config/database.js';
import { successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const summary = asyncHandler(async (_req, res) => {
  const now = new Date();
  const sixMonthsStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    users,
    admins,
    superAdmins,
    projects,
    leads,
    clients,
    tasks,
    departments,
    roles,
    modules,
    announcements,
    notifications,
    recentUsers,
    projectStatuses,
    leadStatuses,
    departmentCounts,
    taskStatuses,
    invoiceStatuses,
    projectHealth,
    overdueTasksCount,
    revenueTotals,
    recentProjects,
    projectMonthly,
    taskMonthly,
  ] = await Promise.all([
    User.countDocuments(),
    Admin.countDocuments(),
    SuperAdmin.countDocuments(),
    Project.countDocuments(),
    Lead.countDocuments(),
    Client.countDocuments(),
    Task.countDocuments(),
    Department.countDocuments(),
    Role.countDocuments(),
    Module.countDocuments(),
    Announcement.countDocuments(),
    Notification.countDocuments(),
    User.find()
      .sort({ createdAt: -1 })
      .limit(6)
      .select('firstName lastName email department rbacRoleKey createdAt isActive'),
    Project.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Lead.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.aggregate([
      { $match: { role: 'employee', isActive: true } },
      { $group: { _id: { $ifNull: ['$department', 'Unassigned'] }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Task.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Invoice.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: { $ifNull: ['$total', '$amount'] } },
          paidAmount: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ['$paidAmount', 0] }, 0] },
                '$paidAmount',
                { $cond: [{ $eq: ['$status', 'Paid'] }, { $ifNull: ['$total', '$amount'] }, 0] },
              ],
            },
          },
        },
      },
    ]),
    Project.aggregate([
      {
        $group: {
          _id: { $ifNull: ['$health', 'On Track'] },
          count: { $sum: 1 },
        },
      },
    ]),
    Task.countDocuments({
      status: { $nin: ['Completed', 'Cancelled'] },
      dueDate: { $lt: new Date() },
    }),
    Invoice.aggregate([
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: { $ifNull: ['$total', '$amount'] } },
          paidRevenue: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ['$paidAmount', 0] }, 0] },
                '$paidAmount',
                { $cond: [{ $eq: ['$status', 'Paid'] }, { $ifNull: ['$total', '$amount'] }, 0] },
              ],
            },
          },
          pendingRevenue: { $sum: { $ifNull: ['$balance', 0] } },
        },
      },
    ]),
    Project.find()
      .sort({ updatedAt: -1 })
      .limit(4)
      .select('name status health progress category priority')
      .lean(),
    Project.aggregate([
      { $match: { createdAt: { $gte: sixMonthsStart } } },
      {
        $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
    Task.aggregate([
      { $match: { createdAt: { $gte: sixMonthsStart } } },
      {
        $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyMomentum = [];
  for (let offset = 5; offset >= 0; offset--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const yr = dt.getFullYear();
    const mo = dt.getMonth() + 1;
    const pHit = projectMonthly.find((x) => x._id?.year === yr && x._id?.month === mo);
    const tHit = taskMonthly.find((x) => x._id?.year === yr && x._id?.month === mo);
    const projectsCount = pHit?.count || 0;
    const tasksCount = tHit?.count || 0;
    monthlyMomentum.push({
      label: monthNames[dt.getMonth()],
      year: yr,
      month: mo,
      projectsCount,
      tasksCount,
      total: projectsCount + tasksCount,
    });
  }

  const totalRevenue = invoiceStatuses.reduce((acc, c) => acc + (c.totalAmount || 0), 0);
  const paidRevenue = invoiceStatuses.reduce((acc, c) => acc + (c.paidAmount || 0), 0);
  const revenueSummary = {
    totalRevenue: revenueTotals[0]?.totalRevenue ?? totalRevenue,
    paidRevenue: revenueTotals[0]?.paidRevenue ?? paidRevenue,
    pendingRevenue: Math.max(0, (revenueTotals[0]?.totalRevenue ?? totalRevenue) - (revenueTotals[0]?.paidRevenue ?? paidRevenue)),
  };

  res.json(
    successResponse(
      {
        counts: {
          users,
          admins,
          superAdmins,
          projects,
          leads,
          clients,
          tasks,
          departments,
          roles,
          modules,
          announcements,
          notifications,
          invoices: invoiceStatuses.reduce((acc, c) => acc + (c.count || 0), 0),
          overdueTasks: overdueTasksCount,
        },
        recentUsers,
        projectStatuses,
        leadStatuses,
        departmentCounts,
        taskStatuses,
        invoiceStatuses,
        projectHealth,
        overdueTasksCount,
        revenueSummary,
        recentProjects,
        monthlyMomentum,
      },
      'Super Admin dashboard retrieved'
    )
  );
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  const { search = '', result = 'All', limit = 150 } = req.query;
  const filter = {};
  if (result && result !== 'All') {
    filter.result = result;
  }
  if (search && String(search).trim()) {
    const q = String(search).trim();
    filter.$or = [
      { employeeName: { $regex: q, $options: 'i' } },
      { action: { $regex: q, $options: 'i' } },
      { moduleName: { $regex: q, $options: 'i' } },
      { moduleKey: { $regex: q, $options: 'i' } },
      { performedByName: { $regex: q, $options: 'i' } },
    ];
  }

  const [logs, totalCount, successCount, deniedCount, failedCount] = await Promise.all([
    AccessAudit.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(500, Math.max(1, Number(limit) || 150)))
      .lean(),
    AccessAudit.countDocuments(),
    AccessAudit.countDocuments({ result: 'SUCCESS' }),
    AccessAudit.countDocuments({ result: 'DENIED' }),
    AccessAudit.countDocuments({ result: 'FAILED' }),
  ]);

  res.json(
    successResponse(
      {
        logs,
        summary: { totalCount, successCount, deniedCount, failedCount },
      },
      'Audit logs retrieved'
    )
  );
});

export const getActivityLogs = asyncHandler(async (req, res) => {
  const { search = '', changeType = 'All', limit = 150 } = req.query;
  const filter = {};
  if (changeType && changeType !== 'All') {
    filter.changeType = changeType;
  }
  if (search && String(search).trim()) {
    const q = String(search).trim();
    filter.$or = [
      { employeeName: { $regex: q, $options: 'i' } },
      { action: { $regex: q, $options: 'i' } },
      { performedByName: { $regex: q, $options: 'i' } },
      { reason: { $regex: q, $options: 'i' } },
    ];
  }

  const logs = await EmployeeHistory.find(filter)
    .sort({ createdAt: -1 })
    .limit(Math.min(500, Math.max(1, Number(limit) || 150)))
    .lean();

  res.json(successResponse({ logs, totalCount: logs.length }, 'Activity logs retrieved'));
});

export const getApiIntegrations = asyncHandler(async (_req, res) => {
  const doc = await CompanySetting.findOneAndUpdate(
    { key: 'company' },
    { $setOnInsert: { key: 'company' } },
    { new: true, upsert: true }
  ).lean();

  const dbInfo = getMaskedDbInfo();
  const cfg = doc.apiIntegrations || {};

  res.json(
    successResponse(
      {
        webhookUrl: cfg.webhookUrl || '',
        webhookEvents: Array.isArray(cfg.webhookEvents) ? cfg.webhookEvents : [],
        enableWebhooks: Boolean(cfg.enableWebhooks),
        apiKeyPrefix: cfg.apiKeyPrefix || '',
        isKeyConfigured: Boolean(cfg.apiKeyPrefix),
        apiKeyLastRotatedAt: cfg.apiKeyLastRotatedAt || null,
        rateLimitPerMin: Number(cfg.rateLimitPerMin) || 120,
        allowedOrigins: cfg.allowedOrigins || '',
        environment: process.env.NODE_ENV || 'development',
        databaseStatus: dbInfo.state,
        activeEndpoints: [
          '/api/auth',
          '/api/users',
          '/api/global-employees',
          '/api/admin',
          '/api/rbac',
          '/api/projects',
          '/api/tasks',
          '/api/targets',
          '/api/attendance',
          '/api/leave-requests',
          '/api/invoices',
          '/api/payroll',
          '/api/super-admin/summary',
        ],
      },
      'API & Integrations configuration retrieved'
    )
  );
});

export const updateApiIntegrations = asyncHandler(async (req, res) => {
  const { webhookUrl, webhookEvents, enableWebhooks, rateLimitPerMin, allowedOrigins } = req.body || {};
  const existing = await CompanySetting.findOneAndUpdate(
    { key: 'company' },
    { $setOnInsert: { key: 'company' } },
    { new: true, upsert: true }
  );

  const prev = existing.apiIntegrations ? existing.apiIntegrations.toObject?.() || existing.apiIntegrations : {};
  existing.apiIntegrations = {
    ...prev,
    ...(webhookUrl !== undefined ? { webhookUrl: String(webhookUrl).trim() } : {}),
    ...(Array.isArray(webhookEvents) ? { webhookEvents: webhookEvents.map((e) => String(e).trim()).filter(Boolean) } : {}),
    ...(enableWebhooks !== undefined ? { enableWebhooks: Boolean(enableWebhooks) } : {}),
    ...(rateLimitPerMin !== undefined ? { rateLimitPerMin: Math.max(10, Number(rateLimitPerMin) || 120) } : {}),
    ...(allowedOrigins !== undefined ? { allowedOrigins: String(allowedOrigins).trim() } : {}),
  };

  await existing.save();

  res.json(
    successResponse(
      {
        webhookUrl: existing.apiIntegrations.webhookUrl || '',
        webhookEvents: existing.apiIntegrations.webhookEvents || [],
        enableWebhooks: Boolean(existing.apiIntegrations.enableWebhooks),
        apiKeyPrefix: existing.apiIntegrations.apiKeyPrefix || '',
        isKeyConfigured: Boolean(existing.apiIntegrations.apiKeyPrefix),
        apiKeyLastRotatedAt: existing.apiIntegrations.apiKeyLastRotatedAt || null,
        rateLimitPerMin: Number(existing.apiIntegrations.rateLimitPerMin) || 120,
        allowedOrigins: existing.apiIntegrations.allowedOrigins || '',
      },
      'API & Integrations configuration updated'
    )
  );
});

export const rotateApiKey = asyncHandler(async (_req, res) => {
  const rawKey = `asha_live_${crypto.randomBytes(24).toString('hex')}`;
  const prefix = `${rawKey.slice(0, 14)}...${rawKey.slice(-4)}`;
  const hash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const now = new Date();

  const existing = await CompanySetting.findOneAndUpdate(
    { key: 'company' },
    { $setOnInsert: { key: 'company' } },
    { new: true, upsert: true }
  );

  const prev = existing.apiIntegrations ? existing.apiIntegrations.toObject?.() || existing.apiIntegrations : {};
  existing.apiIntegrations = {
    ...prev,
    apiKeyPrefix: prefix,
    apiKeyHash: hash,
    apiKeyLastRotatedAt: now,
  };
  await existing.save();

  res.json(
    successResponse(
      {
        apiKey: rawKey,
        apiKeyPrefix: prefix,
        apiKeyLastRotatedAt: now,
      },
      'API key rotated. Copy this key now as it will not be shown again.'
    )
  );
});

export const getDatabaseBackupStatus = asyncHandler(async (_req, res) => {
  const dbInfo = getMaskedDbInfo();
  let dbStats = null;
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    try {
      dbStats = await mongoose.connection.db.stats();
    } catch (_err) {
      dbStats = null;
    }
  }

  const [
    users,
    admins,
    superAdmins,
    departments,
    projects,
    tasks,
    leads,
    clients,
    invoices,
    roles,
    modules,
    accessAudits,
    employeeHistory,
  ] = await Promise.all([
    User.countDocuments(),
    Admin.countDocuments(),
    SuperAdmin.countDocuments(),
    Department.countDocuments(),
    Project.countDocuments(),
    Task.countDocuments(),
    Lead.countDocuments(),
    Client.countDocuments(),
    Invoice.countDocuments(),
    Role.countDocuments(),
    Module.countDocuments(),
    AccessAudit.countDocuments(),
    EmployeeHistory.countDocuments(),
  ]);

  res.json(
    successResponse(
      {
        database: {
          state: dbInfo.state,
          name: dbInfo.databaseName,
          cluster: dbInfo.clusterHost,
          collections: dbStats?.collections ?? null,
          objects: dbStats?.objects ?? null,
          dataSizeBytes: dbStats?.dataSize ?? null,
          storageSizeBytes: dbStats?.storageSize ?? null,
        },
        collections: [
          { name: 'users', count: users },
          { name: 'admins', count: admins },
          { name: 'superadmins', count: superAdmins },
          { name: 'departments', count: departments },
          { name: 'projects', count: projects },
          { name: 'tasks', count: tasks },
          { name: 'leads', count: leads },
          { name: 'clients', count: clients },
          { name: 'invoices', count: invoices },
          { name: 'roles', count: roles },
          { name: 'modules', count: modules },
          { name: 'accessaudits', count: accessAudits },
          { name: 'employeehistories', count: employeeHistory },
        ],
        checkedAt: new Date().toISOString(),
      },
      'Database cluster status and collection counts retrieved'
    )
  );
});
