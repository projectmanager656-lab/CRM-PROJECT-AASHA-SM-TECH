import mongoose from 'mongoose';
import Attendance from '../models/Attendance.js';
import AttendanceShift from '../models/AttendanceShift.js';
import AttendanceRegularization from '../models/AttendanceRegularization.js';
import CalendarEvent from '../models/CalendarEvent.js';
import CompanySetting from '../models/CompanySetting.js';
import Department from '../models/Department.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { effectiveDepartment, isHrDepartment, isITDepartment, isBDDepartment, isFinanceDepartment } from '../middleware/auth.middleware.js';
import { sanitizeCompanySetting } from './CompanySettingController.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';
import { createdResponse, successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const normalizeDeptKey = (val) => String(val || '').trim().toUpperCase();

export const resolveActorName = async (user = {}) => {
  const fromToken = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  if (fromToken) return fromToken;
  if (user.userId && mongoose.Types.ObjectId.isValid(user.userId)) {
    const u = await User.findById(user.userId).select('firstName lastName email personalInfo.fullName').lean();
    if (u) {
      return u.personalInfo?.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'HR Manager';
    }
  }
  return user.email || 'HR Manager';
};

export const departmentMatchesGroup = (deptA, deptB) => {
  const a = normalizeDeptKey(deptA);
  const b = normalizeDeptKey(deptB);
  if (!a || !b) return false;
  if (a === b) return true;
  if (isITDepartment(a) && isITDepartment(b)) return true;
  if (isHrDepartment(a) && isHrDepartment(b)) return true;
  if (isFinanceDepartment(a) && isFinanceDepartment(b)) return true;
  if (isBDDepartment(a) && isBDDepartment(b)) return true;
  return false;
};

/**
 * Resolves company-wide (HR/Admin/SuperAdmin), Department Head, or Employee-only scope.
 */
export const resolveAttendanceAccess = async (user = {}) => {
  const role = String(user?.role || '').trim().toLowerCase();
  const userDept = effectiveDepartment(user);
  const rbacKey = String(user?.rbacRoleKey || '').trim().toLowerCase();

  if (['admin', 'super_admin'].includes(role) || isHrDepartment(userDept) || rbacKey.includes('hr')) {
    return {
      mode: 'company',
      isCompanyWide: true,
      isDeptHead: false,
      isEmployeeOnly: false,
      canApprove: true,
      canManageConfig: ['admin', 'super_admin'].includes(role) || isHrDepartment(userDept) || rbacKey.includes('hr'),
      canManageNetworkConfig: ['admin', 'super_admin'].includes(role),
      managedDepartments: [],
      userId: String(user.userId || ''),
    };
  }

  let managedDepts = [];
  if (user.userId && mongoose.Types.ObjectId.isValid(user.userId)) {
    const deptDocs = await Department.find({ manager: user.userId, status: 'Active' }).select('name').lean();
    managedDepts = deptDocs.map((d) => String(d.name || '').trim()).filter(Boolean);
  }

  const isRoleManager = role === 'manager' || /head|manager|lead/.test(rbacKey);
  if (managedDepts.length > 0 || (isRoleManager && userDept)) {
    if (userDept && !managedDepts.some((d) => departmentMatchesGroup(d, userDept))) {
      managedDepts.push(userDept);
    }
    return {
      mode: 'department',
      isCompanyWide: false,
      isDeptHead: true,
      isEmployeeOnly: false,
      canApprove: true,
      canManageConfig: false,
      canManageNetworkConfig: false,
      managedDepartments: managedDepts,
      userId: String(user.userId || ''),
    };
  }

  return {
    mode: 'self',
    isCompanyWide: false,
    isDeptHead: false,
    isEmployeeOnly: true,
    canApprove: false,
    canManageConfig: false,
    canManageNetworkConfig: false,
    managedDepartments: [],
    userId: String(user.userId || ''),
  };
};

export const userInManagedDepartments = (targetUser, managedDepartments = []) => {
  const targetDept = targetUser?.jobDetails?.department || targetUser?.department || '';
  if (!targetDept) return false;
  return managedDepartments.some((d) => departmentMatchesGroup(targetDept, d));
};

export const sanitizeAttendanceForRole = (record, access) => {
  if (!record) return record;
  const obj = typeof record.toObject === 'function' ? record.toObject() : { ...record };
  if (access?.isCompanyWide) return obj;

  const isSelf = String(obj.user?._id || obj.user || obj.employeeId || '') === String(access?.userId || '');
  if (!isSelf) {
    // Strip raw network IP & precise GPS coordinates for non-HR viewers
    delete obj.checkInIp;
    delete obj.checkOutIp;
    if (obj.checkInLocation) {
      obj.checkInLocation = { status: obj.checkInLocation.status, timestamp: obj.checkInLocation.timestamp };
    }
    if (obj.checkOutLocation) {
      obj.checkOutLocation = { status: obj.checkOutLocation.status, timestamp: obj.checkOutLocation.timestamp };
    }
  } else {
    // Mask precise GPS coordinates even for employee record responses
    if (obj.checkInLocation) {
      obj.checkInLocation = { status: obj.checkInLocation.status, timestamp: obj.checkInLocation.timestamp };
    }
    if (obj.checkOutLocation) {
      obj.checkOutLocation = { status: obj.checkOutLocation.status, timestamp: obj.checkOutLocation.timestamp };
    }
  }
  return obj;
};

export const getPolicySettings = async () => {
  return CompanySetting.findOneAndUpdate(
    { key: 'company' },
    { $setOnInsert: { key: 'company' } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
};

export const resolveShiftForUser = async (userId, department = '') => {
  const shifts = await AttendanceShift.find({ isActive: true }).lean();
  if (!shifts.length) return null;
  const uid = String(userId || '');
  const byUser = shifts.find((s) => (s.assignedEmployees || []).some((e) => String(e) === uid));
  if (byUser) return byUser;
  if (department) {
    const byDept = shifts.find((s) => (s.departments || []).some((d) => departmentMatchesGroup(d, department)));
    if (byDept) return byDept;
  }
  return shifts.find((s) => s.isDefault) || null;
};

const parseHHMMOnDate = (dateStr, hhmm) => {
  if (!dateStr || !hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const d = new Date(`${dateStr}T${hhmm}:00`);
  return isNaN(d.getTime()) ? null : d;
};

export const computeAttendanceMetrics = ({
  date,
  checkIn,
  checkOut,
  policy = {},
  shift = null,
}) => {
  const startTimeStr = shift?.startTime || policy?.workStartTime || '09:30';
  const endTimeStr = shift?.endTime || policy?.workEndTime || '18:30';
  const graceMinutes = Number(shift?.graceMinutes ?? policy?.graceMinutes ?? 15);
  const requiredMinutes = Number(
    shift?.requiredMinutes ?? Math.round((policy?.requiredWorkingHours || 8) * 60)
  );
  const halfDayThreshold = Number(policy?.halfDayThresholdMinutes ?? Math.round(requiredMinutes / 2));
  const overtimeEnabled = policy?.overtimeEnabled !== false;
  const overtimeThreshold = Number(policy?.overtimeThresholdMinutes ?? 30);

  const checkInDate = checkIn ? new Date(checkIn) : null;
  const checkOutDate = checkOut ? new Date(checkOut) : null;

  let lateMinutes = 0;
  const shiftStart = parseHHMMOnDate(date, startTimeStr);
  if (checkInDate && shiftStart) {
    const diff = Math.round((checkInDate - shiftStart) / 60000);
    if (diff > graceMinutes) {
      lateMinutes = diff - graceMinutes;
    }
  }

  let totalWorkingMinutes = 0;
  let earlyLeaveMinutes = 0;
  let overtimeMinutes = 0;

  if (checkInDate && checkOutDate && checkOutDate >= checkInDate) {
    totalWorkingMinutes = Math.max(0, Math.round((checkOutDate - checkInDate) / 60000));
    const shiftEnd = parseHHMMOnDate(date, endTimeStr);
    if (shiftEnd && checkOutDate < shiftEnd) {
      earlyLeaveMinutes = Math.max(0, Math.round((shiftEnd - checkOutDate) / 60000));
    }
    if (overtimeEnabled && totalWorkingMinutes > requiredMinutes + overtimeThreshold) {
      overtimeMinutes = totalWorkingMinutes - requiredMinutes;
    }
  }

  let derivedStatus = 'Present';
  if (checkInDate && checkOutDate) {
    if (totalWorkingMinutes < halfDayThreshold) {
      derivedStatus = 'Absent';
    } else if (totalWorkingMinutes < requiredMinutes) {
      derivedStatus = 'Half Day';
    } else if (lateMinutes > 0) {
      derivedStatus = 'Late';
    } else {
      derivedStatus = 'Present';
    }
  } else if (lateMinutes > 0) {
    derivedStatus = 'Late';
  }

  return {
    requiredWorkingMinutes: requiredMinutes,
    totalWorkingMinutes,
    lateMinutes,
    earlyLeaveMinutes,
    overtimeMinutes,
    overtimeStatus: overtimeMinutes > 0 ? 'Pending' : 'None',
    derivedStatus,
    shiftSnapshot: {
      shiftId: shift?._id || null,
      name: shift?.name || 'Standard Shift',
      startTime: startTimeStr,
      endTime: endTimeStr,
      graceMinutes,
    },
  };
};

const getScopedActiveEmployees = async (access, departmentFilter = '') => {
  const users = await User.find({
    role: { $in: ['employee', 'user', 'manager'] },
    isActive: { $ne: false },
    employmentStatus: { $nin: ['Exited', 'Terminated'] },
  })
    .select('firstName lastName email department designation role personalInfo jobDetails')
    .lean();

  let scoped = users;
  if (access.isEmployeeOnly) {
    scoped = users.filter((u) => String(u._id) === access.userId);
  } else if (access.isDeptHead) {
    scoped = users.filter((u) => userInManagedDepartments(u, access.managedDepartments));
  }

  if (departmentFilter && departmentFilter !== 'All') {
    scoped = scoped.filter((u) => departmentMatchesGroup(u.department || u.jobDetails?.department || '', departmentFilter));
  }
  return scoped;
};

const expandDateStrings = (startDate, endDate, minStr, maxStr) => {
  const out = [];
  const s = new Date(startDate);
  const e = new Date(endDate);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return out;
  const cur = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
  const endUtc = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()));
  while (cur <= endUtc) {
    const str = cur.toISOString().slice(0, 10);
    if ((!minStr || str >= minStr) && (!maxStr || str <= maxStr)) out.push(str);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
};

const buildEmployeeLabel = (u) => {
  if (!u) return 'Employee';
  return u.personalInfo?.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'Employee';
};

export const AttendanceSuiteController = {
  // 1. Live KPI Overview & Department Analytics
  summary: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const targetDate = req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toISOString().slice(0, 10);
    const deptFilter = req.query.department || 'All';

    if (access.isDeptHead && deptFilter !== 'All' && !access.managedDepartments.some((d) => departmentMatchesGroup(d, deptFilter))) {
      throw createForbiddenError('Department heads can only inspect their own department');
    }

    const [scopedEmployees, deptMaster, rawAtt, approvedLeaves, pendingRegCount] = await Promise.all([
      getScopedActiveEmployees(access, deptFilter),
      Department.find({ status: 'Active' }).select('name code').lean(),
      Attendance.find({ date: targetDate, isArchived: { $ne: true } }).lean(),
      LeaveRequest.find({
        status: 'Approved',
        startDate: { $lte: new Date(`${targetDate}T23:59:59.999Z`) },
        endDate: { $gte: new Date(`${targetDate}T00:00:00.000Z`) },
      }).lean(),
      AttendanceRegularization.countDocuments({
        status: 'Pending',
        ...(access.isEmployeeOnly ? { employee: req.user.userId } : {}),
      }),
    ]);

    const empIds = new Set(scopedEmployees.map((e) => String(e._id)));
    const dayAtt = rawAtt.filter((r) => empIds.has(String(r.user || r.employee || '')));
    const attByEmp = new Map();
    dayAtt.forEach((r) => attByEmp.set(String(r.user || r.employee || ''), r));

    const onLeaveEmpIds = new Set();
    approvedLeaves.forEach((lv) => {
      const uid = String(lv.user || '');
      if (empIds.has(uid)) onLeaveEmpIds.add(uid);
    });

    let present = 0;
    let late = 0;
    let halfDay = 0;
    let explicitAbsent = 0;
    let workFromHome = 0;
    let missingPunches = 0;
    let totalOvertimeMinutes = 0;

    dayAtt.forEach((r) => {
      if (r.status === 'Present') present += 1;
      else if (r.status === 'Late') late += 1;
      else if (r.status === 'Half Day') halfDay += 1;
      else if (r.status === 'Absent') explicitAbsent += 1;

      if (r.workMode === 'WFH') workFromHome += 1;
      if (r.checkIn && !r.checkOut && targetDate < new Date().toISOString().slice(0, 10)) {
        missingPunches += 1;
      }
      totalOvertimeMinutes += Number(r.overtimeMinutes || 0);
    });

    // Pending regularizations scoped for Dept Heads cleanly
    let scopedPendingReg = pendingRegCount;
    if (access.isDeptHead) {
      const pendingDocs = await AttendanceRegularization.find({ status: 'Pending' }).select('employee department').lean();
      scopedPendingReg = pendingDocs.filter((p) => empIds.has(String(p.employee))).length;
    }

    const totalEmployees = scopedEmployees.length;
    const onLeave = onLeaveEmpIds.size;
    // Unmarked employees who aren't on leave are counted as not checked in / absent for daily summary
    const markedOrOnLeave = new Set([...Array.from(attByEmp.keys()), ...Array.from(onLeaveEmpIds)]);
    const unmarkedCount = Math.max(0, totalEmployees - markedOrOnLeave.size);
    const absent = explicitAbsent + unmarkedCount;

    // Department-wise breakdown across all active departments in scope
    const deptBucket = new Map();
    if (access.isCompanyWide && (!deptFilter || deptFilter === 'All')) {
      deptMaster.forEach((d) => {
        if (!deptBucket.has(d.name)) {
          deptBucket.set(d.name, {
            department: d.name,
            totalEmployees: 0,
            present: 0,
            late: 0,
            halfDay: 0,
            absent: 0,
            onLeave: 0,
            workFromHome: 0,
          });
        }
      });
    }

    scopedEmployees.forEach((emp) => {
      const empDeptRaw = String(emp.jobDetails?.department || emp.department || 'General').trim() || 'General';
      let bucketKey = empDeptRaw;
      for (const existingKey of deptBucket.keys()) {
        if (departmentMatchesGroup(existingKey, empDeptRaw)) {
          bucketKey = existingKey;
          break;
        }
      }
      if (!deptBucket.has(bucketKey)) {
        deptBucket.set(bucketKey, {
          department: bucketKey,
          totalEmployees: 0,
          present: 0,
          late: 0,
          halfDay: 0,
          absent: 0,
          onLeave: 0,
          workFromHome: 0,
        });
      }
      const b = deptBucket.get(bucketKey);
      b.totalEmployees += 1;
      const uid = String(emp._id);
      const rec = attByEmp.get(uid);
      if (rec) {
        if (rec.status === 'Present') b.present += 1;
        else if (rec.status === 'Late') b.late += 1;
        else if (rec.status === 'Half Day') b.halfDay += 1;
        else if (rec.status === 'Absent') b.absent += 1;
        if (rec.workMode === 'WFH') b.workFromHome += 1;
      } else if (onLeaveEmpIds.has(uid)) {
        b.onLeave += 1;
      } else {
        b.absent += 1;
      }
    });

    const departmentBreakdown = Array.from(deptBucket.values()).sort((a, b) => a.department.localeCompare(b.department));

    res.json(
      successResponse(
        {
          date: targetDate,
          accessMode: access.mode,
          managedDepartments: access.managedDepartments,
          totalEmployees,
          present,
          absent,
          explicitAbsent,
          unmarkedCount,
          late,
          halfDay,
          onLeave,
          workFromHome,
          pendingRegularization: scopedPendingReg,
          missingPunches,
          totalOvertimeMinutes,
          departmentBreakdown,
        },
        'Attendance summary retrieved successfully'
      )
    );
  }),

  // 2. Scoped Employee & Department Roster (avoids unrestricted /users calls for Dept Heads)
  roster: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const [employees, deptDocs, shifts] = await Promise.all([
      getScopedActiveEmployees(access, req.query.department || 'All'),
      Department.find({ status: 'Active' }).select('name code manager').lean(),
      AttendanceShift.find({ isActive: true }).select('name code startTime endTime graceMinutes requiredMinutes departments assignedEmployees isDefault').lean(),
    ]);

    const visibleDepts = access.isCompanyWide
      ? deptDocs.map((d) => d.name)
      : access.isDeptHead
        ? access.managedDepartments
        : Array.from(new Set(employees.map((e) => e.jobDetails?.department || e.department).filter(Boolean)));

    const mappedEmployees = employees.map((e) => {
      const dept = e.jobDetails?.department || e.department || 'General';
      const shift = shifts.find((s) => (s.assignedEmployees || []).some((id) => String(id) === String(e._id)))
        || shifts.find((s) => (s.departments || []).some((d) => departmentMatchesGroup(d, dept)))
        || shifts.find((s) => s.isDefault)
        || null;
      return {
        _id: e._id,
        firstName: e.firstName || '',
        lastName: e.lastName || '',
        name: buildEmployeeLabel(e),
        email: e.email,
        department: dept,
        designation: e.jobDetails?.designation || e.designation || 'Staff',
        employeeId: e.jobDetails?.employeeId || `EMP-${String(e._id).slice(-5).toUpperCase()}`,
        shiftName: shift?.name || 'Standard Shift',
        shiftTime: shift ? `${shift.startTime} - ${shift.endTime}` : '09:30 - 18:30',
      };
    });

    res.json(
      successResponse(
        {
          accessMode: access.mode,
          canManageConfig: access.canManageConfig,
          canApprove: access.canApprove,
          departments: Array.from(new Set(visibleDepts)).sort(),
          employees: mappedEmployees,
        },
        'Attendance roster retrieved'
      )
    );
  }),

  // 3. Monthly Attendance Calendar (Punches + Approved Leaves + CalendarEvent Holidays)
  calendar: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : new Date().toISOString().slice(0, 7);
    const [year, mon] = month.split('-').map(Number);
    const startOfMonth = new Date(Date.UTC(year, mon - 1, 1, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(year, mon, 0, 23, 59, 59, 999));
    const minStr = `${month}-01`;
    const maxStr = endOfMonth.toISOString().slice(0, 10);

    const employees = await getScopedActiveEmployees(access, req.query.department || 'All');
    const empIds = new Set(employees.map((e) => String(e._id)));
    if (req.query.employeeId && empIds.has(String(req.query.employeeId))) {
      empIds.clear();
      empIds.add(String(req.query.employeeId));
    }

    const [attRecs, leaves, holidays] = await Promise.all([
      Attendance.find({
        date: { $regex: `^${month}` },
        isArchived: { $ne: true },
        user: { $in: Array.from(empIds) },
      })
        .populate('user', 'firstName lastName email department personalInfo jobDetails')
        .lean(),
      LeaveRequest.find({
        status: 'Approved',
        user: { $in: Array.from(empIds) },
        startDate: { $lte: endOfMonth },
        endDate: { $gte: startOfMonth },
      })
        .populate('user', 'firstName lastName email department jobDetails')
        .lean(),
      CalendarEvent.find({
        type: 'Holiday',
        status: { $ne: 'Cancelled' },
        startAt: { $lte: endOfMonth },
        endAt: { $gte: startOfMonth },
      }).lean(),
    ]);

    const days = {};
    attRecs.forEach((rec) => {
      if (!days[rec.date]) days[rec.date] = { date: rec.date, present: 0, late: 0, halfDay: 0, absent: 0, wfh: 0, onLeave: 0, holidays: [], records: [] };
      const b = days[rec.date];
      if (rec.status === 'Present') b.present += 1;
      else if (rec.status === 'Late') b.late += 1;
      else if (rec.status === 'Half Day') b.halfDay += 1;
      else if (rec.status === 'Absent') b.absent += 1;
      if (rec.workMode === 'WFH') b.wfh += 1;
      b.records.push(sanitizeAttendanceForRole(rec, access));
    });

    leaves.forEach((lv) => {
      expandDateStrings(lv.startDate, lv.endDate, minStr, maxStr).forEach((dStr) => {
        if (!days[dStr]) days[dStr] = { date: dStr, present: 0, late: 0, halfDay: 0, absent: 0, wfh: 0, onLeave: 0, holidays: [], records: [] };
        days[dStr].onLeave += 1;
      });
    });

    holidays.forEach((h) => {
      expandDateStrings(h.startAt, h.endAt || h.startAt, minStr, maxStr).forEach((dStr) => {
        if (!days[dStr]) days[dStr] = { date: dStr, present: 0, late: 0, halfDay: 0, absent: 0, wfh: 0, onLeave: 0, holidays: [], records: [] };
        days[dStr].holidays.push({ _id: h._id, title: h.title, holidayType: h.holidayType || 'Company' });
      });
    });

    res.json(successResponse({ month, days, holidays }, 'Attendance calendar data retrieved'));
  }),

  // 4. Missing Punches Review
  missingPunches: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const employees = await getScopedActiveEmployees(access, req.query.department || 'All');
    const empIds = employees.map((e) => e._id);
    const todayStr = new Date().toISOString().slice(0, 10);

    const records = await Attendance.find({
      user: { $in: empIds },
      isArchived: { $ne: true },
      checkOut: null,
      status: { $ne: 'Absent' },
      date: { $lt: todayStr },
    })
      .populate('user', 'firstName lastName email department personalInfo jobDetails')
      .sort({ date: -1 })
      .lean();

    res.json(successResponse(records.map((r) => sanitizeAttendanceForRole(r, access)), 'Missing punches retrieved'));
  }),

  // 5. Regularization Requests CRUD & Review
  listRegularizations: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const employees = await getScopedActiveEmployees(access, req.query.department || 'All');
    const empIds = employees.map((e) => e._id);

    const filter = { employee: { $in: empIds } };
    if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;
    if (req.query.date) filter.date = req.query.date;

    const list = await AttendanceRegularization.find(filter)
      .populate('employee', 'firstName lastName email department designation personalInfo jobDetails')
      .populate('reviewedBy', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .lean();

    res.json(successResponse(list, 'Attendance regularizations retrieved'));
  }),

  createRegularization: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const {
      employeeId,
      date,
      requestType,
      requestedCheckIn,
      requestedCheckOut,
      requestedStatus,
      requestedWorkMode,
      reason,
    } = req.body;

    if (!date || !requestedCheckIn || !reason) {
      throw createValidationError('Date, requested check-in time, and reason are required');
    }
    if (requestedCheckOut && new Date(requestedCheckOut) < new Date(requestedCheckIn)) {
      throw createValidationError('Requested check-out cannot be earlier than check-in');
    }

    let targetEmpId = req.user.userId;
    if (employeeId && String(employeeId) !== String(req.user.userId)) {
      if (!access.canApprove) throw createForbiddenError('You can only submit regularization requests for yourself');
      const targetUser = await User.findById(employeeId).select('department jobDetails').lean();
      if (!targetUser) throw createNotFoundError('Target employee not found');
      if (access.isDeptHead && !userInManagedDepartments(targetUser, access.managedDepartments)) {
        throw createForbiddenError('Department heads can only manage their own department');
      }
      targetEmpId = employeeId;
    }

    const existingDup = await AttendanceRegularization.findOne({
      employee: targetEmpId,
      date,
      status: 'Pending',
    });
    if (existingDup) {
      throw createValidationError('A pending regularization request already exists for this date');
    }

    const targetUserDoc = await User.findById(targetEmpId).select('firstName lastName email department jobDetails').lean();
    if (!targetUserDoc) throw createNotFoundError('Employee not found');

    const existingAtt = await Attendance.findOne({ user: targetEmpId, date, isArchived: { $ne: true } }).lean();
    const actorName = await resolveActorName(req.user);

    const created = await AttendanceRegularization.create({
      employee: targetEmpId,
      attendanceId: existingAtt?._id || null,
      date,
      department: targetUserDoc.jobDetails?.department || targetUserDoc.department || '',
      requestType: requestType || (existingAtt && !existingAtt.checkOut ? 'Missing Punch' : 'Time Correction'),
      currentCheckIn: existingAtt?.checkIn || null,
      currentCheckOut: existingAtt?.checkOut || null,
      currentStatus: existingAtt?.status || '',
      requestedCheckIn: new Date(requestedCheckIn),
      requestedCheckOut: requestedCheckOut ? new Date(requestedCheckOut) : null,
      requestedStatus: requestedStatus || 'Present',
      requestedWorkMode: requestedWorkMode || existingAtt?.workMode || 'Office',
      reason: String(reason).trim(),
      status: 'Pending',
      auditTrail: [
        {
          action: 'Regularization Requested',
          performedBy: req.user.userId,
          performedByName: actorName,
          remarks: String(reason).trim(),
        },
      ],
    });

    const populated = await AttendanceRegularization.findById(created._id)
      .populate('employee', 'firstName lastName email department designation personalInfo jobDetails')
      .lean();
    res.status(201).json(createdResponse(populated, 'Regularization request submitted'));
  }),

  reviewRegularization: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canApprove) throw createForbiddenError('Access denied: reviewer permission required');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid request id');

    const reg = await AttendanceRegularization.findById(req.params.id);
    if (!reg) throw createNotFoundError('Regularization request not found');
    if (reg.status !== 'Pending') throw createValidationError(`Request has already been ${reg.status}`);

    const targetUser = await User.findById(reg.employee).select('firstName lastName email department jobDetails').lean();
    if (access.isDeptHead && !userInManagedDepartments(targetUser, access.managedDepartments)) {
      throw createForbiddenError('Department heads can only review requests from their own department');
    }

    const { decision, status, remarks } = req.body;
    const finalStatus = status || decision;
    if (!['Approved', 'Rejected'].includes(finalStatus)) {
      throw createValidationError('Decision must be Approved or Rejected');
    }

    const actorName = await resolveActorName(req.user);
    reg.status = finalStatus;
    reg.reviewedBy = req.user.userId;
    reg.reviewedByName = actorName;
    reg.reviewedAt = new Date();
    reg.reviewRemarks = String(remarks || '').trim();
    reg.auditTrail.unshift({
      action: `Regularization ${finalStatus}`,
      performedBy: req.user.userId,
      performedByName: actorName,
      remarks: reg.reviewRemarks || `Request ${finalStatus.toLowerCase()}`,
    });

    if (finalStatus === 'Approved') {
      const [policy, shift] = await Promise.all([
        getPolicySettings(),
        resolveShiftForUser(reg.employee, targetUser?.jobDetails?.department || targetUser?.department || ''),
      ]);

      const metrics = computeAttendanceMetrics({
        date: reg.date,
        checkIn: reg.requestedCheckIn,
        checkOut: reg.requestedCheckOut,
        policy,
        shift,
      });

      let att = await Attendance.findOne({ user: reg.employee, date: reg.date });
      if (!att) {
        att = await Attendance.create({
          user: reg.employee,
          date: reg.date,
          department: targetUser?.jobDetails?.department || targetUser?.department || '',
          checkIn: reg.requestedCheckIn,
          checkOut: reg.requestedCheckOut,
          status: reg.requestedStatus || metrics.derivedStatus,
          workMode: reg.requestedWorkMode || 'Office',
          shift: metrics.shiftSnapshot,
          requiredWorkingMinutes: metrics.requiredWorkingMinutes,
          totalWorkingMinutes: metrics.totalWorkingMinutes,
          lateMinutes: metrics.lateMinutes,
          earlyLeaveMinutes: metrics.earlyLeaveMinutes,
          overtimeMinutes: metrics.overtimeMinutes,
          overtimeStatus: metrics.overtimeStatus,
          notes: `Regularized: ${reg.reason}`,
          auditTrail: [
            {
              action: 'Created via Regularization Approval',
              field: 'status',
              previousValue: null,
              newValue: reg.requestedStatus || metrics.derivedStatus,
              performedBy: req.user.userId,
              performedByName: actorName,
              performedByRole: req.user.role,
              reason: reg.reviewRemarks || reg.reason,
            },
          ],
        });
      } else {
        const prevSnapshot = { checkIn: att.checkIn, checkOut: att.checkOut, status: att.status, workMode: att.workMode };
        att.checkIn = reg.requestedCheckIn;
        att.checkOut = reg.requestedCheckOut;
        att.status = reg.requestedStatus || metrics.derivedStatus;
        att.workMode = reg.requestedWorkMode || att.workMode || 'Office';
        att.shift = metrics.shiftSnapshot;
        att.requiredWorkingMinutes = metrics.requiredWorkingMinutes;
        att.totalWorkingMinutes = metrics.totalWorkingMinutes;
        att.lateMinutes = metrics.lateMinutes;
        att.earlyLeaveMinutes = metrics.earlyLeaveMinutes;
        att.overtimeMinutes = metrics.overtimeMinutes;
        att.overtimeStatus = metrics.overtimeStatus;
        att.isArchived = false;
        att.auditTrail.unshift({
          action: 'Updated via Regularization Approval',
          field: 'attendance',
          previousValue: prevSnapshot,
          newValue: { checkIn: att.checkIn, checkOut: att.checkOut, status: att.status, workMode: att.workMode },
          performedBy: req.user.userId,
          performedByName: actorName,
          performedByRole: req.user.role,
          reason: reg.reviewRemarks || reg.reason,
        });
        await att.save();
      }
      reg.attendanceId = att._id;
    }

    await reg.save();

    await Notification.create({
      recipient: reg.employee,
      title: `Attendance regularization ${finalStatus.toLowerCase()}`,
      message: `Your attendance regularization request for ${reg.date} has been ${finalStatus.toLowerCase()}.${reg.reviewRemarks ? ` Note: ${reg.reviewRemarks}` : ''}`,
      type: finalStatus === 'Approved' ? 'Success' : 'Warning',
    }).catch(() => {});

    const populated = await AttendanceRegularization.findById(reg._id)
      .populate('employee', 'firstName lastName email department designation personalInfo jobDetails')
      .lean();
    res.json(successResponse(populated, `Regularization ${finalStatus.toLowerCase()} successfully`));
  }),

  deleteRegularization: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid request id');
    const reg = await AttendanceRegularization.findById(req.params.id);
    if (!reg) throw createNotFoundError('Regularization request not found');
    const isOwner = String(reg.employee) === String(req.user.userId);
    if (!access.isCompanyWide && (!isOwner || reg.status !== 'Pending')) {
      throw createForbiddenError('You can only cancel your own pending requests');
    }
    await AttendanceRegularization.findByIdAndDelete(req.params.id);
    res.json(successResponse({ id: req.params.id }, 'Regularization request cancelled'));
  }),

  // 6. Shift Management CRUD & Assignment
  listShifts: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const shifts = await AttendanceShift.find({ isActive: true })
      .populate('assignedEmployees', 'firstName lastName email department jobDetails')
      .sort({ isDefault: -1, name: 1 })
      .lean();

    if (access.isEmployeeOnly) {
      const myShift = await resolveShiftForUser(req.user.userId, effectiveDepartment(req.user));
      return res.json(successResponse(myShift ? [myShift] : shifts.filter((s) => s.isDefault), 'Shift details retrieved'));
    }
    res.json(successResponse(shifts, 'Shifts retrieved'));
  }),

  createShift: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can create shifts');

    const { name, code, startTime, endTime, breakMinutes, graceMinutes, requiredMinutes, departments, assignedEmployees, isDefault, description } = req.body;
    if (!name || !code || !startTime || !endTime) {
      throw createValidationError('Shift name, code, start time, and end time are required');
    }

    if (isDefault) {
      await AttendanceShift.updateMany({ isDefault: true }, { $set: { isDefault: false } });
    }

    const actorName = await resolveActorName(req.user);
    const shift = await AttendanceShift.create({
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      startTime,
      endTime,
      breakMinutes: Number(breakMinutes ?? 60),
      graceMinutes: Number(graceMinutes ?? 15),
      requiredMinutes: Number(requiredMinutes ?? 480),
      departments: Array.isArray(departments) ? departments : [],
      assignedEmployees: Array.isArray(assignedEmployees) ? assignedEmployees : [],
      isDefault: Boolean(isDefault),
      description: String(description || '').trim(),
      createdBy: req.user.userId,
      auditTrail: [{ action: 'Shift Created', performedBy: req.user.userId, performedByName: actorName, remarks: `Created ${name}` }],
    });

    res.status(201).json(createdResponse(shift, 'Shift created successfully'));
  }),

  updateShift: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can update shifts');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid shift id');

    const shift = await AttendanceShift.findById(req.params.id);
    if (!shift) throw createNotFoundError('Shift not found');

    if (req.body.isDefault) {
      await AttendanceShift.updateMany({ _id: { $ne: shift._id }, isDefault: true }, { $set: { isDefault: false } });
    }

    const editable = ['name', 'code', 'startTime', 'endTime', 'breakMinutes', 'graceMinutes', 'requiredMinutes', 'departments', 'assignedEmployees', 'isDefault', 'isActive', 'description'];
    editable.forEach((k) => {
      if (req.body[k] !== undefined) shift[k] = req.body[k];
    });
    const actorName = await resolveActorName(req.user);
    shift.auditTrail.unshift({ action: 'Shift Updated', performedBy: req.user.userId, performedByName: actorName, remarks: 'Shift configuration modified' });
    await shift.save();

    res.json(successResponse(shift, 'Shift updated successfully'));
  }),

  assignShift: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can assign shifts');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid shift id');

    const shift = await AttendanceShift.findById(req.params.id);
    if (!shift) throw createNotFoundError('Shift not found');

    const { departments, employeeIds } = req.body;
    if (Array.isArray(departments)) shift.departments = departments;
    if (Array.isArray(employeeIds)) {
      // Ensure each assigned employee belongs to at most one explicit override shift
      await AttendanceShift.updateMany({ _id: { $ne: shift._id } }, { $pull: { assignedEmployees: { $in: employeeIds } } });
      shift.assignedEmployees = employeeIds;
    }

    const actorName = await resolveActorName(req.user);
    shift.auditTrail.unshift({
      action: 'Shift Assignment Updated',
      performedBy: req.user.userId,
      performedByName: actorName,
      remarks: `Departments: ${(shift.departments || []).length}, Employees: ${(shift.assignedEmployees || []).length}`,
    });
    await shift.save();

    const populated = await AttendanceShift.findById(shift._id)
      .populate('assignedEmployees', 'firstName lastName email department jobDetails')
      .lean();
    res.json(successResponse(populated, 'Shift assigned successfully'));
  }),

  deleteShift: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can archive shifts');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid shift id');

    const shift = await AttendanceShift.findById(req.params.id);
    if (!shift) throw createNotFoundError('Shift not found');
    shift.isActive = false;
    const actorName = await resolveActorName(req.user);
    shift.auditTrail.unshift({ action: 'Shift Archived', performedBy: req.user.userId, performedByName: actorName, remarks: 'Shift deactivated' });
    await shift.save();
    res.json(successResponse({ id: req.params.id }, 'Shift archived successfully'));
  }),

  // 7. Attendance Policies (reuses CompanySetting singleton, sanitizes GPS/IP config for unauthorized roles)
  getPolicies: asyncHandler(async (req, res) => {
    const setting = await CompanySetting.findOneAndUpdate(
      { key: 'company' },
      { $setOnInsert: { key: 'company' } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    res.json(successResponse(sanitizeCompanySetting(setting, req.user), 'Attendance policies retrieved'));
  }),

  updatePolicies: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can update attendance policies');

    const hrEditableFields = [
      'requiredWorkingHours',
      'workStartTime',
      'workEndTime',
      'graceMinutes',
      'halfDayThresholdMinutes',
      'overtimeEnabled',
      'overtimeThresholdMinutes',
      'wfhAllowed',
      'regularizationWindowDays',
      'weekendDays',
      'enableAttendancePhoto',
    ];
    const adminNetworkFields = [
      'allowedIpAddresses',
      'enableIpValidation',
      'officeLatitude',
      'officeLongitude',
      'allowedGpsRadius',
      'enableGpsValidation',
    ];

    const allowedKeys = access.canManageNetworkConfig ? [...hrEditableFields, ...adminNetworkFields] : hrEditableFields;
    const changes = Object.fromEntries(allowedKeys.filter((k) => req.body[k] !== undefined).map((k) => [k, req.body[k]]));
    if (changes.allowedIpAddresses) {
      changes.allowedIpAddresses = changes.allowedIpAddresses.map((ip) => String(ip).trim()).filter(Boolean);
    }

    const updated = await CompanySetting.findOneAndUpdate(
      { key: 'company' },
      { $set: changes, $setOnInsert: { key: 'company' } },
      { new: true, upsert: true, runValidators: true }
    );

    res.json(successResponse(sanitizeCompanySetting(updated, req.user), 'Attendance policy updated successfully'));
  }),

  // 8. Holiday Management (reuses CalendarEvent collection type: 'Holiday')
  listHolidays: asyncHandler(async (req, res) => {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

    const holidays = await CalendarEvent.find({
      type: 'Holiday',
      status: { $ne: 'Cancelled' },
      startAt: { $lte: end },
      endAt: { $gte: start },
    })
      .sort({ startAt: 1 })
      .lean();

    res.json(successResponse(holidays, 'Company holidays retrieved'));
  }),

  createHoliday: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can create holidays');

    const { title, date, endDate, holidayType, department, description, isOptionalHoliday } = req.body;
    if (!title || !date) throw createValidationError('Holiday title and date are required');

    const startAt = new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`);
    const endAt = new Date(`${String(endDate || date).slice(0, 10)}T23:59:59.000Z`);

    const holiday = await CalendarEvent.create({
      title: String(title).trim(),
      description: String(description || '').trim(),
      startAt,
      endAt,
      type: 'Holiday',
      department: department || 'All',
      holidayType: holidayType || 'Company',
      isOptionalHoliday: Boolean(isOptionalHoliday),
      status: 'Scheduled',
      assignedTo: req.user.userId,
      createdBy: req.user.userId,
    });

    res.status(201).json(createdResponse(holiday, 'Holiday added and synced to Calendar'));
  }),

  updateHoliday: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can update holidays');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid holiday id');

    const holiday = await CalendarEvent.findOne({ _id: req.params.id, type: 'Holiday' });
    if (!holiday) throw createNotFoundError('Holiday not found');

    const { title, date, endDate, holidayType, department, description, isOptionalHoliday } = req.body;
    if (title !== undefined) holiday.title = String(title).trim();
    if (description !== undefined) holiday.description = String(description).trim();
    if (department !== undefined) holiday.department = department;
    if (holidayType !== undefined) holiday.holidayType = holidayType;
    if (isOptionalHoliday !== undefined) holiday.isOptionalHoliday = Boolean(isOptionalHoliday);
    if (date) {
      holiday.startAt = new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`);
      holiday.endAt = new Date(`${String(endDate || date).slice(0, 10)}T23:59:59.000Z`);
    }
    await holiday.save();
    res.json(successResponse(holiday, 'Holiday updated successfully'));
  }),

  deleteHoliday: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canManageConfig) throw createForbiddenError('Only HR and administrators can delete holidays');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid holiday id');

    const holiday = await CalendarEvent.findOneAndUpdate(
      { _id: req.params.id, type: 'Holiday' },
      { $set: { status: 'Cancelled' } },
      { new: true }
    );
    if (!holiday) throw createNotFoundError('Holiday not found');
    res.json(successResponse({ id: req.params.id }, 'Holiday removed successfully'));
  }),

  // 9. Overtime Tracking & Review
  listOvertime: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const employees = await getScopedActiveEmployees(access, req.query.department || 'All');
    const empIds = employees.map((e) => e._id);

    const filter = {
      user: { $in: empIds },
      isArchived: { $ne: true },
      overtimeMinutes: { $gt: 0 },
    };
    if (req.query.month) filter.date = { $regex: `^${String(req.query.month).replace(/[^0-9-]/g, '')}` };
    if (req.query.overtimeStatus && req.query.overtimeStatus !== 'All') filter.overtimeStatus = req.query.overtimeStatus;

    const list = await Attendance.find(filter)
      .populate('user', 'firstName lastName email department designation personalInfo jobDetails')
      .populate('overtimeApprovedBy', 'firstName lastName email')
      .sort({ date: -1 })
      .lean();

    res.json(successResponse(list.map((r) => sanitizeAttendanceForRole(r, access)), 'Overtime records retrieved'));
  }),

  reviewOvertime: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canApprove) throw createForbiddenError('Access denied: reviewer permission required');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid attendance id');

    const record = await Attendance.findById(req.params.id);
    if (!record) throw createNotFoundError('Attendance record not found');

    const targetUser = await User.findById(record.user).select('department jobDetails').lean();
    if (access.isDeptHead && !userInManagedDepartments(targetUser, access.managedDepartments)) {
      throw createForbiddenError('Department heads can only approve overtime in their own department');
    }

    const { overtimeStatus, overtimeMinutes, remarks } = req.body;
    if (!['Approved', 'Rejected', 'Pending'].includes(overtimeStatus)) {
      throw createValidationError('Invalid overtime status');
    }

    const actorName = await resolveActorName(req.user);
    const prev = { overtimeStatus: record.overtimeStatus, overtimeMinutes: record.overtimeMinutes };

    record.overtimeStatus = overtimeStatus;
    if (overtimeMinutes !== undefined && Number(overtimeMinutes) >= 0) {
      record.overtimeMinutes = Number(overtimeMinutes);
    }
    record.overtimeApprovedBy = req.user.userId;
    record.overtimeApprovedAt = new Date();
    record.overtimeRemarks = String(remarks || '').trim();
    record.auditTrail.unshift({
      action: `Overtime ${overtimeStatus}`,
      field: 'overtimeStatus',
      previousValue: prev,
      newValue: { overtimeStatus: record.overtimeStatus, overtimeMinutes: record.overtimeMinutes },
      performedBy: req.user.userId,
      performedByName: actorName,
      performedByRole: req.user.role,
      reason: record.overtimeRemarks || `Overtime marked ${overtimeStatus}`,
    });

    await record.save();
    res.json(successResponse(sanitizeAttendanceForRole(record, access), `Overtime ${overtimeStatus.toLowerCase()}`));
  }),

  // 10. Company-wide / Scoped Audit History
  auditHistory: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const employees = await getScopedActiveEmployees(access, req.query.department || 'All');
    const empIds = employees.map((e) => e._id);

    const [attDocs, regDocs, shiftDocs] = await Promise.all([
      Attendance.find({ user: { $in: empIds }, 'auditTrail.0': { $exists: true } })
        .select('user date department auditTrail')
        .populate('user', 'firstName lastName email department jobDetails')
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
      AttendanceRegularization.find({ employee: { $in: empIds }, 'auditTrail.0': { $exists: true } })
        .select('employee date department requestType auditTrail')
        .populate('employee', 'firstName lastName email department jobDetails')
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
      access.isCompanyWide
        ? AttendanceShift.find({ 'auditTrail.0': { $exists: true } }).select('name code auditTrail').sort({ updatedAt: -1 }).limit(30).lean()
        : Promise.resolve([]),
    ]);

    const entries = [];
    attDocs.forEach((doc) => {
      const empName = buildEmployeeLabel(doc.user);
      const dept = doc.department || doc.user?.jobDetails?.department || doc.user?.department || '—';
      (doc.auditTrail || []).forEach((ev, idx) => {
        entries.push({
          id: `att-${doc._id}-${idx}`,
          source: 'Attendance',
          date: doc.date,
          subject: empName,
          department: dept,
          action: ev.action,
          field: ev.field,
          previousValue: ev.previousValue,
          newValue: ev.newValue,
          performedByName: ev.performedByName || 'System',
          reason: ev.reason || '',
          createdAt: ev.createdAt,
        });
      });
    });

    regDocs.forEach((doc) => {
      const empName = buildEmployeeLabel(doc.employee);
      const dept = doc.department || doc.employee?.jobDetails?.department || doc.employee?.department || '—';
      (doc.auditTrail || []).forEach((ev, idx) => {
        entries.push({
          id: `reg-${doc._id}-${idx}`,
          source: 'Regularization',
          date: doc.date,
          subject: empName,
          department: dept,
          action: ev.action,
          field: doc.requestType,
          previousValue: null,
          newValue: null,
          performedByName: ev.performedByName || 'System',
          reason: ev.remarks || '',
          createdAt: ev.createdAt,
        });
      });
    });

    shiftDocs.forEach((doc) => {
      (doc.auditTrail || []).forEach((ev, idx) => {
        entries.push({
          id: `shift-${doc._id}-${idx}`,
          source: 'Shift',
          date: ev.createdAt ? new Date(ev.createdAt).toISOString().slice(0, 10) : '—',
          subject: `${doc.name} (${doc.code})`,
          department: 'All',
          action: ev.action,
          field: 'Shift',
          previousValue: null,
          newValue: null,
          performedByName: ev.performedByName || 'System',
          reason: ev.remarks || '',
          createdAt: ev.createdAt,
        });
      });
    });

    entries.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json(successResponse(entries.slice(0, 200), 'Attendance audit history retrieved'));
  }),

  // 11. Scoped CSV Export
  exportCsv: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const employees = await getScopedActiveEmployees(access, req.query.department || 'All');
    const empIds = employees.map((e) => e._id);

    const filter = { user: { $in: empIds }, isArchived: { $ne: true } };
    if (req.query.date) filter.date = req.query.date;
    else if (req.query.month) filter.date = { $regex: `^${String(req.query.month).replace(/[^0-9-]/g, '')}` };
    if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;

    const rows = await Attendance.find(filter)
      .populate('user', 'firstName lastName email department personalInfo jobDetails')
      .sort({ date: -1 })
      .lean();

    const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Employee Name', 'Email', 'Department', 'Date', 'Status', 'Work Mode', 'Shift', 'Check In', 'Check Out', 'Working Minutes', 'Late Minutes', 'Overtime Minutes', 'Overtime Status', 'Notes'];
    const lines = [header.map(csvEscape).join(',')];

    rows.forEach((r) => {
      const empName = buildEmployeeLabel(r.user);
      const dept = r.department || r.user?.jobDetails?.department || r.user?.department || '—';
      lines.push(
        [
          empName,
          r.user?.email || '',
          dept,
          r.date,
          r.status,
          r.workMode || 'Office',
          r.shift?.name || 'Standard Shift',
          r.checkIn ? new Date(r.checkIn).toISOString() : '',
          r.checkOut ? new Date(r.checkOut).toISOString() : '',
          r.totalWorkingMinutes || 0,
          r.lateMinutes || 0,
          r.overtimeMinutes || 0,
          r.overtimeStatus || 'None',
          r.notes || '',
        ]
          .map(csvEscape)
          .join(',')
      );
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_report_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.status(200).send(lines.join('\n'));
  }),
};
