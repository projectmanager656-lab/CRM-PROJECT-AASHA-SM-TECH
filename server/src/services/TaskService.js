import mongoose from 'mongoose';
import Task from '../models/Task.js';
import User from '../models/User.js';
import Project from '../models/Project.js';
import { createNotFoundError, createValidationError, createForbiddenError } from '../utils/apiError.js';
import { effectiveDepartment, isHrDepartment } from '../middleware/auth.middleware.js';

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isPrivilegedUser = (role, department) =>
  ['admin', 'super_admin'].includes(String(role || '').trim().toLowerCase()) ||
  isHrDepartment(department);

const isUserPrivileged = (currentUser = null) =>
  !currentUser || isPrivilegedUser(currentUser.role, effectiveDepartment(currentUser));

const buildTaskVisibilityFilter = (currentUser = null) => {
  if (isUserPrivileged(currentUser)) return {};
  const rawUserId = currentUser.userId || currentUser._id;
  if (!rawUserId || !mongoose.Types.ObjectId.isValid(rawUserId)) {
    return { _id: null };
  }
  const userId = new mongoose.Types.ObjectId(rawUserId);
  const dept = effectiveDepartment(currentUser);
  const orClauses = [
    { createdBy: userId },
    { assignedBy: userId },
    { assignedTo: userId },
    { teamLead: userId },
    { departmentCoordinator: userId },
    { collaborators: userId },
    { 'memberResponsibilities.user': userId },
    { 'subtasks.assignedTo': userId },
  ];
  if (dept) {
    orClauses.push({
      assignmentType: 'Department',
      department: { $regex: new RegExp(`^${escapeRegex(dept)}$`, 'i') },
    });
  }
  return { $or: orClauses };
};

const mergeTaskFilters = (...parts) => {
  const clean = parts.filter((p) => p && Object.keys(p).length > 0);
  if (clean.length === 0) return {};
  if (clean.length === 1) return clean[0];
  return { $and: clean };
};

const extractId = (val) => {
  if (!val) return '';
  if (typeof val === 'object' && val._id) return String(val._id);
  return String(val);
};

const canAccessTask = (task, currentUser = null) => {
  if (!task) return false;
  if (isUserPrivileged(currentUser)) return true;
  const uid = extractId(currentUser?.userId || currentUser?._id);
  if (!uid) return false;

  if (
    extractId(task.createdBy) === uid ||
    extractId(task.assignedBy) === uid ||
    extractId(task.teamLead) === uid ||
    extractId(task.departmentCoordinator) === uid
  ) {
    return true;
  }
  if ((task.assignedTo || []).some((u) => extractId(u) === uid)) return true;
  if ((task.collaborators || []).some((u) => extractId(u) === uid)) return true;
  if ((task.memberResponsibilities || []).some((m) => extractId(m?.user) === uid)) return true;
  if ((task.subtasks || []).some((st) => extractId(st?.assignedTo) === uid)) return true;

  const userDept = effectiveDepartment(currentUser);
  if (userDept && task.assignmentType === 'Department' && effectiveDepartment({ department: task.department }) === userDept) {
    return true;
  }
  return false;
};

const assertTaskAccess = (task, currentUser = null) => {
  if (!canAccessTask(task, currentUser)) {
    throw createForbiddenError('Access denied: You do not have permission to access or modify this task');
  }
};

const getAuthorizedTask = async (id, currentUser = null, { lean = false } = {}) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createValidationError('Invalid task ID');
  }
  const q = Task.findById(id);
  const task = lean ? await q.lean() : await q;
  if (!task) throw createNotFoundError('Task not found');
  assertTaskAccess(task, currentUser);
  return task;
};

export class TaskService {
  // ── 1. DASHBOARD METRICS (11 canonical real metrics) ──
  static async getDashboardMetrics(query = {}, currentUser = null) {
    const userId = currentUser ? new mongoose.Types.ObjectId(currentUser.userId || currentUser._id) : null;
    const now = new Date();
    const baseFilter = { isArchived: { $ne: true } };
    const visibilityFilter = buildTaskVisibilityFilter(currentUser);
    const scoped = (extra = {}) => mergeTaskFilters(baseFilter, visibilityFilter, extra);

    const [
      totalTasks,
      myTasks,
      assignedByMe,
      teamTasks,
      departmentTasks,
      toDo,
      inProgress,
      inReview,
      completed,
      overdue,
      blocked,
      escalated,
    ] = await Promise.all([
      Task.countDocuments(scoped()),
      userId
        ? Task.countDocuments(scoped({
            $or: [
              { assignedTo: userId },
              { 'memberResponsibilities.user': userId },
              { teamLead: userId },
              { departmentCoordinator: userId },
              { collaborators: userId },
              { 'subtasks.assignedTo': userId },
            ],
          }))
        : 0,
      userId
        ? Task.countDocuments(scoped({
            $or: [{ createdBy: userId }, { assignedBy: userId }],
          }))
        : 0,
      Task.countDocuments(scoped({
        $or: [
          { assignmentType: 'Team' },
          { teamId: { $ne: null } },
          { teamName: { $nin: ['', null] } },
          { teamLead: { $ne: null } },
          { 'memberResponsibilities.0': { $exists: true } },
        ],
      })),
      Task.countDocuments(scoped({
        $or: [
          { assignmentType: 'Department' },
          { department: { $nin: ['', null] } },
          { departmentCoordinator: { $ne: null } },
        ],
      })),
      Task.countDocuments(scoped({ status: { $in: ['To Do', 'Pending'] } })),
      Task.countDocuments(scoped({ status: 'In Progress' })),
      Task.countDocuments(scoped({ status: 'In Review' })),
      Task.countDocuments(scoped({ status: 'Completed' })),
      Task.countDocuments(scoped({
        status: { $nin: ['Completed', 'Cancelled'] },
        dueDate: { $lt: now, $ne: null },
      })),
      Task.countDocuments(scoped({ status: 'Blocked' })),
      Task.countDocuments(scoped({
        'escalation.isEscalated': true,
        status: { $nin: ['Completed', 'Cancelled'] },
      })),
    ]);

    return {
      totalTasks,
      myTasks,
      assignedByMe,
      teamTasks,
      departmentTasks,
      toDo,
      inProgress,
      inReview,
      completed,
      overdue,
      blocked,
      escalated,
    };
  }

