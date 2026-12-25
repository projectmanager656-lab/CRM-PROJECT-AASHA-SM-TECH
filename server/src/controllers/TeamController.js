import mongoose from 'mongoose';
import Team from '../models/Team.js';
import Department from '../models/Department.js';
import User from '../models/User.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Attendance from '../models/Attendance.js';
import PerformanceReview from '../models/PerformanceReview.js';
import Target from '../models/Target.js';
import EmployeeHistory from '../models/EmployeeHistory.js';
import AccessAudit from '../models/AccessAudit.js';
import { successResponse, createdResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createNotFoundError, createValidationError } from '../utils/apiError.js';

const getActorName = (user = {}) =>
  [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
  user.name ||
  user.email ||
  'Admin';

const getUserDisplayName = (u = {}) =>
  u.personalInfo?.fullName?.trim() ||
  [u.firstName, u.lastName].filter(Boolean).join(' ').trim() ||
  u.email ||
  'Employee';

const getEffectiveDept = (u = {}) =>
  String(u.jobDetails?.department || u.department || '').trim();

const matchesDeptName = (a = '', b = '') =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

const isTaskAssignedToUser = (task, userId) => {
  if (!task?.assignedTo) return false;
  const target = String(userId);
  if (Array.isArray(task.assignedTo)) {
    return task.assignedTo.some((a) => String(a?._id || a) === target);
  }
  return String(task.assignedTo?._id || task.assignedTo) === target;
};

const writeAudit = async ({ employeeId, employeeName, department, action, reason, reqUser }) => {
  try {
    await AccessAudit.create({
      employee: employeeId || reqUser?._id || reqUser?.userId,
      employeeName: employeeName || 'Team Operation',
      department: department || 'All',
      action,
      moduleKey: 'departments',
      moduleName: 'Department & Team Operations',
      reason: reason || action,
      performedBy: reqUser?._id || reqUser?.userId || null,
      performedByName: getActorName(reqUser),
    });
  } catch {
    // Non-blocking audit log
  }
};

export const TeamController = {
  // 1. List Teams with Real Live Operational Metrics
  listTeams: asyncHandler(async (req, res) => {
    const { departmentId, departmentName, status, teamLead, search } = req.query;
    const filter = {};

    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      filter.department = departmentId;
    }
    if (departmentName) {
      filter.departmentName = { $regex: `^${String(departmentName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
    }
    if (status && status !== 'All') {
      filter.status = status;
    }
    if (teamLead && mongoose.Types.ObjectId.isValid(teamLead)) {
      filter.teamLead = teamLead;
    }
    if (search) {
      const s = String(search).trim();
      filter.$or = [
        { name: { $regex: s, $options: 'i' } },
        { code: { $regex: s, $options: 'i' } },
        { departmentName: { $regex: s, $options: 'i' } },
        { focusArea: { $regex: s, $options: 'i' } },
      ];
    }

    const teams = await Team.find(filter)
      .populate('department', 'name code status')
      .populate('teamLead', 'firstName lastName email designation personalInfo jobDetails isActive')
      .populate('members.user', 'firstName lastName email designation personalInfo jobDetails isActive employmentStatus')
      .sort({ createdAt: -1 })
      .lean();

    if (teams.length === 0) {
      return res.json(successResponse([], 'Teams retrieved successfully'));
    }

    const teamIds = teams.map((t) => t._id);
    const teamNames = teams.map((t) => t.name);

    const [projects, tasks] = await Promise.all([
      Project.find({
        isArchived: { $ne: true },
        $or: [{ teamId: { $in: teamIds } }, { teamName: { $in: teamNames } }],
      })
        .select('name status health progress teamId teamName department dueDate')
        .lean(),
      Task.find({
        isArchived: { $ne: true },
        $or: [{ teamId: { $in: teamIds } }, { teamName: { $in: teamNames } }],
      })
        .select('title status priority progress dueDate teamId teamName totalLoggedHours assignedTo')
        .lean(),
    ]);

    const now = new Date();
    const enriched = teams.map((team) => {
      const tIdStr = String(team._id);
      const tProjects = projects.filter(
        (p) =>
          (p.teamId && String(p.teamId) === tIdStr) ||
          (p.teamName && matchesDeptName(p.teamName, team.name) && matchesDeptName(p.department, team.departmentName))
      );
      const tTasks = tasks.filter(
        (tk) =>
          (tk.teamId && String(tk.teamId) === tIdStr) ||
          (tk.teamName && matchesDeptName(tk.teamName, team.name))
      );

      const completedTasks = tTasks.filter((tk) => tk.status === 'Completed').length;
      const pendingTasks = tTasks.filter((tk) => !['Completed', 'Cancelled'].includes(tk.status)).length;
      const overdueTasks = tTasks.filter(
        (tk) => !['Completed', 'Cancelled'].includes(tk.status) && tk.dueDate && new Date(tk.dueDate) < now
      ).length;
      const activeProjects = tTasks.length >= 0 ? tProjects.filter((p) => !['Completed', 'Cancelled', 'Archived'].includes(p.status)).length : 0;
      const delayedProjects = tProjects.filter(
        (p) => p.health === 'Delayed' || (!['Completed', 'Cancelled'].includes(p.status) && p.dueDate && new Date(p.dueDate) < now)
      ).length;
      const productivityRate = tTasks.length > 0 ? Math.round((completedTasks / tTasks.length) * 100) : (tProjects.length > 0 ? Math.round(tProjects.reduce((s, p) => s + (p.progress || 0), 0) / tProjects.length) : 0);

      const validMembers = (team.members || []).filter((m) => m.user);
      const avgAllocation = validMembers.length
        ? Math.round(validMembers.reduce((sum, m) => sum + (Number(m.allocationPct) || 0), 0) / validMembers.length)
        : 0;

      return {
        ...team,
        memberCount: validMembers.length,
        activeMembersCount: validMembers.filter((m) => m.user?.isActive !== false).length,
        avgAllocationPct: avgAllocation,
        projectsCount: tProjects.length,
        activeProjectsCount: activeProjects,
        delayedProjectsCount: delayedProjects,
        tasksCount: tTasks.length,
        pendingTasksCount: pendingTasks,
        completedTasksCount: completedTasks,
        overdueTasksCount: overdueTasks,
        productivityRate,
        goalsCount: (team.goals || []).length,
      };
    });

    res.json(successResponse(enriched, 'Teams retrieved successfully'));
  }),

  // 2. Create Team Inside Department
  createTeam: asyncHandler(async (req, res) => {
    const {
      name,
      code,
      description = '',
      focusArea = '',
      departmentId,
      departmentName,
      teamLead,
      status = 'Active',
      capacity = 10,
      members = [],
    } = req.body;

    const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) throw createValidationError('Team name is required');

    let dept = null;
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      dept = await Department.findById(departmentId);
    } else if (departmentName) {
      dept = await Department.findOne({
        name: { $regex: `^${String(departmentName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
      });
    }
    if (!dept) throw createNotFoundError('Target department not found');

    // Duplicate team name check inside department
    const dupName = await Team.findOne({
      department: dept._id,
      name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (dupName) {
      throw createValidationError(`Team "${cleanName}" already exists in ${dept.name}`);
    }

    const cleanCode = code ? String(code).trim().toUpperCase() : '';
    if (cleanCode) {
      const dupCode = await Team.findOne({ code: cleanCode });
      if (dupCode) throw createValidationError(`Team code "${cleanCode}" is already in use`);
    }

    // Validate team lead belongs to this department (or unassigned)
    let leadUser = null;
    if (teamLead) {
      if (!mongoose.Types.ObjectId.isValid(teamLead)) {
        throw createValidationError('Invalid Team Leader selected');
      }
      leadUser = await User.findById(teamLead);
      if (!leadUser) throw createNotFoundError('Selected Team Leader not found');
      const leadDept = getEffectiveDept(leadUser);
      if (leadDept && !matchesDeptName(leadDept, dept.name)) {
        throw createValidationError(
          `${getUserDisplayName(leadUser)} belongs to ${leadDept}. Transfer employee to ${dept.name} first before assigning as Team Leader.`
        );
      }
      if (!leadDept) {
        leadUser.department = dept.name;
        if (!leadUser.jobDetails) leadUser.jobDetails = {};
        leadUser.jobDetails.department = dept.name;
        await leadUser.save();
      }
    }

    // Validate members & prevent duplicates / cross-department leaks
    const memberEntries = [];
    const seenIds = new Set();

    const addValidatedMember = async (userId, role = 'Member', allocationPct = 100) => {
      if (!userId) return;
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw createValidationError('Invalid member user ID');
      }
      const idStr = String(userId);
      if (seenIds.has(idStr)) return;

      const u = await User.findById(userId);
      if (!u) throw createNotFoundError('Selected member not found');
      const uDept = getEffectiveDept(u);
      if (uDept && !matchesDeptName(uDept, dept.name)) {
        throw createValidationError(
          `${getUserDisplayName(u)} belongs to ${uDept}. Transfer employee to ${dept.name} first.`
        );
      }
      if (!uDept) {
        u.department = dept.name;
        if (!u.jobDetails) u.jobDetails = {};
        u.jobDetails.department = dept.name;
        await u.save();
      }
      seenIds.add(idStr);
      memberEntries.push({
        user: u._id,
        role,
        allocationPct: Math.min(100, Math.max(0, Number(allocationPct) || 100)),
        reportingTo: leadUser && String(leadUser._id) !== idStr ? leadUser._id : null,
      });
    };

    if (leadUser) {
      await addValidatedMember(leadUser._id, 'Team Leader', 100);
    }

    if (Array.isArray(members)) {
      for (const item of members) {
        if (typeof item === 'string') {
          await addValidatedMember(item, 'Member', 100);
        } else if (item?.user) {
          await addValidatedMember(item.user, item.role || 'Member', item.allocationPct ?? 100);
        }
      }
    }

    const actorName = getActorName(req.user);
    const team = await Team.create({
      name: cleanName,
      code: cleanCode || undefined,
      description: String(description || '').trim(),
      focusArea: String(focusArea || '').trim(),
      department: dept._id,
      departmentName: dept.name,
      teamLead: leadUser?._id || null,
      status: ['Active', 'Inactive', 'Archived'].includes(status) ? status : 'Active',
      capacity: Math.max(1, Number(capacity) || 10),
      members: memberEntries,
      createdBy: req.user?._id || req.user?.userId || null,
      history: [
        {
          action: 'TEAM_CREATED',
          performedBy: req.user?._id || req.user?.userId || null,
          performedByName: actorName,
          details: `Created team "${cleanName}" in ${dept.name} with ${memberEntries.length} member(s)${leadUser ? ` led by ${getUserDisplayName(leadUser)}` : ''}`,
        },
      ],
    });

    // Sync User.jobDetails.team & reportingManager
    const memberUserIds = memberEntries.map((m) => m.user);
    if (memberUserIds.length > 0) {
      await User.updateMany(
        { _id: { $in: memberUserIds } },
        {
          $set: {
            'jobDetails.team': team.name,
            ...(leadUser ? { 'jobDetails.reportingManager': getUserDisplayName(leadUser) } : {}),
          },
        }
      );
      if (leadUser) {
        await User.findByIdAndUpdate(leadUser._id, {
          $set: { 'jobDetails.team': team.name },
        });
      }
    }

    await writeAudit({
      employeeId: leadUser?._id,
      employeeName: team.name,
      department: dept.name,
      action: 'TEAM_CREATED',
      reason: `Team "${team.name}" (${team.code}) created inside ${dept.name}`,
      reqUser: req.user,
    });

    const populated = await Team.findById(team._id)
      .populate('department', 'name code status')
      .populate('teamLead', 'firstName lastName email designation personalInfo')
      .populate('members.user', 'firstName lastName email designation personalInfo isActive')
      .lean();

    res.status(201).json(createdResponse(populated, `Team "${team.name}" created successfully`));
  }),

  // 3. Dedicated Team Workspace Bundle
  getTeamWorkspace: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(teamId)) {
      throw createValidationError('Invalid Team ID');
    }

    const team = await Team.findById(teamId)
      .populate('department', 'name code description status manager budget location')
      .populate('teamLead', 'firstName lastName email phone designation personalInfo jobDetails isActive')
      .populate('members.user', 'firstName lastName email phone designation role employmentStatus personalInfo jobDetails isActive createdAt')
      .populate('members.reportingTo', 'firstName lastName email designation')
      .lean();

    if (!team) throw createNotFoundError('Team not found');

    const deptName = team.departmentName || team.department?.name || '';
    const today = new Date().toISOString().slice(0, 10);

    const memberIds = (team.members || [])
      .filter((m) => m.user)
      .map((m) => m.user._id);

    const [
      deptEmployees,
      otherTeams,
      teamProjects,
      deptProjects,
      teamTasks,
      deptTasks,
      attendanceToday,
      reviews,
      targets,
    ] = await Promise.all([
      User.find({
        role: 'employee',
        $or: [{ department: deptName }, { 'jobDetails.department': deptName }],
      })
        .select('firstName lastName email phone designation employmentStatus isActive personalInfo jobDetails')
        .sort({ firstName: 1 })
        .lean(),

      Team.find({ _id: { $ne: team._id }, status: { $ne: 'Archived' } })
        .select('name code department departmentName status members teamLead')
        .populate('teamLead', 'firstName lastName email')
        .lean(),

      Project.find({
        isArchived: { $ne: true },
        $or: [
          { teamId: team._id },
          ...(team.name ? [{ teamName: team.name, department: deptName }] : []),
        ],
      })
        .sort({ createdAt: -1 })
        .lean(),

      Project.find({
        isArchived: { $ne: true },
        department: deptName,
      })
        .select('name projectId status health progress priority dueDate teamId teamName')
        .sort({ createdAt: -1 })
        .lean(),

      Task.find({
        isArchived: { $ne: true },
        $or: [
          { teamId: team._id },
          ...(team.name ? [{ teamName: team.name, department: deptName }] : []),
          ...(memberIds.length ? [{ assignedTo: { $in: memberIds }, department: deptName }] : []),
        ],
      })
        .populate('assignedTo', 'firstName lastName email designation')
        .populate('projectId', 'name projectId')
        .sort({ createdAt: -1 })
        .lean(),

      Task.find({
        isArchived: { $ne: true },
        department: deptName,
        teamId: null,
      })
        .select('taskId title status priority dueDate assignedTo projectId')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),

      memberIds.length
        ? Attendance.find({ date: today, user: { $in: memberIds } }).lean()
        : Promise.resolve([]),

      memberIds.length
        ? PerformanceReview.find({ user: { $in: memberIds } })
            .select('user reviewCycle reviewPeriod overallRating status reviewDate')
            .sort({ reviewDate: -1 })
            .lean()
        : Promise.resolve([]),

      Target.find({
        isArchived: { $ne: true },
        department: deptName,
        $or: [{ teamName: team.name }, ...(memberIds.length ? [{ assignedTo: { $in: memberIds } }] : [])],
      })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const now = new Date();
    const memberIdSet = new Set(memberIds.map((id) => String(id)));

    const workloadByMember = (team.members || [])
      .filter((m) => m.user)
      .map((entry) => {
        const u = entry.user;
        const empTasks = teamTasks.filter((tk) => isTaskAssignedToUser(tk, u._id));
        const completed = empTasks.filter((tk) => tk.status === 'Completed').length;
        const inProgress = empTasks.filter((tk) => ['In Progress', 'In Review'].includes(tk.status)).length;
        const pending = empTasks.filter((tk) => !['Completed', 'Cancelled'].includes(tk.status)).length;
        const overdue = empTasks.filter(
          (tk) => !['Completed', 'Cancelled'].includes(tk.status) && tk.dueDate && new Date(tk.dueDate) < now
        ).length;
        const loggedHours = empTasks.reduce((sum, tk) => sum + (Number(tk.totalLoggedHours) || 0), 0);
        const att = attendanceToday.find((a) => String(a.user) === String(u._id));
        const latestReview = reviews.find((r) => String(r.user) === String(u._id));

        return {
          _id: u._id,
          name: getUserDisplayName(u),
          email: u.email,
          designation: u.designation || u.jobDetails?.designation || 'Employee',
          teamRole: entry.role || 'Member',
          allocationPct: entry.allocationPct ?? 100,
          reportingTo: entry.reportingTo || team.teamLead || null,
          joinedAt: entry.joinedAt,
          isLeader: team.teamLead && String(team.teamLead._id) === String(u._id),
          isActive: u.isActive !== false,
          attendanceStatus: att?.status || 'Absent / Not Checked In',
          totalTasks: empTasks.length,
          completedTasks: completed,
          inProgressTasks: inProgress,
          pendingTasks: pending,
          overdueTasks: overdue,
          loggedHours: Math.round(loggedHours * 10) / 10,
          latestRating: latestReview?.overallRating || null,
          workloadLevel: overdue > 0 || pending >= 6 ? 'Overloaded' : pending >= 3 ? 'Balanced' : 'Optimal',
        };
      });

    const completedTasksCount = teamTasks.filter((t) => t.status === 'Completed').length;
    const pendingTasksCount = teamTasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status)).length;
    const overdueTasksCount = teamTasks.filter(
      (t) => !['Completed', 'Cancelled'].includes(t.status) && t.dueDate && new Date(t.dueDate) < now
    ).length;
    const activeProjectsCount = teamProjects.filter((p) => !['Completed', 'Cancelled', 'Archived'].includes(p.status)).length;
    const completedProjectsCount = teamProjects.filter((p) => p.status === 'Completed').length;
    const delayedProjectsCount = teamProjects.filter(
      (p) => p.health === 'Delayed' || (!['Completed', 'Cancelled'].includes(p.status) && p.dueDate && new Date(p.dueDate) < now)
    ).length;

    const taskCompletionRate = teamTasks.length
      ? Math.round((completedTasksCount / teamTasks.length) * 100)
      : 0;
    const onTimeTaskRate = teamTasks.length
      ? Math.max(0, Math.round(((teamTasks.length - overdueTasksCount) / teamTasks.length) * 100))
      : 100;
    const presentTodayCount = attendanceToday.filter((a) => ['Present', 'Late'].includes(a.status)).length;
    const attendanceRate = memberIds.length ? Math.round((presentTodayCount / memberIds.length) * 100) : 0;

    const avgRating = reviews.length
      ? Math.round((reviews.reduce((s, r) => s + (r.overallRating || 0), 0) / reviews.length) * 10) / 10
      : null;

    const totalLoggedHours = teamTasks.reduce((sum, t) => sum + (Number(t.totalLoggedHours) || 0), 0);
    const eligibleDeptEmployees = deptEmployees.filter((e) => !memberIdSet.has(String(e._id)));

    res.json(
      successResponse(
        {
          team,
          summary: {
            memberCount: memberIds.length,
            capacity: team.capacity || 10,
            utilizationPct: team.capacity ? Math.min(100, Math.round((memberIds.length / team.capacity) * 100)) : 0,
            projectsCount: teamProjects.length,
            activeProjectsCount,
            completedProjectsCount,
            delayedProjectsCount,
            tasksCount: teamTasks.length,
            completedTasksCount,
            pendingTasksCount,
            overdueTasksCount,
            taskCompletionRate,
            onTimeTaskRate,
            attendanceRate,
            presentTodayCount,
            avgRating,
            totalLoggedHours: Math.round(totalLoggedHours * 10) / 10,
            hasLeader: Boolean(team.teamLead),
          },
          members: workloadByMember,
          eligibleEmployees: eligibleDeptEmployees,
          deptEmployees,
          otherTeams,
          projects: teamProjects,
          unassignedDeptProjects: deptProjects.filter((p) => !p.teamId || String(p.teamId) !== String(team._id)),
          tasks: teamTasks,
          unassignedDeptTasks: deptTasks,
          targets,
          reviews,
          history: (team.history || []).slice().reverse(),
        },
        'Team workspace retrieved successfully'
      )
    );
  }),

  // 4. Update Team Details, Leader, Status
  updateTeam: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    const team = await Team.findById(teamId);
    if (!team) throw createNotFoundError('Team not found');

    const { name, code, description, focusArea, capacity, status, teamLead } = req.body;
    const changes = [];
    const actorName = getActorName(req.user);

    if (name !== undefined) {
      const cleanName = String(name).trim().replace(/\s+/g, ' ');
      if (!cleanName) throw createValidationError('Team name cannot be empty');
      if (cleanName !== team.name) {
        const dup = await Team.findOne({
          _id: { $ne: team._id },
          department: team.department,
          name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
        });
        if (dup) throw createValidationError(`Another team named "${cleanName}" already exists in ${team.departmentName}`);
        changes.push(`Name: "${team.name}" → "${cleanName}"`);
        const prevTeamName = team.name;
        team.name = cleanName;
        await Promise.all([
          Project.updateMany({ teamId: team._id }, { $set: { teamName: cleanName } }),
          Task.updateMany({ teamId: team._id }, { $set: { teamName: cleanName } }),
          User.updateMany({ 'jobDetails.team': prevTeamName, department: team.departmentName }, { $set: { 'jobDetails.team': cleanName } }),
        ]);
      }
    }

    if (code !== undefined) {
      const cleanCode = String(code || '').trim().toUpperCase();
      if (cleanCode && cleanCode !== team.code) {
        const dupCode = await Team.findOne({ _id: { $ne: team._id }, code: cleanCode });
        if (dupCode) throw createValidationError(`Team code "${cleanCode}" is already in use`);
        changes.push(`Code: ${team.code || '—'} → ${cleanCode}`);
        team.code = cleanCode;
      }
    }

    if (description !== undefined && description !== team.description) {
      team.description = String(description).trim();
      changes.push('Updated description');
    }

    if (focusArea !== undefined && focusArea !== team.focusArea) {
      team.focusArea = String(focusArea).trim();
      changes.push(`Focus area → ${team.focusArea || 'None'}`);
    }

    if (capacity !== undefined) {
      const cap = Math.max(1, Number(capacity) || 10);
      if (cap !== team.capacity) {
        changes.push(`Capacity: ${team.capacity} → ${cap}`);
        team.capacity = cap;
      }
    }

    if (status !== undefined && ['Active', 'Inactive', 'Archived'].includes(status) && status !== team.status) {
      changes.push(`Status: ${team.status} → ${status}`);
      team.status = status;
    }

    if (teamLead !== undefined) {
      const prevLeadId = team.teamLead ? String(team.teamLead) : '';
      const nextLeadId = teamLead ? String(teamLead) : '';
      if (prevLeadId !== nextLeadId) {
        if (!nextLeadId) {
          team.teamLead = null;
          changes.push('Team Leader unassigned');
        } else {
          if (!mongoose.Types.ObjectId.isValid(nextLeadId)) {
            throw createValidationError('Invalid Team Leader ID');
          }
          const leadUser = await User.findById(nextLeadId);
          if (!leadUser) throw createNotFoundError('Selected Team Leader not found');
          const leadDept = getEffectiveDept(leadUser);
          if (leadDept && !matchesDeptName(leadDept, team.departmentName)) {
            throw createValidationError(
              `${getUserDisplayName(leadUser)} belongs to ${leadDept}. Transfer them to ${team.departmentName} first.`
            );
          }
          if (!leadDept) {
            leadUser.department = team.departmentName;
            if (!leadUser.jobDetails) leadUser.jobDetails = {};
            leadUser.jobDetails.department = team.departmentName;
            await leadUser.save();
          }

          team.teamLead = leadUser._id;
          // Ensure leader is in members list and update roles
          let foundInMembers = false;
          team.members = (team.members || []).map((m) => {
            if (String(m.user) === nextLeadId) {
              foundInMembers = true;
              return { ...m, role: 'Team Leader', reportingTo: null };
            }
            return {
              ...m,
              role: m.role === 'Team Leader' ? 'Member' : m.role,
              reportingTo: leadUser._id,
            };
          });
          if (!foundInMembers) {
            team.members.unshift({
              user: leadUser._id,
              role: 'Team Leader',
              allocationPct: 100,
              reportingTo: null,
            });
          }

          const leadDisplay = getUserDisplayName(leadUser);
          const allMemberIds = team.members.map((m) => m.user);
          await User.updateMany(
            { _id: { $in: allMemberIds, $ne: leadUser._id } },
            { $set: { 'jobDetails.reportingManager': leadDisplay, 'jobDetails.team': team.name } }
          );
          await User.findByIdAndUpdate(leadUser._id, {
            $set: { 'jobDetails.team': team.name },
          });
          await Task.updateMany(
            { teamId: team._id, status: { $ne: 'Completed' } },
            { $set: { teamLead: leadUser._id, teamLeadName: leadDisplay } }
          );
          changes.push(`Team Leader → ${leadDisplay}`);
        }
      }
    }

    if (changes.length > 0) {
      team.history.push({
        action: 'TEAM_UPDATED',
        performedBy: req.user?._id || req.user?.userId || null,
        performedByName: actorName,
        details: changes.join(' | '),
      });
    }

    await team.save();

    await writeAudit({
      employeeId: team.teamLead,
      employeeName: team.name,
      department: team.departmentName,
      action: 'TEAM_UPDATED',
      reason: changes.join(' | ') || `Updated team ${team.name}`,
      reqUser: req.user,
    });

    res.json(successResponse(team, 'Team updated successfully'));
  }),

  // 5. Add Existing Employee(s) to Team (Prevent Duplicates & Cross-Dept Invalid Assignments)
  addTeamMembers: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    const { userId, userIds, role = 'Member', allocationPct = 100 } = req.body;

    const team = await Team.findById(teamId);
    if (!team) throw createNotFoundError('Team not found');

    const incomingIds = Array.isArray(userIds) ? userIds : (userId ? [userId] : []);
    if (incomingIds.length === 0) {
      throw createValidationError('Select at least one employee to add');
    }

    const existingSet = new Set((team.members || []).map((m) => String(m.user)));
    const addedNames = [];
    const leadUser = team.teamLead ? await User.findById(team.teamLead).select('firstName lastName email personalInfo').lean() : null;
    const leadName = leadUser ? getUserDisplayName(leadUser) : '';

    for (const id of incomingIds) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw createValidationError('Invalid employee ID provided');
      }
      if (existingSet.has(String(id))) {
        const dupUser = await User.findById(id).select('firstName lastName email').lean();
        throw createValidationError(`${dupUser ? getUserDisplayName(dupUser) : 'Employee'} is already a member of ${team.name}`);
      }

      const emp = await User.findById(id);
      if (!emp) throw createNotFoundError('Selected employee does not exist');

      const empDept = getEffectiveDept(emp);
      if (empDept && !matchesDeptName(empDept, team.departmentName)) {
        throw createValidationError(
          `${getUserDisplayName(emp)} belongs to ${empDept}. Transfer them to ${team.departmentName} before adding to ${team.name}.`
        );
      }

      if (!empDept) {
        emp.department = team.departmentName;
      }
      if (!emp.jobDetails) emp.jobDetails = {};
      emp.jobDetails.department = team.departmentName;
      emp.jobDetails.team = team.name;
      if (leadName) emp.jobDetails.reportingManager = leadName;
      await emp.save();

      team.members.push({
        user: emp._id,
        role: String(role || 'Member').trim(),
        allocationPct: Math.min(100, Math.max(0, Number(allocationPct) || 100)),
        reportingTo: team.teamLead || null,
      });
      existingSet.add(String(emp._id));
      addedNames.push(getUserDisplayName(emp));
    }

    team.history.push({
      action: 'MEMBERS_ADDED',
      performedBy: req.user?._id || req.user?.userId || null,
      performedByName: getActorName(req.user),
      details: `Added ${addedNames.join(', ')} (${role})`,
    });

    await team.save();
    await writeAudit({
      employeeName: addedNames.join(', '),
      department: team.departmentName,
      action: 'TEAM_MEMBERS_ADDED',
      reason: `Added ${addedNames.join(', ')} to team ${team.name}`,
      reqUser: req.user,
    });

    res.json(successResponse(team, `Added ${addedNames.length} member(s) to ${team.name}`));
  }),

  // 6. Update Member Role / Allocation / Reporting Inside Team
  updateTeamMember: asyncHandler(async (req, res) => {
    const { teamId, userId } = req.params;
    const { role, allocationPct, reportingTo } = req.body;

    const team = await Team.findById(teamId);
    if (!team) throw createNotFoundError('Team not found');

    const idx = (team.members || []).findIndex((m) => String(m.user) === String(userId));
    if (idx === -1) throw createNotFoundError('Employee is not a member of this team');

    if (role !== undefined) team.members[idx].role = String(role).trim() || 'Member';
    if (allocationPct !== undefined) {
      team.members[idx].allocationPct = Math.min(100, Math.max(0, Number(allocationPct) || 0));
    }
    if (reportingTo !== undefined) {
      team.members[idx].reportingTo = reportingTo && mongoose.Types.ObjectId.isValid(reportingTo) ? reportingTo : null;
    }

    const emp = await User.findById(userId).select('firstName lastName email personalInfo');
    team.history.push({
      action: 'MEMBER_UPDATED',
      performedBy: req.user?._id || req.user?.userId || null,
      performedByName: getActorName(req.user),
      details: `Updated ${emp ? getUserDisplayName(emp) : 'member'}: Role=${team.members[idx].role}, Allocation=${team.members[idx].allocationPct}%`,
    });

    await team.save();
    res.json(successResponse(team, 'Team member updated'));
  }),

  // 7. Remove Member from Team
  removeTeamMember: asyncHandler(async (req, res) => {
    const { teamId, userId } = req.params;
    const team = await Team.findById(teamId);
    if (!team) throw createNotFoundError('Team not found');

    const exists = (team.members || []).some((m) => String(m.user) === String(userId));
    if (!exists) throw createNotFoundError('Employee is not a member of this team');

    team.members = team.members.filter((m) => String(m.user) !== String(userId));
    if (team.teamLead && String(team.teamLead) === String(userId)) {
      team.teamLead = null;
    }

    const emp = await User.findById(userId);
    if (emp && emp.jobDetails?.team === team.name) {
      emp.jobDetails.team = '';
      await emp.save();
    }

    team.history.push({
      action: 'MEMBER_REMOVED',
      performedBy: req.user?._id || req.user?.userId || null,
      performedByName: getActorName(req.user),
      details: `Removed ${emp ? getUserDisplayName(emp) : userId} from team`,
    });

    await team.save();
    await writeAudit({
      employeeId: userId,
      employeeName: emp ? getUserDisplayName(emp) : 'Employee',
      department: team.departmentName,
      action: 'TEAM_MEMBER_REMOVED',
      reason: `Removed employee from team ${team.name}`,
      reqUser: req.user,
    });

    res.json(successResponse(team, 'Member removed from team'));
  }),

  // 8. Transfer Member Between Teams (Supports Same-Dept & Optional Cross-Dept)
  transferTeamMember: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    const { employeeId, targetTeamId, role = 'Member', allocationPct = 100, transferDepartment = false } = req.body;

    if (!mongoose.Types.ObjectId.isValid(employeeId) || !mongoose.Types.ObjectId.isValid(targetTeamId)) {
      throw createValidationError('Valid employee and destination team are required');
    }
    if (String(teamId) === String(targetTeamId)) {
      throw createValidationError('Source and destination teams must be different');
    }

    const [sourceTeam, targetTeam, employee] = await Promise.all([
      Team.findById(teamId),
      Team.findById(targetTeamId),
      User.findById(employeeId),
    ]);

    if (!sourceTeam) throw createNotFoundError('Source team not found');
    if (!targetTeam) throw createNotFoundError('Destination team not found');
    if (!employee) throw createNotFoundError('Employee not found');

    const crossDept = !matchesDeptName(sourceTeam.departmentName, targetTeam.departmentName);
    if (crossDept && !transferDepartment) {
      throw createValidationError(
        `Destination team "${targetTeam.name}" belongs to ${targetTeam.departmentName}. Confirm cross-department transfer to move employee departments as well.`
      );
    }

    if ((targetTeam.members || []).some((m) => String(m.user) === String(employee._id))) {
      throw createValidationError(`${getUserDisplayName(employee)} is already a member of ${targetTeam.name}`);
    }

    // Remove from source team
    sourceTeam.members = (sourceTeam.members || []).filter((m) => String(m.user) !== String(employee._id));
    if (sourceTeam.teamLead && String(sourceTeam.teamLead) === String(employee._id)) {
      sourceTeam.teamLead = null;
    }

    // Add to target team
    targetTeam.members.push({
      user: employee._id,
      role: String(role || 'Member').trim(),
      allocationPct: Math.min(100, Math.max(0, Number(allocationPct) || 100)),
      reportingTo: targetTeam.teamLead || null,
    });

    const targetLead = targetTeam.teamLead ? await User.findById(targetTeam.teamLead).select('firstName lastName email personalInfo').lean() : null;
    const prevDept = employee.department || sourceTeam.departmentName;
    if (!employee.jobDetails) employee.jobDetails = {};
    if (crossDept) {
      employee.department = targetTeam.departmentName;
      employee.jobDetails.department = targetTeam.departmentName;
    }
    employee.jobDetails.team = targetTeam.name;
    if (targetLead) employee.jobDetails.reportingManager = getUserDisplayName(targetLead);

    const actorName = getActorName(req.user);
    const empName = getUserDisplayName(employee);
    sourceTeam.history.push({
      action: 'MEMBER_TRANSFERRED_OUT',
      performedBy: req.user?._id || req.user?.userId || null,
      performedByName: actorName,
      details: `${empName} transferred to ${targetTeam.name} (${targetTeam.departmentName})`,
    });
    targetTeam.history.push({
      action: 'MEMBER_TRANSFERRED_IN',
      performedBy: req.user?._id || req.user?.userId || null,
      performedByName: actorName,
      details: `${empName} transferred from ${sourceTeam.name} (${sourceTeam.departmentName})`,
    });

    await Promise.all([sourceTeam.save(), targetTeam.save(), employee.save()]);

    if (crossDept) {
      try {
        await EmployeeHistory.create({
          employee: employee._id,
          employeeName: empName,
          changeType: 'Transfer',
          action: 'Team & Department Transfer',
          previousDepartment: prevDept,
          newDepartment: targetTeam.departmentName,
          reason: `Transferred from ${sourceTeam.name} to ${targetTeam.name}`,
          performedBy: req.user?._id || req.user?.userId || null,
          performedByName: actorName,
        });
      } catch {
        // Non-blocking
      }
    }

    await writeAudit({
      employeeId: employee._id,
      employeeName: empName,
      department: targetTeam.departmentName,
      action: 'EMPLOYEE_TEAM_TRANSFERRED',
      reason: `${empName} moved from ${sourceTeam.name} to ${targetTeam.name}`,
      reqUser: req.user,
    });

    res.json(successResponse({ sourceTeam, targetTeam }, `${empName} transferred to ${targetTeam.name} successfully`));
  }),

  // 9. Assign Existing Project OR Create Project Directly Inside Team
  assignProjectToTeam: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    const { projectId, createNew, name, description = '', priority = 'Medium', startDate, dueDate, category } = req.body;

    const team = await Team.findById(teamId)
      .populate('members.user', 'firstName lastName email personalInfo')
      .populate('teamLead', 'firstName lastName email personalInfo');
    if (!team) throw createNotFoundError('Team not found');

    const actorName = getActorName(req.user);
    const ownerId = team.teamLead?._id || req.user?._id || req.user?.userId;
    const ownerName = team.teamLead ? getUserDisplayName(team.teamLead) : actorName;

    const teamMemberDocs = (team.members || [])
      .filter((m) => m.user)
      .map((m) => ({
        user: m.user._id,
        name: getUserDisplayName(m.user),
        email: m.user.email || '',
        role: m.role || 'Member',
      }));

    let project = null;
    if (createNew) {
      if (!String(name || '').trim()) throw createValidationError('Project name is required');
      const isNonTech = /\b(hr|finance|bd|business development|sales|marketing|video|operations|admin)\b/i.test(team.departmentName);
      project = await Project.create({
        name: String(name).trim(),
        description: String(description).trim(),
        category: category || (isNonTech ? 'Non-Tech' : 'Tech'),
        status: 'Active',
        priority,
        health: 'On Track',
        department: team.departmentName,
        teamId: team._id,
        teamName: team.name,
        owner: ownerId,
        ownerName,
        startDate: startDate || new Date(),
        dueDate: dueDate || null,
        team: teamMemberDocs,
        sharedWith: teamMemberDocs.map((m) => m.user),
        history: [
          {
            action: 'PROJECT_CREATED_FOR_TEAM',
            performedBy: req.user?._id || req.user?.userId || null,
            performedByName: actorName,
            toValue: team.name,
            note: `Created under team ${team.name} (${team.departmentName})`,
          },
        ],
      });
    } else {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        throw createValidationError('Valid Project ID is required');
      }
      project = await Project.findById(projectId);
      if (!project) throw createNotFoundError('Selected project not found');

      const prevTeam = project.teamName || 'Unassigned';
      project.department = team.departmentName;
      project.teamId = team._id;
      project.teamName = team.name;
      // Merge team members into project team without duplicates
      const existingUsers = new Set((project.team || []).map((m) => String(m.user)));
      for (const tm of teamMemberDocs) {
        if (!existingUsers.has(String(tm.user))) {
          project.team.push(tm);
        }
      }
      project.history.push({
        action: 'TEAM_ASSIGNED',
        performedBy: req.user?._id || req.user?.userId || null,
        performedByName: actorName,
        fromValue: prevTeam,
        toValue: team.name,
        note: `Assigned to team ${team.name}`,
      });
      await project.save();
    }

    team.history.push({
      action: 'PROJECT_ASSIGNED',
      performedBy: req.user?._id || req.user?.userId || null,
      performedByName: actorName,
      details: `Project "${project.name}" assigned to team`,
    });
    await team.save();

    res.json(successResponse(project, `Project "${project.name}" assigned to ${team.name}`));
  }),

  // 10. Create OR Reassign Task Inside Team
  assignTaskToTeam: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    const {
      taskId,
      createNew,
      title,
      description = '',
      priority = 'Medium',
      dueDate = null,
      projectId = null,
      assignedTo = [],
      estimatedEffort = 0,
    } = req.body;

    const team = await Team.findById(teamId)
      .populate('teamLead', 'firstName lastName email personalInfo')
      .populate('members.user', 'firstName lastName email personalInfo');
    if (!team) throw createNotFoundError('Team not found');

    const actorName = getActorName(req.user);
    const validAssignees = Array.isArray(assignedTo) ? assignedTo.filter((id) => mongoose.Types.ObjectId.isValid(id)) : [];
    const assigneeUsers = validAssignees.length
      ? await User.find({ _id: { $in: validAssignees } }).select('firstName lastName email personalInfo').lean()
      : [];
    const assigneeNames = assigneeUsers.map((u) => getUserDisplayName(u)).join(', ');

    let linkedProject = null;
    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      linkedProject = await Project.findById(projectId).select('name').lean();
    }

    let task = null;
    if (createNew) {
      if (!String(title || '').trim()) throw createValidationError('Task title is required');
      task = await Task.create({
        title: String(title).trim(),
        description: String(description).trim(),
        assignmentType: 'Team',
        department: team.departmentName,
        teamId: team._id,
        teamName: team.name,
        teamLead: team.teamLead?._id || null,
        teamLeadName: team.teamLead ? getUserDisplayName(team.teamLead) : '',
        assignedTo: validAssignees.length ? validAssignees : (team.teamLead ? [team.teamLead._id] : []),
        assignedToName: assigneeNames || (team.teamLead ? getUserDisplayName(team.teamLead) : team.name),
        projectId: linkedProject?._id || null,
        projectName: linkedProject?.name || '',
        priority,
        status: 'To Do',
        dueDate: dueDate || null,
        estimatedEffort: Number(estimatedEffort) || 0,
        assignedBy: req.user?._id || req.user?.userId || null,
        assignedByName: actorName,
        createdBy: req.user?._id || req.user?.userId,
        createdByName: actorName,
        history: [
          {
            action: 'TASK_CREATED_FOR_TEAM',
            performedBy: req.user?._id || req.user?.userId || null,
            performedByName: actorName,
            toValue: assigneeNames || team.name,
            note: `Assigned to team ${team.name}`,
          },
        ],
      });
    } else {
      if (!mongoose.Types.ObjectId.isValid(taskId)) {
        throw createValidationError('Valid Task ID is required');
      }
      task = await Task.findById(taskId);
      if (!task) throw createNotFoundError('Selected task not found');

      const prevAssignee = task.assignedToName || task.teamName || 'Unassigned';
      task.assignmentType = 'Team';
      task.department = team.departmentName;
      task.teamId = team._id;
      task.teamName = team.name;
      task.teamLead = team.teamLead?._id || task.teamLead;
      task.teamLeadName = team.teamLead ? getUserDisplayName(team.teamLead) : task.teamLeadName;
      if (validAssignees.length > 0) {
        task.assignedTo = validAssignees;
        task.assignedToName = assigneeNames;
      }
      if (linkedProject) {
        task.projectId = linkedProject._id;
        task.projectName = linkedProject.name;
      }
      task.history.push({
        action: 'TASK_REASSIGNED_TEAM',
        performedBy: req.user?._id || req.user?.userId || null,
        performedByName: actorName,
        fromValue: prevAssignee,
        toValue: assigneeNames || team.name,
        note: `Distributed to team ${team.name}`,
      });
      await task.save();
    }

    team.history.push({
      action: createNew ? 'TASK_CREATED' : 'TASK_REASSIGNED',
      performedBy: req.user?._id || req.user?.userId || null,
      performedByName: actorName,
      details: `Task "${task.title}" ${assigneeNames ? `assigned to ${assigneeNames}` : `assigned to team`}`,
    });
    await team.save();

    res.json(successResponse(task, `Task "${task.title}" assigned cleanly`));
  }),

  // 11. Manage Team Goals
  addOrUpdateTeamGoal: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    const { goalId, title, description = '', targetValue = 100, currentValue = 0, unit = '%', dueDate = null, status } = req.body;

    const team = await Team.findById(teamId);
    if (!team) throw createNotFoundError('Team not found');

    const actorName = getActorName(req.user);

    if (goalId) {
      const idx = (team.goals || []).findIndex((g) => g.goalId === goalId);
      if (idx === -1) throw createNotFoundError('Team goal not found');
      if (title !== undefined) team.goals[idx].title = String(title).trim();
      if (description !== undefined) team.goals[idx].description = String(description).trim();
      if (targetValue !== undefined) team.goals[idx].targetValue = Math.max(0, Number(targetValue) || 0);
      if (currentValue !== undefined) team.goals[idx].currentValue = Math.max(0, Number(currentValue) || 0);
      if (unit !== undefined) team.goals[idx].unit = String(unit).trim() || '%';
      if (dueDate !== undefined) team.goals[idx].dueDate = dueDate || null;
      if (status !== undefined) {
        team.goals[idx].status = status;
      } else if (team.goals[idx].currentValue >= team.goals[idx].targetValue && team.goals[idx].targetValue > 0) {
        team.goals[idx].status = 'Completed';
      }
      team.history.push({
        action: 'TEAM_GOAL_UPDATED',
        performedBy: req.user?._id || req.user?.userId || null,
        performedByName: actorName,
        details: `Updated goal "${team.goals[idx].title}" (${team.goals[idx].currentValue}/${team.goals[idx].targetValue} ${team.goals[idx].unit})`,
      });
    } else {
      if (!String(title || '').trim()) throw createValidationError('Goal title is required');
      const tVal = Math.max(1, Number(targetValue) || 100);
      const cVal = Math.max(0, Number(currentValue) || 0);
      team.goals.push({
        title: String(title).trim(),
        description: String(description).trim(),
        targetValue: tVal,
        currentValue: cVal,
        unit: String(unit).trim() || '%',
        dueDate: dueDate || null,
        status: status || (cVal >= tVal ? 'Completed' : 'Active'),
      });
      team.history.push({
        action: 'TEAM_GOAL_ADDED',
        performedBy: req.user?._id || req.user?.userId || null,
        performedByName: actorName,
        details: `Added goal "${String(title).trim()}" (Target: ${tVal} ${unit})`,
      });
    }

    await team.save();
    res.json(successResponse(team.goals, 'Team goal saved'));
  }),

  // 12. Archive or Delete Team Safely
  deleteTeam: asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    const team = await Team.findById(teamId);
    if (!team) throw createNotFoundError('Team not found');

    await Promise.all([
      Project.updateMany({ teamId: team._id }, { $set: { teamId: null, teamName: '' } }),
      Task.updateMany({ teamId: team._id }, { $set: { teamId: null } }),
      User.updateMany({ 'jobDetails.team': team.name, department: team.departmentName }, { $set: { 'jobDetails.team': '' } }),
    ]);

    await Team.findByIdAndDelete(team._id);
    await writeAudit({
      employeeName: team.name,
      department: team.departmentName,
      action: 'TEAM_DELETED',
      reason: `Deleted team "${team.name}" from ${team.departmentName}`,
      reqUser: req.user,
    });

    res.json(successResponse({ id: teamId }, `Team "${team.name}" deleted`));
  }),
};
