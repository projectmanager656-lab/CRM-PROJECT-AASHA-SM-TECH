import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import ITTechnicalRequest from '../models/ITTechnicalRequest.js';
import ITBug from '../models/ITBug.js';
import ITTicket from '../models/ITTicket.js';
import ITAsset from '../models/ITAsset.js';
import ITGmbLocation from '../models/ITGmbLocation.js';
import ITCredential from '../models/ITCredential.js';
import ITCredentialAudit from '../models/ITCredentialAudit.js';
import SavedITReport from '../models/SavedITReport.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Client from '../models/Client.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import {
  encryptSecret,
  decryptSecret,
  maskSecret,
  isUserAuthorizedForSecret,
  logCredentialAccess,
} from './ITCredentialSecurityService.js';
import {
  createForbiddenError,
  createNotFoundError,
  createValidationError,
} from '../utils/apiError.js';
import { logger } from '../utils/logger.js';

// Helper to check administrative privilege
const isAdminOrSuper = (user = {}) => {
  const role = String(user.role || '').toLowerCase();
  return role === 'admin' || role === 'super_admin';
};

const IT_DEPARTMENTS = new Set(['IT', 'TECH', 'INFORMATION TECHNOLOGY']);
const TERMINAL_REQUEST_STATUSES = new Set([
  'Approved',
  'Rejected',
  'Converted to Project',
  'Converted to Task',
  'Converted to Bug',
  'Converted to Ticket',
  'Closed',
  'Archived',
]);
const SLA_TARGETS_BY_PRIORITY = {
  Urgent: { responseHours: 2, resolutionHours: 8 },
  High: { responseHours: 4, resolutionHours: 24 },
  Medium: { responseHours: 8, resolutionHours: 48 },
  Low: { responseHours: 24, resolutionHours: 96 },
};
const IT_REQUEST_UPLOAD_DIR = path.resolve('uploads/it-requests');