  // ── 2. LIST & FILTER TASKS ──
  static async getTasks(query = {}, currentUser = null) {
    const {
      search,
      status,
      priority,
      assignmentType,
      department,
      assignedTo,
      createdBy,
      projectId,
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

    // Archival handling
    if (isArchived === 'true' || isArchived === true) {
      filter.isArchived = true;
    } else {
      filter.isArchived = { $ne: true };
    }

    // Role-based visibility: employees see assigned or created tasks, unless viewing all team/dept tasks
    const isPrivileged = isPrivilegedUser(currentUser?.role, currentUser?.department);

    // Quick filters
    if (quickFilter) {
      if (quickFilter === 'myTasks' && userId) {
        filter.$or = [
          { assignedTo: userId },
          { 'memberResponsibilities.user': userId },
          { teamLead: userId },
          { departmentCoordinator: userId },
          { collaborators: userId },
          { 'subtasks.assignedTo': userId },
        ];
      } else if (quickFilter === 'assignedByMe' && userId) {
        filter.$or = [{ createdBy: userId }, { assignedBy: userId }];
      } else if (quickFilter === 'teamTasks') {
        filter.$or = [
          { assignmentType: 'Team' },
          { teamId: { $ne: null } },
          { teamName: { $nin: ['', null] } },
          { teamLead: { $ne: null } },
          { 'memberResponsibilities.0': { $exists: true } },
        ];
      } else if (quickFilter === 'departmentTasks') {
        filter.$or = [
          { assignmentType: 'Department' },
          { department: { $nin: ['', null] } },
          { departmentCoordinator: { $ne: null } },
        ];
      } else if (quickFilter === 'toDo') {
        filter.status = { $in: ['To Do', 'Pending'] };
      } else if (quickFilter === 'inProgress') {
        filter.status = 'In Progress';
      } else if (quickFilter === 'inReview') {
        filter.status = 'In Review';
      } else if (quickFilter === 'completed') {
        filter.status = 'Completed';
      } else if (quickFilter === 'overdue') {
        filter.status = { $nin: ['Completed', 'Cancelled'] };
        filter.dueDate = { $lt: now, $ne: null };
      } else if (quickFilter === 'blocked') {
        filter.status = 'Blocked';
      } else if (quickFilter === 'dueSoon') {
        const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        filter.status = { $nin: ['Completed', 'Cancelled'] };
        filter.dueDate = { $gte: now, $lte: in7Days };
      } else if (quickFilter === 'unassigned') {
        filter.assignedTo = { $size: 0 };
      } else if (quickFilter === 'escalated') {
        filter['escalation.isEscalated'] = true;
        filter.status = { $nin: ['Completed', 'Cancelled'] };
      }
    }

    // Status filter
    if (status && status !== 'All') {
      if (status === 'To Do') {
        filter.status = { $in: ['To Do', 'Pending'] };
      } else {
        filter.status = status;
      }
    }

    // Priority filter
    if (priority && priority !== 'All') {
      filter.priority = priority;
    }

    // Assignment Type filter
    if (assignmentType && assignmentType !== 'All') {
      filter.assignmentType = assignmentType;
    }

    // Department filter
    if (department && department !== 'All') {
      filter.department = department;
    }

    // Assignee filter
    if (assignedTo && assignedTo !== 'All' && mongoose.Types.ObjectId.isValid(assignedTo)) {
      filter.assignedTo = new mongoose.Types.ObjectId(assignedTo);
    }

    // Creator filter
    if (createdBy && createdBy !== 'All' && mongoose.Types.ObjectId.isValid(createdBy)) {
      filter.createdBy = new mongoose.Types.ObjectId(createdBy);
    }

    // Project filter
    if (projectId && projectId !== 'All' && mongoose.Types.ObjectId.isValid(projectId)) {
      filter.projectId = new mongoose.Types.ObjectId(projectId);
    }

    // Text search
    if (search && search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q, 'i');
      const searchCond = [
        { taskId: regex },
        { title: regex },
        { description: regex },
        { assignedToName: regex },
        { teamName: regex },
        { department: regex },
        { projectName: regex },
      ];

      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    // Enforce non-privileged visibility scope safely without clobbering search/quickFilter $or
    const visibilityFilter = buildTaskVisibilityFilter(currentUser);
    const queryFilter = mergeTaskFilters(filter, visibilityFilter);

    // Sorting
    let sortObj = { createdAt: -1 };
    if (sortBy === 'dueDate') sortObj = { dueDate: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'priority') sortObj = { priority: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'progress') sortObj = { progress: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'title') sortObj = { title: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'updatedAt') sortObj = { updatedAt: sortOrder === 'desc' ? -1 : 1 };
    else if (sortBy === 'createdAt') sortObj = { createdAt: sortOrder === 'desc' ? -1 : 1 };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 15));
    const skip = (pageNum - 1) * limitNum;

    const [total, tasks] = await Promise.all([
      Task.countDocuments(queryFilter),
      Task.find(queryFilter)
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .populate('createdBy', 'firstName lastName email role')
        .populate('assignedTo', 'firstName lastName email role department designation phone')
        .populate('projectId', 'name category status')
        .populate('teamLead', 'firstName lastName email designation')
        .populate('departmentCoordinator', 'firstName lastName email designation')
        .lean(),
    ]);

    // Enhance tasks with computed fields
    const enhancedTasks = tasks.map((t) => {
      const isOverdue = t.dueDate && new Date(t.dueDate) < now && t.status !== 'Completed' && t.status !== 'Cancelled';
      return {
        ...t,
        taskId: t.taskId || `TSK-${String(t._id).slice(-6)}`,
        isOverdue,
      };
    });

