import mongoose from 'mongoose';
import Department from '../models/Department.js';
import Team from '../models/Team.js';
import User from '../models/User.js';
import Admin from '../models/Admin.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Target from '../models/Target.js';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import AccessAudit from '../models/AccessAudit.js';
import EmployeeHistory from '../models/EmployeeHistory.js';
import Invoice from '../models/Invoice.js';
import Expense from '../models/Expense.js';
import Payroll from '../models/Payroll.js';
import ITBug from '../models/ITBug.js';
import ITTicket from '../models/ITTicket.js';
import ITTechnicalRequest from '../models/ITTechnicalRequest.js';
import ITAsset from '../models/ITAsset.js';
import Lead from '../models/Lead.js';
import Client from '../models/Client.js';
import Deal from '../models/Deal.js';
import BDTarget from '../models/BDTarget.js';
import Candidate from '../models/Candidate.js';
import Resignation from '../models/Resignation.js';
import PerformanceReview from '../models/PerformanceReview.js';
import { successResponse, createdResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createNotFoundError, createValidationError } from '../utils/apiError.js';

const getEmpDept = (u = {}) => String(u.jobDetails?.department || u.department || '').trim();
const getEmpDisplayName = (u = {}) =>
  u.personalInfo?.fullName?.trim() ||
  [u.firstName, u.lastName].filter(Boolean).join(' ').trim() ||
  u.email ||
  'Employee';
const matchesName = (a = '', b = '') =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const isAssignedTask = (task, userId) => {
  if (!task?.assignedTo) return false;
  const target = String(userId);
  if (Array.isArray(task.assignedTo)) {
    return task.assignedTo.some((a) => String(a?._id || a) === target);
  }
  return String(task.assignedTo?._id || task.assignedTo) === target;
};
const computeHealthScore = ({ hasManager, teamCoveragePct, onTimeTaskPct, projectHealthPct, attendancePct }) => {
  const weighted =
    (hasManager ? 25 : 0) +
    Math.round((teamCoveragePct / 100) * 20) +
    Math.round((onTimeTaskPct / 100) * 25) +
    Math.round((projectHealthPct / 100) * 20) +
    Math.round((attendancePct / 100) * 10);
  const score = Math.min(100, Math.max(0, weighted));
  const status = score >= 75 ? 'Healthy' : score >= 45 ? 'Attention' : 'Critical';
  return { score, status };
};

// Helper to derive standard department code
export const deriveDepartmentCode = (name = '') => {
  const clean = String(name).trim();
  const upper = clean.toUpperCase();
  if (upper === 'IT' || upper === 'INFORMATION TECHNOLOGY') return 'IT';
  if (upper === 'HR' || upper === 'HUMAN RESOURCES') return 'HR';
  if (upper === 'FINANCE' || upper === 'FINANCIAL') return 'FIN';
  if (upper === 'BUSINESS DEVELOPMENT' || upper === 'BD') return 'BD';
  if (upper === 'DIGITAL MARKETING' || upper === 'MARKETING') return 'DM';
  if (upper === 'VIDEO EDITOR' || upper === 'MEDIA') return 'VE';
  if (upper === 'SALES') return 'SALES';
  if (upper === 'TECH' || upper === 'TECHNOLOGY') return 'TECH';
  if (upper === 'OPERATIONS') return 'OPS';

  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return words.slice(0, 3).map(w => w[0].toUpperCase()).join('');
  }
  return clean.slice(0, 4).toUpperCase();
};

