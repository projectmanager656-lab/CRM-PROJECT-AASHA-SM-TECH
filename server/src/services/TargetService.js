import mongoose from 'mongoose';
import Target from '../models/Target.js';
import User from '../models/User.js';
import Deal from '../models/Deal.js';
import Task from '../models/Task.js';
import Project from '../models/Project.js';
import Lead from '../models/Lead.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';

const isTargetManager = (user) => {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  if (['admin', 'super_admin'].includes(role)) return true;
  const dept = String(user.department || '').toUpperCase();
  if (['HR', 'HUMAN RESOURCES', 'MANAGEMENT', 'EXECUTIVE'].includes(dept)) return true;
  const desig = String(user.designation || '').toLowerCase();
  const rbac = String(user.rbacRoleKey || '').toLowerCase();
  return /head|lead|manager|director|admin|coordinator/i.test(desig) || /head|lead|manager|admin/i.test(rbac);
};

const canAccessTarget = (target, user) => {
  if (!user) return true;
  if (isTargetManager(user)) return true;
  const uid = String(user.userId || user._id || '');
  if (!uid) return false;
  const assigned = (target.assignedTo || []).some((u) => String(u?._id || u) === uid);
  const contrib = (target.memberContributions || []).some((m) => String(m.user?._id || m.user) === uid);
  const owner = String(target.targetOwner?._id || target.targetOwner || '') === uid;
  const creator = String(target.createdBy?._id || target.createdBy || '') === uid;
  return assigned || contrib || owner || creator;
};

const isPrivilegedUser = (role, department, extraUser = null) =>
  ['admin', 'super_admin'].includes(String(role || '').toLowerCase()) ||
  ['HR', 'HUMAN RESOURCES', 'MANAGEMENT', 'EXECUTIVE'].includes(String(department || '').toUpperCase()) ||
  (extraUser ? isTargetManager(extraUser) : false);

export class TargetService {
  // ── 1. DASHBOARD SUMMARY METRICS ──────────────────────────────────────────
  static async getDashboardMetrics(query = {}, currentUser = null) {
    const userId = currentUser ? new mongoose.Types.ObjectId(currentUser.userId || currentUser._id) : null;
    const baseFilter = { isArchived: { $ne: true } };
    if (currentUser && !isTargetManager(currentUser) && userId) {
      baseFilter.$or = [
        { assignedTo: userId },
        { targetOwner: userId },
        { 'memberContributions.user': userId },
        { createdBy: userId },
      ];
    }

    const [
      totalTargets,
      activeTargets,
      achievedTargets,
      atRiskTargets,
      behindTargets,
      pendingApprovalTargets,
      myTargetsCount,
      allActiveList,
    ] = await Promise.all([
      Target.countDocuments(baseFilter),
      Target.countDocuments({ ...baseFilter, status: 'Active' }),
      Target.countDocuments({ ...baseFilter, status: 'Achieved' }),
      Target.countDocuments({ ...baseFilter, healthCondition: 'At Risk', status: { $in: ['Active', 'Under Review'] } }),
      Target.countDocuments({ ...baseFilter, healthCondition: 'Behind', status: { $in: ['Active', 'Under Review'] } }),
      Target.countDocuments({ ...baseFilter, approvalDecision: 'Pending' }),
      userId
        ? Target.countDocuments({
            ...baseFilter,
            $or: [{ assignedTo: userId }, { targetOwner: userId }, { 'memberContributions.user': userId }],
          })
        : 0,
      Target.find({ ...baseFilter, status: { $in: ['Active', 'Achieved', 'Under Review'] } })
        .select('targetValue actualValue category department unit healthCondition')
        .lean(),
    ]);

    // Financial & Attainment aggregates (INR values)
    const inrTargets = allActiveList.filter((t) => t.unit === 'INR' || t.category === 'Sales Revenue');
    const totalTargetValue = inrTargets.reduce((sum, t) => sum + (Number(t.targetValue) || 0), 0);
    const totalActualValue = inrTargets.reduce((sum, t) => sum + (Number(t.actualValue) || 0), 0);
    const overallAttainmentPct = totalTargetValue > 0 ? Math.round((totalActualValue / totalTargetValue) * 100 * 10) / 10 : 0;

    // Overdue count (Active targets past endDate)
    const now = new Date();
    const overdueTargets = await Target.countDocuments({
      ...baseFilter,
      status: 'Active',
      endDate: { $lt: now, $ne: null },
    });

    // Department Performance Breakdown
    const deptMap = {};
    allActiveList.forEach((t) => {
      const dept = t.department || 'General';
      if (!deptMap[dept]) {
        deptMap[dept] = { department: dept, targetValue: 0, actualValue: 0, count: 0 };
      }
      deptMap[dept].targetValue += Number(t.targetValue) || 0;
      deptMap[dept].actualValue += Number(t.actualValue) || 0;
      deptMap[dept].count += 1;
    });

    const departmentPerformance = Object.values(deptMap).map((d) => ({
      ...d,
      achievementRate: d.targetValue > 0 ? Math.round((d.actualValue / d.targetValue) * 100 * 10) / 10 : 0,
    }));

    // Category Performance Breakdown
    const catMap = {};
    allActiveList.forEach((t) => {
      const cat = t.category || 'Other';
      if (!catMap[cat]) {
        catMap[cat] = { category: cat, targetValue: 0, actualValue: 0, count: 0 };
      }
      catMap[cat].targetValue += Number(t.targetValue) || 0;
      catMap[cat].actualValue += Number(t.actualValue) || 0;
      catMap[cat].count += 1;
    });

    const categoryPerformance = Object.values(catMap).map((c) => ({
      ...c,
      achievementRate: c.targetValue > 0 ? Math.round((c.actualValue / c.targetValue) * 100 * 10) / 10 : 0,
    }));

    return {
      totalTargets,
      activeTargets,
      achievedTargets,
      atRiskTargets,
      behindTargets,
      pendingApprovalTargets,
      overdueTargets,
      myTargets: myTargetsCount,
      totalTargetValue,
      totalActualValue,
      overallAttainmentPct,
      departmentPerformance,
      categoryPerformance,
    };
  }