    return {
      tasks: enhancedTasks,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  // ── 3. GET SINGLE TASK DETAILS ──
  static async getTaskById(id, currentUser = null) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw createValidationError('Invalid task ID');
    }

    const task = await Task.findById(id)
      .populate('createdBy', 'firstName lastName email role')
      .populate('assignedTo', 'firstName lastName email role department designation phone')
      .populate('projectId', 'name category status progress health')
      .populate('teamLead', 'firstName lastName email designation')
      .populate('departmentCoordinator', 'firstName lastName email designation')
      .populate('dependencies.dependsOnTaskId', 'taskId title status dueDate priority')
      .populate('history.performedBy', 'firstName lastName email')
      .populate('comments.user', 'firstName lastName email avatar')
      .populate('timeLogs.user', 'firstName lastName email')
      .populate('subtasks.assignedTo', 'firstName lastName email')
      .populate('memberResponsibilities.user', 'firstName lastName email designation')
      .lean();

    if (!task) {
      throw createNotFoundError('Task not found');
    }
    assertTaskAccess(task, currentUser);

    task.taskId = task.taskId || `TSK-${String(task._id).slice(-6)}`;
    const now = new Date();
    task.isOverdue = task.dueDate && new Date(task.dueDate) < now && task.status !== 'Completed' && task.status !== 'Cancelled';

