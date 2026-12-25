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
import { successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const summary = asyncHandler(async (_req, res) => {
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
          totalAmount: { $sum: '$total' },
          paidAmount: { $sum: '$paidAmount' },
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
          totalRevenue: { $sum: '$total' },
          paidRevenue: { $sum: '$paidAmount' },
          pendingRevenue: { $sum: '$balance' },
        },
      },
    ]),
    Project.find()
      .sort({ updatedAt: -1 })
      .limit(4)
      .select('name status health progress category priority')
      .lean(),
  ]);

  const revenueSummary = revenueTotals[0] || {
    totalRevenue: invoiceStatuses.reduce((acc, c) => acc + (c.totalAmount || 0), 0),
    paidRevenue: invoiceStatuses.reduce((acc, c) => acc + (c.paidAmount || 0), 0),
    pendingRevenue: 0,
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
      },
      'Super Admin dashboard retrieved'
    )
  );
});