const formatUserName = (u = {}) =>
  `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.personalInfo?.fullName || u.email || 'User';

// Helper for date ranges
const getDateRangeFilter = (period = 'this_month', customStart, customEnd) => {
  const now = new Date();
  let start = new Date(0);
  let end = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  if (period === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === 'last_7_days') {
    start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === 'last_30_days') {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === 'this_week') {
    const day = now.getDay() || 7;
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (7 - day), 23, 59, 59, 999);
  } else if (period === 'this_month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (period === 'this_quarter') {
    const qMonth = Math.floor(now.getMonth() / 3) * 3;
    start = new Date(now.getFullYear(), qMonth, 1);
    end = new Date(now.getFullYear(), qMonth + 3, 0, 23, 59, 59, 999);
  } else if (period === 'this_year') {
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
  } else if (period === 'custom' && customStart && customEnd) {
    start = new Date(customStart);
    end = new Date(customEnd);
    end.setHours(23, 59, 59, 999);
  }

  return { start, end };
};

export class ITService {
  /* =========================================================================
     MODULE 1: IT DASHBOARD METRICS
     ========================================================================= */
  static async getDashboardMetrics(queryParams = {}, user = {}) {
    const userId = user._id || user.userId;
    const now = new Date();
    const { start, end } = getDateRangeFilter(
      queryParams.period,
      queryParams.startDate,
      queryParams.endDate
    );

    // Queries executed against MongoDB Atlas
    const [
      myOpenTasksCount,
      overdueTasksCount,
      activeProjectsCount,
      blockedProjectsCount,
      atRiskProjectsCount,
      pendingRequestsCount,
      requestsAwaitingMyActionCount,
      openBugsCount,
      bugsAwaitingQACount,
      openTicketsCount,
      slaBreachesCount,
      upcomingRenewalsCount,
      recentRequests,
      recentBugs,
      recentTickets,
      activeProjectsList,
    ] = await Promise.all([
      // 1. My Open Tasks
      Task.countDocuments({
        assignedTo: userId,
        status: { $in: ['To Do', 'In Progress', 'In Review', 'Blocked'] },
        isArchived: false,
      }),
      // 2. Overdue Tasks
      Task.countDocuments({
        status: { $ne: 'Completed' },
        dueDate: { $lt: now },
        isArchived: false,
      }),
      // 3. Active Projects
      Project.countDocuments({
        status: 'Active',
        isArchived: false,
      }),
      // 4. Blocked Projects
      Project.countDocuments({
        $or: [{ health: 'Delayed' }, { 'milestones.status': 'Blocked' }],
        isArchived: false,
      }),
      // 5. At-Risk Projects
      Project.countDocuments({
        health: 'At Risk',
        isArchived: false,
      }),
      // 6. Pending Technical Requests
      ITTechnicalRequest.countDocuments({
        status: { $in: ['Submitted', 'Under Review', 'More Info Requested', 'Revision Requested'] },
        isArchived: false,
      }),
      // 7. Requests Awaiting My Action
      ITTechnicalRequest.countDocuments({
        $or: [
          { owner: userId, status: { $in: ['Under Review', 'Submitted'] } },
          { requester: userId, status: { $in: ['More Info Requested', 'Revision Requested'] } },
        ],
        isArchived: false,
      }),
      // 8. Open Bugs
      ITBug.countDocuments({
        status: { $nin: ['Resolved', 'Closed Verified', 'Not Reproducible', 'Duplicate'] },
        isArchived: false,
      }),
      // 9. Bugs Awaiting QA
      ITBug.countDocuments({
        status: { $in: ['Ready for QA', 'QA Testing'] },
        isArchived: false,
      }),
      // 10. Open Support Tickets
      ITTicket.countDocuments({
        status: { $nin: ['Closed', 'Resolved'] },
        isArchived: false,
      }),
      // 11. SLA Breaches
      ITTicket.countDocuments({
        slaBreached: true,
        status: { $nin: ['Closed', 'Resolved'] },
        isArchived: false,
      }),
      // 12. Upcoming Renewals (<= 30 days)
      ITAsset.countDocuments({
        status: { $in: ['Active', 'Expiring Soon'] },
        expiryDate: { $lte: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) },
        isArchived: false,
      }),
      // Recent Requests
      ITTechnicalRequest.find({ isArchived: false })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('requestId title category priority status requesterName createdAt'),
      // Recent Bugs
      ITBug.find({ isArchived: false })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('bugId title severity status assignedDeveloperName createdAt'),
      // Recent Tickets
      ITTicket.find({ isArchived: false })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('ticketId title category priority status clientName createdAt'),
      // Active Projects for delivery progress
      Project.find({ status: 'Active', isArchived: false })
        .limit(6)
        .select('projectId name progress health dueDate ownerName'),
    ]);

    // Calculate delivery progress average
    let avgProgress = 0;
    if (activeProjectsList.length > 0) {
      const sum = activeProjectsList.reduce((acc, p) => acc + (p.progress || 0), 0);
      avgProgress = Math.round(sum / activeProjectsList.length);
    }

    // Workload calculation if authorized
    let employeeWorkload = [];
    if (isAdminOrSuper(user)) {
      const usersList = await User.find({ isActive: true }).select('firstName lastName email department').limit(15);
      const openTasksPerUser = await Task.aggregate([
        { $match: { status: { $in: ['To Do', 'In Progress', 'In Review'] }, isArchived: false } },
        { $unwind: '$assignedTo' },
        { $group: { _id: '$assignedTo', count: { $sum: 1 }, totalLogged: { $sum: '$totalLoggedHours' } } },
      ]);
      const taskMap = {};
      openTasksPerUser.forEach((t) => {
        taskMap[String(t._id)] = { count: t.count, loggedHours: t.totalLogged };
      });
      employeeWorkload = usersList.map((u) => {
        const stats = taskMap[String(u._id)] || { count: 0, loggedHours: 0 };
        return {
          userId: u._id,
          name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
          department: u.department || 'Tech',
          openTasks: stats.count,
          loggedHours: stats.loggedHours,
        };
      });
    }

    return {
      kpis: {
        myOpenTasks: myOpenTasksCount,
        overdueTasks: overdueTasksCount,
        activeProjects: activeProjectsCount,
        blockedProjects: blockedProjectsCount,
        atRiskProjects: atRiskProjectsCount,
        pendingTechnicalRequests: pendingRequestsCount,
        requestsAwaitingMyAction: requestsAwaitingMyActionCount,
        openBugs: openBugsCount,
        bugsAwaitingQA: bugsAwaitingQACount,
        openSupportTickets: openTicketsCount,
        slaBreaches: slaBreachesCount,
        upcomingRenewals: upcomingRenewalsCount,
        avgDeliveryProgress: avgProgress,
      },
      activeProjects: activeProjectsList,
      recentRequests,
      recentBugs,
      recentTickets,
      employeeWorkload,
      periodLabel: queryParams.period || 'this_month',
    };
  }

  /* =========================================================================
     MODULE 2: TECHNICAL REQUESTS (ITSM)
     ========================================================================= */
  static async resolveItsmContext(user = {}) {
    const rawUserId = user._id || user.userId || user.id;
    let dbUser = null;
    if (rawUserId && mongoose.Types.ObjectId.isValid(String(rawUserId))) {
      dbUser = await User.findById(rawUserId)
        .select('firstName lastName email department jobDetails.department designation rbacRoleKey role personalInfo.fullName')
        .lean();
    }

    const role = String(dbUser?.role || user.role || '').trim().toLowerCase();
    const dept = String(
      dbUser?.department || dbUser?.jobDetails?.department || user.department || ''
    )
      .trim()
      .toUpperCase();
    const rbacKey = String(dbUser?.rbacRoleKey || user.rbacRoleKey || '').trim().toLowerCase();
    const designation = String(dbUser?.designation || user.designation || '').trim().toLowerCase();

    const isAdmin = role === 'admin' || role === 'super_admin';
    const isITDept = IT_DEPARTMENTS.has(dept);
    const isITManager =
      isAdmin ||
      rbacKey === 'it_admin' ||
      (isITDept && (rbacKey === 'manager' || /\b(manager|head|lead|director|chief|vp)\b/i.test(designation)));
    const isITEmployee = !isITManager && (isITDept || rbacKey === 'it_employee');
    const isRequester = !isITManager && !isITEmployee;

    const itsmRole = isITManager ? 'IT_MANAGER' : isITEmployee ? 'IT_EMPLOYEE' : 'REQUESTER';
    const displayName = formatUserName(dbUser || user);

    return {
      userId: String(rawUserId || ''),
      userObjectId: mongoose.Types.ObjectId.isValid(String(rawUserId))
        ? new mongoose.Types.ObjectId(String(rawUserId))
        : rawUserId,
      email: dbUser?.email || user.email || '',
      displayName,
      department: dept,
      designation: dbUser?.designation || '',
      itsmRole,
      isAdmin,
      isITManager,
      isITEmployee,
      isITStaff: isITManager || isITEmployee,
      isRequester,
      permissions: {
        canViewAll: isITManager || isITEmployee,
        canViewWorkload: isITManager || isITEmployee,
        canAssignAny: isITManager,
        canSelfAssign: isITManager || isITEmployee,
        canApproveReject: isITManager || isITEmployee,
        canRequestInfo: isITManager || isITEmployee,
        canConvert: isITManager || isITEmployee,
        canAddInternalNote: isITManager || isITEmployee,
        canEscalate: true,
        canArchive: isITManager,
      },
    };
  }

  static enrichRequestForContext(doc, ctx) {
    const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
    const now = Date.now();
    const targets = SLA_TARGETS_BY_PRIORITY[obj.priority] || SLA_TARGETS_BY_PRIORITY.Medium;
    const createdMs = obj.createdAt ? new Date(obj.createdAt).getTime() : now;
    const effectiveSlaDue = obj.dueDate || obj.slaDueAt || new Date(createdMs + targets.resolutionHours * 3600000);
    const effectiveResponseDue = obj.slaResponseDueAt || new Date(createdMs + targets.responseHours * 3600000);
    const dueMs = new Date(effectiveSlaDue).getTime();
    const isTerminal = TERMINAL_REQUEST_STATUSES.has(obj.status);
    const isOverdue = !isTerminal && Number.isFinite(dueMs) && now > dueMs;
    const isDueSoon = !isTerminal && !isOverdue && Number.isFinite(dueMs) && dueMs - now <= 8 * 3600000;

    let slaStatus = 'On Track';
    if (isTerminal) slaStatus = 'Completed';
    else if (obj.isEscalated) slaStatus = 'Escalated';
    else if (isOverdue) slaStatus = 'Overdue';
    else if (isDueSoon) slaStatus = 'Due Soon';

    const remainingMs = Number.isFinite(dueMs) ? dueMs - now : null;
    const slaRemainingHours = remainingMs !== null ? Math.round((remainingMs / 3600000) * 10) / 10 : null;

    if (ctx?.isRequester && Array.isArray(obj.comments)) {
      obj.comments = obj.comments.filter((c) => !c.isInternal);
    }

    return {
      ...obj,
      slaDueAt: effectiveSlaDue,
      slaResponseDueAt: effectiveResponseDue,
      slaStatus,
      isOverdue,
      isDueSoon,
      slaRemainingHours,
    };
  }

  static assertRequestViewAccess(doc, ctx) {
    if (ctx.isITStaff) return;
    const requesterId = String(doc.requester?._id || doc.requester || '');
    if (requesterId !== ctx.userId) {
      throw createForbiddenError('You do not have permission to access this technical request');
    }
  }

  static async notifyItsmUsers(recipientIds = [], title, message, type = 'Info', excludeUserId = '') {
    try {
      const uniqueIds = [...new Set(recipientIds.map((id) => String(id || '')).filter((id) => id && id !== String(excludeUserId)))];
      if (!uniqueIds.length) return;
      const typeMap = { info: 'Info', success: 'Success', warning: 'Warning', error: 'Error' };
      const normalizedType = typeMap[String(type || 'info').toLowerCase()] || 'Info';
      await Notification.insertMany(
        uniqueIds.map((recipient) => ({
          recipient,
          title,
          message,
          type: normalizedType,
        }))
      );
    } catch (err) {
      logger.warn('ITSM notification skipped', { error: err.message });
    }
  }

  static async getItManagersIds() {
    const managers = await User.find({
      isActive: { $ne: false },
      $or: [
        { role: { $in: ['admin', 'super_admin'] } },
        { rbacRoleKey: 'it_admin' },
        {
          $and: [
            {
              $or: [
                { department: /^(it|tech|information technology)$/i },
                { 'jobDetails.department': /^(it|tech|information technology)$/i },
              ],
            },
            {
              $or: [
                { rbacRoleKey: 'manager' },
                { designation: /manager|head|lead|director|chief|vp/i },
              ],
            },
          ],
        },
      ],
    })
      .select('_id')
      .lean();
    return managers.map((m) => m._id);
  }

  static async computeItTeamWorkload() {
    const now = new Date();
    const itUsers = await User.find({
      isActive: { $ne: false },
      accessStatus: { $ne: 'Revoked' },
      $or: [
        { department: /^(it|tech|information technology)$/i },
        { 'jobDetails.department': /^(it|tech|information technology)$/i },
        { rbacRoleKey: { $in: ['it_admin', 'it_employee'] } },
      ],
    })
      .select('firstName lastName email department jobDetails.department designation rbacRoleKey role')
      .sort({ firstName: 1, email: 1 })
      .lean();

    const userIds = itUsers.map((u) => u._id);
    if (!userIds.length) return [];

    const [reqAgg, taskAgg] = await Promise.all([
      ITTechnicalRequest.aggregate([
        {
          $match: {
            isArchived: false,
            owner: { $in: userIds },
            status: { $nin: Array.from(TERMINAL_REQUEST_STATUSES) },
          },
        },
        {
          $project: {
            owner: 1,
            priority: 1,
            isEscalated: 1,
            effectiveDue: { $ifNull: ['$dueDate', '$slaDueAt'] },
          },
        },
        {
          $group: {
            _id: '$owner',
            activeRequests: { $sum: 1 },
            urgentRequests: { $sum: { $cond: [{ $eq: ['$priority', 'Urgent'] }, 1, 0] } },
            escalatedRequests: { $sum: { $cond: ['$isEscalated', 1, 0] } },
            overdueRequests: {
              $sum: {
                $cond: [
                  { $and: [{ $ne: ['$effectiveDue', null] }, { $lt: ['$effectiveDue', now] }] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      Task.aggregate([
        {
          $match: {
            isArchived: false,
            assignedTo: { $in: userIds },
            status: { $in: ['To Do', 'In Progress', 'In Review', 'Blocked'] },
          },
        },
        { $unwind: '$assignedTo' },
        { $match: { assignedTo: { $in: userIds } } },
        {
          $group: {
            _id: '$assignedTo',
            openTasks: { $sum: 1 },
            loggedHours: { $sum: { $ifNull: ['$totalLoggedHours', 0] } },
          },
        },
      ]),
    ]);

    const reqMap = Object.fromEntries(reqAgg.map((r) => [String(r._id), r]));
    const taskMap = Object.fromEntries(taskAgg.map((t) => [String(t._id), t]));

    return itUsers.map((u) => {
      const r = reqMap[String(u._id)] || {};
      const t = taskMap[String(u._id)] || {};
      const activeRequests = r.activeRequests || 0;
      const openTasks = t.openTasks || 0;
      const loadScore = activeRequests * 2 + openTasks;
      const capacityStatus = loadScore >= 10 ? 'Overloaded' : loadScore >= 5 ? 'Busy' : 'Available';
      return {
        _id: u._id,
        name: formatUserName(u),
        email: u.email,
        department: u.department || u.jobDetails?.department || 'IT',
        designation: u.designation || 'IT Specialist',
        rbacRoleKey: u.rbacRoleKey || u.role,
        activeRequests,
        urgentRequests: r.urgentRequests || 0,
        escalatedRequests: r.escalatedRequests || 0,
        overdueRequests: r.overdueRequests || 0,
        openTasks,
        loggedHours: Math.round((t.loggedHours || 0) * 10) / 10,
        capacityStatus,
      };
    });
  }

  static async getRequestMeta(user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const [clients, itTeamWorkload] = await Promise.all([
      Client.find({ isArchived: { $ne: true } })
        .select('name company email')
        .sort({ company: 1, name: 1 })
        .limit(150)
        .lean(),
      ctx.permissions.canViewWorkload ? this.computeItTeamWorkload() : Promise.resolve([]),
    ]);

    return {
      accessContext: ctx,
      itTeamWorkload,
      clients,
      categories: ITTechnicalRequest.schema.path('category').enumValues,
      statuses: ITTechnicalRequest.schema.path('status').enumValues,
      priorities: ITTechnicalRequest.schema.path('priority').enumValues,
      urgencies: ITTechnicalRequest.schema.path('urgency').enumValues,
      businessImpacts: ITTechnicalRequest.schema.path('businessImpact').enumValues,
    };
  }

  static buildRequestListFilter(query = {}, ctx) {
    const filter = { isArchived: false };

    if (ctx.isRequester) {
      filter.requester = ctx.userObjectId;
    } else if (query.scope === 'mine') {
      filter.requester = ctx.userObjectId;
    } else if (query.scope === 'assigned') {
      filter.owner = ctx.userObjectId;
    }

    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.category && query.category !== 'all') {
      filter.category = query.category;
    }
    if (query.priority && query.priority !== 'all') {
      filter.priority = query.priority;
    }
    if (query.owner && query.owner !== 'all') {
      if (query.owner === 'unassigned') {
        filter.owner = null;
      } else if (query.owner === 'me') {
        filter.owner = ctx.userObjectId;
      } else if (mongoose.Types.ObjectId.isValid(query.owner)) {
        filter.owner = new mongoose.Types.ObjectId(query.owner);
      }
    }

    if (query.dateFrom || query.dateTo) {
      filter.createdAt = {};
      if (query.dateFrom) filter.createdAt.$gte = new Date(query.dateFrom);
      if (query.dateTo) {
        const end = new Date(query.dateTo);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    if (query.search && query.search.trim()) {
      const reg = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { title: reg },
        { requestId: reg },
        { description: reg },
        { clientName: reg },
        { requesterName: reg },
        { ownerName: reg },
      ];
    }

    const now = new Date();
    const terminalArr = Array.from(TERMINAL_REQUEST_STATUSES);
    if (query.slaState === 'escalated') {
      filter.isEscalated = true;
      filter.status = { $nin: terminalArr };
    } else if (query.slaState === 'overdue') {
      filter.status = filter.status && typeof filter.status === 'string' ? filter.status : { $nin: terminalArr };
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { dueDate: { $lt: now } },
            { dueDate: null, slaDueAt: { $lt: now } },
          ],
        },
      ];
    } else if (query.slaState === 'due_soon') {
      const soon = new Date(now.getTime() + 8 * 3600000);
      filter.status = filter.status && typeof filter.status === 'string' ? filter.status : { $nin: terminalArr };
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { dueDate: { $gte: now, $lte: soon } },
            { dueDate: null, slaDueAt: { $gte: now, $lte: soon } },
          ],
        },
      ];
    } else if (query.slaState === 'on_track') {
      const soon = new Date(now.getTime() + 8 * 3600000);
      filter.status = filter.status && typeof filter.status === 'string' ? filter.status : { $nin: terminalArr };
      filter.isEscalated = false;
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { dueDate: { $gt: soon } },
            { dueDate: null, slaDueAt: { $gt: soon } },
            { dueDate: null, slaDueAt: null },
          ],
        },
      ];
    }

    return filter;
  }

  static async listRequests(query = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const filter = this.buildRequestListFilter(query, ctx);

    const allowedSortFields = new Set(['createdAt', 'updatedAt', 'dueDate', 'slaDueAt', 'priority', 'status', 'requestId']);
    const sortBy = allowedSortFields.has(query.sortBy) ? query.sortBy : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 1 : -1;

    const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '15', 10) || 15));
    const skip = (page - 1) * limit;

    const baseScopeFilter = { isArchived: false };
    if (ctx.isRequester) baseScopeFilter.requester = ctx.userObjectId;
    const now = new Date();
    const terminalArr = Array.from(TERMINAL_REQUEST_STATUSES);

    const [docs, total, totalScope, awaitingTriage, underReview, moreInfo, approved, converted, overdueCount, escalatedCount, unassignedCount] =
      await Promise.all([
        ITTechnicalRequest.find(filter)
          .sort({ [sortBy]: sortOrder, _id: -1 })
          .skip(skip)
          .limit(limit)
          .populate('client', 'name company email')
          .populate('requester', 'firstName lastName email department')
          .populate('owner', 'firstName lastName email department designation')
          .populate('linkedProject', 'projectId name status progress')
          .populate('linkedTask', 'taskId title status priority'),
        ITTechnicalRequest.countDocuments(filter),
        ITTechnicalRequest.countDocuments(baseScopeFilter),
        ITTechnicalRequest.countDocuments({ ...baseScopeFilter, status: 'Submitted' }),
        ITTechnicalRequest.countDocuments({ ...baseScopeFilter, status: 'Under Review' }),
        ITTechnicalRequest.countDocuments({ ...baseScopeFilter, status: { $in: ['More Info Requested', 'Revision Requested'] } }),
        ITTechnicalRequest.countDocuments({ ...baseScopeFilter, status: 'Approved' }),
        ITTechnicalRequest.countDocuments({ ...baseScopeFilter, status: { $in: ['Converted to Project', 'Converted to Task', 'Converted to Bug', 'Converted to Ticket'] } }),
        ITTechnicalRequest.countDocuments({
          ...baseScopeFilter,
          status: { $nin: terminalArr },
          $or: [{ dueDate: { $lt: now } }, { dueDate: null, slaDueAt: { $lt: now } }],
        }),
        ITTechnicalRequest.countDocuments({ ...baseScopeFilter, isEscalated: true, status: { $nin: terminalArr } }),
        ITTechnicalRequest.countDocuments({ ...baseScopeFilter, owner: null, status: { $nin: terminalArr } }),
      ]);

    const requests = docs.map((d) => this.enrichRequestForContext(d, ctx));

    return {
      requests,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      summary: {
        total: totalScope,
        submitted: awaitingTriage,
        underReview,
        moreInfo,
        approved,
        converted,
        overdue: overdueCount,
        escalated: escalatedCount,
        unassigned: unassignedCount,
      },
      accessContext: ctx,
    };
  }

  static async getRequestAnalytics(query = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const filter = this.buildRequestListFilter({ ...query, slaState: undefined }, ctx);
    const allDocs = await ITTechnicalRequest.find(filter)
      .select('requestId category priority status dueDate slaDueAt slaResponseDueAt firstResponseAt resolvedAt isEscalated owner ownerName createdAt')
      .lean();

    const now = Date.now();
    const byStatus = {};
    const byPriority = {};
    const byCategory = {};
    let overdueCount = 0;
    let dueSoonCount = 0;
    let escalatedCount = 0;
    let unassignedCount = 0;
    let openCount = 0;
    let slaCompliantCount = 0;
    let slaEvaluatedCount = 0;
    let resolutionHoursTotal = 0;
    let resolutionSamples = 0;

    const trendMap = {};
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(now - i * 86400000).toISOString().slice(0, 10);
      trendMap[d] = { date: d, created: 0, resolved: 0 };
    }

    for (const doc of allDocs) {
      byStatus[doc.status] = (byStatus[doc.status] || 0) + 1;
      byPriority[doc.priority] = (byPriority[doc.priority] || 0) + 1;
      byCategory[doc.category] = (byCategory[doc.category] || 0) + 1;

      const isTerminal = TERMINAL_REQUEST_STATUSES.has(doc.status);
      const targets = SLA_TARGETS_BY_PRIORITY[doc.priority] || SLA_TARGETS_BY_PRIORITY.Medium;
      const createdMs = doc.createdAt ? new Date(doc.createdAt).getTime() : now;
      const dueMs = new Date(doc.dueDate || doc.slaDueAt || createdMs + targets.resolutionHours * 3600000).getTime();

      if (!isTerminal) {
        openCount += 1;
        if (!doc.owner) unassignedCount += 1;
        if (doc.isEscalated) escalatedCount += 1;
        if (now > dueMs) overdueCount += 1;
        else if (dueMs - now <= 8 * 3600000) dueSoonCount += 1;
      } else {
        slaEvaluatedCount += 1;
        const finishedMs = doc.resolvedAt ? new Date(doc.resolvedAt).getTime() : now;
        if (finishedMs <= dueMs) slaCompliantCount += 1;
        if (doc.resolvedAt && doc.createdAt) {
          resolutionHoursTotal += Math.max(0, (finishedMs - createdMs) / 3600000);
          resolutionSamples += 1;
        }
      }

      if (doc.createdAt) {
        const dayKey = new Date(doc.createdAt).toISOString().slice(0, 10);
        if (trendMap[dayKey]) trendMap[dayKey].created += 1;
      }
      if (doc.resolvedAt) {
        const resKey = new Date(doc.resolvedAt).toISOString().slice(0, 10);
        if (trendMap[resKey]) trendMap[resKey].resolved += 1;
      }
    }

    const totalEvaluated = slaEvaluatedCount + overdueCount;
    const slaComplianceRate = totalEvaluated > 0 ? Math.round((slaCompliantCount / totalEvaluated) * 100) : 100;
    const avgResolutionHours = resolutionSamples > 0 ? Math.round((resolutionHoursTotal / resolutionSamples) * 10) / 10 : 0;

    const teamWorkload = ctx.permissions.canViewWorkload ? await this.computeItTeamWorkload() : [];

    return {
      kpis: {
        total: allDocs.length,
        openCount,
        overdueCount,
        dueSoonCount,
        escalatedCount,
        unassignedCount,
        slaComplianceRate,
        avgResolutionHours,
      },
      byStatus,
      byPriority,
      byCategory,
      recentTrend: Object.values(trendMap),
      teamWorkload,
    };
  }

  static async createRequest(data, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!data.title || !String(data.title).trim()) {
      throw createValidationError('Request title is required');
    }

    const client = data.client && mongoose.Types.ObjectId.isValid(data.client) ? await Client.findById(data.client) : null;
    let ownerUser = null;
    if (ctx.isITStaff && data.owner && mongoose.Types.ObjectId.isValid(data.owner)) {
      ownerUser = await User.findById(data.owner);
    }

    const impact = data.businessImpact === 'Critical' ? 'Severe' : (data.businessImpact || 'Moderate');
    const reqDoc = new ITTechnicalRequest({
      category: data.category || 'Technical Support',
      title: String(data.title).trim(),
      description: data.description || '',
      priority: data.priority || 'Medium',
      urgency: data.urgency || 'Standard',
      businessImpact: impact,
      status: data.isDraft ? 'Draft' : ownerUser ? 'Under Review' : 'Submitted',
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      client: client?._id || null,
      clientName: client?.company || client?.name || String(data.clientName || '').trim(),
      requester: ctx.userObjectId,
      requesterName: ctx.displayName,
      requesterEmail: ctx.email,
      owner: ownerUser?._id || null,
      ownerName: ownerUser ? formatUserName(ownerUser) : '',
      history: [
        {
          action: data.isDraft ? 'Draft Saved' : 'Request Submitted',
          performedBy: ctx.userObjectId,
          performedByName: ctx.displayName,
          toValue: data.isDraft ? 'Draft' : ownerUser ? 'Under Review' : 'Submitted',
          note: ownerUser
            ? `Technical Request created and assigned to ${formatUserName(ownerUser)}`
            : 'Technical Request submitted to IT Service Desk',
        },
      ],
    });
    await reqDoc.save();

    if (!data.isDraft) {
      const managerIds = await this.getItManagersIds();
      const recipients = ownerUser ? [...managerIds, ownerUser._id] : managerIds;
      await this.notifyItsmUsers(
        recipients,
        `New Technical Request: ${reqDoc.requestId}`,
        `${ctx.displayName} submitted "${reqDoc.title}" (${reqDoc.priority} priority).`,
        reqDoc.priority === 'Urgent' ? 'warning' : 'info',
        ctx.userId
      );
    }

    return this.enrichRequestForContext(reqDoc, ctx);
  }

  static async getRequest(id, user = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw createValidationError('Invalid Technical Request ID');
    }
    const ctx = await this.resolveItsmContext(user);
    const doc = await ITTechnicalRequest.findById(id)
      .populate('client', 'name company email phone')
      .populate('requester', 'firstName lastName email department designation')
      .populate('owner', 'firstName lastName email department designation')
      .populate('linkedProject', 'projectId name status progress dueDate')
      .populate('linkedTask', 'taskId title status priority dueDate')
      .populate('linkedBug', 'bugId title status severity')
      .populate('linkedTicket', 'ticketId title status priority');
    if (!doc) throw createNotFoundError('Technical Request not found');

    this.assertRequestViewAccess(doc, ctx);
    return this.enrichRequestForContext(doc, ctx);
  }

  static async updateRequest(id, data, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');

    const isOwner = doc.owner && String(doc.owner) === ctx.userId;
    const isRequesterOwner = String(doc.requester) === ctx.userId;

    if (ctx.isRequester) {
      if (!isRequesterOwner) {
        throw createForbiddenError('You can only edit your own technical requests');
      }
      if (!['Draft', 'Submitted', 'More Info Requested', 'Revision Requested'].includes(doc.status)) {
        throw createForbiddenError('Request can no longer be edited once under review or completed');
      }
    } else if (!ctx.isITManager && !isOwner && doc.owner && !isRequesterOwner) {
      throw createForbiddenError('Only IT Manager or the assigned IT owner can modify this request');
    }

    const oldStatus = doc.status;
    const oldPriority = doc.priority;
    const changes = [];

    if (data.title && data.title.trim() !== doc.title) {
      doc.title = data.title.trim();
      changes.push('Title updated');
    }
    if (data.description !== undefined && data.description !== doc.description) {
      doc.description = data.description;
      changes.push('Description updated');
    }
    if (data.category && data.category !== doc.category) {
      doc.category = data.category;
      changes.push(`Category -> ${data.category}`);
    }
    if (data.client !== undefined) {
      if (data.client && mongoose.Types.ObjectId.isValid(data.client)) {
        const clientDoc = await Client.findById(data.client);
        doc.client = clientDoc?._id || null;
        doc.clientName = clientDoc?.company || clientDoc?.name || data.clientName || '';
      } else {
        doc.client = null;
        if (data.clientName !== undefined) doc.clientName = String(data.clientName || '').trim();
      }
    } else if (data.clientName !== undefined && data.clientName !== doc.clientName) {
      doc.clientName = String(data.clientName || '').trim();
    }

    if (data.priority && data.priority !== doc.priority) {
      if (ctx.isRequester && doc.status !== 'Draft') {
        throw createForbiddenError('Only IT staff can change priority after submission');
      }
      doc.priority = data.priority;
      changes.push(`Priority: ${oldPriority} -> ${data.priority}`);
    }
    if (data.urgency && data.urgency !== doc.urgency) {
      doc.urgency = data.urgency;
      changes.push(`Urgency -> ${data.urgency}`);
    }
    if (data.businessImpact) {
      doc.businessImpact = data.businessImpact === 'Critical' ? 'Severe' : data.businessImpact;
    }
    if (data.dueDate !== undefined) {
      if (ctx.isRequester && doc.status !== 'Draft') {
        throw createForbiddenError('Only IT staff can modify SLA due dates after submission');
      }
      doc.dueDate = data.dueDate ? new Date(data.dueDate) : null;
      changes.push('Due date updated');
    }
    if (data.status && data.status !== oldStatus) {
      if (ctx.isRequester && !(oldStatus === 'Draft' && data.status === 'Submitted')) {
        throw createForbiddenError('Requesters cannot change workflow status directly');
      }
      if (data.status === 'Archived' && !ctx.permissions.canArchive) {
        throw createForbiddenError('Only IT Manager can archive requests');
      }
      doc.status = data.status;
      changes.push(`Status: ${oldStatus} -> ${data.status}`);
    }

    if (ctx.isITStaff && !doc.firstResponseAt && String(doc.requester) !== ctx.userId) {
      doc.firstResponseAt = new Date();
    }
    if (TERMINAL_REQUEST_STATUSES.has(doc.status) && !doc.resolvedAt) {
      doc.resolvedAt = new Date();
    } else if (!TERMINAL_REQUEST_STATUSES.has(doc.status)) {
      doc.resolvedAt = null;
    }

    doc.history.push({
      action: 'Updated Request',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      fromValue: `Status: ${oldStatus}, Priority: ${oldPriority}`,
      toValue: `Status: ${doc.status}, Priority: ${doc.priority}`,
      note: data.note || (changes.length ? changes.join('; ') : 'Request fields updated'),
    });

    await doc.save();

    if (doc.status !== oldStatus && String(doc.requester) !== ctx.userId) {
      await this.notifyItsmUsers(
        [doc.requester],
        `Request ${doc.requestId} Updated`,
        `Status changed from ${oldStatus} to ${doc.status} by ${ctx.displayName}.`,
        'info',
        ctx.userId
      );
    }

    return this.getRequest(doc._id, user);
  }

  static async assignRequest(id, ownerId, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (ctx.isRequester) {
      throw createForbiddenError('Requesters cannot assign technical requests');
    }
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');

    if (!ctx.isITManager) {
      const isSelfClaim = String(ownerId) === ctx.userId && (!doc.owner || String(doc.owner) === ctx.userId);
      if (!isSelfClaim) {
        throw createForbiddenError('IT Employees can only self-assign unassigned requests; ask an IT Manager to reassign');
      }
    }

    const prevOwnerName = doc.ownerName || 'Unassigned';
    if (!ownerId) {
      doc.owner = null;
      doc.ownerName = '';
    } else {
      const targetUser = await User.findById(ownerId);
      if (!targetUser) throw createNotFoundError('Target assignee not found');
      doc.owner = targetUser._id;
      doc.ownerName = formatUserName(targetUser);
      if (doc.status === 'Submitted') doc.status = 'Under Review';
    }

    if (!doc.firstResponseAt) doc.firstResponseAt = new Date();

    doc.history.push({
      action: ownerId ? 'Assigned Owner' : 'Unassigned Owner',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      fromValue: prevOwnerName,
      toValue: doc.ownerName || 'Unassigned',
      note: ownerId ? `Assigned to ${doc.ownerName}` : 'Returned to unassigned queue',
    });

    await doc.save();

    if (doc.owner) {
      await this.notifyItsmUsers(
        [doc.owner, doc.requester],
        `Request ${doc.requestId} Assigned`,
        `"${doc.title}" has been assigned to ${doc.ownerName}.`,
        'info',
        ctx.userId
      );
    }

    return this.getRequest(doc._id, user);
  }

  static async approveRequest(id, notes = '', user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!ctx.permissions.canApproveReject) {
      throw createForbiddenError('Only IT Manager or IT Staff can approve requests');
    }
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');

    const prevStatus = doc.status;
    doc.status = 'Approved';
    if (!doc.firstResponseAt) doc.firstResponseAt = new Date();
    if (!doc.resolvedAt) doc.resolvedAt = new Date();

    doc.history.push({
      action: 'Request Approved',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      fromValue: prevStatus,
      toValue: 'Approved',
      note: notes || 'Technical Request approved for execution',
    });

    await doc.save();
    await this.notifyItsmUsers(
      [doc.requester, doc.owner],
      `Request ${doc.requestId} Approved`,
      `"${doc.title}" was approved by ${ctx.displayName}.`,
      'success',
      ctx.userId
    );
    return this.getRequest(doc._id, user);
  }

  static async rejectRequest(id, reason, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!ctx.permissions.canApproveReject) {
      throw createForbiddenError('Only IT Manager or IT Staff can reject requests');
    }
    if (!reason || !reason.trim()) throw createValidationError('Rejection reason is mandatory');
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');

    const prevStatus = doc.status;
    doc.status = 'Rejected';
    doc.rejectionReason = reason.trim();
    if (!doc.firstResponseAt) doc.firstResponseAt = new Date();
    if (!doc.resolvedAt) doc.resolvedAt = new Date();

    doc.history.push({
      action: 'Request Rejected',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      fromValue: prevStatus,
      toValue: 'Rejected',
      note: `Reason: ${reason.trim()}`,
    });

    await doc.save();
    await this.notifyItsmUsers(
      [doc.requester, doc.owner],
      `Request ${doc.requestId} Rejected`,
      `"${doc.title}" was rejected: ${reason.trim()}`,
      'warning',
      ctx.userId
    );
    return this.getRequest(doc._id, user);
  }

  static async requestMoreInfo(id, question, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!ctx.permissions.canRequestInfo) {
      throw createForbiddenError('Only IT staff can request additional clarification');
    }
    if (!question || !question.trim()) throw createValidationError('Question is required');
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');

    doc.status = 'More Info Requested';
    if (!doc.firstResponseAt) doc.firstResponseAt = new Date();

    doc.infoRequests.push({
      askedBy: ctx.userObjectId,
      askedByName: ctx.displayName,
      question: question.trim(),
    });
    doc.history.push({
      action: 'More Info Requested',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      note: question.trim(),
    });

    await doc.save();
    await this.notifyItsmUsers(
      [doc.requester],
      `Clarification Needed: ${doc.requestId}`,
      `${ctx.displayName} requested more info: "${question.trim()}"`,
      'warning',
      ctx.userId
    );
    return this.getRequest(doc._id, user);
  }

  static async respondToInfoRequest(id, infoId, responseText, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!responseText || !responseText.trim()) throw createValidationError('Response text is required');
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');

    this.assertRequestViewAccess(doc, ctx);

    const infoItem =
      doc.infoRequests.find((i) => infoId && (i.infoId === infoId || String(i._id) === infoId)) ||
      doc.infoRequests.find((i) => !i.response) ||
      doc.infoRequests[doc.infoRequests.length - 1];
    if (!infoItem) throw createNotFoundError('Information request not found');

    infoItem.response = responseText.trim();
    infoItem.respondedAt = new Date();
    infoItem.respondedBy = ctx.userObjectId;
    infoItem.respondedByName = ctx.displayName;

    doc.status = 'Under Review';
    doc.history.push({
      action: 'Responded to Info Request',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      note: responseText.trim(),
    });

    await doc.save();
    await this.notifyItsmUsers(
      [doc.owner, infoItem.askedBy],
      `Clarification Provided: ${doc.requestId}`,
      `${ctx.displayName} responded to "${infoItem.question}".`,
      'info',
      ctx.userId
    );
    return this.getRequest(doc._id, user);
  }

  static async addComment(id, data = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const content = String(data.content || '').trim();
    if (!content) throw createValidationError('Comment content is required');

    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');
    this.assertRequestViewAccess(doc, ctx);

    const isInternal = ctx.permissions.canAddInternalNote ? Boolean(data.isInternal) : false;
    if (ctx.isITStaff && !doc.firstResponseAt && String(doc.requester) !== ctx.userId) {
      doc.firstResponseAt = new Date();
    }

    doc.comments.push({
      user: ctx.userObjectId,
      userName: ctx.displayName,
      content,
      isInternal,
    });
    doc.history.push({
      action: isInternal ? 'Internal IT Note Added' : 'Comment Added',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      note: isInternal ? 'Added internal IT discussion note' : content.slice(0, 140),
    });

    await doc.save();

    const targets = isInternal ? [doc.owner] : [doc.requester, doc.owner];
    await this.notifyItsmUsers(
      targets,
      `New Comment on ${doc.requestId}`,
      `${ctx.displayName}: "${content.slice(0, 100)}"`,
      'info',
      ctx.userId
    );

    return this.getRequest(doc._id, user);
  }

  static async addAttachment(id, file, body = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');
    this.assertRequestViewAccess(doc, ctx);

    if (!file && !body.url) {
      throw createValidationError('Please select a file or provide an attachment URL');
    }

    const attachmentObj = {
      name: file ? file.originalname : String(body.name || 'Reference Link').trim(),
      storedFilename: file ? file.filename : '',
      url: file ? '' : String(body.url || '').trim(),
      size: file ? file.size : 0,
      type: file ? file.mimetype || path.extname(file.originalname).replace('.', '').toUpperCase() || 'File' : 'External Link',
      uploadedBy: ctx.userObjectId,
      uploadedByName: ctx.displayName,
    };

    doc.attachments.push(attachmentObj);
    const inserted = doc.attachments[doc.attachments.length - 1];
    if (file) {
      inserted.url = `/it/requests/${doc._id}/attachments/${inserted.attachmentId}/download`;
    }

    doc.history.push({
      action: 'Attachment Added',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      toValue: attachmentObj.name,
      note: `Uploaded ${attachmentObj.name}`,
    });

    await doc.save();
    return this.getRequest(doc._id, user);
  }

  static async getAttachmentDownload(id, attachmentId, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');
    this.assertRequestViewAccess(doc, ctx);

    const att = doc.attachments.find((a) => a.attachmentId === attachmentId);
    if (!att || !att.storedFilename) {
      throw createNotFoundError('Attachment file not found');
    }

    const filePath = path.resolve(IT_REQUEST_UPLOAD_DIR, path.basename(att.storedFilename));
    if (!fs.existsSync(filePath)) {
      throw createNotFoundError('Stored attachment file no longer exists on server');
    }

    return { filePath, fileName: att.name || att.storedFilename };
  }

  static async deleteAttachment(id, attachmentId, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');
    this.assertRequestViewAccess(doc, ctx);

    const att = doc.attachments.find((a) => a.attachmentId === attachmentId);
    if (!att) throw createNotFoundError('Attachment not found');

    const isUploader = String(att.uploadedBy || '') === ctx.userId;
    if (!ctx.isITManager && !isUploader) {
      throw createForbiddenError('Only IT Manager or the uploader can remove this attachment');
    }

    if (att.storedFilename) {
      const filePath = path.resolve(IT_REQUEST_UPLOAD_DIR, path.basename(att.storedFilename));
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (_err) {}
      }
    }

    doc.attachments = doc.attachments.filter((a) => a.attachmentId !== attachmentId);
    doc.history.push({
      action: 'Attachment Removed',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      fromValue: att.name,
      note: `Removed attachment ${att.name}`,
    });

    await doc.save();
    return this.getRequest(doc._id, user);
  }

  static async escalateRequest(id, data = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');
    this.assertRequestViewAccess(doc, ctx);

    if (TERMINAL_REQUEST_STATUSES.has(doc.status)) {
      throw createValidationError('Completed or archived requests cannot be escalated');
    }

    const reason = String(data.reason || '').trim();
    if (!reason) throw createValidationError('Escalation reason is required');

    const prevPriority = doc.priority;
    doc.isEscalated = true;
    doc.escalationReason = reason;
    doc.escalatedAt = new Date();
    doc.escalatedBy = ctx.userObjectId;
    doc.escalatedByName = ctx.displayName;
    doc.escalationLevel = (doc.escalationLevel || 0) + 1;

    if (data.bumpPriority && doc.priority !== 'Urgent') {
      doc.priority = doc.priority === 'Low' ? 'Medium' : doc.priority === 'Medium' ? 'High' : 'Urgent';
    }

    doc.history.push({
      action: `Escalated (Level ${doc.escalationLevel})`,
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      fromValue: `Priority: ${prevPriority}`,
      toValue: `Priority: ${doc.priority}, Escalated`,
      note: reason,
    });

    await doc.save();

    const managerIds = await this.getItManagersIds();
    await this.notifyItsmUsers(
      [...managerIds, doc.owner],
      `ESCALATED: ${doc.requestId} (${doc.priority})`,
      `${ctx.displayName} escalated "${doc.title}": ${reason}`,
      'error',
      ctx.userId
    );

    return this.getRequest(doc._id, user);
  }

  // Cross-module conversion: Request -> Project
  static async convertToProject(id, projectData = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!ctx.permissions.canConvert) {
      throw createForbiddenError('Only IT Manager or IT Staff can convert requests into projects');
    }
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');

    if (doc.linkedProject) {
      throw createValidationError(`Request is already converted to Project: ${doc.linkedProjectName || doc.linkedProject}`);
    }

    let headUser = null;
    if (projectData.projectHead && mongoose.Types.ObjectId.isValid(projectData.projectHead)) {
      headUser = await User.findById(projectData.projectHead);
    } else if (doc.owner) {
      headUser = await User.findById(doc.owner);
    }

    const ownerId = headUser?._id || ctx.userObjectId;
    const ownerName = headUser ? formatUserName(headUser) : ctx.displayName;

    const newProject = new Project({
      name: projectData.name || `[Project] ${doc.title}`,
      description: projectData.description || doc.description,
      scope: projectData.scope || `Converted from Technical Request ${doc.requestId}`,
      category: 'Tech',
      status: 'Active',
      priority: projectData.priority || doc.priority || 'Medium',
      budget: Number(projectData.budget) || 0,
      approvedBudget: Number(projectData.approvedBudget || projectData.budget) || 0,
      clientId: doc.client || projectData.clientId || null,
      owner: ownerId,
      ownerName,
      startDate: projectData.startDate ? new Date(projectData.startDate) : new Date(),
      dueDate: projectData.dueDate ? new Date(projectData.dueDate) : doc.dueDate || null,
      history: [
        {
          action: 'Created from Technical Request',
          performedBy: ctx.userObjectId,
          performedByName: ctx.displayName,
          note: `Origin Technical Request ID: ${doc.requestId}`,
        },
      ],
    });

    await newProject.save();

    doc.status = 'Converted to Project';
    doc.linkedProject = newProject._id;
    doc.linkedProjectName = newProject.name;
    if (!doc.firstResponseAt) doc.firstResponseAt = new Date();
    if (!doc.resolvedAt) doc.resolvedAt = new Date();
    doc.history.push({
      action: 'Converted to Project',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      toValue: newProject.projectId || String(newProject._id),
      note: `Successfully converted to IT Project "${newProject.name}"`,
    });
    await doc.save();

    await this.notifyItsmUsers(
      [doc.requester, ownerId],
      `Request ${doc.requestId} Converted to Project`,
      `"${doc.title}" is now tracked as IT Project "${newProject.name}".`,
      'success',
      ctx.userId
    );

    return { request: await this.getRequest(doc._id, user), project: newProject };
  }

  // Cross-module conversion: Request -> Task
  static async convertToTask(id, taskData = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!ctx.permissions.canConvert) {
      throw createForbiddenError('Only IT Manager or IT Staff can convert requests into tasks');
    }
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw createNotFoundError('Technical Request not found');
    if (doc.linkedTask) {
      throw createValidationError(`Request is already converted to Task: ${doc.linkedTaskTitle || doc.linkedTask}`);
    }

    let assigneeUser = null;
    if (taskData.assignedTo && mongoose.Types.ObjectId.isValid(taskData.assignedTo)) {
      assigneeUser = await User.findById(taskData.assignedTo);
    } else if (doc.owner) {
      assigneeUser = await User.findById(doc.owner);
    }

    const assigneeId = assigneeUser?._id || ctx.userObjectId;
    const assigneeName = assigneeUser ? formatUserName(assigneeUser) : ctx.displayName;

    const newTask = new Task({
      title: taskData.title || `[Task] ${doc.title}`,
      description: taskData.description || doc.description,
      category: 'Tech',
      priority: taskData.priority || doc.priority || 'Medium',
      status: 'To Do',
      estimatedHours: Number(taskData.estimatedHours) || 8,
      dueDate: taskData.dueDate ? new Date(taskData.dueDate) : doc.dueDate || null,
      assignedTo: [assigneeId],
      assignedToName: assigneeName,
      createdBy: ctx.userObjectId,
      createdByName: ctx.displayName,
      projectId: taskData.projectId || doc.linkedProject || null,
      history: [
        {
          action: 'Created from Technical Request',
          performedBy: ctx.userObjectId,
          performedByName: ctx.displayName,
          note: `Origin Technical Request: ${doc.requestId}`,
        },
      ],
    });
    await newTask.save();

    doc.status = 'Converted to Task';
    doc.linkedTask = newTask._id;
    doc.linkedTaskTitle = newTask.title;
    if (!doc.firstResponseAt) doc.firstResponseAt = new Date();
    if (!doc.resolvedAt) doc.resolvedAt = new Date();
    doc.history.push({
      action: 'Converted to Task',
      performedBy: ctx.userObjectId,
      performedByName: ctx.displayName,
      toValue: newTask.taskId || String(newTask._id),
      note: `Converted to IT Task "${newTask.title}" assigned to ${assigneeName}`,
    });
    await doc.save();

    await this.notifyItsmUsers(
      [doc.requester, assigneeId],
      `Request ${doc.requestId} Converted to Task`,
      `"${doc.title}" is now an IT Task assigned to ${assigneeName}.`,
      'success',
      ctx.userId
    );

    return { request: await this.getRequest(doc._id, user), task: newTask };
  }

  // Cross-module conversion: Request -> Bug
  static async convertToBug(id, bugData = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!ctx.permissions.canConvert) {
      throw createForbiddenError('Only IT Manager or IT Staff can convert requests into bugs');
    }
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw new Error('Technical Request not found');

    const newBug = new ITBug({
      title: bugData.title || `[Bug] ${doc.title}`,
      description: bugData.description || doc.description,
      severity: bugData.severity || 'Medium',
      priority: doc.priority || 'Medium',
      environment: bugData.environment || 'Production',
      client: doc.client,
      clientName: doc.clientName,
      reportedBy: user._id || user.userId,
      reportedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      assignedDeveloper: bugData.assignedDeveloper || doc.owner || null,
      assignedDeveloperName: bugData.assignedDeveloperName || doc.ownerName || '',
      status: 'Reported',
      linkedRequest: doc._id,
      history: [
        {
          action: 'Created from Technical Request',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: `Origin Technical Request: ${doc.requestId}`,
        },
      ],
    });
    await newBug.save();

    doc.status = 'Converted to Bug';
    doc.linkedBug = newBug._id;
    doc.history.push({
      action: 'Converted to Bug',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      toValue: newBug.bugId,
      note: `Converted to Bug ${newBug.bugId}`,
    });
    await doc.save();

    return { request: doc, bug: newBug };
  }

  // Cross-module conversion: Request -> Ticket
  static async convertToTicket(id, ticketData = {}, user = {}) {
    const ctx = await this.resolveItsmContext(user);
    if (!ctx.permissions.canConvert) {
      throw createForbiddenError('Only IT Manager or IT Staff can convert requests into support tickets');
    }
    const doc = await ITTechnicalRequest.findById(id);
    if (!doc) throw new Error('Technical Request not found');

    const newTicket = new ITTicket({
      title: ticketData.title || `[Support] ${doc.title}`,
      description: ticketData.description || doc.description,
      client: doc.client,
      clientName: doc.clientName,
      requesterName: doc.requesterName,
      requesterEmail: doc.requesterEmail,
      category: 'General Technical',
      priority: doc.priority || 'Medium',
      status: 'New',
      assignedTo: doc.owner || null,
      assignedToName: doc.ownerName || '',
      history: [
        {
          action: 'Created from Technical Request',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: `Origin Technical Request: ${doc.requestId}`,
        },
      ],
    });
    await newTicket.save();

    doc.status = 'Converted to Ticket';
    doc.linkedTicket = newTicket._id;
    doc.history.push({
      action: 'Converted to Support Ticket',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      toValue: newTicket.ticketId,
      note: `Converted to Ticket ${newTicket.ticketId}`,
    });
    await doc.save();

    return { request: doc, ticket: newTicket };
  }

  /* =========================================================================
     MODULE 3: IT PROJECTS
     ========================================================================= */
  static async listProjects(query = {}, user = {}) {
    const filter = { isArchived: false, category: 'Tech' };
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.search) {
      const reg = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ name: reg }, { projectId: reg }, { description: reg }];
    }
    const page = parseInt(query.page || '1', 10);
    const limit = parseInt(query.limit || '20', 10);
    const skip = (page - 1) * limit;

    const [projects, total] = await Promise.all([
      Project.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('clientId', 'name company email')
        .populate('owner', 'firstName lastName email'),
      Project.countDocuments(filter),
    ]);

    return { projects, total, page, totalPages: Math.ceil(total / limit) };
  }

  static async createProject(data, user = {}) {
    const client = data.clientId ? await Client.findById(data.clientId) : null;
    const project = new Project({
      name: data.name,
      description: data.description || '',
      scope: data.scope || '',
      category: 'Tech',
      status: data.status || 'Active',
      priority: data.priority || 'Medium',
      health: 'On Track',
      budget: Number(data.budget) || 0,
      approvedBudget: Number(data.approvedBudget || data.budget) || 0,
      currency: data.currency || 'INR',
      clientId: client?._id || null,
      startDate: data.startDate ? new Date(data.startDate) : new Date(),
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      owner: data.owner || user._id || user.userId,
      ownerName: data.ownerName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      team: Array.isArray(data.team) ? data.team : [],
      milestones: Array.isArray(data.milestones) ? data.milestones : [],
      history: [
        {
          action: 'Project Created',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: 'IT Project initialized in CRM',
        },
      ],
    });
    await project.save();
    return project;
  }

  static async getProject(id) {
    const project = await Project.findById(id)
      .populate('clientId')
      .populate('owner', 'firstName lastName email')
      .populate('team.user', 'firstName lastName email');
    if (!project) throw new Error('Project not found');
    return project;
  }

  static async updateProjectStatus(id, newStatus, reason = '', user = {}) {
    const project = await Project.findById(id);
    if (!project) throw new Error('Project not found');

    // Rule: Cannot mark completed if active milestones are incomplete
    if (newStatus === 'Completed') {
      const incompleteMilestones = project.milestones.filter(
        (m) => m.status !== 'Completed' && m.status !== 'Cancelled'
      );
      if (incompleteMilestones.length > 0) {
        throw new Error(
          `Cannot complete project while ${incompleteMilestones.length} milestone(s) are still incomplete.`
        );
      }
      project.progress = 100;
      project.actualCompletionDate = new Date();
    }

    const prevStatus = project.status;
    project.status = newStatus;
    project.history.push({
      action: `Status Change: ${newStatus}`,
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      fromValue: prevStatus,
      toValue: newStatus,
      note: reason || `Status changed from ${prevStatus} to ${newStatus}`,
    });

    await project.save();
    return project;
  }

  static async addProjectMilestone(id, milestoneData, user = {}) {
    const project = await Project.findById(id);
    if (!project) throw new Error('Project not found');

    project.milestones.push({
      title: milestoneData.title,
      description: milestoneData.description || '',
      dueDate: milestoneData.dueDate ? new Date(milestoneData.dueDate) : null,
      status: milestoneData.status || 'Not Started',
      weight: Number(milestoneData.weight) || 1,
      progress: milestoneData.status === 'Completed' ? 100 : 0,
      deliverables: Array.isArray(milestoneData.deliverables) ? milestoneData.deliverables : [],
    });

    // Recalculate project progress
    this.recalculateProjectProgress(project);

    project.history.push({
      action: 'Added Milestone',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      toValue: milestoneData.title,
      note: `Added milestone "${milestoneData.title}"`,
    });

    await project.save();
    return project;
  }

  static async recalculateProjectProgress(project) {
    let milestoneEarned = 0;
    let milestoneWeight = 0;
    if (Array.isArray(project.milestones) && project.milestones.length > 0) {
      project.milestones.forEach((m) => {
        const w = m.weight || 1;
        milestoneWeight += w;
        if (m.status === 'Completed') milestoneEarned += w;
        else if (m.status === 'In Progress') milestoneEarned += w * ((m.progress || 50) / 100);
      });
    }

    const tasks = await Task.find({ projectId: project._id, isArchived: false });
    if (tasks.length > 0) {
      const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
      const taskProgress = Math.round((completedTasks / tasks.length) * 100);
      if (milestoneWeight > 0) {
        const milestoneProgress = Math.round((milestoneEarned / milestoneWeight) * 100);
        project.progress = Math.round((milestoneProgress + taskProgress) / 2);
      } else {
        project.progress = taskProgress;
      }
    } else if (milestoneWeight > 0) {
      project.progress = Math.round((milestoneEarned / milestoneWeight) * 100);
    }
  }

  /* =========================================================================
     MODULE 4: IT TASKS
     ========================================================================= */
  static async listTasks(query = {}, user = {}) {
    const filter = { isArchived: false };
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.priority && query.priority !== 'all') {
      filter.priority = query.priority;
    }
    if (query.projectId) {
      filter.projectId = query.projectId;
    }
    if (query.assignedTo) {
      filter.assignedTo = query.assignedTo;
    }
    if (query.search) {
      const reg = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ title: reg }, { taskId: reg }, { description: reg }];
    }
    const page = parseInt(query.page || '1', 10);
    const limit = parseInt(query.limit || '20', 10);
    const skip = (page - 1) * limit;

    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('assignedTo', 'firstName lastName email')
        .populate('projectId', 'name projectId'),
      Task.countDocuments(filter),
    ]);

    return { tasks, total, page, totalPages: Math.ceil(total / limit) };
  }

  static async createTask(data, user = {}) {
    const task = new Task({
      title: data.title,
      description: data.description || '',
      category: data.category || 'Tech',
      priority: data.priority || 'Medium',
      status: data.status || 'To Do',
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      projectId: data.projectId || data.project || null,
      projectName: data.projectName || '',
      assignedTo: Array.isArray(data.assignedTo) ? data.assignedTo : (data.assignedTo ? [data.assignedTo] : []),
      assignedToName: data.assignedToName || '',
      createdBy: user._id || user.userId,
      createdByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      subtasks: Array.isArray(data.subtasks) ? data.subtasks : [],
      checklist: Array.isArray(data.checklist) ? data.checklist : [],
      history: [
        {
          action: 'Task Created',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: 'Task logged in system',
        },
      ],
    });
    await task.save();

    // If linked to a project, trigger project progress recalculation
    if (task.projectId) {
      const proj = await Project.findById(task.projectId);
      if (proj) {
        await this.recalculateProjectProgress(proj);
        await proj.save();
      }
    }

    return task;
  }

  static async updateTask(id, data, user = {}) {
    const task = await Task.findById(id);
    if (!task) throw new Error('Task not found');

    const prevStatus = task.status;
    if (data.title) task.title = data.title;
    if (data.description !== undefined) task.description = data.description;
    if (data.status) task.status = data.status;
    if (data.priority) task.priority = data.priority;
    if (data.progress !== undefined) task.progress = Number(data.progress);
    if (data.dueDate !== undefined) task.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    if (data.blockedReason !== undefined) task.blockedReason = data.blockedReason;

    task.history.push({
      action: 'Task Updated',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      fromValue: prevStatus,
      toValue: task.status,
      note: data.note || 'Task updated',
    });

    await task.save();

    if (task.projectId) {
      const proj = await Project.findById(task.projectId);
      if (proj) {
        await this.recalculateProjectProgress(proj);
        await proj.save();
      }
    }

    return task;
  }

  // Time logging and timer control
  static async addTimeLog(taskId, logData, user = {}) {
    const task = await Task.findById(taskId);
    if (!task) throw new Error('Task not found');

    const duration = Number(
      logData.durationHours !== undefined
        ? logData.durationHours
        : logData.durationMinutes !== undefined
        ? logData.durationMinutes / 60
        : NaN
    );
    if (isNaN(duration) || duration <= 0) {
      throw new Error('Valid duration in hours or minutes is required');
    }

    const desc = logData.description || logData.notes || 'Time log entry';

    task.timeLogs.push({
      user: user._id || user.userId,
      userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      durationHours: duration,
      workDate: logData.workDate ? new Date(logData.workDate) : new Date(),
      description: desc,
    });

    task.totalLoggedHours = task.timeLogs.reduce((sum, l) => sum + (Number(l.durationHours) || 0), 0);

    task.history.push({
      action: 'Logged Time',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      note: `Logged ${duration} hours: ${desc}`,
    });

    await task.save();
    return task;
  }

  /* =========================================================================
     MODULE 5: BUG TRACKING
     ========================================================================= */
  static async listBugs(query = {}, user = {}) {
    const filter = { isArchived: false };
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.severity && query.severity !== 'all') {
      filter.severity = query.severity;
    }
    if (query.assignedDeveloper) {
      filter.assignedDeveloper = query.assignedDeveloper;
    }
    if (query.search) {
      const reg = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ title: reg }, { bugId: reg }, { description: reg }];
    }
    const page = parseInt(query.page || '1', 10);
    const limit = parseInt(query.limit || '20', 10);
    const skip = (page - 1) * limit;

    const [bugs, total] = await Promise.all([
      ITBug.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('assignedDeveloper', 'firstName lastName email')
        .populate('qaTester', 'firstName lastName email')
        .populate('project', 'name projectId'),
      ITBug.countDocuments(filter),
    ]);

    return { bugs, total, page, totalPages: Math.ceil(total / limit) };
  }

  static async createBug(data, user = {}) {
    const bug = new ITBug({
      title: data.title,
      description: data.description || '',
      severity: data.severity || 'Medium',
      priority: data.priority || 'Medium',
      environment: data.environment || 'Production',
      reproductionSteps: data.reproductionSteps || '',
      affectedVersion: data.affectedVersion || '',
      project: data.project || null,
      client: data.client || null,
      reportedBy: user._id || user.userId,
      reportedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      assignedDeveloper: data.assignedDeveloper || null,
      assignedDeveloperName: data.assignedDeveloperName || '',
      status: 'Reported',
      history: [
        {
          action: 'Bug Reported',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: 'Bug logged in tracker',
        },
      ],
    });
    await bug.save();
    return bug;
  }

  static async updateBug(id, data, user = {}) {
    const bug = await ITBug.findById(id);
    if (!bug) throw new Error('Bug record not found');

    const prevStatus = bug.status;
    if (data.title) bug.title = data.title;
    if (data.description !== undefined) bug.description = data.description;
    if (data.severity) bug.severity = data.severity;
    if (data.priority) bug.priority = data.priority;
    if (data.status) bug.status = data.status;
    if (data.rootCause) bug.rootCause = data.rootCause;
    if (data.technicalInvestigation) bug.technicalInvestigation = data.technicalInvestigation;
    if (data.fixVersion) bug.fixVersion = data.fixVersion;
    if (data.releaseNotes) bug.releaseNotes = data.releaseNotes;

    bug.history.push({
      action: 'Bug Updated',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      fromValue: prevStatus,
      toValue: bug.status,
      note: data.note || 'Bug details updated',
    });

    await bug.save();
    return bug;
  }

  // Developer submits fix for QA
  static async submitBugForQA(id, notesOrUser = '', maybeUser = {}) {
    const bug = await ITBug.findById(id);
    if (!bug) throw new Error('Bug record not found');

    const user = (typeof notesOrUser === 'object' && notesOrUser !== null && notesOrUser._id) ? notesOrUser : maybeUser;
    const notes = typeof notesOrUser === 'string' ? notesOrUser : (notesOrUser?.notes || 'Fix submitted for QA testing');

    bug.status = 'Ready for QA';
    bug.history.push({
      action: 'Submitted for QA',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      fromValue: 'In Progress',
      toValue: 'Ready for QA',
      note: notes,
    });

    await bug.save();
    return bug;
  }

  // QA passes or fails testing
  static async recordQAResult(id, passedOrData, notesOrUser = '', maybeUser = {}) {
    const bug = await ITBug.findById(id);
    if (!bug) throw new Error('Bug record not found');

    let passed = true;
    let notes = '';
    let user = {};

    if (typeof passedOrData === 'object' && passedOrData !== null) {
      passed = Boolean(passedOrData.passed);
      notes = passedOrData.notes || passedOrData.testNotes || '';
      user = notesOrUser && typeof notesOrUser === 'object' ? notesOrUser : maybeUser;
    } else {
      passed = Boolean(passedOrData);
      notes = typeof notesOrUser === 'string' ? notesOrUser : '';
      user = maybeUser;
    }

    const testerName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'QA Tester';
    bug.qaResults.push({
      passed,
      notes: notes.trim(),
      testedBy: user._id || user.userId || null,
      testedByName: testerName,
      testedAt: new Date(),
    });

    const prevStatus = bug.status;
    bug.status = passed ? 'QA Passed' : 'QA Failed';

    bug.history.push({
      action: passed ? 'QA Testing Passed' : 'QA Testing Failed',
      performedBy: user._id || user.userId,
      performedByName: testerName,
      fromValue: prevStatus,
      toValue: bug.status,
      note: notes || (passed ? 'Verified fix passed QA' : 'Testing failed, returned for fix'),
    });

    await bug.save();
    return bug;
  }

  /* =========================================================================
     MODULE 6: SUPPORT TICKETS
     ========================================================================= */
  static async listTickets(query = {}, user = {}) {
    const filter = { isArchived: false };
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.category && query.category !== 'all') {
      filter.category = query.category;
    }
    if (query.priority && query.priority !== 'all') {
      filter.priority = query.priority;
    }
    if (query.search) {
      const reg = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ title: reg }, { ticketId: reg }, { description: reg }, { clientName: reg }];
    }
    const page = parseInt(query.page || '1', 10);
    const limit = parseInt(query.limit || '20', 10);
    const skip = (page - 1) * limit;

    const [tickets, total] = await Promise.all([
      ITTicket.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('client', 'name company email')
        .populate('assignedTo', 'firstName lastName email'),
      ITTicket.countDocuments(filter),
    ]);

    return { tickets, total, page, totalPages: Math.ceil(total / limit) };
  }

  static async createTicket(data, user = {}) {
    const client = data.client ? await Client.findById(data.client) : null;
    const ticket = new ITTicket({
      title: data.title,
      description: data.description || '',
      category: data.category || 'General Technical',
      severity: data.severity || 'Medium',
      priority: data.priority || 'Medium',
      client: client?._id || null,
      clientName: client?.company || client?.name || data.clientName || '',
      requesterName: data.requesterName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      requesterEmail: data.requesterEmail || user.email || '',
      assignedTo: data.assignedTo || null,
      assignedToName: data.assignedToName || '',
      status: 'New',
      history: [
        {
          action: 'Ticket Created',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: 'Ticket opened in Support Desk',
        },
      ],
    });
    await ticket.save();
    return ticket;
  }

  static async addTicketMessage(id, messageData, user = {}) {
    const ticket = await ITTicket.findById(id);
    if (!ticket) throw new Error('Ticket not found');

    const isInternal = Boolean(messageData.isInternalNote);
    ticket.communications.push({
      senderType: 'Staff',
      sender: user._id || user.userId,
      senderName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      message: messageData.message,
      isInternalNote: isInternal,
      simulatedDeliveryStatus: isInternal ? 'Internal Only' : 'Sent',
      attachments: Array.isArray(messageData.attachments) ? messageData.attachments : [],
    });

    if (!ticket.firstResponseAt && !isInternal) {
      ticket.firstResponseAt = new Date();
    }

    if (ticket.status === 'New') {
      ticket.status = isInternal ? 'In Progress' : 'Awaiting Customer Response';
    }

    ticket.history.push({
      action: isInternal ? 'Added Internal Note' : 'Sent Client Response',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      note: messageData.message.slice(0, 100),
    });

    await ticket.save();
    return ticket;
  }

  static async resolveTicket(id, resolutionNotesOrData, user = {}) {
    const ticket = await ITTicket.findById(id);
    if (!ticket) throw new Error('Ticket not found');

    const notes = typeof resolutionNotesOrData === 'string'
      ? resolutionNotesOrData
      : (resolutionNotesOrData?.resolutionNotes || resolutionNotesOrData?.resolutionSummary || 'Issue addressed and resolved');

    ticket.status = 'Resolved';
    ticket.resolutionAt = new Date();
    ticket.resolutionNotes = notes;
    ticket.history.push({
      action: 'Ticket Resolved',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      toValue: 'Resolved',
      note: notes,
    });

    await ticket.save();
    return ticket;
  }

  /* =========================================================================
     MODULE 7: HOSTING / DOMAIN / SSL
     ========================================================================= */
  static async listAssets(query = {}, user = {}) {
    const filter = { isArchived: false };
    if (query.assetType && query.assetType !== 'all') {
      filter.assetType = query.assetType;
    }
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.search) {
      const reg = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ name: reg }, { assetId: reg }, { domain: reg }, { provider: reg }];
    }
    const page = parseInt(query.page || '1', 10);
    const limit = parseInt(query.limit || '20', 10);
    const skip = (page - 1) * limit;

    const [assets, total] = await Promise.all([
      ITAsset.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('client', 'name company email')
        .populate('technicalOwner', 'firstName lastName email'),
      ITAsset.countDocuments(filter),
    ]);

    return { assets, total, page, totalPages: Math.ceil(total / limit) };
  }

  static async registerAsset(data, user = {}) {
    const client = data.client ? await Client.findById(data.client) : null;
    const asset = new ITAsset({
      name: data.name,
      assetType: data.assetType,
      domain: data.domain || data.domainOrIp || '',
      ipAddress: data.ipAddress || '',
      provider: data.provider || '',
      environment: data.environment || 'Production',
      client: client?._id || null,
      clientName: client?.company || client?.name || '',
      technicalOwner: data.technicalOwner || user._id || user.userId,
      technicalOwnerName: data.technicalOwnerName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      registrationDate: data.registrationDate ? new Date(data.registrationDate) : new Date(),
      expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
      renewalCost: Number(data.renewalCost) || 0,
      currency: data.currency || 'INR',
      autoRenew: Boolean(data.autoRenew),
      status: data.status || 'Active',
      history: [
        {
          action: 'Asset Registered',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: 'Infrastructure asset registered in IT CRM',
        },
      ],
    });
    await asset.save();
    return asset;
  }

  static async recordAssetRenewal(id, renewalData, user = {}) {
    const asset = await ITAsset.findById(id);
    if (!asset) throw new Error('Asset not found');

    const prevExpiry = asset.expiryDate;
    const expiryVal = renewalData.newExpiry || renewalData.newExpiryDate;
    const newExpiry = new Date(expiryVal);
    if (isNaN(newExpiry.getTime())) throw new Error('Valid new expiry date is required');

    asset.renewalHistory.push({
      newExpiry,
      previousExpiry: prevExpiry,
      cost: Number(renewalData.cost || renewalData.renewalCost) || asset.renewalCost || 0,
      renewedBy: user._id || user.userId,
      renewedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      notes: renewalData.notes || 'Recorded verified renewal',
    });

    asset.expiryDate = newExpiry;
    asset.status = 'Active';

    asset.history.push({
      action: 'Asset Renewed',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      fromValue: prevExpiry ? prevExpiry.toISOString() : 'N/A',
      toValue: newExpiry.toISOString(),
      note: `Expiry extended to ${newExpiry.toLocaleDateString()}`,
    });

    await asset.save();
    return asset;
  }

  /* =========================================================================
     MODULE 8: GMB MANAGEMENT
     ========================================================================= */
  static async listGmbLocations(query = {}, user = {}) {
    const filter = { isArchived: false };
    if (query.verificationStatus && query.verificationStatus !== 'all') {
      filter.verificationStatus = query.verificationStatus;
    }
    if (query.search) {
      const reg = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ locationName: reg }, { locationId: reg }, { city: reg }, { clientName: reg }];
    }
    const [locations, total] = await Promise.all([
      ITGmbLocation.find(filter)
        .sort({ createdAt: -1 })
        .populate('client', 'name company email')
        .populate('assignedOwner', 'firstName lastName email'),
      ITGmbLocation.countDocuments(filter),
    ]);
    return { locations, total };
  }

  static async createGmbLocation(data, user = {}) {
    const client = data.client ? await Client.findById(data.client) : null;
    const loc = new ITGmbLocation({
      locationName: data.locationName,
      client: client?._id || null,
      clientName: client?.company || client?.name || '',
      assignedOwner: data.assignedOwner || user._id || user.userId,
      assignedOwnerName: data.assignedOwnerName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      category: data.category || 'IT Services & Consulting',
      address: data.address || '',
      city: data.city || '',
      phone: data.phone || '',
      website: data.website || '',
      verificationStatus: data.verificationStatus || 'Pending Verification',
      verificationMethod: data.verificationMethod || 'Postcard',
      history: [
        {
          action: 'Location Added',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: 'Google Business Profile location tracked',
        },
      ],
    });
    await loc.save();
    return loc;
  }

  static async addGmbPost(locationId, postData, user = {}) {
    const loc = await ITGmbLocation.findById(locationId);
    if (!loc) throw new Error('GMB location not found');

    loc.posts.push({
      title: postData.title || postData.summary?.slice(0, 50) || 'GMB Update',
      content: postData.content || postData.summary || 'Update content',
      ctaType: postData.ctaType || 'Learn More',
      ctaUrl: postData.ctaUrl || '',
      mediaUrl: postData.mediaUrl || '',
      scheduledFor: postData.scheduledFor ? new Date(postData.scheduledFor) : null,
      status: postData.status || 'Draft',
      createdBy: user._id || user.userId,
      createdByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
    });

    loc.history.push({
      action: 'Created GMB Post Draft',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      note: postData.title,
    });

    await loc.save();
    return loc;
  }

  /* =========================================================================
     MODULE 9: SECURE CREDENTIALS VAULT
     ========================================================================= */
  static async listCredentials(query = {}, user = {}) {
    const filter = { isArchived: false };
    if (query.category && query.category !== 'all') {
      filter.category = query.category;
    }
    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.search) {
      const reg = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ title: reg }, { username: reg }, { hostUrl: reg }, { clientName: reg }];
    }

    // Always exclude encrypted payload from standard list
    const credentials = await ITCredential.find(filter)
      .sort({ createdAt: -1 })
      .populate('client', 'name company email')
      .populate('owner', 'firstName lastName email');

    // Return safe masked objects with authorization flags
    const safeItems = credentials.map((c) => {
      const isAuth = isUserAuthorizedForSecret(c, user);
      return {
        _id: c._id,
        credentialId: c.credentialId,
        title: c.title,
        category: c.category,
        client: c.client,
        clientName: c.clientName,
        username: c.username,
        hostUrl: c.hostUrl,
        port: c.port,
        notes: c.notes,
        secretHint: c.secretHint,
        maskedSecret: maskSecret(c.secretHint),
        status: c.status,
        lastRotatedAt: c.lastRotatedAt,
        isAuthorizedToReveal: isAuth,
        owner: c.owner,
        ownerName: c.ownerName,
        authorizedUsersCount: c.authorizedUsers?.length || 0,
        createdAt: c.createdAt,
      };
    });

    return safeItems;
  }

  static async createCredential(data, user = {}, req) {
    if (!data.title) throw new Error('Credential title is required');
    const secretVal = data.secret || data.secretValue;
    if (!secretVal) throw new Error('Secret value is required');

    const encrypted = encryptSecret(secretVal);
    const client = data.client ? await Client.findById(data.client) : null;

    const cred = new ITCredential({
      title: data.title,
      category: data.category || data.credentialType || 'Website / WordPress',
      client: client?._id || null,
      clientName: client?.company || client?.name || '',
      project: data.project || null,
      username: data.username || data.usernameOrKey || '',
      hostUrl: data.hostUrl || data.serviceUrl || '',
      port: data.port || '',
      notes: data.notes || '',
      secretHint: data.secretHint || (secretVal ? `••••••••` : ''),
      encryptedSecret: encrypted,
      owner: user._id || user.userId,
      ownerName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      status: 'Active',
      currentVersion: 1,
      history: [
        {
          action: 'Credential Registered',
          performedBy: user._id || user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          note: 'Stored encrypted via AES-256-GCM',
        },
      ],
    });

    await cred.save();

    await logCredentialAccess({
      credential: cred,
      user,
      action: 'CREATE',
      result: 'SUCCESS',
      reason: 'Created credential entry',
      req,
    });

    return {
      _id: cred._id,
      credentialId: cred.credentialId,
      title: cred.title,
      category: cred.category,
      username: cred.username,
      hostUrl: cred.hostUrl,
      maskedSecret: maskSecret(cred.secretHint),
      status: cred.status,
    };
  }

  // Strict Reveal Secret action with audit logging
  static async revealSecret(id, user = {}, req) {
    const cred = await ITCredential.findById(id).select('+encryptedSecret.ciphertext +encryptedSecret.iv +encryptedSecret.tag');
    if (!cred) throw new Error('Credential not found');

    const authorized = isUserAuthorizedForSecret(cred, user);
    if (!authorized) {
      await logCredentialAccess({
        credential: cred,
        user,
        action: 'UNAUTHORIZED_ATTEMPT',
        result: 'DENIED',
        reason: 'User lacks reveal permission for this credential',
        req,
      });
      throw new Error('Access denied: You do not have permission to reveal this secret.');
    }

    if (!cred.encryptedSecret?.ciphertext) {
      throw new Error('Secret payload is missing or unconfigured.');
    }

    const decrypted = decryptSecret(cred.encryptedSecret);

    await logCredentialAccess({
      credential: cred,
      user,
      action: 'REVEAL_SECRET',
      result: 'SUCCESS',
      reason: 'Authorized secret reveal request',
      req,
    });

    return {
      credentialId: cred.credentialId,
      title: cred.title,
      secret: decrypted,
      plaintextSecret: decrypted,
    };
  }

  // Strict Copy Secret action with audit logging
  static async copySecret(id, user = {}, req) {
    const cred = await ITCredential.findById(id).select('+encryptedSecret.ciphertext +encryptedSecret.iv +encryptedSecret.tag');
    if (!cred) throw new Error('Credential not found');

    const authorized = isUserAuthorizedForSecret(cred, user);
    if (!authorized) {
      await logCredentialAccess({
        credential: cred,
        user,
        action: 'UNAUTHORIZED_ATTEMPT',
        result: 'DENIED',
        reason: 'User lacks copy permission for this credential',
        req,
      });
      throw new Error('Access denied: You do not have permission to copy this secret.');
    }

    const decrypted = decryptSecret(cred.encryptedSecret);

    await logCredentialAccess({
      credential: cred,
      user,
      action: 'COPY_SECRET',
      result: 'SUCCESS',
      reason: 'Authorized secret copy request',
      req,
    });

    return {
      credentialId: cred.credentialId,
      secret: decrypted,
      plaintextSecret: decrypted,
    };
  }

  // Rotate Secret
  static async rotateSecret(id, newSecret, user = {}, req) {
    if (!newSecret) throw new Error('New secret value is required');
    const cred = await ITCredential.findById(id).select('+encryptedSecret.ciphertext +encryptedSecret.iv +encryptedSecret.tag');
    if (!cred) throw new Error('Credential not found');

    const isAuth = isAdminOrSuper(user) || String(cred.owner) === String(user._id || user.userId);
    if (!isAuth) {
      throw new Error('Only Admin or Credential Owner can rotate secrets.');
    }

    cred.encryptedSecret = encryptSecret(newSecret);
    cred.currentVersion = (cred.currentVersion || 1) + 1;
    cred.lastRotatedAt = new Date();
    cred.status = 'Active';

    cred.history.push({
      action: 'Secret Rotated',
      performedBy: user._id || user.userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      note: 'Rotated to new AES-256-GCM encrypted secret',
    });

    await cred.save();

    await logCredentialAccess({
      credential: cred,
      user,
      action: 'ROTATE_SECRET',
      result: 'SUCCESS',
      reason: 'Rotated secret payload',
      req,
    });

    return cred;
  }

  // Grant time-bounded access
  static async grantAccess(id, targetUserId, durationHours = 4, user = {}) {
    const cred = await ITCredential.findById(id);
    if (!cred) throw new Error('Credential not found');

    const isAuth = isAdminOrSuper(user) || String(cred.owner) === String(user._id || user.userId);
    if (!isAuth) throw new Error('Only Admin or Owner can grant access.');

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) throw new Error('Target employee not found');

    const expiresAt = new Date(Date.now() + Number(durationHours) * 60 * 60 * 1000);

    // Remove existing entry if any
    cred.authorizedUsers = cred.authorizedUsers.filter(
      (u) => String(u.user) !== String(targetUserId)
    );

    cred.authorizedUsers.push({
      user: targetUser._id,
      userName: `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() || targetUser.email,
      grantedBy: user._id || user.userId,
      grantedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      grantedAt: new Date(),
      expiresAt,
      canReveal: true,
      canRotate: false,
    });

    await cred.save();
    return cred;
  }

  // Revoke access
  static async revokeAccess(id, targetUserId, user = {}) {
    const cred = await ITCredential.findById(id);
    if (!cred) throw new Error('Credential not found');

    const isAuth = isAdminOrSuper(user) || String(cred.owner) === String(user._id || user.userId);
    if (!isAuth) throw new Error('Only Admin or Owner can revoke access.');

    cred.authorizedUsers = cred.authorizedUsers.filter(
      (u) => String(u.user) !== String(targetUserId)
    );

    await cred.save();
    return cred;
  }

  // Retrieve Audits
  static async listCredentialAudits(credentialId, user = {}) {
    const filter = {};
    if (credentialId) filter.credential = credentialId;
    const audits = await ITCredentialAudit.find(filter)
      .sort({ timestamp: -1 })
      .limit(100);
    return audits;
  }

  /* =========================================================================
     MODULE 10: IT REPORTS
     ========================================================================= */
  static async generateReport(reportType, filters = {}, user = {}) {
    const period = typeof filters === 'string' ? filters : (filters?.period || filters?.dateRange || 'this_month');
    const { start, end } = getDateRangeFilter(period, filters?.startDate, filters?.endDate);

    let records = [];
    let summary = {};

    switch (reportType) {
      case 'technical_requests': {
        const ctx = await this.resolveItsmContext(user);
        const query = { isArchived: false };
        if (ctx.isRequester) query.requester = ctx.userObjectId;
        if (period !== 'all_time') query.createdAt = { $gte: start, $lte: end };
        if (filters?.status && filters.status !== 'all') query.status = filters.status;
        if (filters?.category && filters.category !== 'all') query.category = filters.category;
        if (filters?.priority && filters.priority !== 'all') query.priority = filters.priority;
        const rawRecords = await ITTechnicalRequest.find(query)
          .populate('owner', 'firstName lastName email')
          .sort({ createdAt: -1 });
        records = rawRecords.map((r) => this.enrichRequestForContext(r, ctx));
        summary = {
          totalRequests: records.length,
          approved: records.filter((r) => r.status === 'Approved').length,
          pending: records.filter((r) => r.status === 'Submitted' || r.status === 'Under Review' || r.status === 'More Info Requested').length,
          converted: records.filter((r) => r.status.startsWith('Converted')).length,
          overdue: records.filter((r) => r.isOverdue).length,
          escalated: records.filter((r) => r.isEscalated).length,
        };
        break;
      }
      case 'project_delivery': {
        const query = { isArchived: false, category: 'Tech' };
        if (filters?.status && filters.status !== 'all') query.status = filters.status;
        records = await Project.find(query).select('-comments').sort({ progress: -1 });
        summary = {
          totalProjects: records.length,
          active: records.filter((p) => p.status === 'Active').length,
          completed: records.filter((p) => p.status === 'Completed').length,
        };
        break;
      }
      case 'bugs':
      case 'bugs_quality': {
        const query = { isArchived: false };
        if (period !== 'all_time') query.createdAt = { $gte: start, $lte: end };
        if (filters?.severity && filters.severity !== 'all') query.severity = filters.severity;
        if (filters?.status && filters.status !== 'all') query.status = filters.status;
        records = await ITBug.find(query).sort({ createdAt: -1 });
        summary = {
          totalBugs: records.length,
          open: records.filter((b) => b.status === 'Reported' || b.status === 'In Progress').length,
          qaPassed: records.filter((b) => b.status === 'QA Passed' || b.status === 'Resolved').length,
        };
        break;
      }
      case 'tickets':
      case 'support_sla': {
        const query = { isArchived: false };
        if (period !== 'all_time') query.createdAt = { $gte: start, $lte: end };
        if (filters?.priority && filters.priority !== 'all') query.priority = filters.priority;
        if (filters?.status && filters.status !== 'all') query.status = filters.status;
        records = await ITTicket.find(query).sort({ createdAt: -1 });
        summary = {
          totalTickets: records.length,
          resolved: records.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length,
          slaBreaches: records.filter((t) => t.resolutionSlaBreached).length,
        };
        break;
      }
      case 'infrastructure':
      case 'infrastructure_renewals': {
        const query = { isArchived: false };
        if (filters?.status && filters.status !== 'all') query.status = filters.status;
        records = await ITAsset.find(query).sort({ expiryDate: 1 });
        summary = {
          totalAssets: records.length,
          expiringSoon: records.filter((a) => a.status === 'Expiring Soon').length,
          active: records.filter((a) => a.status === 'Active').length,
        };
        break;
      }
      case 'credential_audits': {
        const query = {};
        if (period !== 'all_time') query.timestamp = { $gte: start, $lte: end };
        records = await ITCredentialAudit.find(query).sort({ timestamp: -1 });
        summary = {
          totalAudits: records.length,
          reveals: records.filter((a) => a.action === 'REVEAL_SECRET').length,
          copies: records.filter((a) => a.action === 'COPY_SECRET').length,
        };
        break;
      }
      default: {
        records = await ITTechnicalRequest.find({ isArchived: false }).limit(20);
        summary = { totalRecords: records.length };
        break;
      }
    }

    return {
      reportType,
      period,
      totalRecords: records.length,
      summary,
      records,
    };
  }

  /* =========================================================================
     MODULE 11: MY PERSONAL DESK
     ========================================================================= */
  static async getPersonalDesk(user = {}) {
    const userId = user._id || user.userId || user;
    const now = new Date();

    const [myTasks, myBugs, myTickets, myProjects, activeTimerTask] = await Promise.all([
      Task.find({
        assignedTo: userId,
        status: { $in: ['To Do', 'In Progress', 'In Review', 'Blocked'] },
        isArchived: false,
      })
        .sort({ dueDate: 1 })
        .limit(15),
      ITBug.find({
        $or: [{ assignedDeveloper: userId }, { qaTester: userId }],
        status: { $nin: ['Resolved', 'Closed Verified', 'Duplicate'] },
        isArchived: false,
      })
        .sort({ priority: -1 })
        .limit(10),
      ITTicket.find({
        assignedTo: userId,
        status: { $nin: ['Closed', 'Resolved'] },
        isArchived: false,
      })
        .sort({ priority: -1 })
        .limit(10),
      Project.find({
        $or: [{ owner: userId }, { 'team.user': userId }],
        status: 'Active',
        isArchived: false,
      })
        .sort({ dueDate: 1 })
        .limit(6),
      Task.findOne({
        'timeLogs.user': userId,
        status: 'In Progress',
      }).sort({ updatedAt: -1 }),
    ]);

    return {
      user: {
        id: userId,
        name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        email: user.email,
        department: user.department || 'Tech',
      },
      myTasks,
      myBugs,
      myTickets,
      myProjects,
      tasks: myTasks,
      bugs: myBugs,
      tickets: myTickets,
      projects: myProjects,
      activeTimerTask,
    };
  }
}

export default ITService;