    return task;
  }

  // ── 4. CREATE TASK ──
  static async createTask(data, currentUser) {
    if (!data.title?.trim()) {
      throw createValidationError('Task title is required');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    // Dates validation
    if (data.startDate && data.dueDate && new Date(data.dueDate) < new Date(data.startDate)) {
      throw createValidationError('Due date must be on or after start date');
    }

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

    // Resolve Project if linked
    let projectName = '';
    if (data.projectId && mongoose.Types.ObjectId.isValid(data.projectId)) {
      const pDoc = await Project.findById(data.projectId).select('name');
      if (pDoc) projectName = pDoc.name;
    }

    // Generate unique taskId
    const year = new Date().getFullYear();
    const count = await Task.countDocuments();
    const taskId = data.taskId?.trim() || `TSK-${year}-${String(count + 1).padStart(4, '0')}`;

    // Resolve member responsibilities
    const memberResponsibilities = [];
    if (Array.isArray(data.memberResponsibilities)) {
      for (const m of data.memberResponsibilities) {
        if (m.user && mongoose.Types.ObjectId.isValid(m.user)) {
          const uDoc = await User.findById(m.user).select('firstName lastName name email');
          memberResponsibilities.push({
            user: m.user,
            name: uDoc ? `${uDoc.firstName || ''} ${uDoc.lastName || ''}`.trim() || uDoc.name : '',
            email: uDoc?.email || '',
            role: m.role || 'Member',
            responsibility: m.responsibility || '',
            status: m.status || 'To Do',
            progress: Number(m.progress) || 0,
          });
        }
      }
    }

    const initialStatus = data.status || 'To Do';

    const task = new Task({
      taskId,
      title: data.title.trim(),
      description: data.description ? data.description.trim() : '',
      category: data.category || 'General',
      type: data.type || 'Feature',
      instructions: data.instructions || '',
      deliverables: Array.isArray(data.deliverables) ? data.deliverables : [],
      assignmentType: data.assignmentType || 'Individual',
      assignedTo: assignedToArray,
      assignedToName,
      teamName: data.teamName || '',
      teamLead: data.teamLead && mongoose.Types.ObjectId.isValid(data.teamLead) ? data.teamLead : null,
      memberResponsibilities,
      department: data.department || '',
      departmentCoordinator: data.departmentCoordinator && mongoose.Types.ObjectId.isValid(data.departmentCoordinator) ? data.departmentCoordinator : null,
      assignedBy: currentUserId,
      assignedByName: currentUserName,
      assignmentDate: new Date(),
      projectId: data.projectId && mongoose.Types.ObjectId.isValid(data.projectId) ? data.projectId : null,
      projectName,
      milestoneId: data.milestoneId || '',
      milestoneTitle: data.milestoneTitle || '',
      parentTaskId: data.parentTaskId && mongoose.Types.ObjectId.isValid(data.parentTaskId) ? data.parentTaskId : null,
      dependencies: Array.isArray(data.dependencies) ? data.dependencies : [],
      startDate: data.startDate ? new Date(data.startDate) : null,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      estimatedEffort: Number(data.estimatedEffort) || 0,
      reminder: data.reminder || 'None',
      recurrence: data.recurrence || 'None',
      priority: data.priority || 'Medium',
      status: initialStatus === 'Pending' ? 'To Do' : initialStatus,
      blockedReason: data.blockedReason || '',
      progress: Number(data.progress) || 0,
      progressMode: data.progressMode || 'calculated',
      subtasks: Array.isArray(data.subtasks) ? data.subtasks : [],
      checklist: Array.isArray(data.checklist) ? data.checklist : [],
      attachments: Array.isArray(data.attachments) ? data.attachments : [],
      timeLogs: [],
      totalLoggedHours: 0,
      comments: [],
      history: [
        {
          action: 'Task Created',
          performedBy: currentUserId,
          performedByName: currentUserName,
          fromValue: '',
          toValue: initialStatus,
          note: `Task initialized in "${initialStatus}" status`,
          timestamp: new Date(),
        },
      ],
      createdBy: currentUserId,
      createdByName: currentUserName,
      isArchived: false,
    });

    await task.save();
    return task;
  }

  // ── 5. UPDATE TASK ──
  static async updateTask(id, data, currentUser) {
    const task = await getAuthorizedTask(id, currentUser);

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    const changes = [];

    if (data.title && data.title.trim() !== task.title) {
      changes.push(`Title changed to "${data.title.trim()}"`);
      task.title = data.title.trim();
    }
    if (data.description !== undefined) task.description = data.description;
    if (data.instructions !== undefined) task.instructions = data.instructions;
    if (data.category) task.category = data.category;
    if (data.type) task.type = data.type;

    if (data.priority && data.priority !== task.priority) {
      changes.push(`Priority changed from ${task.priority} to ${data.priority}`);
      task.priority = data.priority;
    }

    if (data.startDate !== undefined) task.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.dueDate !== undefined) task.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    if (data.estimatedEffort !== undefined) task.estimatedEffort = Number(data.estimatedEffort) || 0;
    if (data.reminder) task.reminder = data.reminder;
    if (data.recurrence) task.recurrence = data.recurrence;

    if (data.projectId !== undefined) {
      if (data.projectId && mongoose.Types.ObjectId.isValid(data.projectId)) {
        task.projectId = data.projectId;
        const pDoc = await Project.findById(data.projectId).select('name');
        task.projectName = pDoc ? pDoc.name : '';
      } else {
        task.projectId = null;
        task.projectName = '';
      }
    }

    if (data.milestoneId !== undefined) task.milestoneId = data.milestoneId;
    if (data.milestoneTitle !== undefined) task.milestoneTitle = data.milestoneTitle;

    // Assignment updates
    if (data.assignedTo !== undefined) {
      const raw = Array.isArray(data.assignedTo) ? data.assignedTo : [data.assignedTo];
      task.assignedTo = raw.filter((u) => mongoose.Types.ObjectId.isValid(u));
      if (task.assignedTo.length > 0) {
        const uDocs = await User.find({ _id: { $in: task.assignedTo } }).select('firstName lastName name');
        task.assignedToName = uDocs.map((u) => `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name).join(', ');
      } else {
        task.assignedToName = '';
      }
      changes.push(`Assignee updated to "${task.assignedToName || 'Unassigned'}"`);
    }

    if (data.assignmentType) task.assignmentType = data.assignmentType;
    if (data.teamName !== undefined) task.teamName = data.teamName;
    if (data.department !== undefined) task.department = data.department;

    if (data.progress !== undefined && task.progressMode === 'manual') {
      task.progress = Math.min(100, Math.max(0, Number(data.progress)));
    }

    if (changes.length > 0) {
      task.history.push({
        action: 'Task Updated',
        performedBy: currentUserId,
        performedByName: currentUserName,
        note: changes.join('; '),
        timestamp: new Date(),
      });
    }

    await task.save();
    return task;
  }

  // ── 6. UPDATE STATUS & WORKFLOW ──
  static async updateStatus(id, data, currentUser) {
    const task = await getAuthorizedTask(id, currentUser);

    const { status: targetStatus, blockedReason, notes } = data;
    if (!targetStatus) throw createValidationError('Target status is required');

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    // State transition rules:
    // To Do -> In Progress -> In Review -> Completed
    // In Progress <-> Blocked
    // In Review -> In Progress (Changes requested)
    // Completed -> In Progress (Reopened)
    const validTransitions = {
      'To Do': ['In Progress', 'Blocked', 'Cancelled'],
      Pending: ['In Progress', 'Blocked', 'Cancelled'],
      'In Progress': ['To Do', 'In Review', 'Completed', 'Blocked', 'Cancelled'],
      'In Review': ['In Progress', 'Completed', 'Blocked', 'Cancelled'],
      Completed: ['In Progress', 'To Do'],
      Blocked: ['In Progress', 'To Do', 'Cancelled'],
      Cancelled: ['To Do', 'In Progress'],
    };

    const allowed = validTransitions[task.status] || [];
    if (!allowed.includes(targetStatus) && !isPrivilegedUser(currentUser?.role, currentUser?.department)) {
      throw createValidationError(`Cannot transition status from "${task.status}" to "${targetStatus}". Allowed: ${allowed.join(', ')}`);
    }

    // Check completion condition: uncompleted subtasks check
    if (targetStatus === 'Completed') {
      const openSubtasks = (task.subtasks || []).filter((st) => st.status !== 'Completed');
      if (openSubtasks.length > 0) {
        throw createValidationError(`Cannot mark completed: ${openSubtasks.length} subtask(s) are still incomplete.`);
      }
      task.progress = 100;
    }

    if (targetStatus === 'Blocked') {
      task.blockedReason = blockedReason || 'Task execution blocked';
    } else {
      task.blockedReason = '';
    }

    const prevStatus = task.status;
    task.status = targetStatus;

    task.history.push({
      action: `Status Changed to ${targetStatus}`,
      performedBy: currentUserId,
      performedByName: currentUserName,
      fromValue: prevStatus,
      toValue: targetStatus,
      note: notes || blockedReason || `Status changed from "${prevStatus}" to "${targetStatus}"`,
      timestamp: new Date(),
    });

    await task.save();
    return task;
  }

  // ── 7. UPDATE PROGRESS ──
  static async updateProgress(id, progress, currentUser) {
    const task = await getAuthorizedTask(id, currentUser);

    const numProgress = Math.min(100, Math.max(0, Number(progress) || 0));
    task.progress = numProgress;
    task.progressMode = 'manual';

    if (numProgress === 100 && task.status !== 'Completed') {
      task.status = 'Completed';
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.history.push({
      action: `Progress Updated to ${numProgress}%`,
      performedBy: currentUserId,
      performedByName: currentUserName,
      toValue: `${numProgress}%`,
      note: `Progress manually updated to ${numProgress}%`,
      timestamp: new Date(),
    });

    await task.save();
    return task;
  }

  // ── 8. SUBTASK OPERATIONS ──
  static async addSubtask(taskId, data, currentUser) {
    if (!data.title?.trim()) throw createValidationError('Subtask title is required');
    const task = await getAuthorizedTask(taskId, currentUser);

    let assignedToName = '';
    if (data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo)) {
      const uDoc = await User.findById(data.assignedTo).select('firstName lastName name');
      assignedToName = uDoc ? `${uDoc.firstName || ''} ${uDoc.lastName || ''}`.trim() || uDoc.name : '';
    }

    const subtask = {
      subtaskId: `SUB-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      title: data.title.trim(),
      assignedTo: data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo) ? data.assignedTo : null,
      assignedToName,
      status: data.status || 'To Do',
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      weight: Number(data.weight) || 1,
      completedAt: data.status === 'Completed' ? new Date() : null,
    };

    task.subtasks.push(subtask);
    task.progressMode = 'calculated';
    await task.save();
    return task;
  }

  static async updateSubtask(taskId, subtaskId, data, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const st = (task.subtasks || []).find((s) => s.subtaskId === subtaskId);
    if (!st) throw createNotFoundError('Subtask not found');

    if (data.title) st.title = data.title.trim();
    if (data.status) {
      st.status = data.status;
      if (data.status === 'Completed') st.completedAt = new Date();
      else st.completedAt = null;
    }
    if (data.dueDate !== undefined) st.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    if (data.weight !== undefined) st.weight = Number(data.weight) || 1;

    task.progressMode = 'calculated';
    await task.save();
    return task;
  }

  static async deleteSubtask(taskId, subtaskId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const idx = (task.subtasks || []).findIndex((s) => s.subtaskId === subtaskId);
    if (idx === -1) throw createNotFoundError('Subtask not found');

    task.subtasks.splice(idx, 1);
    task.progressMode = 'calculated';
    await task.save();
    return task;
  }

  // ── 9. CHECKLIST OPERATIONS ──
  static async addChecklistItem(taskId, data, currentUser) {
    if (!data.text?.trim()) throw createValidationError('Checklist item text is required');
    const task = await getAuthorizedTask(taskId, currentUser);

    task.checklist.push({
      itemId: `CHK-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      text: data.text.trim(),
      completed: false,
      completedAt: null,
    });

    task.progressMode = 'calculated';
    await task.save();
    return task;
  }

  static async toggleChecklistItem(taskId, itemId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const item = (task.checklist || []).find((c) => c.itemId === itemId);
    if (!item) throw createNotFoundError('Checklist item not found');

    item.completed = !item.completed;
    item.completedAt = item.completed ? new Date() : null;

    task.progressMode = 'calculated';
    await task.save();
    return task;
  }

  static async deleteChecklistItem(taskId, itemId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const idx = (task.checklist || []).findIndex((c) => c.itemId === itemId);
    if (idx === -1) throw createNotFoundError('Checklist item not found');

    task.checklist.splice(idx, 1);
    task.progressMode = 'calculated';
    await task.save();
    return task;
  }

  // ── 10. MEMBER PROGRESS (TEAM & DEPT) ──
  static async updateMemberProgress(taskId, memberUserId, status, progress, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const member = (task.memberResponsibilities || []).find((m) => String(m.user) === String(memberUserId));
    if (!member) throw createNotFoundError('Member responsibility not found for this user');

    if (status) {
      member.status = status;
      if (status === 'Completed') member.completedAt = new Date();
    }
    if (progress !== undefined) {
      member.progress = Math.min(100, Math.max(0, Number(progress) || 0));
    }

    // Recalculate average progress across member responsibilities
    if (task.memberResponsibilities.length > 0) {
      const avg = task.memberResponsibilities.reduce((acc, m) => acc + (m.progress || 0), 0) / task.memberResponsibilities.length;
      task.progress = Math.round(avg);
      if (task.progress === 100 && task.status !== 'Completed') task.status = 'Completed';
    }

    await task.save();
    return task;
  }

  // ── 11. TIME LOGGING ──
  static async addTimeLog(taskId, data, currentUser) {
    const duration = Number(data.durationHours);
    if (!duration || duration <= 0) throw createValidationError('Valid work duration in hours is required');

    const task = await getAuthorizedTask(taskId, currentUser);

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.timeLogs.push({
      logId: `LOG-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      user: currentUserId,
      userName: currentUserName,
      durationHours: duration,
      workDate: data.workDate ? new Date(data.workDate) : new Date(),
      description: data.description ? data.description.trim() : '',
      loggedAt: new Date(),
    });

    task.totalLoggedHours = (task.timeLogs || []).reduce((sum, l) => sum + (Number(l.durationHours) || 0), 0);

    task.history.push({
      action: 'Time Logged',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Logged ${duration} hour(s) of work. Description: ${data.description || 'None'}`,
      timestamp: new Date(),
    });

    await task.save();
    return task;
  }

  static async deleteTimeLog(taskId, logId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const idx = (task.timeLogs || []).findIndex((l) => l.logId === logId);
    if (idx === -1) throw createNotFoundError('Time log not found');

    task.timeLogs.splice(idx, 1);
    task.totalLoggedHours = (task.timeLogs || []).reduce((sum, l) => sum + (Number(l.durationHours) || 0), 0);
    await task.save();
    return task;
  }

  // ── 12. REVIEW WORKFLOW ──
  static async submitForReview(taskId, data, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.status = 'In Review';
    task.reviewRequestedAt = new Date();
    task.reviewDecision = 'Pending';
    task.reviewNotes = data.notes || 'Submitted for review';

    task.history.push({
      action: 'Submitted for Review',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Task submitted for review. Notes: ${data.notes || 'None'}`,
      timestamp: new Date(),
    });

    await task.save();
    return task;
  }

  static async reviewTask(taskId, data, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const { decision, notes } = data;
    if (!['Approved', 'Changes Requested', 'Rejected'].includes(decision)) {
      throw createValidationError('Decision must be "Approved", "Changes Requested", or "Rejected"');
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.reviewedBy = currentUserId;
    task.reviewedByName = currentUserName;
    task.reviewedAt = new Date();
    task.reviewDecision = decision;
    task.reviewNotes = notes || '';

    if (decision === 'Approved') {
      task.status = 'Completed';
      task.progress = 100;
    } else if (decision === 'Rejected') {
      task.status = 'Blocked';
      task.blockedReason = notes || 'Rejected during manager review';
    } else {
      task.status = 'In Progress';
    }

    task.history.push({
      action: `Review Decision: ${decision}`,
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Review decision: ${decision}. Notes: ${notes || 'None'}`,
      timestamp: new Date(),
    });

    await task.save();
    return task;
  }

  // ── 13. COMMENTS & ATTACHMENTS ──
  static async addComment(taskId, data, currentUser) {
    if (!data.content?.trim()) throw createValidationError('Comment content is required');
    const task = await getAuthorizedTask(taskId, currentUser);

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.comments.push({
      commentId: `CMT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      user: currentUserId,
      userName: currentUserName,
      userAvatar: currentUser.avatar || '',
      content: data.content.trim(),
      isInternal: Boolean(data.isInternal),
      createdAt: new Date(),
    });

    await task.save();
    return task;
  }

  static async addAttachment(taskId, data, currentUser) {
    if (!data.name?.trim()) throw createValidationError('Attachment name is required');
    const task = await getAuthorizedTask(taskId, currentUser);

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.attachments.push({
      attachmentId: `ATT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      name: data.name.trim(),
      url: data.url || '',
      size: Number(data.size) || 1024,
      type: data.type || 'File',
      uploadedBy: currentUserId,
      uploadedByName: currentUserName,
      uploadedAt: new Date(),
    });

    task.history.push({
      action: 'Attachment Uploaded',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Attached file: ${data.name.trim()}`,
      timestamp: new Date(),
    });

    await task.save();
    return task;
  }

  static async deleteAttachment(taskId, attachmentId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const idx = (task.attachments || []).findIndex((a) => a.attachmentId === attachmentId);
    if (idx === -1) throw createNotFoundError('Attachment not found');

    const removed = task.attachments.splice(idx, 1)[0];
    await task.save();
    return task;
  }

  // ── 14. DUPLICATE, ARCHIVE, RESTORE, DELETE ──
  static async duplicateTask(taskId, currentUser) {
    const source = await getAuthorizedTask(taskId, currentUser, { lean: true });

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    const count = await Task.countDocuments();
    const year = new Date().getFullYear();
    const newTaskId = `TSK-${year}-${String(count + 1).padStart(4, '0')}`;

    const cloned = new Task({
      ...source,
      _id: undefined,
      taskId: newTaskId,
      title: `${source.title} (Copy)`,
      status: 'To Do',
      progress: 0,
      timeLogs: [],
      totalLoggedHours: 0,
      comments: [],
      history: [
        {
          action: 'Task Duplicated',
          performedBy: currentUserId,
          performedByName: currentUserName,
          note: `Duplicated from ${source.taskId || source.title}`,
          timestamp: new Date(),
        },
      ],
      createdBy: currentUserId,
      createdByName: currentUserName,
      isArchived: false,
    });

    await cloned.save();
    return cloned;
  }

  static async archiveTask(taskId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    task.isArchived = true;
    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.history.push({
      action: 'Task Archived',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: 'Task moved to archive',
      timestamp: new Date(),
    });

    await task.save();
    return { success: true, message: 'Task archived successfully' };
  }

  static async restoreTask(taskId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    task.isArchived = false;
    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.history.push({
      action: 'Task Restored',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: 'Task restored from archive',
      timestamp: new Date(),
    });

    await task.save();
    return task;
  }

  static async deleteTask(taskId, isHard = false, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    if (isHard === true || isHard === 'true') {
      const uid = extractId(currentUser?.userId || currentUser?._id);
      if (!isUserPrivileged(currentUser) && extractId(task.createdBy) !== uid) {
        throw createForbiddenError('Only the task creator, HR, or Admin can permanently delete a task');
      }
      await Task.findByIdAndDelete(taskId);
      return { success: true, message: 'Task permanently deleted' };
    }

    return this.archiveTask(taskId, currentUser);
  }

  // ── 15. BULK OPERATIONS ──
  static async bulkOperations(data, currentUser) {
    const { action, taskIds, status, priority, assigneeId } = data;
    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      throw createValidationError('No task IDs provided');
    }

    const validIds = taskIds.filter((tid) => mongoose.Types.ObjectId.isValid(tid));
    if (validIds.length !== taskIds.length) {
      throw createValidationError('Invalid task ID in bulk selection');
    }
    if (!isUserPrivileged(currentUser)) {
      const matched = await Task.find({ _id: { $in: validIds } }).lean();
      if (matched.length !== validIds.length || matched.some((t) => !canAccessTask(t, currentUser))) {
        throw createForbiddenError('Access denied: You can only bulk-modify tasks you own or are assigned to');
      }
    }

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    if (action === 'update_status') {
      if (!status) throw createValidationError('Status is required for bulk status update');
      await Task.updateMany(
        { _id: { $in: taskIds } },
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
      return { count: taskIds.length, message: `Updated status for ${taskIds.length} tasks` };
    }

    if (action === 'update_priority') {
      if (!priority) throw createValidationError('Priority is required for bulk priority update');
      await Task.updateMany(
        { _id: { $in: taskIds } },
        {
          $set: { priority },
          $push: {
            history: {
              action: `Bulk Priority Update to ${priority}`,
              performedBy: currentUserId,
              performedByName: currentUserName,
              note: `Bulk updated priority to ${priority}`,
              timestamp: new Date(),
            },
          },
        }
      );
      return { count: taskIds.length, message: `Updated priority for ${taskIds.length} tasks` };
    }

    if (action === 'reassign') {
      if (!assigneeId || !mongoose.Types.ObjectId.isValid(assigneeId)) {
        throw createValidationError('Valid assignee ID required');
      }
      const uDoc = await User.findById(assigneeId).select('firstName lastName name');
      const assigneeName = uDoc ? `${uDoc.firstName || ''} ${uDoc.lastName || ''}`.trim() || uDoc.name : 'User';

      await Task.updateMany(
        { _id: { $in: taskIds } },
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
      return { count: taskIds.length, message: `Reassigned ${taskIds.length} tasks to ${assigneeName}` };
    }

    if (action === 'archive') {
      await Task.updateMany(
        { _id: { $in: taskIds } },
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
      return { count: taskIds.length, message: `Archived ${taskIds.length} tasks` };
    }

    throw createValidationError('Invalid bulk action');
  }

  // ── 16. ESCALATION MANAGEMENT ──
  static async escalateTask(taskId, data = {}, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const reason = String(data.reason || '').trim();
    if (!reason) throw createValidationError('Escalation reason is required');

    const level = ['L1', 'L2', 'L3'].includes(data.level) ? data.level : 'L1';
    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    let escalatedToId = null;
    let escalatedToName = '';
    if (data.escalatedTo && mongoose.Types.ObjectId.isValid(data.escalatedTo)) {
      const targetUser = await User.findById(data.escalatedTo).select('firstName lastName name email').lean();
      if (targetUser) {
        escalatedToId = targetUser._id;
        escalatedToName = `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() || targetUser.name || targetUser.email;
      }
    }

    task.escalation = {
      isEscalated: true,
      level,
      reason,
      escalatedTo: escalatedToId,
      escalatedToName,
      escalatedBy: currentUserId,
      escalatedByName: currentUserName,
      escalatedAt: new Date(),
      resolvedAt: null,
      resolvedBy: null,
      resolvedByName: '',
      resolutionNotes: '',
    };

    if (!['Urgent', 'Critical'].includes(task.priority)) {
      task.priority = 'Critical';
    }

    task.history.push({
      action: `Escalated (${level})`,
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `Escalated${escalatedToName ? ` to ${escalatedToName}` : ''}: ${reason}`,
      timestamp: new Date(),
    });

    await task.save();
    return this.getTaskById(taskId, currentUser);
  }

  static async resolveEscalation(taskId, data = {}, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';
    const notes = String(data.resolutionNotes || data.notes || 'Escalation resolved').trim();

    task.escalation = {
      ...(task.escalation?.toObject ? task.escalation.toObject() : task.escalation || {}),
      isEscalated: false,
      resolvedAt: new Date(),
      resolvedBy: currentUserId,
      resolvedByName: currentUserName,
      resolutionNotes: notes,
    };

    task.history.push({
      action: 'Escalation Resolved',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: notes,
      timestamp: new Date(),
    });

    await task.save();
    return this.getTaskById(taskId, currentUser);
  }

  // ── 17. DEPENDENCY MANAGEMENT ──
  static async addDependency(taskId, data = {}, currentUser) {
    const { dependsOnTaskId, dependencyType = 'Blocks' } = data;
    if (!dependsOnTaskId || !mongoose.Types.ObjectId.isValid(dependsOnTaskId)) {
      throw createValidationError('Valid dependent task ID is required');
    }
    if (String(dependsOnTaskId) === String(taskId)) {
      throw createValidationError('A task cannot depend on itself');
    }

    const [task, depTask] = await Promise.all([
      Task.findById(taskId),
      Task.findById(dependsOnTaskId).select('taskId title status'),
    ]);
    if (!task) throw createNotFoundError('Task not found');
    assertTaskAccess(task, currentUser);
    if (!depTask) throw createNotFoundError('Referenced dependency task not found');

    const exists = (task.dependencies || []).some(
      (d) => String(d.dependsOnTaskId) === String(dependsOnTaskId)
    );
    if (exists) {
      throw createValidationError('This task dependency already exists');
    }

    const validType = ['Blocks', 'Blocked By', 'Related'].includes(dependencyType) ? dependencyType : 'Blocks';
    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    task.dependencies.push({
      dependsOnTaskId: depTask._id,
      taskTitle: depTask.title,
      dependencyType: validType,
      status: depTask.status,
    });

    task.history.push({
      action: 'Dependency Added',
      performedBy: currentUserId,
      performedByName: currentUserName,
      note: `${validType}: ${depTask.taskId || ''} ${depTask.title}`,
      timestamp: new Date(),
    });

    await task.save();
    return this.getTaskById(taskId, currentUser);
  }

  static async removeDependency(taskId, dependsOnTaskId, currentUser) {
    const task = await getAuthorizedTask(taskId, currentUser);

    const currentUserId = currentUser.userId || currentUser._id;
    const currentUserName = `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.name || currentUser.email || 'User';

    const beforeCount = (task.dependencies || []).length;
    task.dependencies = (task.dependencies || []).filter(
      (d) => String(d.dependsOnTaskId) !== String(dependsOnTaskId)
    );
    if (task.dependencies.length !== beforeCount) {
      task.history.push({
        action: 'Dependency Removed',
        performedBy: currentUserId,
        performedByName: currentUserName,
        note: `Removed dependency ${dependsOnTaskId}`,
        timestamp: new Date(),
      });
      await task.save();
    }
    return this.getTaskById(taskId, currentUser);
  }

  // ── 18. WORKLOAD & PRODUCTIVITY ANALYTICS (REAL MONGODB AGGREGATION) ──
  static async getWorkloadAnalytics(query = {}, currentUser = null) {
    const now = new Date();
    const baseFilter = { isArchived: { $ne: true } };
    if (query.department && query.department !== 'All') {
      baseFilter.department = query.department;
    }
    const filter = mergeTaskFilters(baseFilter, buildTaskVisibilityFilter(currentUser));
    const userFilter = { isActive: { $ne: false } };
    if (!isUserPrivileged(currentUser)) {
      const dept = effectiveDepartment(currentUser);
      if (dept) {
        userFilter.$or = [
          { department: { $regex: new RegExp(`^${escapeRegex(dept)}$`, 'i') } },
          { 'jobDetails.department': { $regex: new RegExp(`^${escapeRegex(dept)}$`, 'i') } },
        ];
      } else {
        userFilter._id = currentUser.userId || currentUser._id;
      }
    }

    const [tasks, activeUsers] = await Promise.all([
      Task.find(filter)
        .populate('assignedTo', 'firstName lastName email department designation')
        .populate('projectId', 'name')
        .lean(),
      User.find(userFilter)
        .select('firstName lastName email department designation jobDetails.department jobDetails.designation')
        .lean(),
    ]);

    const deptMap = new Map();
    const empMap = new Map();

    // Seed active employees so unassigned/available capacity is visible
    for (const u of activeUsers) {
      const uid = String(u._id);
      const dept = u.department || u.jobDetails?.department || 'General';
      if (query.department && query.department !== 'All' && dept !== query.department) continue;
      empMap.set(uid, {
        userId: uid,
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        email: u.email,
        department: dept,
        designation: u.designation || u.jobDetails?.designation || 'Employee',
        total: 0,
        active: 0,
        toDo: 0,
        inProgress: 0,
        inReview: 0,
        completed: 0,
        blocked: 0,
        overdue: 0,
        escalated: 0,
        loggedHours: 0,
        estimatedHours: 0,
      });
    }

    let totalActive = 0;
    let overdueCount = 0;
    let blockedCount = 0;
    let escalatedCount = 0;
    let totalLoggedHours = 0;
    let totalEstimatedHours = 0;
    const escalatedTasks = [];

    for (const t of tasks) {
      const deptName = t.department || t.assignedTo?.[0]?.department || 'General';
      const isClosed = ['Completed', 'Cancelled'].includes(t.status);
      const isOverdue = Boolean(t.dueDate && new Date(t.dueDate) < now && !isClosed);
      const isEscalated = Boolean(t.escalation?.isEscalated && !isClosed);
      const logged = Number(t.totalLoggedHours) || 0;
      const estimated = Number(t.estimatedEffort) || 0;

      if (!isClosed) totalActive++;
      if (isOverdue) overdueCount++;
      if (t.status === 'Blocked') blockedCount++;
      if (isEscalated) {
        escalatedCount++;
        escalatedTasks.push({
          _id: t._id,
          taskId: t.taskId || `TSK-${String(t._id).slice(-6)}`,
          title: t.title,
          department: deptName,
          assignedToName: t.assignedToName || 'Unassigned',
          priority: t.priority,
          status: t.status,
          dueDate: t.dueDate,
          isOverdue,
          escalation: t.escalation,
        });
      }
      totalLoggedHours += logged;
      totalEstimatedHours += estimated;

      if (!deptMap.has(deptName)) {
        deptMap.set(deptName, {
          department: deptName,
          total: 0,
          active: 0,
          toDo: 0,
          inProgress: 0,
          inReview: 0,
          completed: 0,
          blocked: 0,
          overdue: 0,
          escalated: 0,
          loggedHours: 0,
          estimatedHours: 0,
        });
      }
      const dRec = deptMap.get(deptName);
      dRec.total++;
      if (!isClosed) dRec.active++;
      if (['To Do', 'Pending'].includes(t.status)) dRec.toDo++;
      else if (t.status === 'In Progress') dRec.inProgress++;
      else if (t.status === 'In Review') dRec.inReview++;
      else if (t.status === 'Completed') dRec.completed++;
      else if (t.status === 'Blocked') dRec.blocked++;
      if (isOverdue) dRec.overdue++;
      if (isEscalated) dRec.escalated++;
      dRec.loggedHours += logged;
      dRec.estimatedHours += estimated;

      const assignees = Array.isArray(t.assignedTo) ? t.assignedTo : [];
      for (const a of assignees) {
        const uid = String(a?._id || a);
        if (!uid) continue;
        if (!empMap.has(uid)) {
          empMap.set(uid, {
            userId: uid,
            name: a?.firstName ? `${a.firstName} ${a.lastName || ''}`.trim() : (t.assignedToName || 'Employee'),
            email: a?.email || '',
            department: a?.department || deptName,
            designation: a?.designation || 'Employee',
            total: 0,
            active: 0,
            toDo: 0,
            inProgress: 0,
            inReview: 0,
            completed: 0,
            blocked: 0,
            overdue: 0,
            escalated: 0,
            loggedHours: 0,
            estimatedHours: 0,
          });
        }
        const eRec = empMap.get(uid);
        eRec.total++;
        if (!isClosed) eRec.active++;
        if (['To Do', 'Pending'].includes(t.status)) eRec.toDo++;
        else if (t.status === 'In Progress') eRec.inProgress++;
        else if (t.status === 'In Review') eRec.inReview++;
        else if (t.status === 'Completed') eRec.completed++;
        else if (t.status === 'Blocked') eRec.blocked++;
        if (isOverdue) eRec.overdue++;
        if (isEscalated) eRec.escalated++;
        eRec.loggedHours += Math.round((logged / Math.max(1, assignees.length)) * 10) / 10;
        eRec.estimatedHours += Math.round((estimated / Math.max(1, assignees.length)) * 10) / 10;
      }
    }

    const departmentSummary = [...deptMap.values()]
      .map((d) => ({
        ...d,
        loggedHours: Math.round(d.loggedHours * 10) / 10,
        estimatedHours: Math.round(d.estimatedHours * 10) / 10,
        completionRate: d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0,
      }))
      .sort((a, b) => b.active - a.active || b.total - a.total);

    const employeeWorkload = [...empMap.values()]
      .map((e) => {
        const completionRate = e.total > 0 ? Math.round((e.completed / e.total) * 100) : 0;
        const utilizationStatus =
          e.active >= 6 || e.overdue >= 2 ? 'Overloaded' : e.active >= 2 ? 'Balanced' : 'Available';
        return {
          ...e,
          loggedHours: Math.round(e.loggedHours * 10) / 10,
          estimatedHours: Math.round(e.estimatedHours * 10) / 10,
          completionRate,
          utilizationStatus,
        };
      })
      .sort((a, b) => b.active - a.active || b.total - a.total);

    const totalTasks = tasks.length;
    const totalCompleted = tasks.filter((t) => t.status === 'Completed').length;

    return {
      summary: {
        totalTasks,
        totalActive,
        totalCompleted,
        overdueCount,
        blockedCount,
        escalatedCount,
        totalLoggedHours: Math.round(totalLoggedHours * 10) / 10,
        totalEstimatedHours: Math.round(totalEstimatedHours * 10) / 10,
        avgCompletionRate: totalTasks > 0 ? Math.round((totalCompleted / totalTasks) * 100) : 0,
      },
      departmentSummary,
      employeeWorkload,
      escalatedTasks,
    };
  }
}

export default TaskService;
