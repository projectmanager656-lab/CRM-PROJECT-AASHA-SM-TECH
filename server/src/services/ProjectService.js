import mongoose from 'mongoose';
import Project from '../models/Project.js';
import User from '../models/User.js';
import Client from '../models/Client.js';
import Deal from '../models/Deal.js';
import Handover from '../models/Handover.js';
import Task from '../models/Task.js';
import {
  ProjectTeam,
  ProjectAllocation,
  ProjectMilestone,
  ProjectDependency,
  ProjectRisk,
  ProjectIssue,
  ProjectBudget,
  ProjectExpense,
  ProjectDocument,
  ProjectActivity,
  ProjectApproval,
} from '../models/ProjectLifecycleModels.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';
import { isHrDepartment } from '../middleware/auth.middleware.js';

const getActor = (user = {}) => ({
  userId: user.userId || user._id || null,
  userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User',
  role: String(user.role || '').trim().toLowerCase(),
  department: String(user.department || user.jobDetails?.department || '').trim().toUpperCase(),
});

const isPrivilegedProjectUser = (user = {}) => {
  if (!user) return false;
  const { role, department } = getActor(user);
  return ['admin', 'super_admin'].includes(role) || isHrDepartment(department);
};

const isManagerOrAdminForProject = (project, user = {}) => {
  const { userId, role, department } = getActor(user);
  if (['admin', 'super_admin'].includes(role) || isHrDepartment(department)) return true;
  if (!project || !userId) return false;
  const ownerId = project.owner?._id || project.owner;
  if (ownerId && String(ownerId) === String(userId)) return true;
  return (project.team || []).some(
    (m) => String(m.user?._id || m.user) === String(userId) && /lead|manager|owner/i.test(m.role || '')
  );
};

const isParticipantForProject = (project, user = {}) => {
  if (!project) return false;
  if (isManagerOrAdminForProject(project, user)) return true;
  const { userId } = getActor(user);
  if (!userId) return false;
  const uid = String(userId);
  if ((project.sharedWith || []).some((u) => String(u?._id || u) === uid)) return true;
  if ((project.team || []).some((m) => String(m.user?._id || m.user) === uid)) return true;
  if ((project.milestones || []).some((m) => String(m.owner?._id || m.owner) === uid)) return true;
  if ((project.risks || []).some((r) => String(r.owner?._id || r.owner) === uid)) return true;
  return false;
};

const buildProjectVisibilityFilter = async (user = null) => {
  if (!user || isPrivilegedProjectUser(user)) return {};
  const { userId } = getActor(user);
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return { _id: null };
  const uid = new mongoose.Types.ObjectId(userId);
  const allocs = await ProjectAllocation.find({ user: uid, status: { $ne: 'Released' } }).select('project').lean();
  const allocProjIds = allocs.map((a) => a.project).filter(Boolean);
  const orClauses = [
    { owner: uid },
    { sharedWith: uid },
    { 'team.user': uid },
    { 'milestones.owner': uid },
    { 'risks.owner': uid },
  ];
  if (allocProjIds.length > 0) {
    orClauses.push({ _id: { $in: allocProjIds } });
  }
  return { $or: orClauses };
};

const mergeProjectFilters = (...parts) => {
  const clean = parts.filter((p) => p && Object.keys(p).length > 0);
  if (clean.length === 0) return {};
  if (clean.length === 1) return clean[0];
  return { $and: clean };
};

const getAuthorizedProject = async (id, user, { requireManager = false } = {}) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Project ID');
  const project = await Project.findById(id);
  if (!project) throw createNotFoundError('Project not found');
  if (user && !isPrivilegedProjectUser(user)) {
    if (requireManager) {
      if (!isManagerOrAdminForProject(project, user)) {
        throw createForbiddenError('Only Admin, HR, or Project Manager can perform this action');
      }
    } else if (!isParticipantForProject(project, user)) {
      const { userId } = getActor(user);
      const hasAlloc = userId && mongoose.Types.ObjectId.isValid(userId)
        ? await ProjectAllocation.exists({ project: project._id, user: userId, status: { $ne: 'Released' } })
        : false;
      if (!hasAlloc) {
        throw createForbiddenError('Access denied: You are not assigned to this project');
      }
    }
  }
  return project;
};

