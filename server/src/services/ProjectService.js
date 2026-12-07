import mongoose from 'mongoose';
import Project from '../models/Project.js';
import User from '../models/User.js';
import Client from '../models/Client.js';
import Task from '../models/Task.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';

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
    const filter = { isArchived: { $ne: true } };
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
      Project.countDocuments(filter),
      Project.countDocuments({ ...filter, status: 'Planning' }),
      Project.countDocuments({ ...filter, status: 'Active' }),
      Project.countDocuments({ ...filter, status: 'On Hold' }),
      Project.countDocuments({ ...filter, status: 'Completed' }),
      Project.countDocuments({ ...filter, status: 'Cancelled' }),
      Project.countDocuments({
        ...filter,
        status: { $in: ['Planning', 'Active', 'On Hold'] },
        dueDate: { $lt: now },
      }),
      Project.countDocuments({
        ...filter,
        status: { $in: ['Planning', 'Active'] },
        dueDate: { $gte: now, $lte: in14Days },
      }),
      Project.find(filter)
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

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 15));
    const skip = (pageNum - 1) * limitNum;

    const projectQuery = Project.find(filter)
      .populate('clientId', 'name company email phone')
      .populate('owner', 'firstName lastName email designation')
      .populate('sharedWith', 'firstName lastName email')
      .populate('team.user', 'firstName lastName email designation');
    if (mongoose.models.Deal) projectQuery.populate('deal', 'dealId title finalValue');
    if (mongoose.models.Handover) projectQuery.populate('handover', 'handoverId projectName status');

    const [total, projects] = await Promise.all([
      Project.countDocuments(filter),
      projectQuery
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

    const singleProjectQuery = Project.findById(id)
      .populate('clientId')
      .populate('owner', 'firstName lastName email phone designation department')
      .populate('sharedWith', 'firstName lastName email designation department')
      .populate('team.user', 'firstName lastName email phone designation department')
      .populate('history.performedBy', 'firstName lastName email')
      .populate('comments.user', 'firstName lastName email avatar');
    if (mongoose.models.Deal) singleProjectQuery.populate('deal');
    if (mongoose.models.Handover) singleProjectQuery.populate('handover');
    const project = await singleProjectQuery.lean();

    if (!project) throw createNotFoundError('Project not found');

    // Load linked tasks from Task collection
    const tasks = await Task.find({ projectId: project._id })
      .populate('assignedTo', 'firstName lastName email')
      .populate('createdBy', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .lean();

    project.tasks = tasks;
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
    return project;
  }

  static async updateProject(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Project ID');
    const project = await Project.findById(id);
    if (!project) throw createNotFoundError('Project not found');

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
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Project ID');
    const project = await Project.findById(id);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    return project;
  }

  static async updateMilestone(projectId, milestoneId, data, user) {
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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

    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    return project;
  }

  static async updateRisk(projectId, riskId, data, user) {
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    return project;
  }

  static async deleteDocument(projectId, docId, user) {
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(projectId);
    if (!project) throw createNotFoundError('Project not found');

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
    const source = await Project.findById(id).lean();
    if (!source) throw createNotFoundError('Source project not found');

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
    const project = await Project.findById(id);
    if (!project) throw createNotFoundError('Project not found');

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
    const project = await Project.findById(id);
    if (!project) throw createNotFoundError('Project not found');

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
}

export default ProjectService;