export const DepartmentWorkspaceController = {
  // 1. Overview Statistics for Main KPI Cards
  getOverviewStats: asyncHandler(async (_req, res) => {
    const now = new Date();
    const [
      totalDepartments,
      activeDepartments,
      totalEmployees,
      adminCount,
      userAdminCount,
      unassignedEmployees,
      departmentsWithoutManager,
      pendingLeavesCount,
      totalTeams,
      activeTeams,
      allProjects,
      allTasks,
      allTeams,
    ] = await Promise.all([
      Department.countDocuments(),
      Department.countDocuments({ status: 'Active' }),
      User.countDocuments({ role: 'employee', isActive: true }),
      Admin.countDocuments({ isActive: true }),
      User.countDocuments({ role: 'admin', isActive: true }),
      User.countDocuments({
        role: 'employee',
        $and: [
          { $or: [{ department: { $in: ['', null, 'Unassigned'] } }, { department: { $exists: false } }] },
          { $or: [{ 'jobDetails.department': { $in: ['', null, 'Unassigned'] } }, { 'jobDetails.department': { $exists: false } }] },
        ],
      }),

      Department.countDocuments({ status: 'Active', $or: [{ manager: null }, { manager: { $exists: false } }] }),
      LeaveRequest.countDocuments({ status: 'Pending' }),
      Team.countDocuments({ status: { $ne: 'Archived' } }),
      Team.countDocuments({ status: 'Active' }),
      Project.find({ isArchived: { $ne: true } }).select('status health dueDate progress').lean(),
      Task.find({ isArchived: { $ne: true } }).select('status dueDate').lean(),
      Team.find({ status: { $ne: 'Archived' } }).select('members').lean(),
    ]);

    const teamAssignedUserIds = new Set();
    allTeams.forEach((t) => (t.members || []).forEach((m) => m.user && teamAssignedUserIds.add(String(m.user))));

    const activeProjectsCount = allProjects.filter((p) => !['Completed', 'Cancelled', 'Archived'].includes(p.status)).length;
    const delayedProjectsCount = allProjects.filter(
      (p) => p.health === 'Delayed' || (!['Completed', 'Cancelled'].includes(p.status) && p.dueDate && new Date(p.dueDate) < now)
    ).length;
    const pendingTasksCount = allTasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status)).length;
    const completedTasksCount = allTasks.filter((t) => t.status === 'Completed').length;
    const overdueTasksCount = allTasks.filter(
      (t) => !['Completed', 'Cancelled'].includes(t.status) && t.dueDate && new Date(t.dueDate) < now
    ).length;
    const avgProductivityRate = allTasks.length
      ? Math.round((completedTasksCount / allTasks.length) * 100)
      : (allProjects.length ? Math.round(allProjects.reduce((s, p) => s + (p.progress || 0), 0) / allProjects.length) : 0);

    const totalAdmins = Math.max(adminCount, userAdminCount, 0);
    const requiringAttention = departmentsWithoutManager + delayedProjectsCount + (overdueTasksCount > 0 ? 1 : 0);

    res.json(successResponse({
      totalDepartments,
      activeDepartments,
      inactiveDepartments: Math.max(0, totalDepartments - activeDepartments),
      totalEmployees,
      departmentAdmins: totalAdmins,
      unassignedEmployees,
      departmentsWithoutManager,
      requiringAttention,
      pendingLeavesCount,
      totalTeams,
      activeTeams,
      teamAssignedEmployees: teamAssignedUserIds.size,
      activeProjectsCount,
      delayedProjectsCount,
      pendingTasksCount,
      completedTasksCount,
      overdueTasksCount,
      avgProductivityRate,
    }, 'Department overview statistics retrieved'));
  }),

  // 2. Enhanced Department Listing with zero [object Object] and full metadata
  getDepartmentList: asyncHandler(async (req, res) => {
    const { search, status, manager } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }

    if (manager) {
      filter.manager = manager;
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } }
      ];
    }

    const departments = await Department.find(filter)
      .populate('manager', 'firstName lastName email designation phone personalInfo')
      .sort({ name: 1 })
      .lean();

    const today = new Date().toISOString().slice(0, 10);
    const now = new Date();

    // Parallel aggregate data across collections
    const [allMembers, allAdmins, allProjects, allTeams, allTasks, allTargets, todayAttendance] = await Promise.all([
      User.find({ role: 'employee' })
        .select('firstName lastName email department designation role isActive employmentStatus jobDetails personalInfo')
        .lean(),
      Admin.find({}).select('firstName lastName email department assignedDepartments isActive').lean(),
      Project.find({ isArchived: { $ne: true } }).select('name department status health priority progress dueDate teamId').lean(),
      Team.find({ status: { $ne: 'Archived' } })
        .populate('teamLead', 'firstName lastName email personalInfo')
        .lean(),
      Task.find({ isArchived: { $ne: true } }).select('title department status priority dueDate assignedTo projectId teamId').lean(),
      Target.find({ isArchived: { $ne: true } }).select('department targetValue actualValue achievementRate status').lean(),
      Attendance.find({ date: today }).select('user status').lean(),
    ]);

    const attByUser = new Map(todayAttendance.map((a) => [String(a.user), a.status]));

    const enriched = departments.map((dept) => {
      const members = allMembers.filter((m) => matchesName(getEmpDept(m), dept.name));
      const memberIds = new Set(members.map((m) => String(m._id)));
      const deptProjects = allProjects.filter((p) => matchesName(p.department, dept.name));
      const deptProjectIds = new Set(deptProjects.map((p) => String(p._id)));
      const deptTeams = allTeams.filter(
        (t) => String(t.department) === String(dept._id) || matchesName(t.departmentName, dept.name)
      );
      const deptTasks = allTasks.filter(
        (tk) =>
          matchesName(tk.department, dept.name) ||
          (tk.projectId && deptProjectIds.has(String(tk.projectId))) ||
          members.some((m) => isAssignedTask(tk, m._id))
      );
      const deptTargets = allTargets.filter((tg) => matchesName(tg.department, dept.name));

      const admins = allAdmins.filter(
        (a) =>
          matchesName(a.department, dept.name) ||
          (Array.isArray(a.assignedDepartments) && a.assignedDepartments.some((d) => matchesName(d, dept.name)))
      );

      const managers = members.filter(
        (m) => (m.designation && /manager/i.test(m.designation)) || m.role === 'manager'
      );

      const activeEmployees = members.filter((m) => m.isActive).length;
      const activeProjects = deptProjects.filter((p) => !['Completed', 'Closed', 'Cancelled', 'Archived'].includes(p.status)).length;
      const completedProjects = deptProjects.filter((p) => p.status === 'Completed').length;
      const delayedProjects = deptProjects.filter(
        (p) => p.health === 'Delayed' || (!['Completed', 'Cancelled'].includes(p.status) && p.dueDate && new Date(p.dueDate) < now)
      ).length;

      const completedTasks = deptTasks.filter((t) => t.status === 'Completed').length;
      const pendingTasks = deptTasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status)).length;
      const overdueTasks = deptTasks.filter(
        (t) => !['Completed', 'Cancelled'].includes(t.status) && t.dueDate && new Date(t.dueDate) < now
      ).length;

      const presentToday = members.filter((m) => ['Present', 'Late'].includes(attByUser.get(String(m._id)))).length;
      const attendanceRateToday = members.length ? Math.round((presentToday / members.length) * 100) : 0;

      const teamMemberSet = new Set();
      deptTeams.forEach((t) => (t.members || []).forEach((m) => m.user && teamMemberSet.add(String(m.user))));
      const teamCoveragePct = members.length ? Math.round((teamMemberSet.size / members.length) * 100) : (deptTeams.length > 0 ? 100 : 0);
      const onTimeTaskPct = deptTasks.length ? Math.max(0, Math.round(((deptTasks.length - overdueTasks) / deptTasks.length) * 100)) : 100;
      const projectHealthPct = deptProjects.length ? Math.max(0, Math.round(((deptProjects.length - delayedProjects) / deptProjects.length) * 100)) : 100;

      const health = computeHealthScore({
        hasManager: Boolean(dept.manager),
        teamCoveragePct,
        onTimeTaskPct,
        projectHealthPct,
        attendancePct: members.length ? attendanceRateToday : 100,
      });

      const productivityRate = deptTasks.length
        ? Math.round((completedTasks / deptTasks.length) * 100)
        : (deptProjects.length ? Math.round(deptProjects.reduce((s, p) => s + (p.progress || 0), 0) / deptProjects.length) : 0);

      const avgTargetProgress = deptTargets.length
        ? Math.round(deptTargets.reduce((s, t) => s + (Number(t.achievementRate) || 0), 0) / deptTargets.length)
        : null;

      const formattedMemberNames = members.length > 0
        ? members.slice(0, 3).map((m) => getEmpDisplayName(m)).join(', ') +
        (members.length > 3 ? ` +${members.length - 3} more` : '')
        : 'No assigned members';

      return {
        ...dept,
        code: dept.code || deriveDepartmentCode(dept.name),
        totalEmployees: members.length,
        activeEmployees,
        employeeCount: members.length,
        teamsCount: deptTeams.length,
        activeTeamsCount: deptTeams.filter((t) => t.status === 'Active').length,
        teamAssignedCount: teamMemberSet.size,
        activeProjects,
        completedProjects,
        delayedProjects,
        totalProjects: deptProjects.length,
        pendingTasksCount: pendingTasks,
        completedTasksCount: completedTasks,
        overdueTasksCount: overdueTasks,
        totalTasksCount: deptTasks.length,
        productivityRate,
        attendanceRateToday,
        targetsCount: deptTargets.length,
        avgTargetProgress,
        healthScore: health.score,
        healthStatus: health.status,
        adminUsers: admins,
        adminCount: admins.length,
        managers,
        managerCount: managers.length,
        members: members.map((m) => ({
          _id: m._id,
          name: getEmpDisplayName(m),
          email: m.email,
          designation: m.designation || m.jobDetails?.designation || 'Staff',
          isActive: m.isActive,
        })),
        formattedMemberNames,
      };
    });

    res.json(successResponse(enriched, 'Departments list retrieved successfully'));
  }),

  // 3. Full Workspace Bundle for Selected Department
  getWorkspaceDetails: asyncHandler(async (req, res) => {
    const { id } = req.params;
    let dept = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      dept = await Department.findById(id).populate('manager', 'firstName lastName email designation phone personalInfo jobDetails').lean();
    }
    if (!dept) {
      dept = await Department.findOne({ name: id }).populate('manager', 'firstName lastName email designation phone personalInfo jobDetails').lean();
    }
    if (!dept) {
      throw createNotFoundError(`Department "${id}" not found`);
    }

    const deptName = dept.name;
    const deptRegex = new RegExp(`^${String(deptName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const today = new Date().toISOString().slice(0, 10);
    const fourteenDaysAgo = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const now = new Date();

    // Parallel fetch of all department relations
    const [
      employees,
      allActiveEmployees,
      assignedAdmins,
      allSystemAdmins,
      projects,
      deptTeams,
      todayAttendance,
      recentAttendanceRecords,
      leaves,
      recentAuditLogs,
      deptEmployeeHistory,
      targets
    ] = await Promise.all([
      User.find({
        $or: [{ department: deptRegex }, { 'jobDetails.department': deptRegex }],
      })
        .select('firstName lastName email phone designation role rbacRoleKey employmentStatus isActive lastLogin createdAt jobDetails personalInfo')
        .sort({ firstName: 1 })
        .lean(),

      User.find({ role: 'employee', isActive: true })
        .select('firstName lastName email phone designation department employmentStatus jobDetails personalInfo')
        .sort({ firstName: 1 })
        .lean(),

      Admin.find({
        $or: [
          { department: deptRegex },
          { assignedDepartments: deptName }
        ]
      }).select('firstName lastName email department assignedDepartments allowedModules permissions designation phone isActive lastLogin createdAt').lean(),

      Admin.find({ isActive: true })
        .select('firstName lastName email department assignedDepartments designation isActive')
        .lean(),

      Project.find({ department: deptRegex, isArchived: { $ne: true } })
        .populate('teamId', 'name code')
        .sort({ createdAt: -1 })
        .lean(),

      Team.find({
        $or: [{ department: dept._id }, { departmentName: deptRegex }],
        status: { $ne: 'Archived' },
      })
        .populate('teamLead', 'firstName lastName email designation phone personalInfo')
        .populate('members.user', 'firstName lastName email designation role employmentStatus isActive personalInfo jobDetails')
        .sort({ createdAt: -1 })
        .lean(),

      Attendance.find({
        date: today
      }).populate('user', 'firstName lastName email department jobDetails').lean(),

      Attendance.find({
        date: { $gte: fourteenDaysAgo, $lte: today }
      }).select('user date status totalWorkingMinutes').lean(),

      LeaveRequest.find({})
        .populate('user', 'firstName lastName email department designation jobDetails')
        .sort({ createdAt: -1 })
        .limit(80)
        .lean(),

      AccessAudit.find({
        $or: [
          { department: deptRegex },
          { moduleKey: 'departments' }
        ]
      }).sort({ date: -1, createdAt: -1 }).limit(40).lean(),

      EmployeeHistory.find({
        $or: [{ previousDepartment: deptRegex }, { newDepartment: deptRegex }]
      }).sort({ effectiveDate: -1, createdAt: -1 }).limit(30).lean(),

      Target.find({
        department: deptRegex,
        isArchived: { $ne: true },
      }).sort({ createdAt: -1 }).lean()
    ]);

    const employeeIds = new Set(employees.map((e) => String(e._id)));
    const employeeIdList = Array.from(employeeIds);
    const departmentLeaves = leaves.filter(
      (l) => l.user && (matchesName(getEmpDept(l.user), deptName) || employeeIds.has(String(l.user._id)))
    );

    const deptAttendance = todayAttendance.filter((a) => a.user && employeeIds.has(String(a.user._id)));
    const presentCount = deptAttendance.filter((a) => a.status === 'Present').length;
    const lateCount = deptAttendance.filter((a) => a.status === 'Late').length;
    const halfDayCount = deptAttendance.filter((a) => a.status === 'Half Day').length;
    const absentCount = Math.max(0, employees.length - deptAttendance.length);
    const attendanceRate = employees.length ? Math.round(((presentCount + lateCount) / employees.length) * 100) : 0;

    // 14-day attendance trend for real chart
    const attendanceTrendMap = new Map();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      attendanceTrendMap.set(d, { date: d, present: 0, late: 0, halfDay: 0, total: 0 });
    }
    for (const rec of recentAttendanceRecords) {
      if (!employeeIds.has(String(rec.user))) continue;
      const bucket = attendanceTrendMap.get(rec.date);
      if (bucket) {
        bucket.total += 1;
        if (rec.status === 'Present') bucket.present += 1;
        else if (rec.status === 'Late') bucket.late += 1;
        else if (rec.status === 'Half Day') bucket.halfDay += 1;
      }
    }
    const attendanceTrend = Array.from(attendanceTrendMap.values());

    // Fetch real department Tasks (matching projectId, department, teamId, or assignedTo)
    const projectIds = projects.map((p) => p._id);
    const teamIds = deptTeams.map((t) => t._id);
    const [tasks, performanceReviews] = await Promise.all([
      Task.find({
        isArchived: { $ne: true },
        $or: [
          { projectId: { $in: projectIds } },
          { department: deptRegex },
          ...(teamIds.length ? [{ teamId: { $in: teamIds } }] : []),
          ...(employeeIdList.length ? [{ assignedTo: { $in: employeeIdList } }] : []),
        ],
      })
        .populate('assignedTo', 'firstName lastName email designation')
        .populate('projectId', 'name projectId')
        .populate('teamLead', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .lean(),

      employeeIdList.length
        ? PerformanceReview.find({ user: { $in: employeeIdList } })
          .populate('user', 'firstName lastName email designation')
          .sort({ reviewDate: -1 })
          .limit(40)
          .lean()
        : Promise.resolve([]),
    ]);

    // Enrich Teams with real projects & tasks metrics
    const teamMemberUserIds = new Set();
    const enrichedTeams = deptTeams.map((t) => {
      const tIdStr = String(t._id);
      const validMembers = (t.members || []).filter((m) => m.user);
      validMembers.forEach((m) => teamMemberUserIds.add(String(m.user._id)));

      const tProjects = projects.filter(
        (p) => (p.teamId && String(p.teamId._id || p.teamId) === tIdStr) || matchesName(p.teamName, t.name)
      );
      const tTasks = tasks.filter(
        (tk) => (tk.teamId && String(tk.teamId) === tIdStr) || matchesName(tk.teamName, t.name)
      );
      const completedTasksCount = tTasks.filter((tk) => tk.status === 'Completed').length;
      const pendingTasksCount = tTasks.filter((tk) => !['Completed', 'Cancelled'].includes(tk.status)).length;
      const overdueTasksCount = tTasks.filter(
        (tk) => !['Completed', 'Cancelled'].includes(tk.status) && tk.dueDate && new Date(tk.dueDate) < now
      ).length;
      const productivityRate = tTasks.length
        ? Math.round((completedTasksCount / tTasks.length) * 100)
        : (tProjects.length ? Math.round(tProjects.reduce((s, p) => s + (p.progress || 0), 0) / tProjects.length) : 0);

      return {
        ...t,
        memberCount: validMembers.length,
        projectsCount: tProjects.length,
        activeProjectsCount: tProjects.filter((p) => !['Completed', 'Cancelled'].includes(p.status)).length,
        tasksCount: tTasks.length,
        completedTasksCount,
        pendingTasksCount,
        overdueTasksCount,
        productivityRate,
      };
    });

    const employeesWithoutTeam = employees.filter((e) => !teamMemberUserIds.has(String(e._id)));

    // Org Structure Organization
    const managers = employees.filter(
      (e) => (e.designation && /manager/i.test(e.designation)) || e.role === 'manager'
    );

    const teamLeads = employees.filter(
      (e) => (e.designation && /lead|head|supervisor/i.test(e.designation)) ||
        enrichedTeams.some((t) => t.teamLead && String(t.teamLead._id) === String(e._id))
    );

    const unassignedReporting = employees.filter((e) => !e.jobDetails?.reportingManager);

    const roleCounts = {};
    for (const e of employees) {
      const rKey = e.rbacRoleKey || e.role || 'employee';
      roleCounts[rKey] = (roleCounts[rKey] || 0) + 1;
    }

    // Build employee team lookup
    const employeeTeamMap = new Map();
    for (const t of enrichedTeams) {
      for (const m of t.members || []) {
        if (!m.user) continue;
        const key = String(m.user._id);
        const list = employeeTeamMap.get(key) || [];
        list.push({ teamId: t._id, teamName: t.name, role: m.role, allocationPct: m.allocationPct });
        employeeTeamMap.set(key, list);
      }
    }

    // Workload breakdown per employee (supporting array assignedTo)
    const workloadByEmployee = employees.map((emp) => {
      const empTasks = tasks.filter((t) => isAssignedTask(t, emp._id));
      const completed = empTasks.filter((t) => t.status === 'Completed').length;
      const inProgress = empTasks.filter((t) => ['In Progress', 'In Review'].includes(t.status)).length;
      const pending = empTasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status)).length;
      const overdue = empTasks.filter(
        (t) => !['Completed', 'Cancelled'].includes(t.status) && t.dueDate && new Date(t.dueDate) < now
      ).length;
      const loggedHours = empTasks.reduce((sum, tk) => sum + (Number(tk.totalLoggedHours) || 0), 0);
      const empTeams = employeeTeamMap.get(String(emp._id)) || [];
      const totalAlloc = empTeams.reduce((s, et) => s + (Number(et.allocationPct) || 0), 0);
      const latestRev = performanceReviews.find((r) => String(r.user?._id || r.user) === String(emp._id));

      return {
        _id: emp._id,
        name: getEmpDisplayName(emp),
        email: emp.email,
        designation: emp.designation || emp.jobDetails?.designation || 'Employee',
        teams: empTeams,
        allocationPct: totalAlloc,
        totalTasks: empTasks.length,
        completedTasks: completed,
        inProgressTasks: inProgress,
        pendingTasks: pending,
        overdueTasks: overdue,
        loggedHours: Math.round(loggedHours * 10) / 10,
        latestRating: latestRev?.overallRating || null,
        workloadScore: (overdue > 0 || pending > 5) ? 'High' : pending > 2 ? 'Medium' : 'Optimal'
      };
    });

    const pendingTasks = tasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status));
    const completedTasks = tasks.filter((t) => t.status === 'Completed');
    const overdueTasks = pendingTasks.filter((t) => t.dueDate && new Date(t.dueDate) < now);
    const activeProjectsList = projects.filter((p) => !['Completed', 'Cancelled', 'Archived'].includes(p.status));
    const completedProjectsList = projects.filter((p) => p.status === 'Completed');
    const delayedProjectsList = projects.filter(
      (p) => p.health === 'Delayed' || (!['Completed', 'Cancelled'].includes(p.status) && p.dueDate && new Date(p.dueDate) < now)
    );

    const teamCoveragePct = employees.length
      ? Math.round((teamMemberUserIds.size / employees.length) * 100)
      : (enrichedTeams.length > 0 ? 100 : 0);
    const onTimeTaskPct = tasks.length
      ? Math.max(0, Math.round(((tasks.length - overdueTasks.length) / tasks.length) * 100))
      : 100;
    const projectHealthPct = projects.length
      ? Math.max(0, Math.round(((projects.length - delayedProjectsList.length) / projects.length) * 100))
      : 100;

    const health = computeHealthScore({
      hasManager: Boolean(dept.manager),
      teamCoveragePct,
      onTimeTaskPct,
      projectHealthPct,
      attendancePct: employees.length ? attendanceRate : 100,
    });

    // Upcoming deadlines (projects + tasks + targets due within next 30 days or overdue)
    const next30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const upcomingDeadlines = [
      ...activeProjectsList
        .filter((p) => p.dueDate && new Date(p.dueDate) <= next30)
        .map((p) => ({
          id: String(p._id),
          type: 'Project',
          title: p.name,
          dueDate: p.dueDate,
          status: p.status,
          priority: p.priority,
          ownerName: p.teamName || p.ownerName || 'Department',
          isOverdue: new Date(p.dueDate) < now,
        })),
      ...pendingTasks
        .filter((t) => t.dueDate && new Date(t.dueDate) <= next30)
        .map((t) => ({
          id: String(t._id),
          type: 'Task',
          title: t.title,
          dueDate: t.dueDate,
          status: t.status,
          priority: t.priority,
          ownerName: t.assignedToName || t.teamName || 'Unassigned',
          isOverdue: new Date(t.dueDate) < now,
        })),
      ...targets
        .filter((tg) => tg.endDate && new Date(tg.endDate) <= next30 && tg.status !== 'Achieved')
        .map((tg) => ({
          id: String(tg._id),
          type: 'Target',
          title: tg.title,
          dueDate: tg.endDate,
          status: tg.healthCondition || tg.status,
          priority: 'High',
          ownerName: tg.teamName || deptName,
          isOverdue: new Date(tg.endDate) < now,
        })),
    ]
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 20);

    // Merged Activity History (AccessAudit + EmployeeHistory + Team history)
    const activityFeed = [
      ...recentAuditLogs.map((a) => ({
        id: `audit-${a._id}`,
        source: 'Audit',
        action: a.action,
        title: a.employeeName,
        details: a.reason || a.moduleName,
        actor: a.performedByName,
        timestamp: a.date || a.createdAt,
      })),
      ...deptEmployeeHistory.map((h) => ({
        id: `emphist-${h._id}`,
        source: 'HR Transfer',
        action: h.changeType || h.action,
        title: h.employeeName,
        details: `${h.previousDepartment || '—'} → ${h.newDepartment || '—'}${h.reason ? ` (${h.reason})` : ''}`,
        actor: h.performedByName,
        timestamp: h.effectiveDate || h.createdAt,
      })),
      ...enrichedTeams.flatMap((t) =>
        (t.history || []).map((th, idx) => ({
          id: `teamhist-${t._id}-${idx}`,
          source: `Team: ${t.name}`,
          action: th.action,
          title: t.name,
          details: th.details,
          actor: th.performedByName,
          timestamp: th.timestamp,
        }))
      ),
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 60);

    // Derive department domain (unchanged backward-compatible block)
    const deptCode = dept.code || deriveDepartmentCode(dept.name);
    const nameClean = String(deptName || '').trim();
    const isFinance = deptCode === 'FIN' || /\b(finance|financial|accounts)\b/i.test(nameClean);
    const isIT = deptCode === 'IT' || deptCode === 'TECH' || /\b(it|tech|technology|information technology|software|developer|engineering)\b/i.test(nameClean);
    const isBD = deptCode === 'BD' || /\b(business development|sales|bd|marketing|client relations)\b/i.test(nameClean);
    const isHR = deptCode === 'HR' || /\b(hr|human resources|people|talent|recruitment)\b/i.test(nameClean);
    const isAdmin = /\b(admin|administration|executive|management|operations|ops)\b/i.test(nameClean);

    let deptDomain = 'COMMON';
    if (isFinance) deptDomain = 'FINANCE';
    else if (isIT) deptDomain = 'IT';
    else if (isBD) deptDomain = 'BUSINESS_DEVELOPMENT';
    else if (isHR) deptDomain = 'HR';
    else if (isAdmin) deptDomain = 'ADMIN';

    let deptSpecificMetrics = {
      domain: deptDomain,
      data: {}
    };
    let specializedRecords = {};

    if (isFinance) {
      const [invoices, expenses, payrolls] = await Promise.all([
        Invoice.find({}).select('invoiceNumber clientName amount total paidAmount balance status issueDate dueDate').sort({ createdAt: -1 }).limit(100).lean(),
        Expense.find({}).select('title category categoryType amount total paidAmount balance status dueDate createdAt').sort({ createdAt: -1 }).limit(100).lean(),
        Payroll.find({}).select('month year status paymentStatus netSalary totalSalary').sort({ createdAt: -1 }).limit(50).lean()
      ]);

      const paidInvoices = invoices.filter(i => i.status === 'Paid');
      const pendingInvoices = invoices.filter(i => ['Pending Approval', 'Issued', 'Sent', 'Partially Paid'].includes(i.status));
      const overdueInvoices = invoices.filter(i => i.status === 'Overdue' || (i.dueDate && new Date(i.dueDate) < new Date() && i.status !== 'Paid'));
      const totalReceivables = pendingInvoices.reduce((acc, curr) => acc + (curr.balance || (curr.total - (curr.paidAmount || 0)) || 0), 0);
      const totalRevenue = paidInvoices.reduce((acc, curr) => acc + (curr.paidAmount || curr.total || 0), 0);
      const totalExpenses = expenses.reduce((acc, curr) => acc + (curr.total || curr.amount || 0), 0);
      const pendingApprovals = invoices.filter(i => i.status === 'Pending Approval').length + expenses.filter(e => e.status === 'Pending').length;

      deptSpecificMetrics.data = {
        totalInvoices: invoices.length,
        paidInvoicesCount: paidInvoices.length,
        pendingInvoicesCount: pendingInvoices.length,
        overdueInvoicesCount: overdueInvoices.length,
        totalReceivables,
        totalRevenue,
        totalExpenses,
        pendingApprovals,
        payrollRecordsCount: payrolls.length
      };
      specializedRecords = {
        invoices: invoices.slice(0, 20),
        expenses: expenses.slice(0, 20),
        payrolls: payrolls.slice(0, 20)
      };
    } else if (isIT) {
      const [tickets, bugs, techRequests, assets] = await Promise.all([
        ITTicket.find({}).select('ticketId title status priority category assignedTo createdAt resolvedAt').sort({ createdAt: -1 }).limit(100).lean(),
        ITBug.find({}).select('bugId title severity status module environment reportedBy assignedTo createdAt').sort({ createdAt: -1 }).limit(100).lean(),
        ITTechnicalRequest.find({}).select('requestId title requestType priority status requestedBy createdAt').sort({ createdAt: -1 }).limit(100).lean(),
        ITAsset.find({}).select('assetId name assetType status expiryDate renewalCost provider').sort({ expiryDate: 1 }).lean()
      ]);

      const openTickets = tickets.filter(t => ['Open', 'In Progress', 'Pending'].includes(t.status));
      const resolvedTickets = tickets.filter(t => ['Resolved', 'Closed'].includes(t.status));
      const openBugs = bugs.filter(b => b.status !== 'Resolved' && b.status !== 'Closed');
      const criticalBugs = bugs.filter(b => ['Critical', 'High'].includes(b.severity) && b.status !== 'Resolved' && b.status !== 'Closed');
      const pendingRequests = techRequests.filter(r => r.status === 'Pending' || r.status === 'In Progress');
      const next30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const expiringAssets = assets.filter(a => a.expiryDate && new Date(a.expiryDate) <= next30Days && new Date(a.expiryDate) >= now);

      deptSpecificMetrics.data = {
        totalTickets: tickets.length,
        openTicketsCount: openTickets.length,
        resolvedTicketsCount: resolvedTickets.length,
        totalBugs: bugs.length,
        openBugsCount: openBugs.length,
        criticalBugsCount: criticalBugs.length,
        pendingRequestsCount: pendingRequests.length,
        totalAssets: assets.length,
        expiringAssetsCount: expiringAssets.length
      };
      specializedRecords = {
        tickets: tickets.slice(0, 20),
        bugs: bugs.slice(0, 20),
        techRequests: techRequests.slice(0, 20),
        assets: assets.slice(0, 20)
      };
    } else if (isBD) {
      const [leads, deals, clients, bdTargets] = await Promise.all([
        Lead.find({}).select('leadCode name email phone company source priority status estimatedValue createdAt').sort({ createdAt: -1 }).limit(100).lean(),
        Deal.find({}).select('dealId title value amount probability stage status client lead closingDate createdAt').sort({ createdAt: -1 }).limit(100).lean(),
        Client.find({ status: { $ne: 'Inactive' } }).select('clientCode name email company phone status totalProjects totalSpent').sort({ createdAt: -1 }).limit(50).lean(),
        BDTarget.find({}).select('title targetAmount achievedAmount period startDate endDate status').lean()
      ]);

      const activeLeads = leads.filter(l => !['Closed Lost', 'Disqualified'].includes(l.status));
      const qualifiedLeads = leads.filter(l => ['Qualified', 'In Negotiation', 'Proposal Sent'].includes(l.status));
      const totalPipelineValue = deals.reduce((acc, curr) => acc + (curr.value || curr.amount || 0), 0);
      const activeDeals = deals.filter(d => !['Closed Won', 'Closed Lost'].includes(d.stage || d.status));
      const wonDeals = deals.filter(d => d.stage === 'Closed Won' || d.status === 'Won');

      deptSpecificMetrics.data = {
        totalLeads: leads.length,
        activeLeadsCount: activeLeads.length,
        qualifiedLeadsCount: qualifiedLeads.length,
        totalDeals: deals.length,
        activeDealsCount: activeDeals.length,
        wonDealsCount: wonDeals.length,
        pipelineValue: totalPipelineValue,
        clientsCount: clients.length,
        targetsCount: bdTargets.length
      };
      specializedRecords = {
        leads: leads.slice(0, 20),
        deals: deals.slice(0, 20),
        clients: clients.slice(0, 20),
        targets: bdTargets
      };
    } else if (isHR) {
      const [candidates, resignations, hrReviews] = await Promise.all([
        Candidate.find({}).select('candidateId name email position status stage rating createdAt').sort({ createdAt: -1 }).limit(50).lean(),
        Resignation.find({}).select('employee reason resignationDate noticePeriod status createdAt').sort({ createdAt: -1 }).limit(50).lean(),
        PerformanceReview.find({}).select('employee reviewPeriod rating overallRating status createdAt').sort({ createdAt: -1 }).limit(50).lean()
      ]);

      const probationCount = employees.filter(e =>
        e.jobDetails?.employmentType === 'Probation' ||
        e.employmentStatus === 'Probation' ||
        /probation/i.test(e.designation || '')
      ).length;
      const activeRecruitment = candidates.filter(c => ['Screening', 'Interview', 'Offered'].includes(c.stage || c.status)).length;
      const pendingResignations = resignations.filter(r => r.status === 'Pending' || r.status === 'Under Review').length;

      deptSpecificMetrics.data = {
        totalStaff: employees.length,
        activeStaff: employees.filter(e => e.isActive).length,
        probationCount,
        activeRecruitment,
        pendingLeaves: departmentLeaves.filter(l => l.status === 'Pending').length,
        pendingResignations,
        performanceReviewsCount: hrReviews.length
      };
      specializedRecords = {
        candidates: candidates.slice(0, 20),
        resignations: resignations.slice(0, 20),
        performanceReviews: hrReviews.slice(0, 20)
      };
    } else {
      deptSpecificMetrics.data = {
        totalEmployees: employees.length,
        activeEmployees: employees.filter(e => e.isActive).length,
        assignedAdminsCount: assignedAdmins.length,
        activeProjectsCount: activeProjectsList.length,
        completedProjectsCount: completedProjectsList.length,
        pendingTasksCount: pendingTasks.length,
        attendanceRate
      };
    }

    const avgRating = performanceReviews.length
      ? Math.round((performanceReviews.reduce((s, r) => s + (r.overallRating || 0), 0) / performanceReviews.length) * 10) / 10
      : null;

    res.json(successResponse({
      department: {
        ...dept,
        code: dept.code || deriveDepartmentCode(dept.name)
      },
      summary: {
        totalEmployees: employees.length,
        activeEmployees: employees.filter((e) => e.isActive).length,
        assignedAdminsCount: assignedAdmins.length,
        managersCount: managers.length,
        teamsCount: enrichedTeams.length,
        activeTeamsCount: enrichedTeams.filter((t) => t.status === 'Active').length,
        employeesWithoutTeamCount: employeesWithoutTeam.length,
        activeProjectsCount: activeProjectsList.length,
        completedProjectsCount: completedProjectsList.length,
        delayedProjectsCount: delayedProjectsList.length,
        totalTasksCount: tasks.length,
        pendingTasksCount: pendingTasks.length,
        completedTasksCount: completedTasks.length,
        overdueTasksCount: overdueTasks.length,
        taskCompletionRate: tasks.length ? Math.round((completedTasks.length / tasks.length) * 100) : 0,
        pendingLeavesCount: departmentLeaves.filter((l) => l.status === 'Pending').length,
        targetsCount: targets.length,
        avgRating,
        healthScore: health.score,
        healthStatus: health.status,
        healthBreakdown: {
          hasManager: Boolean(dept.manager),
          teamCoveragePct,
          onTimeTaskPct,
          projectHealthPct,
          attendanceRate,
        },
        attendanceToday: {
          present: presentCount,
          late: lateCount,
          halfDay: halfDayCount,
          absent: absentCount,
          attendanceRate
        }
      },
      departmentSpecificMetrics: deptSpecificMetrics,
      specializedRecords: specializedRecords,
      employees,
      allActiveEmployees,
      employeesWithoutTeam,
      teams: enrichedTeams,
      admins: assignedAdmins,
      allSystemAdmins,
      structure: {
        head: dept.manager,
        managers,
        teamLeads,
        teams: enrichedTeams,
        unassignedReporting
      },
      rolesAndAccess: {
        roleCounts,
        roles: Object.keys(roleCounts).map((roleKey) => ({
          roleKey,
          userCount: roleCounts[roleKey]
        }))
      },
      projects,
      tasks,
      targets,
      performanceReviews,
      upcomingDeadlines,
      attendance: {
        todayRecords: deptAttendance,
        trend14Days: attendanceTrend,
        stats: {
          present: presentCount,
          late: lateCount,
          halfDay: halfDayCount,
          absent: absentCount
        }
      },
      leaves: departmentLeaves,
      workload: workloadByEmployee,
      auditHistory: recentAuditLogs,
      activityFeed
    }, 'Department workspace retrieved successfully'));
  }),

  // 4. Assign Department Head
  assignDepartmentHead: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { managerId } = req.body;

    const department = await Department.findById(id);
    if (!department) throw createNotFoundError('Department not found');

    let managerUser = null;
    if (managerId) {
      managerUser = await User.findById(managerId);
      if (!managerUser) throw createNotFoundError('Selected employee not found');

      // Update employee department if needed
      if (managerUser.department !== department.name) {
        await User.findByIdAndUpdate(managerId, { department: department.name });
      }
    }

    const previousManager = department.manager;
    department.manager = managerId || null;
    await department.save();

    // Log in AccessAudit
    try {
      await AccessAudit.create({
        employee: managerId || req.user._id,
        employeeName: managerUser ? `${managerUser.firstName} ${managerUser.lastName}` : 'Unassigned',
        department: department.name,
        action: 'DEPARTMENT_HEAD_ASSIGNED',
        moduleKey: 'departments',
        moduleName: 'Departments Management',
        reason: `Department head updated for ${department.name}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) { }

    res.json(successResponse(department, 'Department Head successfully updated'));
  }),

  // 5. Assign Admin to Department
  assignDepartmentAdmin: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { adminId, action = 'assign' } = req.body; // 'assign' | 'unassign'

    const department = await Department.findById(id);
    if (!department) throw createNotFoundError('Department not found');

    const adminAccount = await Admin.findById(adminId);
    if (!adminAccount) throw createNotFoundError('Admin account not found');

    const deptName = department.name;
    const assigned = new Set(adminAccount.assignedDepartments || []);

    if (action === 'assign') {
      assigned.add(deptName);
      if (!adminAccount.department) adminAccount.department = deptName;
    } else {
      assigned.delete(deptName);
      if (adminAccount.department === deptName) {
        adminAccount.department = Array.from(assigned)[0] || '';
      }
    }

    adminAccount.assignedDepartments = Array.from(assigned);
    await adminAccount.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: adminAccount._id,
        employeeName: `${adminAccount.firstName || ''} ${adminAccount.lastName || ''}`.trim() || adminAccount.email,
        department: deptName,
        action: action === 'assign' ? 'ADMIN_ASSIGNED_TO_DEPARTMENT' : 'ADMIN_UNASSIGNED_FROM_DEPARTMENT',
        moduleKey: 'departments',
        moduleName: 'Admin Management',
        reason: `Admin ${action === 'assign' ? 'assigned to' : 'removed from'} ${deptName}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) { }

    res.json(successResponse(adminAccount, `Admin ${action === 'assign' ? 'assigned to' : 'removed from'} department successfully`));
  }),

  // 6. Transfer Employee to Department
  transferEmployee: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { employeeId, newDepartmentName } = req.body;

    const employee = await User.findById(employeeId);
    if (!employee) throw createNotFoundError('Employee not found');

    const targetDeptName = newDepartmentName || (await Department.findById(id))?.name;
    if (!targetDeptName) throw createValidationError('Valid target department name is required');

    const previousDept = employee.department || 'Unassigned';
    employee.department = targetDeptName;
    if (!employee.jobDetails) employee.jobDetails = {};
    employee.jobDetails.department = targetDeptName;
    await employee.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: employee._id,
        employeeName: `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || employee.email,
        department: targetDeptName,
        action: 'EMPLOYEE_DEPARTMENT_TRANSFERRED',
        moduleKey: 'departments',
        moduleName: 'Departments Management',
        reason: `Employee transferred from ${previousDept} to ${targetDeptName}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) { }

    res.json(successResponse(employee, `Employee transferred to ${targetDeptName} successfully`));
  }),

  // 7. Update Admin Panel Access & Permissions for an Admin Account
  updateAdminAccess: asyncHandler(async (req, res) => {
    const { adminId } = req.params;
    const { allowedModules, permissions, assignedDepartments, isActive, designation } = req.body;

    const admin = await Admin.findById(adminId);
    if (!admin) throw createNotFoundError('Admin account not found');

    if (allowedModules !== undefined) admin.allowedModules = allowedModules;
    if (permissions !== undefined) admin.permissions = permissions;
    if (assignedDepartments !== undefined) admin.assignedDepartments = assignedDepartments;
    if (isActive !== undefined) admin.isActive = isActive;
    if (designation !== undefined) admin.designation = designation;

    await admin.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: admin._id,
        employeeName: `${admin.firstName || ''} ${admin.lastName || ''}`.trim() || admin.email,
        department: admin.department || 'All',
        action: 'ADMIN_ACCESS_PERMISSIONS_UPDATED',
        moduleKey: 'access-control',
        moduleName: 'Admin Panel Access Control',
        reason: `Super Admin updated module access and permissions for admin: ${admin.email}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) { }

    res.json(successResponse(admin, 'Admin access and permissions updated successfully'));
  }),

  // 8. Super Admin Direct Action on Department Leave Request
  handleLeaveAction: asyncHandler(async (req, res) => {
    const { leaveId } = req.params;
    const { status, reviewNote } = req.body; // 'Approved' | 'Rejected'

    if (!['Approved', 'Rejected'].includes(status)) {
      throw createValidationError('Status must be Approved or Rejected');
    }

    const leave = await LeaveRequest.findById(leaveId).populate('user', 'firstName lastName email department');
    if (!leave) throw createNotFoundError('Leave request not found');

    leave.status = status;
    leave.reviewNote = reviewNote || `Leave ${status} by Super Admin`;
    leave.reviewedBy = req.user._id;
    leave.reviewedAt = new Date();
    await leave.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: leave.user?._id || req.user._id,
        employeeName: leave.user ? `${leave.user.firstName} ${leave.user.lastName}` : 'Employee',
        department: leave.user?.department || 'Department',
        action: `LEAVE_REQUEST_${status.toUpperCase()}`,
        moduleKey: 'leave-requests',
        moduleName: 'Leave Management',
        reason: `Super Admin marked leave as ${status}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) { }

    res.json(successResponse(leave, `Leave request ${status} successfully`));
  }),

  // 9. Unassigned Employees List
  getUnassignedEmployees: asyncHandler(async (_req, res) => {
    const unassigned = await User.find({
      role: 'employee',
      $or: [
        { department: { $in: ['', null, 'Unassigned'] } },
        { department: { $exists: false } }
      ]
    }).select('firstName lastName email phone designation createdAt').lean();

    res.json(successResponse(unassigned, 'Unassigned employees retrieved'));
  }),

  // 10. Impact Assessment Before Department Deactivation
  getDepartmentImpact: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const dept = await Department.findById(id);
    if (!dept) throw createNotFoundError('Department not found');

    const deptName = dept.name;
    const [employeesCount, activeProjectsCount, pendingTasksCount, pendingLeavesCount, adminsCount] = await Promise.all([
      User.countDocuments({ department: deptName }),
      Project.countDocuments({ department: deptName, status: { $ne: 'Completed' } }),
      Task.countDocuments({ department: deptName, status: { $ne: 'Completed' } }),
      LeaveRequest.countDocuments({ status: 'Pending' }),
      Admin.countDocuments({ $or: [{ department: deptName }, { assignedDepartments: deptName }] })
    ]);

    const impactLevel = (employeesCount > 5 || activeProjectsCount > 0) ? 'HIGH' : (employeesCount > 0 ? 'MEDIUM' : 'LOW');

    res.json(successResponse({
      department: deptName,
      employeesCount,
      activeProjectsCount,
      pendingTasksCount,
      pendingLeavesCount,
      adminsCount,
      impactLevel,
      warningMessage: impactLevel === 'HIGH'
        ? `Warning: This department has ${employeesCount} employees and ${activeProjectsCount} active projects. Deactivating will impact active business operations.`
        : (employeesCount > 0
          ? `Notice: This department has ${employeesCount} assigned employees. Please reassign them prior to deactivation.`
          : 'Safe to deactivate. No employees or active projects attached.')
    }, 'Impact assessment calculated'));
  }),

  // 11. Toggle Department Status (Activate / Deactivate)
  toggleStatus: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const dept = await Department.findById(id);
    if (!dept) throw createNotFoundError('Department not found');

    const nextStatus = req.body.status && ['Active', 'Inactive'].includes(req.body.status)
      ? req.body.status
      : (dept.status === 'Active' ? 'Inactive' : 'Active');

    const prevStatus = dept.status;
    dept.status = nextStatus;
    await dept.save();

    try {
      await AccessAudit.create({
        employee: req.user._id || req.user.userId,
        employeeName: dept.name,
        department: dept.name,
        action: nextStatus === 'Active' ? 'DEPARTMENT_ACTIVATED' : 'DEPARTMENT_DEACTIVATED',
        moduleKey: 'departments',
        moduleName: 'Departments Management',
        previousStatus: prevStatus,
        newStatus: nextStatus,
        reason: `Department ${dept.name} status changed from ${prevStatus} to ${nextStatus}`,
        performedBy: req.user._id || req.user.userId,
        performedByName: getEmpDisplayName(req.user),
      });
    } catch {
      // Non-blocking
    }

    res.json(successResponse(dept, `Department "${dept.name}" is now ${nextStatus}`));
  }),

  // 12. Company Hierarchy Tree (Company -> Departments -> Teams -> Leaders -> Members)
  getHierarchyTree: asyncHandler(async (_req, res) => {
    const [departments, teams, employees] = await Promise.all([
      Department.find().populate('manager', 'firstName lastName email designation personalInfo').sort({ name: 1 }).lean(),
      Team.find({ status: { $ne: 'Archived' } })
        .populate('teamLead', 'firstName lastName email designation personalInfo')
        .populate('members.user', 'firstName lastName email designation isActive personalInfo')
        .sort({ name: 1 })
        .lean(),
      User.find({ role: 'employee' })
        .select('firstName lastName email designation department jobDetails isActive personalInfo')
        .sort({ firstName: 1 })
        .lean(),
    ]);

    const tree = departments.map((dept) => {
      const deptEmps = employees.filter((e) => matchesName(getEmpDept(e), dept.name));
      const deptTeams = teams.filter(
        (t) => String(t.department) === String(dept._id) || matchesName(t.departmentName, dept.name)
      );
      const assignedIds = new Set();
      deptTeams.forEach((t) => (t.members || []).forEach((m) => m.user && assignedIds.add(String(m.user._id))));

      return {
        _id: dept._id,
        name: dept.name,
        code: dept.code || deriveDepartmentCode(dept.name),
        status: dept.status,
        manager: dept.manager,
        totalEmployees: deptEmps.length,
        teams: deptTeams.map((t) => ({
          _id: t._id,
          name: t.name,
          code: t.code,
          status: t.status,
          teamLead: t.teamLead,
          memberCount: (t.members || []).filter((m) => m.user).length,
          members: (t.members || []).filter((m) => m.user),
        })),
        unassignedToTeam: deptEmps.filter((e) => !assignedIds.has(String(e._id))),
      };
    });

    res.json(successResponse(tree, 'Organization hierarchy retrieved'));
  }),

  // 13. Create Department Target / Goal (using existing Target model)
  createDepartmentTarget: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const dept = await Department.findById(id).populate('manager', 'firstName lastName email personalInfo');
    if (!dept) throw createNotFoundError('Department not found');

    const {
      title,
      description = '',
      category = 'Productivity',
      targetValue,
      actualValue = 0,
      unit = 'Percentage',
      periodType = 'Quarterly',
      endDate = null,
      teamName = '',
      sourceModule = 'None',
    } = req.body;

    if (!String(title || '').trim()) throw createValidationError('Target title is required');
    const targetNum = Number(targetValue);
    if (!Number.isFinite(targetNum) || targetNum <= 0) {
      throw createValidationError('Target value must be greater than 0');
    }

    const actualNum = Math.max(0, Number(actualValue) || 0);
    const rate = Math.round((actualNum / targetNum) * 100);
    const actorId = req.user._id || req.user.userId;
    const actorName = getEmpDisplayName(req.user);

    const created = await Target.create({
      title: String(title).trim(),
      description: String(description).trim(),
      category,
      assignmentLevel: teamName ? 'Team' : 'Department',
      department: dept.name,
      departmentCoordinator: dept.manager?._id || null,
      teamName: String(teamName || '').trim(),
      targetOwner: dept.manager?._id || actorId,
      targetOwnerName: dept.manager ? getEmpDisplayName(dept.manager) : actorName,
      unit,
      targetValue: targetNum,
      actualValue: actualNum,
      manualAdjustmentValue: actualNum,
      achievementRate: rate,
      remainingGap: Math.max(0, targetNum - actualNum),
      trackingMethod: sourceModule === 'None' ? 'Manual' : 'Hybrid',
      sourceModule,
      periodType,
      startDate: new Date(),
      endDate: endDate || null,
      status: rate >= 100 ? 'Achieved' : 'Active',
      healthCondition: rate >= 80 ? 'On Track' : rate >= 45 ? 'At Risk' : 'Behind',
      createdBy: actorId,
    });

    res.status(201).json(createdResponse(created, `Goal "${created.title}" created for ${dept.name}`));
  }),

  // 14. Create Department Project Directly (optionally linked to a Team)
  createDepartmentProject: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const dept = await Department.findById(id).populate('manager', 'firstName lastName email personalInfo');
    if (!dept) throw createNotFoundError('Department not found');

    const { name, description = '', priority = 'Medium', startDate = null, dueDate = null, teamId = null, category } = req.body;
    if (!String(name || '').trim()) throw createValidationError('Project name is required');

    let linkedTeam = null;
    if (teamId && mongoose.Types.ObjectId.isValid(teamId)) {
      linkedTeam = await Team.findById(teamId).populate('members.user', 'firstName lastName email personalInfo').lean();
    }

    const actorId = req.user._id || req.user.userId;
    const actorName = getEmpDisplayName(req.user);
    const isNonTech = /\b(hr|finance|bd|business development|sales|marketing|video|operations|admin)\b/i.test(dept.name);

    const teamDocs = linkedTeam
      ? (linkedTeam.members || [])
        .filter((m) => m.user)
        .map((m) => ({
          user: m.user._id,
          name: getEmpDisplayName(m.user),
          email: m.user.email || '',
          role: m.role || 'Member',
        }))
      : [];

    const project = await Project.create({
      name: String(name).trim(),
      description: String(description).trim(),
      category: category || (isNonTech ? 'Non-Tech' : 'Tech'),
      status: 'Active',
      priority,
      health: 'On Track',
      department: dept.name,
      teamId: linkedTeam?._id || null,
      teamName: linkedTeam?.name || '',
      owner: dept.manager?._id || actorId,
      ownerName: dept.manager ? getEmpDisplayName(dept.manager) : actorName,
      startDate: startDate || new Date(),
      dueDate: dueDate || null,
      team: teamDocs,
      sharedWith: teamDocs.map((m) => m.user),
      history: [
        {
          action: 'DEPARTMENT_PROJECT_CREATED',
          performedBy: actorId,
          performedByName: actorName,
          toValue: linkedTeam ? `${dept.name} / ${linkedTeam.name}` : dept.name,
          note: `Created from ${dept.name} Department Workspace`,
        },
      ],
    });

    res.status(201).json(createdResponse(project, `Project "${project.name}" created in ${dept.name}`));
  }),

  // 15. Create Department Task Directly (optionally linked to Team / Project / Assignees)
  createDepartmentTask: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const dept = await Department.findById(id);
    if (!dept) throw createNotFoundError('Department not found');

    const { title, description = '', priority = 'Medium', dueDate = null, projectId = null, teamId = null, assignedTo = [] } = req.body;
    if (!String(title || '').trim()) throw createValidationError('Task title is required');

    const validAssignees = Array.isArray(assignedTo) ? assignedTo.filter((uid) => mongoose.Types.ObjectId.isValid(uid)) : [];
    const assigneeUsers = validAssignees.length
      ? await User.find({ _id: { $in: validAssignees } }).select('firstName lastName email personalInfo').lean()
      : [];

    let linkedTeam = null;
    if (teamId && mongoose.Types.ObjectId.isValid(teamId)) {
      linkedTeam = await Team.findById(teamId).populate('teamLead', 'firstName lastName email personalInfo').lean();
    }

    let linkedProject = null;
    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      linkedProject = await Project.findById(projectId).select('name').lean();
    }

    const actorId = req.user._id || req.user.userId;
    const actorName = getEmpDisplayName(req.user);

    const task = await Task.create({
      title: String(title).trim(),
      description: String(description).trim(),
      assignmentType: linkedTeam ? 'Team' : (validAssignees.length > 0 ? 'Individual' : 'Department'),
      department: dept.name,
      teamId: linkedTeam?._id || null,
      teamName: linkedTeam?.name || '',
      teamLead: linkedTeam?.teamLead?._id || null,
      teamLeadName: linkedTeam?.teamLead ? getEmpDisplayName(linkedTeam.teamLead) : '',
      assignedTo: validAssignees,
      assignedToName: assigneeUsers.map((u) => getEmpDisplayName(u)).join(', '),
      projectId: linkedProject?._id || null,
      projectName: linkedProject?.name || '',
      priority,
      status: 'To Do',
      dueDate: dueDate || null,
      assignedBy: actorId,
      assignedByName: actorName,
      createdBy: actorId,
      createdByName: actorName,
      history: [
        {
          action: 'DEPARTMENT_TASK_CREATED',
          performedBy: actorId,
          performedByName: actorName,
          toValue: linkedTeam?.name || dept.name,
          note: `Created from ${dept.name} Department Workspace`,
        },
      ],
    });

    res.status(201).json(createdResponse(task, `Task "${task.title}" created in ${dept.name}`));
  })
};