export class ProjectService {
  static computeProjectHealth(project) {
    const now = new Date();
    // 1. If completed or cancelled or archived, health is based on actual completion vs due date
    if (project.status === 'Completed') return 'On Track';
    if (['Cancelled', 'Archived'].includes(project.status)) return 'On Track';

    // 2. Overdue detection
    if (project.dueDate && new Date(project.dueDate) < now) {
      return 'Delayed';
    }

    // 3. Open Critical or High Risks
    const hasCriticalRisk = (project.risks || []).some(
      (r) => ['Open', 'Mitigated'].includes(r.status) && (r.severity === 'Critical' || r.severity === 'High')
    );
    if (hasCriticalRisk) {
      return 'At Risk';
    }

    // 4. Overdue or Blocked Milestones
    const hasBlockedMilestones = (project.milestones || []).some(
      (m) => m.status === 'Blocked' || (m.dueDate && new Date(m.dueDate) < now && m.status !== 'Completed')
    );
    if (hasBlockedMilestones) {
      return 'At Risk';
    }

    // 5. Upcoming deadline with low progress
    if (project.dueDate) {
      const daysLeft = Math.ceil((new Date(project.dueDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 5 && (project.progress || 0) < 70) {
        return 'At Risk';
      }
    }

    return 'On Track';
  }

  static calculateProjectProgress(milestones, currentProgress = 0) {
    if (!milestones || milestones.length === 0) {
      return currentProgress || 0;
    }

    let totalWeight = 0;
    let earnedWeight = 0;

    milestones.forEach((m) => {
      const weight = Number(m.weight) || 1;
      totalWeight += weight;

      if (m.status === 'Completed') {
        earnedWeight += weight;
      } else if (m.status === 'In Progress' || m.status === 'Blocked') {
        // If deliverables exist, use deliverables progress
        if (m.deliverables && m.deliverables.length > 0) {
          const approvedCount = m.deliverables.filter((d) => d.status === 'Approved').length;
          const deliverableRatio = approvedCount / m.deliverables.length;
          earnedWeight += weight * deliverableRatio;
        } else {
          const milestoneProgress = (Number(m.progress) || 0) / 100;
          earnedWeight += weight * milestoneProgress;
        }
      }
    });

    if (totalWeight === 0) return currentProgress || 0;
    return Math.min(100, Math.round((earnedWeight / totalWeight) * 100));
  }

  static async getDashboardMetrics(query, user) {
    const visibilityFilter = await buildProjectVisibilityFilter(user);
    const filter = mergeProjectFilters({ isArchived: { $ne: true } }, visibilityFilter);
    const scoped = (extra = {}) => mergeProjectFilters(filter, extra);
    const now = new Date();
    const in14Days = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const [
      totalProjects,
      planningProjects,
      activeProjects,
      onHoldProjects,
      completedProjects,
      cancelledProjects,
      overdueProjects,
      upcomingDeadlines,
      projectsList,
    ] = await Promise.all([
      Project.countDocuments(scoped()),
      Project.countDocuments(scoped({ status: 'Planning' })),
      Project.countDocuments(scoped({ status: 'Active' })),
      Project.countDocuments(scoped({ status: 'On Hold' })),
      Project.countDocuments(scoped({ status: 'Completed' })),
      Project.countDocuments(scoped({ status: 'Cancelled' })),
      Project.countDocuments(scoped({
        status: { $in: ['Planning', 'Active', 'On Hold'] },
        dueDate: { $lt: now },
      })),
      Project.countDocuments(scoped({
        status: { $in: ['Planning', 'Active'] },
        dueDate: { $gte: now, $lte: in14Days },
      })),
      Project.find(scoped())
        .populate('clientId', 'name company')
        .populate('owner', 'firstName lastName email')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
    ]);

    // Calculate projects requiring attention and at risk
    let atRiskCount = 0;
    let openRisksCount = 0;
    let totalMilestones = 0;
    let completedMilestones = 0;
    let blockedMilestones = 0;

    const requiringAttention = [];

    projectsList.forEach((p) => {
      const health = this.computeProjectHealth(p);
      if (health === 'At Risk' || health === 'Delayed') {
        atRiskCount++;
        requiringAttention.push({
          _id: p._id,
          projectId: p.projectId || `PRJ-${String(p._id).slice(-4)}`,
          name: p.name,
          client: p.clientId?.company || p.clientId?.name || 'Internal',
          status: p.status,
          health,
          dueDate: p.dueDate,
          progress: p.progress,
        });
      }

      (p.risks || []).forEach((r) => {
        if (['Open', 'Mitigated'].includes(r.status)) openRisksCount++;
      });

      (p.milestones || []).forEach((m) => {
        totalMilestones++;
        if (m.status === 'Completed') completedMilestones++;
        if (m.status === 'Blocked') blockedMilestones++;
      });
    });

    return {
      summary: {
        totalProjects,
        planningProjects,
        activeProjects,
        onHoldProjects,
        completedProjects,
        cancelledProjects,
        overdueProjects,
        projectsAtRisk: atRiskCount,
        upcomingDeadlines,
        openRisksCount,
      },
      statusDistribution: {
        Planning: planningProjects,
        Active: activeProjects,
        'On Hold': onHoldProjects,
        Completed: completedProjects,
        Cancelled: cancelledProjects,
      },
      requiringAttention: requiringAttention.slice(0, 6),
      recentlyUpdated: projectsList.slice(0, 5).map((p) => ({
        _id: p._id,
        projectId: p.projectId,
        name: p.name,
        status: p.status,
        health: this.computeProjectHealth(p),
        progress: p.progress,
        updatedAt: p.updatedAt,
        owner: p.ownerName || `${p.owner?.firstName || ''} ${p.owner?.lastName || ''}`.trim() || 'Unassigned',
      })),
      milestoneSummary: {
        total: totalMilestones,
        completed: completedMilestones,
        blocked: blockedMilestones,
      },
    };
  }

  static async listProjects(query, user) {
    const {
      search,
      status,
      priority,
      health,
      clientId,
      owner,
      category,
      startDate,
      endDate,
      isArchived,
      sort = '-updatedAt',
      page = 1,
      limit = 15,
    } = query;

    const filter = {};

    if (isArchived === 'true' || isArchived === true) {
      filter.isArchived = true;
    } else {
      filter.isArchived = { $ne: true };
    }

    if (status && status !== 'all' && status !== 'All') {
      filter.status = status;
    }

    if (priority && priority !== 'all') {
      filter.priority = priority;
    }

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (clientId && mongoose.Types.ObjectId.isValid(clientId)) {
      filter.clientId = clientId;
    }

    if (owner && mongoose.Types.ObjectId.isValid(owner)) {
      filter.owner = owner;
    }

    if (startDate || endDate) {
      filter.dueDate = {};
      if (startDate) filter.dueDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.dueDate.$lte = end;
      }
    }

    if (search && search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q, 'i');

      const [matchingClients, matchingUsers] = await Promise.all([
        Client.find({ $or: [{ name: regex }, { company: regex }] }).select('_id'),
        User.find({ $or: [{ firstName: regex }, { lastName: regex }, { email: regex }] }).select('_id'),
      ]);

      filter.$or = [
        { projectId: regex },
        { name: regex },
        { ownerName: regex },
        { clientId: { $in: matchingClients.map((c) => c._id) } },
        { owner: { $in: matchingUsers.map((u) => u._id) } },
      ];
    }

    const visibilityFilter = await buildProjectVisibilityFilter(user);
    const queryFilter = mergeProjectFilters(filter, visibilityFilter);

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 15));
    const skip = (pageNum - 1) * limitNum;

    const [total, projects] = await Promise.all([
      Project.countDocuments(queryFilter),
      Project.find(queryFilter)
        .populate('clientId', 'name company email phone')
        .populate('owner', 'firstName lastName email designation')
        .populate('sharedWith', 'firstName lastName email')
        .populate('team.user', 'firstName lastName email designation')
        .populate('deal', 'dealId title finalValue')
        .populate('handover', 'handoverId projectName status')
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    // Enhance each project with computed health and team count
    const enhanced = projects.map((p) => {
      const calculatedHealth = this.computeProjectHealth(p);
      const teamCount = (p.team?.length || 0) + (p.sharedWith?.length || 0) + (p.owner ? 1 : 0);
      return {
        ...p,
        projectId: p.projectId || `PRJ-${String(p._id).slice(-6)}`,
        health: calculatedHealth,
        teamCount,
      };
    });

    // Post-filter by health if specifically requested
    let finalProjects = enhanced;
    if (health && health !== 'all') {
      finalProjects = enhanced.filter((p) => p.health === health);
    }

    return {
      projects: finalProjects,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  static async getProject(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Project ID');

    const project = await Project.findById(id)
      .populate('clientId')
      .populate('owner', 'firstName lastName email phone designation department')
      .populate('sharedWith', 'firstName lastName email designation department')
      .populate('team.user', 'firstName lastName email phone designation department')
      .populate('deal')
      .populate('handover')
      .populate('history.performedBy', 'firstName lastName email')
      .populate('comments.user', 'firstName lastName email avatar')
      .lean();

    if (!project) throw createNotFoundError('Project not found');
    if (user && !isPrivilegedProjectUser(user) && !isParticipantForProject(project, user)) {
      const { userId } = getActor(user);
      const hasAlloc = userId && mongoose.Types.ObjectId.isValid(userId)
        ? await ProjectAllocation.exists({ project: project._id, user: userId, status: { $ne: 'Released' } })
        : false;
      if (!hasAlloc) {
        throw createForbiddenError('Access denied: You are not assigned to this project');
      }
    }

    // Load linked tasks & dedicated lifecycle records from Atlas collections
    const [tasks, allocations, expenses, issues, approvals, budgetRecord, activities] = await Promise.all([
      Task.find({ projectId: project._id })
        .populate('assignedTo', 'firstName lastName email')
        .populate('createdBy', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .lean(),
      ProjectAllocation.find({ project: project._id, status: { $ne: 'Released' } })
        .populate('user', 'firstName lastName email department designation')
        .sort({ createdAt: -1 })
        .lean(),
      ProjectExpense.find({ project: project._id }).sort({ expenseDate: -1 }).lean(),
      ProjectIssue.find({ project: project._id }).sort({ createdAt: -1 }).lean(),
      ProjectApproval.find({ project: project._id }).sort({ createdAt: -1 }).lean(),
      ProjectBudget.findOne({ project: project._id }).lean(),
      ProjectActivity.find({ project: project._id }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    project.tasks = tasks;
    project.allocations = allocations;
    project.expenses = expenses;
    project.issues = issues;
    project.approvals = approvals;
    project.budgetRecord = budgetRecord;
    project.activities = activities;
    project.projectId = project.projectId || `PRJ-${String(project._id).slice(-6)}`;
    project.health = this.computeProjectHealth(project);
    project.calculatedProgress = this.calculateProjectProgress(project.milestones, project.progress);

    return project;
  }

  static async createProject(data, user) {
    if (!data.name?.trim()) throw createValidationError('Project name is required');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'Project Manager';

    // Dates validation
    if (data.startDate && data.dueDate) {
      if (new Date(data.dueDate) < new Date(data.startDate)) {
        throw createValidationError('Due date must be on or after start date');
      }
    }

    // Owner assignment
    let ownerId = userId;
    let ownerName = userName;
    if (data.owner && mongoose.Types.ObjectId.isValid(data.owner)) {
      ownerId = data.owner;
      const ownerUser = await User.findById(data.owner).select('firstName lastName name email');
      if (ownerUser) {
        ownerName = `${ownerUser.firstName || ''} ${ownerUser.lastName || ''}`.trim() || ownerUser.name;
      }
    }

    // Auto-generate unique projectId if not provided
    let projectId = data.projectId?.trim();
    if (!projectId) {
      const year = new Date().getFullYear();
      const count = await Project.countDocuments();
      projectId = `PRJ-${year}-${String(count + 1).padStart(4, '0')}`;
    }

    // Check duplicate projectId
    const existing = await Project.findOne({ projectId });
    if (existing) {
      projectId = `PRJ-${Date.now().toString().slice(-6)}`;
    }

    // Build initial team
    const teamMembers = [];
    if (Array.isArray(data.team)) {
      for (const m of data.team) {
        if (m.user && mongoose.Types.ObjectId.isValid(m.user)) {
          const uDoc = await User.findById(m.user).select('firstName lastName email name');
          teamMembers.push({
            user: m.user,
            name: uDoc ? `${uDoc.firstName || ''} ${uDoc.lastName || ''}`.trim() || uDoc.name : '',
            email: uDoc?.email || '',
            role: m.role || 'Member',
            responsibilities: m.responsibilities || '',
            assignedAt: new Date(),
          });
        }
      }
    }

    const initialStatus = data.status || 'Planning';

    const project = new Project({
      projectId,
      name: data.name.trim(),
      description: data.description || '',
      scope: data.scope || '',
      category: data.category || 'Tech',
      status: initialStatus,
      priority: data.priority || 'Medium',
      health: 'On Track',
      progress: Number(data.progress) || 0,
      startDate: data.startDate ? new Date(data.startDate) : null,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      actualStartDate: initialStatus === 'Active' ? new Date() : null,
      owner: ownerId,
      ownerName,
      sharedWith: Array.isArray(data.sharedWith) ? data.sharedWith : [],
      team: teamMembers,
      clientId: data.clientId || data.client || null,
      deal: data.deal || data.dealId || null,
      handover: data.handover || data.handoverId || null,
      department: data.department || 'PROJECT MANAGEMENT',
      budget: Number(data.budget) || 0,
      approvedBudget: Number(data.approvedBudget || data.budget) || 0,
      actualCost: Number(data.actualCost) || 0,
      currency: data.currency || 'INR',
      budgetNotes: data.budgetNotes || '',
      milestones: Array.isArray(data.milestones) ? data.milestones : [],
      dependencies: Array.isArray(data.dependencies) ? data.dependencies : [],
      risks: Array.isArray(data.risks) ? data.risks : [],
      documents: Array.isArray(data.documents) ? data.documents : [],
      comments: [],
      history: [
        {
          action: 'Project Created',
          performedBy: userId,
          performedByName: userName,
          fromValue: '',
          toValue: initialStatus,
          note: `Project initialized in ${initialStatus} status`,
          timestamp: new Date(),
        },
      ],
      isArchived: false,
    });

    // Recompute progress from initial milestones if any
    if (project.milestones.length > 0) {
      project.progress = this.calculateProjectProgress(project.milestones, project.progress);
    }
    project.health = this.computeProjectHealth(project);

    await project.save();

    await Promise.all([
      ProjectBudget.create({
        project: project._id,
        estimatedBudget: project.budget || 0,
        approvedBudget: project.approvedBudget || 0,
        actualSpent: project.actualCost || 0,
        currency: project.currency || 'INR',
        notes: project.budgetNotes || '',
        updatedBy: userId,
      }).catch(() => null),
      ProjectTeam.create({
        project: project._id,
        name: `${project.name} Delivery Team`,
        department: project.department || 'General',
        lead: project.owner,
        leadName: project.ownerName || '',
        members: [project.owner, ...(project.sharedWith || [])].filter(Boolean),
      }).catch(() => null),
      this.logProjectActivity(project._id, {
        action: 'Project Created',
        category: 'Lifecycle',
        toValue: project.status,
        note: `Project ${project.projectId} created`,
      }, user),
    ]);

    return project;
  }

  static async updateProject(id, data, user) {
    const project = await getAuthorizedProject(id, user, { requireManager: true });

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    // Dates validation
    const nextStart = data.startDate !== undefined ? (data.startDate ? new Date(data.startDate) : null) : project.startDate;
    const nextDue = data.dueDate !== undefined ? (data.dueDate ? new Date(data.dueDate) : null) : project.dueDate;
    if (nextStart && nextDue && nextDue < nextStart) {
      throw createValidationError('Due date must be on or after start date');
    }

    // Check fields to record in history
    const changes = [];
    if (data.name && data.name !== project.name) {
      changes.push(`Name changed from "${project.name}" to "${data.name}"`);
      project.name = data.name.trim();
    }
    if (data.description !== undefined) project.description = data.description;
    if (data.scope !== undefined) project.scope = data.scope;
    if (data.category && data.category !== project.category) {
      changes.push(`Category changed to ${data.category}`);
      project.category = data.category;
    }
    if (data.priority && data.priority !== project.priority) {
      changes.push(`Priority changed to ${data.priority}`);
      project.priority = data.priority;
    }
    if (data.budget !== undefined) project.budget = Number(data.budget);
    if (data.approvedBudget !== undefined) project.approvedBudget = Number(data.approvedBudget);
    if (data.actualCost !== undefined) project.actualCost = Number(data.actualCost);
    if (data.currency) project.currency = data.currency;
    if (data.budgetNotes !== undefined) project.budgetNotes = data.budgetNotes;
    if (data.clientId !== undefined) project.clientId = data.clientId || null;
    if (data.deal !== undefined) project.deal = data.deal || null;
    if (data.handover !== undefined) project.handover = data.handover || null;

    if (data.startDate !== undefined) project.startDate = nextStart;
    if (data.dueDate !== undefined) project.dueDate = nextDue;

    if (data.owner && mongoose.Types.ObjectId.isValid(data.owner) && String(data.owner) !== String(project.owner)) {
      const newOwner = await User.findById(data.owner).select('firstName lastName name');
      const newOwnerName = newOwner ? `${newOwner.firstName || ''} ${newOwner.lastName || ''}`.trim() || newOwner.name : 'User';
      changes.push(`Owner reassigned from "${project.ownerName}" to "${newOwnerName}"`);
      project.owner = data.owner;
      project.ownerName = newOwnerName;
    }

    if (data.progress !== undefined && project.milestones.length === 0) {
      project.progress = Math.min(100, Math.max(0, Number(data.progress)));
    }

    // Recalculate health and progress
    project.progress = this.calculateProjectProgress(project.milestones, project.progress);
    project.health = this.computeProjectHealth(project);

    if (changes.length > 0) {
      project.history.push({
        action: 'Project Updated',
        performedBy: userId,
        performedByName: userName,
        note: changes.join('; '),
        timestamp: new Date(),
      });
    }

    await project.save();
    return project;
  }

  static async updateStatus(id, data, user) {
    const project = await getAuthorizedProject(id, user, { requireManager: true });

    const { status: targetStatus, note, closureNotes } = data;
    if (!targetStatus) throw createValidationError('Target status is required');

    const validTransitions = {
      Planning: ['Active', 'On Hold', 'Cancelled', 'Archived'],
      Active: ['On Hold', 'Completed', 'Cancelled', 'Archived'],
      'On Hold': ['Active', 'Cancelled', 'Completed', 'Archived'],
      Completed: ['Active', 'Archived'],
      Cancelled: ['Planning', 'Active', 'Archived'],
      Archived: ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'],
    };

    const allowed = validTransitions[project.status] || [];
    if (!allowed.includes(targetStatus)) {
      throw createValidationError(
        `Invalid status transition from "${project.status}" to "${targetStatus}". Allowed: ${allowed.join(', ')}`
      );
    }

    // Validate closure conditions if transitioning to Completed
    if (targetStatus === 'Completed') {
      const uncompletedMilestones = (project.milestones || []).filter(
        (m) => m.status !== 'Completed' && m.status !== 'Cancelled'
      );
      if (uncompletedMilestones.length > 0) {
        throw createValidationError(
          `Cannot complete project: ${uncompletedMilestones.length} milestone(s) are still incomplete or blocked.`
        );
      }

      const openCriticalRisks = (project.risks || []).filter(
        (r) => ['Open', 'Mitigated'].includes(r.status) && r.severity === 'Critical'
      );
      if (openCriticalRisks.length > 0) {
        throw createValidationError(
          `Cannot complete project: There are unresolved Critical risks requiring mitigation.`
        );
      }

      project.actualCompletionDate = new Date();
      project.progress = 100;
      if (closureNotes) project.closureNotes = closureNotes;
    }

    if (targetStatus === 'Active' && !project.actualStartDate) {
      project.actualStartDate = new Date();
    }

    const prevStatus = project.status;
    project.status = targetStatus;
    project.health = this.computeProjectHealth(project);

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: `Status Changed to ${targetStatus}`,
      performedBy: userId,
      performedByName: userName,
      fromValue: prevStatus,
      toValue: targetStatus,
      note: note || closureNotes || `Project status changed from ${prevStatus} to ${targetStatus}`,
      timestamp: new Date(),
    });

    await project.save();
    return project;
  }

  // ── MILESTONES & DELIVERABLES ──
  static async addMilestone(projectId, data, user) {
    if (!data.title?.trim()) throw createValidationError('Milestone title is required');
    const project = await getAuthorizedProject(projectId, user);

    const milestoneId = `MS-${Date.now()}-${Math.random().toString(36).slice(-4)}`;
    let ownerName = '';
    if (data.owner && mongoose.Types.ObjectId.isValid(data.owner)) {
      const u = await User.findById(data.owner).select('firstName lastName name');
      ownerName = u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name : '';
    }

    const newMilestone = {
      milestoneId,
      title: data.title.trim(),
      description: data.description || '',
      owner: data.owner || null,
      ownerName,
      startDate: data.startDate ? new Date(data.startDate) : null,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      status: data.status || 'Not Started',
      blockedReason: data.blockedReason || '',
      weight: Number(data.weight) || 1,
      progress: data.status === 'Completed' ? 100 : Number(data.progress) || 0,
      deliverables: Array.isArray(data.deliverables) ? data.deliverables : [],
      order: project.milestones.length,
      completedAt: data.status === 'Completed' ? new Date() : null,
    };

    project.milestones.push(newMilestone);
    project.progress = this.calculateProjectProgress(project.milestones, project.progress);
    project.health = this.computeProjectHealth(project);

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Milestone Created',
      performedBy: userId,
      performedByName: userName,
      note: `Milestone "${newMilestone.title}" added`,
      timestamp: new Date(),
    });

    await project.save();

    await Promise.all([
      ProjectMilestone.create({
        project: project._id,
        milestoneId: newMilestone.milestoneId,
        title: newMilestone.title,
        description: newMilestone.description,
        owner: newMilestone.owner,
        ownerName: newMilestone.ownerName,
        dueDate: newMilestone.dueDate,
        status: newMilestone.status,
        weight: newMilestone.weight,
        progress: newMilestone.progress,
        completedAt: newMilestone.completedAt,
      }).catch(() => null),
      this.logProjectActivity(project._id, {
        action: 'Milestone Created',
        category: 'Milestone',
        toValue: newMilestone.title,
      }, user),
    ]);

    return project;
  }

  static async updateMilestone(projectId, milestoneId, data, user) {
    const project = await getAuthorizedProject(projectId, user);

    const milestone = project.milestones.find((m) => m.milestoneId === milestoneId);
    if (!milestone) throw createNotFoundError('Milestone not found');

    if (data.title) milestone.title = data.title.trim();
    if (data.description !== undefined) milestone.description = data.description;
    if (data.startDate !== undefined) milestone.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.dueDate !== undefined) milestone.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    if (data.weight !== undefined) milestone.weight = Number(data.weight) || 1;
    if (data.blockedReason !== undefined) milestone.blockedReason = data.blockedReason;

    if (data.owner !== undefined) {
      milestone.owner = data.owner || null;
      if (data.owner && mongoose.Types.ObjectId.isValid(data.owner)) {
        const u = await User.findById(data.owner).select('firstName lastName name');
        milestone.ownerName = u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name : '';
      } else {
        milestone.ownerName = '';
      }
    }

    if (data.status && data.status !== milestone.status) {
      milestone.status = data.status;
      if (data.status === 'Completed') {
        milestone.progress = 100;
        milestone.completedAt = new Date();
      } else if (data.status === 'Not Started') {
        milestone.progress = 0;
        milestone.completedAt = null;
      }
    }

    if (data.progress !== undefined && milestone.status !== 'Completed') {
      milestone.progress = Math.min(100, Math.max(0, Number(data.progress)));
    }

    project.progress = this.calculateProjectProgress(project.milestones, project.progress);
    project.health = this.computeProjectHealth(project);

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Milestone Updated',
      performedBy: userId,
      performedByName: userName,
      note: `Milestone "${milestone.title}" updated (${milestone.status})`,
      timestamp: new Date(),
    });

    await project.save();
    return project;
  }

  static async deleteMilestone(projectId, milestoneId, user) {
    const project = await getAuthorizedProject(projectId, user, { requireManager: true });

    const idx = project.milestones.findIndex((m) => m.milestoneId === milestoneId);
    if (idx === -1) throw createNotFoundError('Milestone not found');

    const removed = project.milestones.splice(idx, 1)[0];
    project.progress = this.calculateProjectProgress(project.milestones, project.progress);
    project.health = this.computeProjectHealth(project);

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Milestone Removed',
      performedBy: userId,
      performedByName: userName,
      note: `Milestone "${removed.title}" removed`,
      timestamp: new Date(),
    });

    await project.save();
    return project;
  }

  // ── DELIVERABLES ──
  static async addDeliverable(projectId, milestoneId, data, user) {
    if (!data.title?.trim()) throw createValidationError('Deliverable title is required');
    const project = await getAuthorizedProject(projectId, user);

    const milestone = project.milestones.find((m) => m.milestoneId === milestoneId);
    if (!milestone) throw createNotFoundError('Milestone not found');

    const deliverable = {
      deliverableId: `DEL-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      title: data.title.trim(),
      description: data.description || '',
      status: data.status || 'Pending',
      reviewNotes: data.reviewNotes || '',
      completedAt: data.status === 'Approved' ? new Date() : null,
    };

    milestone.deliverables.push(deliverable);
    project.progress = this.calculateProjectProgress(project.milestones, project.progress);

    await project.save();
    return project;
  }

  static async updateDeliverable(projectId, milestoneId, deliverableId, data, user) {
    const project = await getAuthorizedProject(projectId, user);

    const milestone = project.milestones.find((m) => m.milestoneId === milestoneId);
    if (!milestone) throw createNotFoundError('Milestone not found');

    const del = milestone.deliverables.find((d) => d.deliverableId === deliverableId);
    if (!del) throw createNotFoundError('Deliverable not found');

    if (data.title) del.title = data.title.trim();
    if (data.description !== undefined) del.description = data.description;
    if (data.reviewNotes !== undefined) del.reviewNotes = data.reviewNotes;

    if (data.status && data.status !== del.status) {
      del.status = data.status;
      if (data.status === 'Approved') {
        del.completedAt = new Date();
      }
    }

    project.progress = this.calculateProjectProgress(project.milestones, project.progress);
    await project.save();
    return project;
  }

  // ── TEAM & OWNERSHIP ──
  static async addTeamMember(projectId, data, user) {
    if (!data.user || !mongoose.Types.ObjectId.isValid(data.user)) {
      throw createValidationError('Valid user ID is required');
    }

    const project = await getAuthorizedProject(projectId, user, { requireManager: true });

    // Prevent duplicate team assignment
    const alreadyExists = project.team.some((t) => String(t.user) === String(data.user));
    if (alreadyExists) throw createValidationError('User is already assigned to this project team');

    const memberUser = await User.findById(data.user).select('firstName lastName name email');
    if (!memberUser) throw createNotFoundError('User not found');

    const memberName = `${memberUser.firstName || ''} ${memberUser.lastName || ''}`.trim() || memberUser.name;

    project.team.push({
      user: data.user,
      name: memberName,
      email: memberUser.email || '',
      role: data.role || 'Member',
      responsibilities: data.responsibilities || '',
      assignedAt: new Date(),
    });

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Team Member Added',
      performedBy: userId,
      performedByName: userName,
      note: `Added ${memberName} (${data.role || 'Member'}) to project team`,
      timestamp: new Date(),
    });

    await project.save();
    return project;
  }

  static async removeTeamMember(projectId, memberUserId, user) {
    const project = await getAuthorizedProject(projectId, user, { requireManager: true });

    const idx = project.team.findIndex((t) => String(t.user) === String(memberUserId));
    if (idx === -1) throw createNotFoundError('Team member not found');

    const removed = project.team.splice(idx, 1)[0];

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Team Member Removed',
      performedBy: userId,
      performedByName: userName,
      note: `Removed ${removed.name || 'member'} from project team`,
      timestamp: new Date(),
    });

    await project.save();
    return project;
  }

  // ── RISKS & ISSUES ──
  static async addRisk(projectId, data, user) {
    if (!data.title?.trim()) throw createValidationError('Risk title is required');
    const project = await getAuthorizedProject(projectId, user);

    let ownerName = '';
    if (data.owner && mongoose.Types.ObjectId.isValid(data.owner)) {
      const u = await User.findById(data.owner).select('firstName lastName name');
      ownerName = u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name : '';
    }

    const newRisk = {
      riskId: `RSK-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      title: data.title.trim(),
      description: data.description || '',
      severity: data.severity || 'Medium',
      probability: data.probability || 'Medium',
      impact: data.impact || '',
      owner: data.owner || null,
      ownerName,
      mitigationPlan: data.mitigationPlan || '',
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      status: data.status || 'Open',
      resolutionNotes: data.resolutionNotes || '',
      resolvedAt: data.status === 'Resolved' ? new Date() : null,
      createdAt: new Date(),
    };

    project.risks.push(newRisk);
    project.health = this.computeProjectHealth(project);

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Risk Logged',
      performedBy: userId,
      performedByName: userName,
      note: `Logged risk "${newRisk.title}" (${newRisk.severity})`,
      timestamp: new Date(),
    });

    await project.save();

    await Promise.all([
      ProjectRisk.create({
        project: project._id,
        riskId: newRisk.riskId,
        title: newRisk.title,
        description: newRisk.description,
        severity: newRisk.severity,
        probability: newRisk.probability,
        impact: newRisk.impact,
        owner: newRisk.owner,
        ownerName: newRisk.ownerName,
        mitigationPlan: newRisk.mitigationPlan,
        dueDate: newRisk.dueDate,
        status: newRisk.status,
      }).catch(() => null),
      this.logProjectActivity(project._id, {
        action: 'Risk Logged',
        category: 'Risk & Escalation',
        toValue: newRisk.title,
        note: newRisk.severity,
      }, user),
    ]);

    return project;
  }

  static async updateRisk(projectId, riskId, data, user) {
    const project = await getAuthorizedProject(projectId, user);

    const risk = project.risks.find((r) => r.riskId === riskId);
    if (!risk) throw createNotFoundError('Risk not found');

    if (data.title) risk.title = data.title.trim();
    if (data.description !== undefined) risk.description = data.description;
    if (data.severity) risk.severity = data.severity;
    if (data.probability) risk.probability = data.probability;
    if (data.impact !== undefined) risk.impact = data.impact;
    if (data.mitigationPlan !== undefined) risk.mitigationPlan = data.mitigationPlan;
    if (data.dueDate !== undefined) risk.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    if (data.resolutionNotes !== undefined) risk.resolutionNotes = data.resolutionNotes;

    if (data.owner !== undefined) {
      risk.owner = data.owner || null;
      if (data.owner && mongoose.Types.ObjectId.isValid(data.owner)) {
        const u = await User.findById(data.owner).select('firstName lastName name');
        risk.ownerName = u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name : '';
      }
    }

    if (data.status && data.status !== risk.status) {
      risk.status = data.status;
      if (data.status === 'Resolved' || data.status === 'Closed') {
        risk.resolvedAt = new Date();
      }
    }

    project.health = this.computeProjectHealth(project);
    await project.save();
    return project;
  }

  static async resolveRisk(projectId, riskId, data, user) {
    return this.updateRisk(projectId, riskId, { status: 'Resolved', resolutionNotes: data.resolutionNotes || 'Resolved' }, user);
  }

  static async deleteRisk(projectId, riskId, user) {
    const project = await getAuthorizedProject(projectId, user, { requireManager: true });

    const idx = project.risks.findIndex((r) => r.riskId === riskId);
    if (idx === -1) throw createNotFoundError('Risk not found');

    project.risks.splice(idx, 1);
    project.health = this.computeProjectHealth(project);
    await project.save();
    return project;
  }

  // ── DOCUMENTS ──
  static async addDocument(projectId, data, user) {
    if (!data.name?.trim()) throw createValidationError('Document name is required');
    const project = await getAuthorizedProject(projectId, user);

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    const newDoc = {
      docId: `DOC-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      name: data.name.trim(),
      type: data.type || 'File',
      url: data.url || '',
      size: Number(data.size) || 0,
      uploadedBy: userId,
      uploadedByName: userName,
      uploadedAt: new Date(),
    };

    project.documents.push(newDoc);
    project.history.push({
      action: 'Document Uploaded',
      performedBy: userId,
      performedByName: userName,
      note: `Attached document "${newDoc.name}"`,
      timestamp: new Date(),
    });

    await project.save();

    await Promise.all([
      ProjectDocument.create({
        project: project._id,
        docId: newDoc.docId,
        name: newDoc.name,
        type: newDoc.type,
        url: newDoc.url,
        size: newDoc.size,
        uploadedBy: newDoc.uploadedBy,
        uploadedByName: newDoc.uploadedByName,
      }).catch(() => null),
      this.logProjectActivity(project._id, {
        action: 'Document Uploaded',
        category: 'Document',
        toValue: newDoc.name,
      }, user),
    ]);

    return project;
  }

  static async deleteDocument(projectId, docId, user) {
    const project = await getAuthorizedProject(projectId, user, { requireManager: true });

    const idx = project.documents.findIndex((d) => d.docId === docId);
    if (idx === -1) throw createNotFoundError('Document not found');

    const removed = project.documents.splice(idx, 1)[0];

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Document Removed',
      performedBy: userId,
      performedByName: userName,
      note: `Removed document "${removed.name}"`,
      timestamp: new Date(),
    });

    await project.save();
    return project;
  }

  // ── COMMENTS ──
  static async addComment(projectId, data, user) {
    if (!data.content?.trim()) throw createValidationError('Comment text is required');
    const project = await getAuthorizedProject(projectId, user);

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    const comment = {
      commentId: `CMT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      user: userId,
      userName,
      userAvatar: user.avatar || '',
      content: data.content.trim(),
      createdAt: new Date(),
    };

    project.comments.push(comment);
    await project.save();
    return project;
  }

  // ── DUPLICATE PROJECT ──
  static async duplicateProject(id, user) {
    const authProject = await getAuthorizedProject(id, user, { requireManager: true });
    const source = authProject.toObject();

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    const count = await Project.countDocuments();
    const year = new Date().getFullYear();
    const newProjectId = `PRJ-${year}-${String(count + 1).padStart(4, '0')}`;

    const cloned = new Project({
      projectId: newProjectId,
      name: `${source.name} (Copy)`,
      description: source.description || '',
      scope: source.scope || '',
      category: source.category || 'Tech',
      status: 'Planning',
      priority: source.priority || 'Medium',
      health: 'On Track',
      progress: 0,
      startDate: new Date(),
      dueDate: source.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      owner: userId,
      ownerName: userName,
      sharedWith: [],
      team: source.team || [],
      clientId: source.clientId || null,
      department: source.department || 'PROJECT MANAGEMENT',
      budget: source.budget || 0,
      approvedBudget: source.approvedBudget || 0,
      actualCost: 0,
      currency: source.currency || 'INR',
      milestones: (source.milestones || []).map((m, idx) => ({
        milestoneId: `MS-${Date.now()}-${idx}`,
        title: m.title,
        description: m.description || '',
        status: 'Not Started',
        weight: m.weight || 1,
        progress: 0,
        deliverables: (m.deliverables || []).map((d) => ({
          deliverableId: `DEL-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
          title: d.title,
          status: 'Pending',
        })),
        order: idx,
      })),
      dependencies: [],
      risks: [],
      documents: [],
      comments: [],
      history: [
        {
          action: 'Project Duplicated',
          performedBy: userId,
          performedByName: userName,
          note: `Duplicated from project ${source.projectId || source.name}`,
          timestamp: new Date(),
        },
      ],
      isArchived: false,
    });

    await cloned.save();
    return cloned;
  }

  // ── ARCHIVE & RESTORE ──
  static async archiveProject(id, user) {
    const project = await getAuthorizedProject(id, user, { requireManager: true });

    project.isArchived = true;
    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Project Archived',
      performedBy: userId,
      performedByName: userName,
      note: 'Project archived',
      timestamp: new Date(),
    });

    await project.save();
    return { success: true, message: 'Project archived successfully' };
  }

  static async restoreProject(id, user) {
    const project = await getAuthorizedProject(id, user, { requireManager: true });

    project.isArchived = false;
    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    project.history.push({
      action: 'Project Restored',
      performedBy: userId,
      performedByName: userName,
      note: 'Project restored from archive',
      timestamp: new Date(),
    });

    await project.save();
    return project;
  }

  // ── BULK OPERATIONS ──
  static async bulkAssignOwner(projectIds, newOwnerId, user) {
    if (!Array.isArray(projectIds) || projectIds.length === 0) {
      throw createValidationError('No project IDs provided');
    }
    const validIds = projectIds.filter((pid) => mongoose.Types.ObjectId.isValid(pid));
    if (validIds.length !== projectIds.length) throw createValidationError('Invalid project ID in selection');
    if (user && !isPrivilegedProjectUser(user)) {
      const targetProjects = await Project.find({ _id: { $in: validIds } }).lean();
      if (targetProjects.length !== validIds.length || targetProjects.some((p) => !isManagerOrAdminForProject(p, user))) {
        throw createForbiddenError('Only Admin, HR, or Project Manager of all selected projects can bulk assign owner');
      }
    }
    const targetUser = await User.findById(newOwnerId).select('firstName lastName name');
    if (!targetUser) throw createNotFoundError('Target user not found');

    const ownerName = `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() || targetUser.name;
    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    await Project.updateMany(
      { _id: { $in: projectIds } },
      {
        $set: { owner: newOwnerId, ownerName },
        $push: {
          history: {
            action: 'Bulk Reassign Owner',
            performedBy: userId,
            performedByName: userName,
            note: `Owner reassigned to ${ownerName} via bulk operation`,
            timestamp: new Date(),
          },
        },
      }
    );

    return { success: true, count: projectIds.length };
  }

  static async bulkUpdateStatus(projectIds, targetStatus, user) {
    if (!Array.isArray(projectIds) || projectIds.length === 0) {
      throw createValidationError('No project IDs provided');
    }
    const validIds = projectIds.filter((pid) => mongoose.Types.ObjectId.isValid(pid));
    if (validIds.length !== projectIds.length) throw createValidationError('Invalid project ID in selection');
    if (user && !isPrivilegedProjectUser(user)) {
      const targetProjects = await Project.find({ _id: { $in: validIds } }).lean();
      if (targetProjects.length !== validIds.length || targetProjects.some((p) => !isManagerOrAdminForProject(p, user))) {
        throw createForbiddenError('Only Admin, HR, or Project Manager of all selected projects can bulk update status');
      }
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    await Project.updateMany(
      { _id: { $in: projectIds } },
      {
        $set: { status: targetStatus },
        $push: {
          history: {
            action: `Bulk Status Update to ${targetStatus}`,
            performedBy: userId,
            performedByName: userName,
            note: `Status updated to ${targetStatus} via bulk action`,
            timestamp: new Date(),
          },
        },
      }
    );

    return { success: true, count: projectIds.length };
  }

  static async bulkArchive(projectIds, user) {
    if (!Array.isArray(projectIds) || projectIds.length === 0) {
      throw createValidationError('No project IDs provided');
    }
    const validIds = projectIds.filter((pid) => mongoose.Types.ObjectId.isValid(pid));
    if (validIds.length !== projectIds.length) throw createValidationError('Invalid project ID in selection');
    if (user && !isPrivilegedProjectUser(user)) {
      const targetProjects = await Project.find({ _id: { $in: validIds } }).lean();
      if (targetProjects.length !== validIds.length || targetProjects.some((p) => !isManagerOrAdminForProject(p, user))) {
        throw createForbiddenError('Only Admin, HR, or Project Manager of all selected projects can bulk archive');
      }
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    await Project.updateMany(
      { _id: { $in: projectIds } },
      {
        $set: { isArchived: true },
        $push: {
          history: {
            action: 'Bulk Archived',
            performedBy: userId,
            performedByName: userName,
            note: 'Archived via bulk action',
            timestamp: new Date(),
          },
        },
      }
    );

    return { success: true, count: projectIds.length };
  }

  // ── 9. LIFECYCLE COLLECTIONS SYNC, DEPENDENCIES, ISSUES, BUDGET/EXPENSES, APPROVALS, CHANGE REQUESTS, ANALYTICS ──
  static async logProjectActivity(projectId, { action, category = 'Lifecycle', fromValue = '', toValue = '', note = '' }, user = {}) {
    const { userId, userName } = getActor(user);
    return ProjectActivity.create({
      project: projectId,
      action,
      category,
      performedBy: userId,
      performedByName: userName,
      fromValue,
      toValue,
      note,
    }).catch(() => null);
  }

  static async addAllocation(projectId, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(projectId)) throw createValidationError('Invalid Project ID');
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');
    if (!isManagerOrAdminForProject(project, user)) {
      throw createForbiddenError('Only Admin, HR, or Project Manager can allocate employees');
    }
    const targetUserId = data.userId || data.user;
    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      throw createValidationError('Valid employee ID is required');
    }
    const emp = await User.findById(targetUserId).select('firstName lastName email department designation').lean();
    if (!emp) throw createNotFoundError('Employee not found');

    const { userId } = getActor(user);
    const empName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email;
    const role = data.role || 'Member';
    const allocationPercent = Math.min(100, Math.max(5, Number(data.allocationPercent) || 100));
    const responsibilities = data.responsibilities || '';

    // Update or push in Project.team & sharedWith
    const existingMember = (project.team || []).find((m) => String(m.user) === String(emp._id));
    if (existingMember) {
      existingMember.role = role;
      existingMember.responsibilities = responsibilities;
    } else {
      project.team.push({ user: emp._id, name: empName, email: emp.email, role, responsibilities, assignedAt: new Date() });
    }
    if (!(project.sharedWith || []).some((id) => String(id) === String(emp._id))) {
      project.sharedWith.push(emp._id);
    }
    await project.save();

    // Sync ProjectTeam & ProjectAllocation
    await Promise.all([
      ProjectAllocation.findOneAndUpdate(
        { project: project._id, user: emp._id },
        {
          $set: {
            userName: empName,
            department: emp.department || project.department || 'General',
            role,
            responsibilities,
            allocationPercent,
            status: 'Active',
            allocatedBy: userId,
            allocatedAt: new Date(),
            releasedAt: null,
          },
        },
        { upsert: true, new: true }
      ),
      ProjectTeam.findOneAndUpdate(
        { project: project._id },
        {
          $setOnInsert: { name: `${project.name} Delivery Team`, department: project.department || 'General' },
          $addToSet: { members: emp._id },
        },
        { upsert: true }
      ),
      this.logProjectActivity(project._id, {
        action: 'Employee Allocated',
        category: 'Allocation',
        toValue: `${empName} (${role}, ${allocationPercent}%)`,
        note: responsibilities || `Allocated ${empName} as ${role}`,
      }, user),
    ]);

    return this.getProject(project._id, user);
  }

  static async releaseAllocation(projectId, targetUserId, user) {
    if (!mongoose.Types.ObjectId.isValid(projectId)) throw createValidationError('Invalid Project ID');
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');
    if (!isManagerOrAdminForProject(project, user)) {
      throw createForbiddenError('Only Admin, HR, or Project Manager can release allocations');
    }

    project.team = (project.team || []).filter((m) => String(m.user) !== String(targetUserId));
    project.sharedWith = (project.sharedWith || []).filter((id) => String(id) !== String(targetUserId));
    await project.save();

    await Promise.all([
      ProjectAllocation.updateMany(
        { project: project._id, user: targetUserId, status: 'Active' },
        { $set: { status: 'Released', releasedAt: new Date() } }
      ),
      ProjectTeam.updateMany({ project: project._id }, { $pull: { members: targetUserId } }),
      this.logProjectActivity(project._id, {
        action: 'Allocation Released',
        category: 'Allocation',
        fromValue: String(targetUserId),
        note: 'Team member removed from project allocation',
      }, user),
    ]);

    return this.getProject(project._id, user);
  }

  static async addDependency(projectId, data = {}, user) {
    const project = await getAuthorizedProject(projectId, user);
    if (!data.title?.trim()) throw createValidationError('Dependency title is required');

    const { userId } = getActor(user);
    const depId = `DEP-${Date.now()}-${Math.random().toString(36).slice(-4)}`;
    const depPayload = {
      depId,
      title: data.title.trim(),
      dependsOnProject: data.dependsOnProject && mongoose.Types.ObjectId.isValid(data.dependsOnProject) ? data.dependsOnProject : null,
      dependsOnMilestoneId: data.dependsOnMilestoneId || '',
      delayReason: data.delayReason || '',
      status: ['Open', 'Resolved', 'Blocking'].includes(data.status) ? data.status : 'Open',
    };

    project.dependencies.push(depPayload);
    await project.save();

    await Promise.all([
      ProjectDependency.create({
        ...depPayload,
        project: project._id,
        dependencyType: ['Blocks', 'Blocked By', 'Related'].includes(data.dependencyType) ? data.dependencyType : 'Blocks',
        createdBy: userId,
      }),
      this.logProjectActivity(project._id, {
        action: 'Dependency Added',
        category: 'Planning',
        toValue: depPayload.title,
        note: depPayload.delayReason || depPayload.status,
      }, user),
    ]);

    return this.getProject(project._id, user);
  }

  static async updateDependency(projectId, depId, data = {}, user) {
    const project = await getAuthorizedProject(projectId, user);
    const dep = (project.dependencies || []).find((d) => d.depId === depId);
    if (!dep) throw createNotFoundError('Dependency not found');

    if (data.status && ['Open', 'Resolved', 'Blocking'].includes(data.status)) dep.status = data.status;
    if (data.delayReason !== undefined) dep.delayReason = data.delayReason;
    await project.save();

    await Promise.all([
      ProjectDependency.findOneAndUpdate({ project: project._id, depId }, { $set: { status: dep.status, delayReason: dep.delayReason } }),
      this.logProjectActivity(project._id, {
        action: `Dependency ${dep.status}`,
        category: 'Planning',
        toValue: dep.title,
      }, user),
    ]);

    return this.getProject(project._id, user);
  }

  static async deleteDependency(projectId, depId, user) {
    const project = await getAuthorizedProject(projectId, user);
    project.dependencies = (project.dependencies || []).filter((d) => d.depId !== depId);
    await project.save();
    await ProjectDependency.deleteOne({ project: project._id, depId });
    return this.getProject(project._id, user);
  }

  static async addIssue(projectId, data = {}, user) {
    const project = await getAuthorizedProject(projectId, user);
    if (!data.title?.trim()) throw createValidationError('Issue title is required');

    const { userId, userName } = getActor(user);
    const isEsc = Boolean(data.isEscalated || (data.escalationLevel && data.escalationLevel !== 'None'));
    let assignedToName = '';
    if (data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo)) {
      const u = await User.findById(data.assignedTo).select('firstName lastName email').lean();
      if (u) assignedToName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email;
    }

    const issue = await ProjectIssue.create({
      project: project._id,
      title: data.title.trim(),
      description: data.description || '',
      category: data.category || 'Blocker',
      severity: data.severity || 'High',
      escalationLevel: isEsc ? (data.escalationLevel || 'L1') : 'None',
      isEscalated: isEsc,
      reportedBy: userId,
      reportedByName: userName,
      assignedTo: data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo) ? data.assignedTo : null,
      assignedToName,
      status: isEsc ? 'Escalated' : 'Open',
    });

    await this.logProjectActivity(project._id, {
      action: isEsc ? `Issue Escalated (${issue.escalationLevel})` : 'Issue / Blocker Logged',
      category: 'Risk & Escalation',
      toValue: issue.title,
      note: issue.description,
    }, user);

    return this.getProject(project._id, user);
  }

  static async updateIssue(projectId, issueId, data = {}, user) {
    await getAuthorizedProject(projectId, user);
    const issue = await ProjectIssue.findOne({ project: projectId, issueId });
    if (!issue) throw createNotFoundError('Issue not found');
    if (data.status) issue.status = data.status;
    if (data.escalationLevel) {
      issue.escalationLevel = data.escalationLevel;
      issue.isEscalated = data.escalationLevel !== 'None' && !['Resolved', 'Closed'].includes(issue.status);
    }
    if (data.resolutionNotes !== undefined) issue.resolutionNotes = data.resolutionNotes;
    if (['Resolved', 'Closed'].includes(issue.status)) {
      issue.isEscalated = false;
      issue.resolvedAt = new Date();
    }
    await issue.save();
    await this.logProjectActivity(projectId, {
      action: `Issue ${issue.status}`,
      category: 'Risk & Escalation',
      toValue: issue.title,
      note: issue.resolutionNotes,
    }, user);
    return this.getProject(projectId, user);
  }

  static async updateBudget(projectId, data = {}, user) {
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');
    if (!isManagerOrAdminForProject(project, user)) {
      throw createForbiddenError('Only Admin, HR, or Project Manager can update project budget');
    }

    const { userId } = getActor(user);
    if (data.budget !== undefined) project.budget = Math.max(0, Number(data.budget) || 0);
    if (data.approvedBudget !== undefined) project.approvedBudget = Math.max(0, Number(data.approvedBudget) || 0);
    if (data.budgetNotes !== undefined) project.budgetNotes = data.budgetNotes;
    await project.save();

    await Promise.all([
      ProjectBudget.findOneAndUpdate(
        { project: project._id },
        {
          $set: {
            estimatedBudget: project.budget,
            approvedBudget: project.approvedBudget,
            actualSpent: project.actualCost || 0,
            currency: project.currency || 'INR',
            notes: project.budgetNotes || '',
            updatedBy: userId,
          },
        },
        { upsert: true, new: true }
      ),
      this.logProjectActivity(project._id, {
        action: 'Budget Updated',
        category: 'Budget',
        toValue: `Est: ₹${project.budget}, Approved: ₹${project.approvedBudget}`,
        note: project.budgetNotes,
      }, user),
    ]);

    return this.getProject(project._id, user);
  }

  static async addExpense(projectId, data = {}, user) {
    const project = await getAuthorizedProject(projectId, user);
    if (!data.title?.trim() || !(Number(data.amount) > 0)) {
      throw createValidationError('Expense title and positive amount are required');
    }
    const { userId, userName } = getActor(user);

    const exp = await ProjectExpense.create({
      project: project._id,
      title: data.title.trim(),
      category: data.category || 'Operations',
      amount: Number(data.amount),
      expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date(),
      vendorOrPayee: data.vendorOrPayee || '',
      status: data.status || 'Approved',
      notes: data.notes || '',
      recordedBy: userId,
      recordedByName: userName,
    });

    const allExpenses = await ProjectExpense.find({ project: project._id, status: { $ne: 'Rejected' } }).lean();
    const totalSpent = allExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    project.actualCost = totalSpent;
    await project.save();

    await Promise.all([
      ProjectBudget.findOneAndUpdate(
        { project: project._id },
        { $set: { actualSpent: totalSpent, estimatedBudget: project.budget || 0, approvedBudget: project.approvedBudget || 0 } },
        { upsert: true }
      ),
      this.logProjectActivity(project._id, {
        action: 'Expense Recorded',
        category: 'Budget',
        toValue: `${exp.title} (₹${exp.amount})`,
        note: exp.category,
      }, user),
    ]);

    return this.getProject(project._id, user);
  }

  static async deleteExpense(projectId, expenseId, user) {
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');
    if (!isManagerOrAdminForProject(project, user)) {
      throw createForbiddenError('Only Admin, HR, or Project Manager can remove expenses');
    }
    await ProjectExpense.deleteOne({ project: project._id, expenseId });
    const allExpenses = await ProjectExpense.find({ project: project._id, status: { $ne: 'Rejected' } }).lean();
    const totalSpent = allExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    project.actualCost = totalSpent;
    await project.save();
    await ProjectBudget.findOneAndUpdate({ project: project._id }, { $set: { actualSpent: totalSpent } });
    return this.getProject(project._id, user);
  }

  static async requestApproval(projectId, data = {}, user) {
    const project = await getAuthorizedProject(projectId, user);
    const title = String(data.title || data.approvalType || data.type || '').trim();
    if (!title) throw createValidationError('Approval title is required');
    const { userId, userName } = getActor(user);

    const apr = await ProjectApproval.create({
      project: project._id,
      approvalType: data.approvalType || data.type || 'Project Completion',
      milestoneId: data.milestoneId || '',
      title,
      notes: data.notes || '',
      status: 'Pending',
      requestedBy: userId,
      requestedByName: userName,
    });

    if (apr.approvalType === 'Project Completion') {
      project.approvalStatus = 'In Review';
      await project.save();
    }

    await this.logProjectActivity(project._id, {
      action: `Approval Requested (${apr.approvalType})`,
      category: 'Approval',
      toValue: apr.title,
      note: apr.notes,
    }, user);

    return this.getProject(project._id, user);
  }

  static async decideApproval(projectId, approvalId, data = {}, user) {
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');
    if (!isManagerOrAdminForProject(project, user)) {
      throw createForbiddenError('Only Admin, HR, or Project Manager can approve or reject');
    }
    const decision = data.decision || data.status;
    if (!['Approved', 'Rejected'].includes(decision)) {
      throw createValidationError('Decision must be Approved or Rejected');
    }
    const { userId, userName } = getActor(user);

    const apr = await ProjectApproval.findOne({
      project: project._id,
      $or: [
        { approvalId },
        ...(mongoose.Types.ObjectId.isValid(approvalId) ? [{ _id: approvalId }] : []),
      ],
    });
    if (!apr) throw createNotFoundError('Approval request not found');

    apr.status = decision;
    apr.decisionNotes = data.decisionNotes || data.comments || '';
    apr.reviewedBy = userId;
    apr.reviewedByName = userName;
    apr.reviewedAt = new Date();
    await apr.save();

    if (apr.approvalType === 'Project Completion') {
      project.approvalStatus = decision;
      project.approvedBy = userId;
      project.approvedByName = userName;
      project.approvedAt = new Date();
      if (decision === 'Approved') {
        project.status = 'Completed';
        project.progress = 100;
        project.actualCompletionDate = new Date();
      }
      await project.save();
    } else if (apr.approvalType === 'Milestone Sign-off' && apr.milestoneId) {
      await ProjectMilestone.findOneAndUpdate(
        { project: project._id, milestoneId: apr.milestoneId },
        { $set: { approvalStatus: decision, status: decision === 'Approved' ? 'Completed' : 'In Progress' } }
      );
      const ms = (project.milestones || []).find((m) => m.milestoneId === apr.milestoneId);
      if (ms && decision === 'Approved') {
        ms.status = 'Completed';
        ms.progress = 100;
        ms.completedAt = new Date();
        await project.save();
      }
    }

    await this.logProjectActivity(project._id, {
      action: `Approval ${decision}: ${apr.title}`,
      category: 'Approval',
      toValue: decision,
      note: apr.decisionNotes,
    }, user);

    return this.getProject(project._id, user);
  }

  static async addChangeRequest(projectId, data = {}, user) {
    const project = await getAuthorizedProject(projectId, user);
    if (!data.title?.trim()) throw createValidationError('Change request title is required');
    const { userId, userName } = getActor(user);

    project.changeRequests.push({
      title: data.title.trim(),
      type: data.type || 'Scope',
      description: data.description || '',
      impact: data.impact || 'Medium',
      proposedBudget: Number(data.proposedBudget) || 0,
      proposedDeadline: data.proposedDeadline ? new Date(data.proposedDeadline) : null,
      status: 'Pending',
      requestedBy: userId,
      requestedByName: userName,
    });
    await project.save();

    await this.logProjectActivity(project._id, {
      action: 'Change Request Submitted',
      category: 'Scope',
      toValue: data.title.trim(),
      note: data.description || '',
    }, user);

    return this.getProject(project._id, user);
  }

  static async reviewChangeRequest(projectId, requestId, data = {}, user) {
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');
    if (!isManagerOrAdminForProject(project, user)) {
      throw createForbiddenError('Only Admin, HR, or Project Manager can review change requests');
    }
    const cr = (project.changeRequests || []).find((c) => c.requestId === requestId);
    if (!cr) throw createNotFoundError('Change request not found');
    const { userId, userName } = getActor(user);

    cr.status = ['Approved', 'Rejected'].includes(data.status) ? data.status : 'Approved';
    cr.decisionNotes = data.decisionNotes || '';
    cr.reviewedBy = userId;
    cr.reviewedByName = userName;
    cr.reviewedAt = new Date();

    if (cr.status === 'Approved') {
      if (cr.proposedBudget > 0) project.approvedBudget = (Number(project.approvedBudget) || 0) + cr.proposedBudget;
      if (cr.proposedDeadline) project.dueDate = cr.proposedDeadline;
    }
    await project.save();

    await this.logProjectActivity(project._id, {
      action: `Change Request ${cr.status}`,
      category: 'Scope',
      toValue: cr.title,
      note: cr.decisionNotes,
    }, user);

    return this.getProject(project._id, user);
  }

  static async getAnalyticsOverview(query = {}, user = null) {
    const now = new Date();
    const visibilityFilter = await buildProjectVisibilityFilter(user);
    const projects = await Project.find(mergeProjectFilters({ isArchived: { $ne: true } }, visibilityFilter))
      .populate('owner', 'firstName lastName email department')
      .lean();

    const scopedIds = projects.map((p) => p._id);
    const scopedProjectRef = user && !isPrivilegedProjectUser(user) ? { project: { $in: scopedIds } } : {};
    const scopedTaskRef = user && !isPrivilegedProjectUser(user) ? { projectId: { $in: scopedIds } } : {};
    const { department } = getActor(user || {});
    const userScope = user && !isPrivilegedProjectUser(user)
      ? { isActive: { $ne: false }, ...(department ? { $or: [{ department: new RegExp(`^${department}$`, 'i') }, { 'jobDetails.department': new RegExp(`^${department}$`, 'i') }] } : { _id: getActor(user).userId }) }
      : { isActive: { $ne: false } };

    const [tasks, allocations, expenses, risks, issues, approvals, activeUsers] = await Promise.all([
      Task.find({ isArchived: { $ne: true }, ...scopedTaskRef }).lean(),
      ProjectAllocation.find({ status: 'Active', ...scopedProjectRef }).lean(),
      ProjectExpense.find({ status: { $ne: 'Rejected' }, ...scopedProjectRef }).lean(),
      ProjectRisk.find(scopedProjectRef).lean(),
      ProjectIssue.find(scopedProjectRef).lean(),
      ProjectApproval.find({ status: 'Pending', ...scopedProjectRef }).populate('project', 'projectId name').lean(),
      User.find(userScope).select('firstName lastName email department designation jobDetails.department').lean(),
    ]);

    const deptMap = new Map();
    const statusMap = { Planning: 0, Active: 0, 'On Hold': 0, Completed: 0, Cancelled: 0 };
    let totalBudget = 0;
    let totalApprovedBudget = 0;
    let totalActualCost = 0;
    let delayedCount = 0;

    for (const p of projects) {
      statusMap[p.status] = (statusMap[p.status] || 0) + 1;
      const dept = p.department || 'General';
      totalBudget += Number(p.budget) || 0;
      totalApprovedBudget += Number(p.approvedBudget) || Number(p.budget) || 0;
      totalActualCost += Number(p.actualCost) || 0;
      const isDelayed = p.dueDate && new Date(p.dueDate) < now && !['Completed', 'Cancelled'].includes(p.status);
      if (isDelayed) delayedCount++;

      if (!deptMap.has(dept)) {
        deptMap.set(dept, { department: dept, total: 0, active: 0, completed: 0, delayed: 0, budget: 0, spent: 0, members: new Set() });
      }
      const d = deptMap.get(dept);
      d.total++;
      if (p.status === 'Active') d.active++;
      if (p.status === 'Completed') d.completed++;
      if (isDelayed) d.delayed++;
      d.budget += Number(p.budget) || 0;
      d.spent += Number(p.actualCost) || 0;
      if (p.owner?._id) d.members.add(String(p.owner._id));
      (p.sharedWith || []).forEach((id) => d.members.add(String(id)));
    }

    const empMap = new Map();
    for (const u of activeUsers) {
      empMap.set(String(u._id), {
        userId: String(u._id),
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        department: u.department || u.jobDetails?.department || 'General',
        designation: u.designation || 'Member',
        projectCount: 0,
        activeTasks: 0,
        completedTasks: 0,
        allocationPercent: 0,
      });
    }
    for (const p of projects) {
      if (['Completed', 'Cancelled'].includes(p.status)) continue;
      const ids = new Set([p.owner?._id || p.owner, ...(p.sharedWith || [])].filter(Boolean).map(String));
      ids.forEach((uid) => {
        if (empMap.has(uid)) empMap.get(uid).projectCount++;
      });
    }
    for (const a of allocations) {
      const uid = String(a.user);
      if (empMap.has(uid)) empMap.get(uid).allocationPercent += Number(a.allocationPercent) || 0;
    }
    for (const t of tasks) {
      const assignees = Array.isArray(t.assignedTo) ? t.assignedTo : (t.assignedTo ? [t.assignedTo] : []);
      assignees.forEach((uid) => {
        const key = String(uid?._id || uid);
        if (!empMap.has(key)) return;
        if (t.status === 'Completed') empMap.get(key).completedTasks++;
        else if (t.status !== 'Cancelled') empMap.get(key).activeTasks++;
      });
    }

    return {
      summary: {
        totalProjects: projects.length,
        activeProjects: statusMap.Active,
        completedProjects: statusMap.Completed,
        delayedProjects: delayedCount,
        totalBudget,
        totalApprovedBudget,
        totalActualCost,
        expenseCount: expenses.length,
        openRisks: risks.filter((r) => ['Open', 'Mitigated'].includes(r.status)).length,
        openIssues: issues.filter((i) => !['Resolved', 'Closed'].includes(i.status)).length,
        pendingApprovals: approvals.length,
      },
      statusBreakdown: Object.entries(statusMap).map(([status, count]) => ({ status, count })),
      departmentWorkload: [...deptMap.values()].map((d) => ({
        department: d.department,
        total: d.total,
        active: d.active,
        completed: d.completed,
        delayed: d.delayed,
        budget: d.budget,
        spent: d.spent,
        memberCount: d.members.size,
      })),
      employeeUtilization: [...empMap.values()]
        .filter((e) => e.projectCount > 0 || e.activeTasks > 0 || e.allocationPercent > 0)
        .sort((a, b) => b.projectCount - a.projectCount || b.activeTasks - a.activeTasks)
        .slice(0, 25),
      pendingApprovalsList: approvals,
    };
  }
}

export default ProjectService;