  // ── 2. LIST & FILTER TARGETS ──────────────────────────────────────────────
  static async getTargets(query = {}, currentUser = null) {
    const {
      search,
      status,
      category,
      assignmentLevel,
      department,
      assignedTo,
      healthCondition,
      periodType,
      year,
      quickFilter,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 15,
      isArchived,
    } = query;

    const filter = {};
    const userId = currentUser ? new mongoose.Types.ObjectId(currentUser.userId || currentUser._id) : null;
    const now = new Date();

    if (isArchived === 'true' || isArchived === true) {
      filter.isArchived = true;
    } else {
      filter.isArchived = { $ne: true };
    }

    if (currentUser && !isTargetManager(currentUser) && userId) {
      filter.$or = [
        { assignedTo: userId },
        { targetOwner: userId },
        { 'memberContributions.user': userId },
        { createdBy: userId },
      ];
    }

    // Quick filters
    if (quickFilter) {
      if (quickFilter === 'myTargets' && userId) {
        filter.$or = [{ assignedTo: userId }, { targetOwner: userId }, { 'memberContributions.user': userId }];
      } else if (quickFilter === 'atRisk') {
        filter.healthCondition = 'At Risk';
      } else if (quickFilter === 'behind') {
        filter.healthCondition = 'Behind';
      } else if (quickFilter === 'pendingApproval') {
        filter.approvalDecision = 'Pending';
      } else if (quickFilter === 'salesTargets') {
        filter.category = { $in: ['Sales Revenue', 'Lead Conversion', 'Deal Closure'] };
      } else if (quickFilter === 'overdue') {
        filter.status = 'Active';
        filter.endDate = { $lt: now, $ne: null };
      } else if (quickFilter === 'achieved') {
        filter.status = 'Achieved';
      }
    }

    if (status && status !== 'All') filter.status = status;
    if (category && category !== 'All') filter.category = category;
    if (assignmentLevel && assignmentLevel !== 'All') filter.assignmentLevel = assignmentLevel;
    if (department && department !== 'All') filter.department = department;
    if (healthCondition && healthCondition !== 'All') filter.healthCondition = healthCondition;
    if (periodType && periodType !== 'All') filter.periodType = periodType;
    if (year && year !== 'All') filter.year = Number(year);

    if (assignedTo && assignedTo !== 'All' && mongoose.Types.ObjectId.isValid(assignedTo)) {
      filter.assignedTo = new mongoose.Types.ObjectId(assignedTo);
    }

    // Search filter
    if (search && search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q, 'i');
      const searchCond = [
        { targetId: regex },
        { title: regex },
        { description: regex },
        { assignedToName: regex },
        { targetOwnerName: regex },
        { department: regex },
        { teamName: regex },
      ];

      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    // Sorting
    let sortObj = { createdAt: -1 };
    if (sortBy === 'targetValue') sortObj = { targetValue: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'actualValue') sortObj = { actualValue: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'achievementRate') sortObj = { achievementRate: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'endDate') sortObj = { endDate: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'title') sortObj = { title: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'updatedAt') sortObj = { updatedAt: sortOrder === 'desc' ? -1 : 1 };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 15));
    const skip = (pageNum - 1) * limitNum;

    const [total, targets] = await Promise.all([
      Target.countDocuments(filter),
      Target.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .populate('assignedTo', 'firstName lastName email department designation')
        .populate('targetOwner', 'firstName lastName email designation')
        .populate('reviewer', 'firstName lastName email designation')
        .populate('teamLead', 'firstName lastName email designation')
        .populate('departmentCoordinator', 'firstName lastName email designation')
        .lean(),
    ]);

    const enhanced = targets.map((t) => {
      const isOverdue = t.endDate && new Date(t.endDate) < now && !['Achieved', 'Cancelled', 'Archived'].includes(t.status);
      return {
        ...t,
        targetId: t.targetId || `TGT-${String(t._id).slice(-6)}`,
        isOverdue,
      };
    });

    return {
      targets: enhanced,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  // ── 3. GET SINGLE TARGET DETAILS ──────────────────────────────────────────
  static async getTargetById(id, currentUser = null) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw createValidationError('Invalid Target ID');
    }

    const target = await Target.findById(id)
      .populate('assignedTo', 'firstName lastName email department designation phone')
      .populate('targetOwner', 'firstName lastName email department designation phone')
      .populate('reviewer', 'firstName lastName email department designation')
      .populate('teamLead', 'firstName lastName email designation')
      .populate('departmentCoordinator', 'firstName lastName email designation')
      .populate('parentTargetId', 'targetId title targetValue actualValue achievementRate status')
      .populate('childTargetIds', 'targetId title targetValue actualValue achievementRate status')
      .populate('linkedTasks.taskId', 'taskId title status progress dueDate')
      .populate('linkedProjects.projectId', 'name status progress health')
      .populate('comments.user', 'firstName lastName email avatar')
      .populate('history.performedBy', 'firstName lastName email')
      .lean();

    if (!target) {
      throw createNotFoundError('Target not found');
    }
    if (currentUser && !canAccessTarget(target, currentUser)) {
      throw createForbiddenError('Access denied: you do not have permission to view this target');
    }

    const now = new Date();
    target.targetId = target.targetId || `TGT-${String(target._id).slice(-6)}`;
    target.isOverdue = target.endDate && new Date(target.endDate) < now && !['Achieved', 'Cancelled', 'Archived'].includes(target.status);

    return target;
  }

  // ── 4. CREATE TARGET ──────────────────────────────────────────────────────
  static async createTarget(data, currentUser) {
    if (!data.title?.trim()) {
      throw createValidationError('Target title is required');
    }
    const targetVal = Number(data.targetValue);
    if (isNaN(targetVal) || targetVal < 0) {
      throw createValidationError('Target value must be a non-negative number');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    // Generate unique targetId
    const year = data.year ? Number(data.year) : new Date().getFullYear();
    const count = await Target.countDocuments();
    const targetId = `TGT-${year}-${String(count + 1).padStart(4, '0')}`;

    // Resolve assignees
    let assignedToArray = [];
    let assignedToName = '';
    if (data.assignedTo) {
      const raw = Array.isArray(data.assignedTo) ? data.assignedTo : [data.assignedTo];
      assignedToArray = raw.filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (assignedToArray.length > 0) {
        const userDocs = await User.find({ _id: { $in: assignedToArray } }).select('firstName lastName name');
        assignedToName = userDocs.map((u) => `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name).join(', ');
      }
    }

    // Target Owner
    let targetOwnerId = data.targetOwner && mongoose.Types.ObjectId.isValid(data.targetOwner) ? data.targetOwner : currentUserId;
    let targetOwnerName = currentUserName;
    if (targetOwnerId !== currentUserId) {
      const oDoc = await User.findById(targetOwnerId).select('firstName lastName name');
      if (oDoc) targetOwnerName = `${oDoc.firstName || ''} ${oDoc.lastName || ''}`.trim() || oDoc.name;
    }

    // Reviewer
    let reviewerId = data.reviewer && mongoose.Types.ObjectId.isValid(data.reviewer) ? data.reviewer : null;
    let reviewerName = '';
    if (reviewerId) {
      const rDoc = await User.findById(reviewerId).select('firstName lastName name');
      if (rDoc) reviewerName = `${rDoc.firstName || ''} ${rDoc.lastName || ''}`.trim() || rDoc.name;
    }

    // Milestones
    const milestones = Array.isArray(data.milestones)
      ? data.milestones.map((m, idx) => ({
          milestoneId: `MS-${Date.now()}-${idx}`,
          title: m.title || `Milestone ${idx + 1}`,
          targetDate: m.targetDate ? new Date(m.targetDate) : null,
          targetValue: Number(m.targetValue) || 0,
          actualValue: 0,
          status: 'Pending',
        }))
      : [];

    const target = new Target({
      targetId,
      title: data.title.trim(),
      description: data.description ? data.description.trim() : '',
      category: data.category || 'Sales Revenue',
      assignmentLevel: data.assignmentLevel || 'Individual',
      department: data.department || '',
      departmentCoordinator: data.departmentCoordinator && mongoose.Types.ObjectId.isValid(data.departmentCoordinator) ? data.departmentCoordinator : null,
      teamName: data.teamName || '',
      teamLead: data.teamLead && mongoose.Types.ObjectId.isValid(data.teamLead) ? data.teamLead : null,
      assignedTo: assignedToArray,
      assignedToName,
      targetOwner: targetOwnerId,
      targetOwnerName,
      reviewer: reviewerId,
      reviewerName,
      collaborators: Array.isArray(data.collaborators) ? data.collaborators.filter((c) => mongoose.Types.ObjectId.isValid(c)) : [],
      memberContributions: Array.isArray(data.memberContributions) ? data.memberContributions : [],
      unit: data.unit || (data.category === 'Sales Revenue' ? 'INR' : 'Count'),
      baselineValue: Number(data.baselineValue) || 0,
      targetValue: targetVal,
      minimumThreshold: Number(data.minimumThreshold) || Math.round(targetVal * 0.8),
      stretchGoal: Number(data.stretchGoal) || Math.round(targetVal * 1.2),
      direction: data.direction || 'Higher is Better',
      weightage: Number(data.weightage) || 1,
      trackingMethod: data.trackingMethod || 'Hybrid',
      sourceModule: data.sourceModule || (data.category === 'Sales Revenue' ? 'Deals' : data.category === 'Task Completion' ? 'Tasks' : 'None'),
      sourceCriteria: data.sourceCriteria || {},
      periodType: data.periodType || 'Monthly',
      startDate: data.startDate ? new Date(data.startDate) : new Date(),
      endDate: data.endDate ? new Date(data.endDate) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      periodLabel: data.periodLabel || '',
      year,
      month: data.month ? Number(data.month) : new Date().getMonth() + 1,
      quarter: data.quarter ? Number(data.quarter) : Math.floor(new Date().getMonth() / 3) + 1,
      milestones,
      status: data.status || 'Active',
      healthCondition: 'On Track',
      approvalDecision: data.approvalDecision || 'Approved',
      approvedBy: currentUserId,
      approvedByName: currentUserName,
      approvedAt: new Date(),
      history: [
        {
          action: 'Target Created',
          performedBy: currentUserId,
          performedByName: currentUserName,
          toValue: String(targetVal),
          note: `Target created with goal of ${targetVal} ${data.unit || 'units'}`,
          timestamp: new Date(),
        },
      ],
      createdBy: currentUserId,
      createdByName: currentUserName,
    });

    await target.save();

    // If automatic or hybrid, immediately run calculation against database records
    if (target.trackingMethod === 'Automatic' || target.trackingMethod === 'Hybrid') {
      try {
        await this.recalculateTarget(target._id);
      } catch (calcErr) {
        console.warn('Initial target recalculation non-blocking error:', calcErr);
      }
    }

    return target;
  }

  // ── 5. UPDATE TARGET ──────────────────────────────────────────────────────
  static async updateTarget(id, data, currentUser) {
    const target = await Target.findById(id);
    if (!target) throw createNotFoundError('Target not found');

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    const changes = [];
    const changedFields = [];

    if (data.title && data.title.trim() !== target.title) {
      changes.push(`Title changed to "${data.title.trim()}"`);
      changedFields.push('title');
      target.title = data.title.trim();
    }
    if (data.description !== undefined) target.description = data.description;
    if (data.category && data.category !== target.category) {
      target.category = data.category;
      changedFields.push('category');
    }
    if (data.assignmentLevel) target.assignmentLevel = data.assignmentLevel;
    if (data.unit) target.unit = data.unit;
    if (data.direction) target.direction = data.direction;
    if (data.weightage !== undefined) target.weightage = Number(data.weightage) || 1;
    if (data.trackingMethod) target.trackingMethod = data.trackingMethod;
    if (data.sourceModule) target.sourceModule = data.sourceModule;
    if (data.sourceCriteria) target.sourceCriteria = data.sourceCriteria;

    // Target Value Change
    if (data.targetValue !== undefined && Number(data.targetValue) !== target.targetValue) {
      const prevVal = target.targetValue;
      const newVal = Number(data.targetValue);
      changes.push(`Target value revised from ${prevVal} to ${newVal}`);
      changedFields.push('targetValue');

      target.versionHistory.push({
        versionNumber: (target.versionHistory?.length || 0) + 1,
        changedFields: ['targetValue'],
        previousTargetValue: prevVal,
        newTargetValue: newVal,
        reason: data.revisionReason || 'Target value adjusted',
        modifiedBy: currentUserId,
        modifiedByName: currentUserName,
        timestamp: new Date(),
      });

      target.targetValue = newVal;
    }

    if (data.minimumThreshold !== undefined) target.minimumThreshold = Number(data.minimumThreshold);
    if (data.stretchGoal !== undefined) target.stretchGoal = Number(data.stretchGoal);

    // Dates
    if (data.startDate !== undefined) target.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.endDate !== undefined) target.endDate = data.endDate ? new Date(data.endDate) : null;
    if (data.periodType) target.periodType = data.periodType;
    if (data.periodLabel !== undefined) target.periodLabel = data.periodLabel;

    // Assignment updates
    if (data.department !== undefined) target.department = data.department;
    if (data.teamName !== undefined) target.teamName = data.teamName;

    if (data.assignedTo !== undefined) {
      const raw = Array.isArray(data.assignedTo) ? data.assignedTo : [data.assignedTo];
      target.assignedTo = raw.filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (target.assignedTo.length > 0) {
        const uDocs = await User.find({ _id: { $in: target.assignedTo } }).select('firstName lastName name');
        target.assignedToName = uDocs.map((u) => `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name).join(', ');
      } else {
        target.assignedToName = '';
      }
      changes.push(`Assignee updated to "${target.assignedToName || 'Unassigned'}"`);
    }

    if (data.targetOwner && mongoose.Types.ObjectId.isValid(data.targetOwner)) {
      target.targetOwner = data.targetOwner;
      const oDoc = await User.findById(data.targetOwner).select('firstName lastName name');
      if (oDoc) target.targetOwnerName = `${oDoc.firstName || ''} ${oDoc.lastName || ''}`.trim() || oDoc.name;
    }

    if (data.reviewer && mongoose.Types.ObjectId.isValid(data.reviewer)) {
      target.reviewer = data.reviewer;
      const rDoc = await User.findById(data.reviewer).select('firstName lastName name');
      if (rDoc) target.reviewerName = `${rDoc.firstName || ''} ${rDoc.lastName || ''}`.trim() || rDoc.name;
    }

    if (Array.isArray(data.memberContributions)) {
      target.memberContributions = data.memberContributions;
    }
    if (Array.isArray(data.milestones)) {
      target.milestones = data.milestones;
    }

    if (changes.length > 0) {
      target.history.push({
        action: 'Target Updated',
        performedBy: currentUserId,
        performedByName: currentUserName,
        note: changes.join('; '),
        timestamp: new Date(),
      });
    }

    await target.save();

    // Trigger calculation
    if (target.trackingMethod === 'Automatic' || target.trackingMethod === 'Hybrid') {
      await this.recalculateTarget(target._id);
    }

    return target;
  }

  // ── 6. MEASUREMENT ENGINE: RECALCULATE TARGET FROM CRM SOURCES ────────────
  static async recalculateTarget(id, currentUser = null) {
    const target = await Target.findById(id);
    if (!target) throw createNotFoundError('Target not found');
    if (currentUser && !canAccessTarget(target, currentUser)) {
      throw createForbiddenError('Access denied: you do not have permission to recalculate this target');
    }

    let computedSourceValue = 0;
    const start = target.startDate ? new Date(target.startDate) : new Date(target.year, 0, 1);
    const end = target.endDate ? new Date(target.endDate) : new Date(target.year, 11, 31, 23, 59, 59);

    // Target Assignee ids
    const assigneeIds = (target.assignedTo || []).map((u) => new mongoose.Types.ObjectId(u));

    // A. DEALS INTEGRATION (Sales Revenue, Deal Closure)
    if (target.sourceModule === 'Deals' || target.category === 'Sales Revenue' || target.category === 'Deal Closure') {
      const dealQuery = {
        $or: [{ stage: 'Won' }, { status: 'Won' }],
      };

      // Attribution
      if (assigneeIds.length > 0) {
        dealQuery.owner = { $in: assigneeIds };
      }

      // Date window
      dealQuery.updatedAt = { $gte: start, $lte: end };

      const wonDeals = await Deal.find(dealQuery).select('finalValue title dealId stage status updatedAt owner');

      if (target.category === 'Deal Closure' || target.unit === 'Deals' || target.unit === 'Count') {
        computedSourceValue = wonDeals.length;
      } else {
        // Revenue summation (INR)
        computedSourceValue = wonDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
      }
    }

    // B. TASKS INTEGRATION (Task Completion)
    else if (target.sourceModule === 'Tasks' || target.category === 'Task Completion') {
      const taskQuery = {
        status: 'Completed',
        isArchived: { $ne: true },
        updatedAt: { $gte: start, $lte: end },
      };

      if (assigneeIds.length > 0) {
        taskQuery.assignedTo = { $in: assigneeIds };
      }
      if (target.department) {
        taskQuery.department = target.department;
      }

      const completedCount = await Task.countDocuments(taskQuery);
      computedSourceValue = completedCount;
    }

    // C. PROJECTS INTEGRATION (Project Delivery)
    else if (target.sourceModule === 'Projects' || target.category === 'Project Delivery') {
      const prjQuery = {
        status: 'Completed',
        isArchived: { $ne: true },
        updatedAt: { $gte: start, $lte: end },
      };

      if (assigneeIds.length > 0) {
        prjQuery.$or = [
          { owner: { $in: assigneeIds } },
          { sharedWith: { $in: assigneeIds } },
        ];
      }

      const deliveredCount = await Project.countDocuments(prjQuery);
      computedSourceValue = deliveredCount;
    }

    // D. LEADS INTEGRATION (Lead Conversion)
    else if (target.sourceModule === 'Leads' || target.category === 'Lead Conversion') {
      const leadQuery = {
        status: { $in: ['Converted', 'Qualified', 'Won'] },
        updatedAt: { $gte: start, $lte: end },
      };

      if (assigneeIds.length > 0) {
        leadQuery.$or = [
          { owner: { $in: assigneeIds } },
          { sharedWith: { $in: assigneeIds } },
        ];
      }

      const convertedCount = await Lead.countDocuments(leadQuery);
      computedSourceValue = convertedCount;
    }

    // Update target with computed values
    target.sourceActualValue = computedSourceValue;
    target.lastCalculatedAt = new Date();

    // Calculate Required Pace (daily pace needed to hit remaining gap)
    const now = new Date();
    if (target.endDate && new Date(target.endDate) > now) {
      const daysRemaining = Math.max(1, Math.ceil((new Date(target.endDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      const gap = Math.max(0, target.targetValue - (computedSourceValue + target.manualAdjustmentValue));
      target.requiredPace = Math.round((gap / daysRemaining) * 10) / 10;
    } else {
      target.requiredPace = 0;
    }

    await target.save();
    return target;
  }

  // ── 7. MANUAL ADJUSTMENTS & EVIDENCE ──────────────────────────────────────
  static async submitManualAdjustment(targetId, data, currentUser) {
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');

    const proposed = Number(data.proposedValue);
    if (isNaN(proposed)) throw createValidationError('Valid proposed adjustment value is required');
    if (!data.reason?.trim()) throw createValidationError('Reason for manual adjustment is required');

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    const isAutoApproved = isPrivilegedUser(currentUser.role, currentUser.department, currentUser);

    const adjustment = {
      adjustmentId: `ADJ-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      proposedValue: proposed,
      type: data.type || 'Additive',
      reason: data.reason.trim(),
      evidenceUrl: data.evidenceUrl || '',
      evidenceName: data.evidenceName || '',
      submittedBy: currentUserId,
      submittedByName: currentUserName,
      submittedAt: new Date(),
      status: isAutoApproved ? 'Approved' : 'Pending',
      reviewedBy: isAutoApproved ? currentUserId : null,
      reviewedByName: isAutoApproved ? currentUserName : '',
      reviewedAt: isAutoApproved ? new Date() : null,
      reviewNotes: isAutoApproved ? 'Auto-approved by authorized manager' : '',
    };

    target.manualAdjustments.push(adjustment);

    target.history.push({
      action: isAutoApproved ? 'Manual Adjustment Approved' : 'Manual Adjustment Submitted',
      performedBy: currentUserId,
      performedByName: currentUserName,
      toValue: `${proposed}`,
      note: `Adjustment of ${proposed} (${adjustment.type}): ${data.reason.trim()}`,
      timestamp: new Date(),
    });

    await target.save();
    return target;
  }

  static async reviewAdjustment(targetId, adjustmentId, decision, reviewNotes, currentUser) {
    if (!isTargetManager(currentUser)) {
      throw createForbiddenError('Only Managers or Admins can approve or reject target adjustments');
    }
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');

    const adj = (target.manualAdjustments || []).find((a) => a.adjustmentId === adjustmentId);
    if (!adj) throw createNotFoundError('Adjustment not found');

    if (!['Approved', 'Rejected'].includes(decision)) {
      throw createValidationError('Decision must be "Approved" or "Rejected"');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    adj.status = decision;
    adj.reviewedBy = currentUserId;
    adj.reviewedByName = currentUserName;
    adj.reviewedAt = new Date();
    adj.reviewNotes = reviewNotes || '';

    target.history.push({
      action: `Adjustment ${decision}`,
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Adjustment ${decision}. Notes: ${reviewNotes || 'None'}`,
      timestamp: new Date(),
    });

    await target.save();
    return target;
  }

  // ── 8. TARGET GOVERNANCE & APPROVAL WORKFLOW ──────────────────────────────
  static async reviewTarget(targetId, decision, notes, currentUser) {
    if (!isTargetManager(currentUser)) {
      throw createForbiddenError('Only Managers or Admins can review or approve targets');
    }
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');

    if (!['Approved', 'Changes Requested', 'Rejected'].includes(decision)) {
      throw createValidationError('Decision must be "Approved", "Changes Requested", or "Rejected"');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    target.approvalDecision = decision;
    target.approvedBy = currentUserId;
    target.approvedByName = currentUserName;
    target.approvedAt = new Date();
    target.approvalNotes = notes || '';

    if (decision === 'Approved') {
      target.status = 'Active';
    } else if (decision === 'Changes Requested') {
      target.status = 'Draft';
    } else {
      target.status = 'Cancelled';
    }

    target.history.push({
      action: `Target ${decision}`,
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Approval decision: ${decision}. Notes: ${notes || 'None'}`,
      timestamp: new Date(),
    });

    await target.save();
    return target;
  }

  // ── 9. RECOVERY PLANS & RISK MANAGEMENT ──────────────────────────────────
  static async addRecoveryPlan(targetId, planData, currentUser) {
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');

    if (!planData.title?.trim() || !planData.correctiveActions?.trim()) {
      throw createValidationError('Title and corrective actions are required');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    let recoveryOwnerId = planData.recoveryOwner && mongoose.Types.ObjectId.isValid(planData.recoveryOwner) ? planData.recoveryOwner : currentUserId;
    let recoveryOwnerName = currentUserName;
    if (recoveryOwnerId !== currentUserId) {
      const uDoc = await User.findById(recoveryOwnerId).select('firstName lastName name');
      if (uDoc) recoveryOwnerName = `${uDoc.firstName || ''} ${uDoc.lastName || ''}`.trim() || uDoc.name;
    }

    // Optionally create a real follow-up Task in My Tasks module
    let linkedTaskId = null;
    if (planData.createFollowUpTask === true || planData.createFollowUpTask === 'true') {
      try {
        const count = await Task.countDocuments();
        const year = new Date().getFullYear();
        const newTask = new Task({
          taskId: `TSK-${year}-${String(count + 1).padStart(4, '0')}`,
          title: `Recovery Action: ${planData.title.trim()}`,
          description: `Corrective action for Target ${target.targetId} (${target.title}). Identified Issue: ${planData.identifiedIssue || 'Behind target pace'}`,
          category: 'Operations',
          type: 'Improvement',
          assignedTo: [recoveryOwnerId],
          assignedToName: recoveryOwnerName,
          dueDate: planData.deadline ? new Date(planData.deadline) : target.endDate,
          priority: 'Critical',
          status: 'To Do',
          createdBy: currentUserId,
          createdByName: currentUserName,
        });
        await newTask.save();
        linkedTaskId = newTask._id;

        target.linkedTasks.push({
          taskId: newTask._id,
          taskCode: newTask.taskId,
          title: newTask.title,
          status: 'To Do',
          progress: 0,
        });
      } catch (tErr) {
        console.warn('Could not auto-create linked task:', tErr);
      }
    }

    const plan = {
      planId: `REC-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      title: planData.title.trim(),
      identifiedIssue: planData.identifiedIssue ? planData.identifiedIssue.trim() : 'Performance lag',
      reasonAndImpact: planData.reasonAndImpact ? planData.reasonAndImpact.trim() : '',
      correctiveActions: planData.correctiveActions.trim(),
      recoveryOwner: recoveryOwnerId,
      recoveryOwnerName,
      deadline: planData.deadline ? new Date(planData.deadline) : target.endDate,
      expectedOutcome: planData.expectedOutcome || '',
      status: 'Open',
      linkedTaskId,
      createdAt: new Date(),
    };

    target.recoveryPlans.push(plan);

    target.history.push({
      action: 'Recovery Plan Created',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Created recovery plan "${plan.title}" assigned to ${recoveryOwnerName}`,
      timestamp: new Date(),
    });

    await target.save();
    return target;
  }

  static async updateRecoveryPlan(targetId, planId, status, notes, currentUser) {
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');

    const plan = (target.recoveryPlans || []).find((p) => p.planId === planId);
    if (!plan) throw createNotFoundError('Recovery plan not found');

    plan.status = status;
    if (status === 'Resolved' || status === 'Closed') {
      plan.resolvedAt = new Date();
    }

    await target.save();
    return target;
  }

  // ── 10. MEMBER CONTRIBUTIONS & ALLOCATION ─────────────────────────────────
  static async distributeTarget(targetId, distributions, currentUser) {
    if (!isTargetManager(currentUser)) {
      throw createForbiddenError('Only Managers or Admins can distribute target allocations');
    }
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');

    if (!Array.isArray(distributions) || distributions.length === 0) {
      throw createValidationError('Member distributions array is required');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    const memberContributions = [];
    let totalAllocated = 0;

    for (const d of distributions) {
      if (d.user && mongoose.Types.ObjectId.isValid(d.user)) {
        const uDoc = await User.findById(d.user).select('firstName lastName name email');
        const alloc = Number(d.allocatedTarget) || 0;
        totalAllocated += alloc;

        memberContributions.push({
          user: d.user,
          name: uDoc ? `${uDoc.firstName || ''} ${uDoc.lastName || ''}`.trim() || uDoc.name : 'Member',
          email: uDoc?.email || '',
          role: d.role || 'Member',
          weightage: Number(d.weightage) || 0,
          allocatedTarget: alloc,
          actualAchievement: Number(d.actualAchievement) || 0,
          progressPct: alloc > 0 ? Math.round(((Number(d.actualAchievement) || 0) / alloc) * 100) : 0,
          status: 'On Track',
        });
      }
    }

    target.memberContributions = memberContributions;

    target.history.push({
      action: 'Target Distributed Across Members',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Allocated ${totalAllocated} across ${memberContributions.length} members`,
      timestamp: new Date(),
    });

    await target.save();
    return target;
  }

  // ── 11. COMMENTS & EVIDENCE ───────────────────────────────────────────────
  static async addComment(targetId, content, isInternal, currentUser) {
    if (!content?.trim()) throw createValidationError('Comment text is required');
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    target.comments.push({
      commentId: `CMT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      user: currentUserId,
      userName: currentUserName,
      content: content.trim(),
      isInternal: Boolean(isInternal),
      createdAt: new Date(),
    });

    await target.save();
    return target;
  }

  // ── 12. LIFECYCLE & STATE MANAGEMENT ──────────────────────────────────────
  static async lifecycleAction(targetId, action, notes, currentUser) {
    if (['delete', 'archive', 'close_period'].includes(action) && !isTargetManager(currentUser)) {
      throw createForbiddenError('Only Managers or Admins can delete, archive, or close targets');
    }
    const target = await Target.findById(targetId);
    if (!target) throw createNotFoundError('Target not found');
    if (!canAccessTarget(target, currentUser)) {
      throw createForbiddenError('Access denied: you do not have permission to modify this target');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    const prevStatus = target.status;

    if (action === 'activate') {
      target.status = 'Active';
    } else if (action === 'pause') {
      target.status = 'Draft';
    } else if (action === 'resume') {
      target.status = 'Active';
    } else if (action === 'mark_achieved') {
      target.status = 'Achieved';
      target.healthCondition = 'On Track';
    } else if (action === 'reopen') {
      target.status = 'Active';
    } else if (action === 'close_period') {
      target.status = target.achievementRate >= 100 ? 'Achieved' : 'Not Achieved';
    } else if (action === 'archive') {
      target.isArchived = true;
    } else if (action === 'restore') {
      target.isArchived = false;
    } else if (action === 'delete') {
      await Target.findByIdAndDelete(targetId);
      return { success: true, message: 'Target permanently deleted' };
    } else {
      throw createValidationError('Invalid lifecycle action');
    }

    target.history.push({
      action: `Status: ${action}`,
      performedBy: currentUserId,
      performedByName: currentUserName,
      fromValue: prevStatus,
      toValue: target.status,
      note: notes || `Action "${action}" performed`,
      timestamp: new Date(),
    });

    await target.save();
    return target;
  }

  // ── 13. BULK OPERATIONS ───────────────────────────────────────────────────
  static async bulkOperations(data, currentUser) {
    const { action, targetIds, status, department, assigneeId } = data;
    if (action !== 'recalculate' && !isTargetManager(currentUser)) {
      throw createForbiddenError('Only Managers or Admins can perform bulk status, archive, or reassignment actions');
    }
    if (!Array.isArray(targetIds) || targetIds.length === 0) {
      throw createValidationError('No target IDs provided');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    if (action === 'recalculate') {
      let count = 0;
      for (const tId of targetIds) {
        try {
          await this.recalculateTarget(tId);
          count++;
        } catch {
          // ignore individual calc error
        }
      }
      return { count, message: `Recalculated ${count} targets against CRM database` };
    }

    if (action === 'update_status') {
      if (!status) throw createValidationError('Status is required');
      await Target.updateMany(
        { _id: { $in: targetIds } },
        {
          $set: { status },
          $push: {
            history: {
              action: `Bulk Status Update to ${status}`,
              performedBy: currentUserId,
              performedByName: currentUserName,
              note: `Bulk updated status to ${status}`,
              timestamp: new Date(),
            },
          },
        }
      );
      return { count: targetIds.length, message: `Updated status for ${targetIds.length} targets` };
    }

    if (action === 'archive') {
      await Target.updateMany(
        { _id: { $in: targetIds } },
        {
          $set: { isArchived: true },
          $push: {
            history: {
              action: 'Bulk Archived',
              performedBy: currentUserId,
              performedByName: currentUserName,
              note: 'Archived via bulk action',
              timestamp: new Date(),
            },
          },
        }
      );
      return { count: targetIds.length, message: `Archived ${targetIds.length} targets` };
    }

    if (action === 'reassign') {
      if (!assigneeId || !mongoose.Types.ObjectId.isValid(assigneeId)) {
        throw createValidationError('Valid assignee ID required');
      }
      const uDoc = await User.findById(assigneeId).select('firstName lastName name');
      const assigneeName = uDoc ? `${uDoc.firstName || ''} ${uDoc.lastName || ''}`.trim() || uDoc.name : 'User';

      await Target.updateMany(
        { _id: { $in: targetIds } },
        {
          $set: { assignedTo: [assigneeId], assignedToName: assigneeName },
          $push: {
            history: {
              action: `Bulk Reassigned to ${assigneeName}`,
              performedBy: currentUserId,
              performedByName: currentUserName,
              note: `Bulk reassigned to ${assigneeName}`,
              timestamp: new Date(),
            },
          },
        }
      );
      return { count: targetIds.length, message: `Reassigned ${targetIds.length} targets to ${assigneeName}` };
    }

    throw createValidationError('Invalid bulk action');
  }
}

export default TargetService;
