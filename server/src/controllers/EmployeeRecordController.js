import mongoose from 'mongoose';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import CompanySetting from '../models/CompanySetting.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { effectiveDepartment, isHrDepartment } from '../middleware/auth.middleware.js';
import {
  resolveAttendanceAccess,
  userInManagedDepartments,
  sanitizeAttendanceForRole,
  getPolicySettings,
  resolveShiftForUser,
  computeAttendanceMetrics,
  resolveActorName,
  departmentMatchesGroup,
} from './AttendanceSuiteController.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';
import { createdResponse, successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const isHrOrAdmin = (user) => ['admin', 'super_admin'].includes(user?.role)
  || isHrDepartment(effectiveDepartment(user))
  || String(user?.rbacRoleKey || '').toLowerCase().includes('hr');
const employeeScope = (user, field = 'user') => isHrOrAdmin(user) ? {} : { [field]: user.userId };
const owned = async (Model, id, user) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid record id');
  const record = await Model.findById(id);
  if (!record) throw createNotFoundError('Record not found');
  if (!isHrOrAdmin(user) && user.role === 'employee' && String(record.user) !== String(user.userId)) {
    throw createForbiddenError('Access denied');
  }
  return record;
};
const requestIp = (req) => String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || '').split(',')[0].trim().replace('::ffff:', '');
const distanceMeters = (a, b, c, d) => { const r = 6371000, p = Math.PI / 180, x = (c - a) * p, y = (d - b) * p; const q = Math.sin(x / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(y / 2) ** 2; return 2 * r * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q)); };
const attendanceReferenceFields = ['user', 'employee', 'employeeId', 'userId', 'staffId'];
const referenceValue = (value) => {
  if (!value) return '';
  if (typeof value === 'object' && value._id) return String(value._id);
  return typeof value === 'string' || value instanceof mongoose.Types.ObjectId ? String(value) : '';
};
const validatePunch = async (req) => { const config = await CompanySetting.findOne({ key: 'company' }); const ip = requestIp(req); const latitude = Number(req.body.latitude), longitude = Number(req.body.longitude); if (config?.enableIpValidation && !config.allowedIpAddresses.includes(ip)) throw createForbiddenError('Attendance is only available from an allowed company network'); let location = { status: 'Not checked', timestamp: new Date() }; if (config?.enableGpsValidation) { if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw createValidationError('Location permission is required to punch attendance'); if (config.officeLatitude === null || config.officeLongitude === null) throw createValidationError('Office location has not been configured'); const metres = distanceMeters(latitude, longitude, config.officeLatitude, config.officeLongitude); if (metres > config.allowedGpsRadius) throw createForbiddenError(`You are outside the allowed office radius (${Math.round(metres)}m away)`); location = { latitude, longitude, status: 'Within allowed radius', timestamp: new Date() }; } else if (Number.isFinite(latitude) && Number.isFinite(longitude)) location = { latitude, longitude, status: 'Captured', timestamp: new Date() }; return { config, ip, location }; };

export const AttendanceController = {
  mark: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (access.canApprove && req.body.manual) {
      const { user, employeeId, date, checkIn, checkOut, status, workMode, notes } = req.body;
      const targetUser = user || employeeId;
      if (!targetUser || !date || !checkIn || !status) throw createValidationError('Missing fields for manual entry');
      const targetUserDoc = mongoose.Types.ObjectId.isValid(targetUser)
        ? await User.findById(targetUser).select('firstName lastName email department jobDetails personalInfo').lean()
        : null;
      if (!targetUserDoc) throw createValidationError('Select a valid employee from the employee directory.');
      if (access.isDeptHead && !userInManagedDepartments(targetUserDoc, access.managedDepartments)) {
        throw createForbiddenError('Department heads can only mark attendance for their own department');
      }
      if (checkIn && checkOut && new Date(checkOut) < new Date(checkIn)) throw createValidationError('Check-out cannot be earlier than check-in');

      const empDept = targetUserDoc.jobDetails?.department || targetUserDoc.department || '';
      const [policy, shift, actorName, existingAny] = await Promise.all([
        getPolicySettings(),
        resolveShiftForUser(targetUser, empDept),
        resolveActorName(req.user),
        Attendance.findOne({ $or: [{ user: targetUser }, { employee: targetUser }], date }),
      ]);

      if (existingAny && !existingAny.isArchived) {
        throw createValidationError('Attendance already exists for this employee on this date.');
      }

      const metrics = computeAttendanceMetrics({ date, checkIn, checkOut, policy, shift });
      const resolvedWorkMode = ['Office', 'WFH', 'Field'].includes(workMode) ? workMode : 'Office';

      let saved;
      if (existingAny && existingAny.isArchived) {
        existingAny.department = empDept;
        existingAny.checkIn = new Date(checkIn);
        existingAny.checkOut = checkOut ? new Date(checkOut) : null;
        existingAny.status = status;
        existingAny.workMode = resolvedWorkMode;
        existingAny.shift = metrics.shiftSnapshot;
        existingAny.totalWorkingMinutes = req.body.totalWorkingMinutes !== undefined ? Number(req.body.totalWorkingMinutes) : metrics.totalWorkingMinutes;
        existingAny.requiredWorkingMinutes = metrics.requiredWorkingMinutes;
        existingAny.lateMinutes = metrics.lateMinutes;
        existingAny.earlyLeaveMinutes = metrics.earlyLeaveMinutes;
        existingAny.overtimeMinutes = metrics.overtimeMinutes;
        existingAny.overtimeStatus = metrics.overtimeStatus;
        existingAny.notes = notes || '';
        existingAny.isArchived = false;
        existingAny.archivedAt = null;
        existingAny.archivedBy = null;
        existingAny.auditTrail.unshift({
          action: 'Manual Attendance Restored & Marked',
          field: 'status',
          previousValue: 'Archived',
          newValue: status,
          performedBy: req.user.userId,
          performedByName: actorName,
          performedByRole: req.user.role,
          reason: notes || 'Manual entry by HR/Manager',
        });
        saved = await existingAny.save();
      } else {
        saved = await Attendance.create({
          user: targetUser,
          date,
          department: empDept,
          checkIn: new Date(checkIn),
          checkOut: checkOut ? new Date(checkOut) : null,
          status,
          workMode: resolvedWorkMode,
          shift: metrics.shiftSnapshot,
          totalWorkingMinutes: req.body.totalWorkingMinutes !== undefined ? Number(req.body.totalWorkingMinutes) : metrics.totalWorkingMinutes,
          requiredWorkingMinutes: metrics.requiredWorkingMinutes,
          lateMinutes: metrics.lateMinutes,
          earlyLeaveMinutes: metrics.earlyLeaveMinutes,
          overtimeMinutes: metrics.overtimeMinutes,
          overtimeStatus: metrics.overtimeStatus,
          notes: notes || '',
          auditTrail: [
            {
              action: 'Manual Attendance Marked',
              field: 'status',
              previousValue: null,
              newValue: status,
              performedBy: req.user.userId,
              performedByName: actorName,
              performedByRole: req.user.role,
              reason: notes || 'Manual entry by HR/Manager',
            },
          ],
        });
      }

      const populatedRecord = await Attendance.findById(saved._id).populate('user', 'firstName lastName email department personalInfo jobDetails').lean();
      return res.status(201).json(createdResponse(sanitizeAttendanceForRole(populatedRecord, access), 'Manual attendance created'));
    }

    const date = new Date().toISOString().slice(0, 10);
    const existingToday = await Attendance.findOne({ user: req.user.userId, date, isArchived: { $ne: true } });
    if (existingToday) throw createValidationError('Attendance already marked for today');

    const policy = await getPolicySettings();
    const requestedWorkMode = req.body.workMode === 'WFH' ? 'WFH' : (req.body.workMode === 'Field' ? 'Field' : 'Office');
    if (requestedWorkMode === 'WFH' && policy?.wfhAllowed === false) {
      throw createForbiddenError('Work From Home punch-in is disabled by company attendance policy');
    }

    const userDoc = await User.findById(req.user.userId).select('department jobDetails').lean();
    const empDept = userDoc?.jobDetails?.department || userDoc?.department || '';
    const shift = await resolveShiftForUser(req.user.userId, empDept);

    let ip = requestIp(req);
    let location = { status: requestedWorkMode === 'WFH' ? 'Work From Home' : 'Not checked', timestamp: new Date() };
    let photoData = '';
    if (requestedWorkMode === 'Office') {
      const validated = await validatePunch(req);
      ip = validated.ip;
      location = validated.location;
      photoData = validated.config?.enableAttendancePhoto ? String(req.body.photo || '') : '';
    } else if (policy?.enableAttendancePhoto) {
      photoData = String(req.body.photo || '');
    }

    const now = new Date();
    const metrics = computeAttendanceMetrics({ date, checkIn: now, checkOut: null, policy, shift });
    const actorName = await resolveActorName(req.user);

    const record = await Attendance.create({
      user: req.user.userId,
      date,
      department: empDept,
      checkIn: now,
      status: metrics.derivedStatus,
      workMode: requestedWorkMode,
      shift: metrics.shiftSnapshot,
      notes: req.body.notes || '',
      checkInIp: ip,
      checkInLocation: location,
      checkInPhoto: photoData,
      requiredWorkingMinutes: metrics.requiredWorkingMinutes,
      lateMinutes: metrics.lateMinutes,
      auditTrail: [
        {
          action: 'Punched In',
          field: 'checkIn',
          previousValue: null,
          newValue: `${now.toISOString()} (${requestedWorkMode})`,
          performedBy: req.user.userId,
          performedByName: actorName,
          performedByRole: req.user.role,
          reason: req.body.notes || `Self punch-in (${requestedWorkMode})`,
        },
      ],
    });
    res.status(201).json(createdResponse(sanitizeAttendanceForRole(record, access), 'Punched in successfully'));
  }),
  list: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const deptFilter = req.query.department || 'All';

    if (access.isDeptHead && deptFilter !== 'All' && !access.managedDepartments.some((d) => departmentMatchesGroup(d, deptFilter))) {
      throw createForbiddenError('Department heads can only view their own department attendance');
    }

    const filter = { isArchived: { $ne: true } };
    if (access.isEmployeeOnly) {
      filter.user = req.user.userId;
    }
    if (req.query.date) filter.date = req.query.date;
    else if (req.query.startDate && req.query.endDate) {
      filter.date = { $gte: String(req.query.startDate).slice(0, 10), $lte: String(req.query.endDate).slice(0, 10) };
    } else if (req.query.month) {
      filter.date = { $regex: `^${String(req.query.month).replace(/[^0-9-]/g, '')}` };
    }

    if (req.query.status && req.query.status !== 'All') {
      if (req.query.status === 'Work From Home' || req.query.status === 'WFH') {
        filter.workMode = 'WFH';
      } else {
        filter.status = req.query.status;
      }
    }
    if (req.query.workMode && req.query.workMode !== 'All') {
      filter.workMode = req.query.workMode;
    }
    if (req.query.missingPunch === 'true') {
      filter.checkOut = null;
      filter.status = { $ne: 'Absent' };
      filter.date = { ...(typeof filter.date === 'object' ? filter.date : {}), $lt: new Date().toISOString().slice(0, 10) };
    }
    if (req.query.user) {
      if (access.isEmployeeOnly && String(req.query.user) !== access.userId) {
        throw createForbiddenError('Access denied');
      }
      filter.$or = [{ user: req.query.user }, { employee: req.query.user }, { employeeId: req.query.user }, { userId: req.query.user }, { staffId: req.query.user }];
    }

    // `user` is the current schema relationship. The other fields are read-only
    // compatibility paths for attendance documents written before it was standardized.
    const rawRecords = await Attendance.find(filter).setOptions({ strict: false, strictQuery: false }).lean().sort({ date: -1 });
    const referenceIds = new Set();
    const employeeCodes = new Set();

    rawRecords.forEach((record) => {
      attendanceReferenceFields.forEach((field) => {
        const value = referenceValue(record[field]);
        if (!value) return;
        if (mongoose.Types.ObjectId.isValid(value)) referenceIds.add(value);
        else employeeCodes.add(value);
      });
    });

    const userQuery = [];
    if (referenceIds.size) userQuery.push({ _id: { $in: Array.from(referenceIds) } });
    if (employeeCodes.size) userQuery.push({ 'jobDetails.employeeId': { $in: Array.from(employeeCodes) } });
    const usersList = userQuery.length ? await User.find({ $or: userQuery }).lean() : [];
    const profilesByReference = new Map();
    const buildProfile = (user) => {
      const fullName = user.personalInfo?.fullName || '';
      const firstName = user.firstName || fullName.split(' ')[0] || '';
      const lastName = user.lastName || fullName.split(' ').slice(1).join(' ') || '';
      const name = `${firstName} ${lastName}`.trim() || fullName || user.email?.split('@')[0] || 'Employee';
      return { _id: user._id, id: user._id, firstName, lastName, name, email: user.email || user.personalInfo?.email || '', department: user.jobDetails?.department || user.department || '', designation: user.jobDetails?.designation || user.designation || '', employeeId: user.jobDetails?.employeeId || '', role: user.role || 'employee', profilePhoto: user.personalInfo?.profilePhoto || '' };
    };

    usersList.forEach((user) => {
      const profile = buildProfile(user);
      profilesByReference.set(String(user._id), profile);
      if (user.jobDetails?.employeeId) profilesByReference.set(String(user.jobDetails.employeeId), profile);
    });

    let processedRecords = rawRecords.map((record) => {
      const references = attendanceReferenceFields.map((field) => ({ field, raw: record[field], value: referenceValue(record[field]) })).filter(({ value }) => value);
      let employee = references.map(({ value }) => profilesByReference.get(value)).find(Boolean) || null;

      // Preserve an embedded historical profile only when no MongoDB User reference resolves.
      if (!employee) {
        const embedded = references.map(({ raw }) => raw).find((value) => value && typeof value === 'object' && (value.firstName || value.name || value.email || value.personalInfo?.fullName));
        if (embedded) employee = buildProfile(embedded);
      }

      const reference = references[0]?.value || '';
      const resolvedDept = record.department || employee?.department || '';
      return sanitizeAttendanceForRole(
        {
          ...record,
          department: resolvedDept,
          workMode: record.workMode || 'Office',
          user: employee,
          employee,
          employeeId: employee?._id || reference,
          employeeName: employee?.name || (typeof record.employeeName === 'string' && record.employeeName ? record.employeeName : 'Former Employee'),
          isOrphaned: !employee && references.length > 0,
        },
        access
      );
    });

    if (access.isDeptHead) {
      processedRecords = processedRecords.filter((rec) =>
        access.managedDepartments.some((d) => departmentMatchesGroup(rec.department || rec.user?.department || '', d))
      );
    }

    if (deptFilter && deptFilter !== 'All') {
      processedRecords = processedRecords.filter((rec) =>
        departmentMatchesGroup(rec.department || rec.user?.department || '', deptFilter)
      );
    }

    res.json(successResponse(processedRecords, 'Attendance history retrieved'));
  }),
  get: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw createValidationError('Invalid record id');
    const record = await Attendance.findById(req.params.id).populate('user', 'firstName lastName email department designation jobDetails personalInfo');
    if (!record || record.isArchived) throw createNotFoundError('Attendance record not found');
    const ownerId = String(record.user?._id || record.user || '');
    if (access.isEmployeeOnly && ownerId !== access.userId) {
      throw createForbiddenError('Access denied');
    }
    if (access.isDeptHead && !userInManagedDepartments(record.user, access.managedDepartments)) {
      throw createForbiddenError('Department heads can only view their own department attendance');
    }
    res.json(successResponse(sanitizeAttendanceForRole(record, access), 'Attendance retrieved'));
  }),
  checkout: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    const record = await owned(Attendance, req.params.id, req.user);
    if (record.isArchived) throw createNotFoundError('Attendance record not found');
    if (record.checkOut) throw createValidationError('Attendance already checked out');

    const policy = await getPolicySettings();
    let ip = requestIp(req);
    let location = { status: record.workMode === 'WFH' ? 'Work From Home' : 'Not checked', timestamp: new Date() };
    let photoData = '';
    if ((record.workMode || 'Office') === 'Office') {
      const validated = await validatePunch(req);
      ip = validated.ip;
      location = validated.location;
      photoData = validated.config?.enableAttendancePhoto ? String(req.body.photo || '') : '';
    } else if (policy?.enableAttendancePhoto) {
      photoData = String(req.body.photo || '');
    }

    const userDoc = await User.findById(record.user).select('department jobDetails').lean();
    const shift = await resolveShiftForUser(record.user, record.department || userDoc?.jobDetails?.department || userDoc?.department || '');

    const now = new Date();
    const metrics = computeAttendanceMetrics({
      date: record.date,
      checkIn: record.checkIn,
      checkOut: now,
      policy,
      shift,
    });
    const actorName = await resolveActorName(req.user);

    record.checkOut = now;
    record.checkOutIp = ip;
    record.checkOutLocation = location;
    record.checkOutPhoto = photoData;
    record.totalWorkingMinutes = metrics.totalWorkingMinutes;
    record.requiredWorkingMinutes = metrics.requiredWorkingMinutes;
    record.lateMinutes = metrics.lateMinutes;
    record.earlyLeaveMinutes = metrics.earlyLeaveMinutes;
    record.overtimeMinutes = metrics.overtimeMinutes;
    record.overtimeStatus = metrics.overtimeStatus;
    record.status = metrics.derivedStatus;
    record.shift = metrics.shiftSnapshot;
    record.auditTrail.unshift({
      action: 'Punched Out',
      field: 'checkOut',
      previousValue: null,
      newValue: `${now.toISOString()} (${metrics.totalWorkingMinutes} mins)`,
      performedBy: req.user.userId,
      performedByName: actorName,
      performedByRole: req.user.role,
      reason: `Self punch-out (${record.workMode || 'Office'})`,
    });

    await record.save();
    res.json(successResponse(sanitizeAttendanceForRole(record, access), 'Punched out successfully'));
  }),
  update: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.canApprove) throw createForbiddenError('Only HR, Department Heads, or administrators can edit attendance records');
    const record = await Attendance.findById(req.params.id);
    if (!record || record.isArchived) throw createNotFoundError('Attendance record not found');

    const targetUser = await User.findById(record.user).select('department jobDetails').lean();
    if (access.isDeptHead && !userInManagedDepartments(targetUser, access.managedDepartments)) {
      throw createForbiddenError('Department heads can only edit attendance for their own department');
    }

    const { checkIn, checkOut, status, workMode, notes, reason } = req.body;
    const nextCheckIn = checkIn ? new Date(checkIn) : record.checkIn;
    const nextCheckOut = checkOut !== undefined ? (checkOut ? new Date(checkOut) : null) : record.checkOut;
    if (nextCheckIn && nextCheckOut && nextCheckOut < nextCheckIn) throw createValidationError('Check-out cannot be earlier than check-in');

    const prevSnapshot = {
      checkIn: record.checkIn,
      checkOut: record.checkOut,
      status: record.status,
      workMode: record.workMode,
      notes: record.notes,
    };

    if (checkIn) record.checkIn = nextCheckIn;
    if (checkOut !== undefined) record.checkOut = nextCheckOut;
    if (status) record.status = status;
    if (workMode && ['Office', 'WFH', 'Field'].includes(workMode)) record.workMode = workMode;
    if (notes !== undefined) record.notes = notes;

    const [policy, shift, actorName] = await Promise.all([
      getPolicySettings(),
      resolveShiftForUser(record.user, record.department || targetUser?.jobDetails?.department || targetUser?.department || ''),
      resolveActorName(req.user),
    ]);
    const metrics = computeAttendanceMetrics({
      date: record.date,
      checkIn: record.checkIn,
      checkOut: record.checkOut,
      policy,
      shift,
    });
    record.totalWorkingMinutes = metrics.totalWorkingMinutes;
    record.requiredWorkingMinutes = metrics.requiredWorkingMinutes;
    record.lateMinutes = metrics.lateMinutes;
    record.earlyLeaveMinutes = metrics.earlyLeaveMinutes;
    record.overtimeMinutes = metrics.overtimeMinutes;
    if (metrics.overtimeMinutes > 0 && record.overtimeStatus === 'None') {
      record.overtimeStatus = 'Pending';
    } else if (metrics.overtimeMinutes === 0) {
      record.overtimeStatus = 'None';
    }

    record.auditTrail.unshift({
      action: 'Attendance Modified',
      field: 'attendance',
      previousValue: prevSnapshot,
      newValue: {
        checkIn: record.checkIn,
        checkOut: record.checkOut,
        status: record.status,
        workMode: record.workMode,
        notes: record.notes,
      },
      performedBy: req.user.userId,
      performedByName: actorName,
      performedByRole: req.user.role,
      reason: reason || notes || 'Updated by HR/Manager',
    });

    await record.save();
    res.json(successResponse(sanitizeAttendanceForRole(record, access), 'Attendance updated successfully'));
  }),
  delete: asyncHandler(async (req, res) => {
    const access = await resolveAttendanceAccess(req.user);
    if (!access.isCompanyWide) throw createForbiddenError('Only HR and administrators can archive attendance records');
    const record = await Attendance.findById(req.params.id);
    if (!record || record.isArchived) throw createNotFoundError('Attendance record not found');

    const actorName = await resolveActorName(req.user);
    record.isArchived = true;
    record.archivedBy = req.user.userId;
    record.archivedAt = new Date();
    record.auditTrail.unshift({
      action: 'Attendance Archived',
      field: 'isArchived',
      previousValue: false,
      newValue: true,
      performedBy: req.user.userId,
      performedByName: actorName,
      performedByRole: req.user.role,
      reason: req.body?.reason || 'Archived by HR/Administrator (record preserved in Atlas)',
    });
    await record.save();
    res.json(successResponse({ id: req.params.id, archived: true }, 'Attendance archived safely'));
  }),
};

export const LeaveController = {
  create: asyncHandler(async (req, res) => {
    const canAssignOthers = isHrOrAdmin(req.user);
    const { type, startDate, endDate, reason, status, reviewNote } = req.body;
    const targetUser = (canAssignOthers && req.body.user) ? req.body.user : req.user.userId;
    if (!type || !startDate || !endDate || !reason) throw createValidationError('Type, dates, and reason are required');
    if (new Date(endDate) < new Date(startDate)) throw createValidationError('End date must be on or after start date');
    const initialStatus = canAssignOthers && status ? status : 'Pending';
    const record = await LeaveRequest.create({
      user: targetUser,
      type,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      reason: String(reason).trim(),
      status: initialStatus,
      reviewNote: canAssignOthers && reviewNote ? String(reviewNote).trim() : '',
      reviewedBy: canAssignOthers && initialStatus !== 'Pending' ? req.user.userId : null,
      reviewedAt: canAssignOthers && initialStatus !== 'Pending' ? new Date() : null,
    });
    const populated = await LeaveRequest.findById(record._id)
      .populate('user', 'firstName lastName email department designation jobDetails personalInfo')
      .populate('reviewedBy', 'firstName lastName email');
    res.status(201).json(createdResponse(populated, 'Leave request submitted'));
  }),
  list: asyncHandler(async (req, res) => {
    const filter = employeeScope(req.user);
    if (req.query.user) filter.user = req.query.user;
    if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;
    if (req.query.type && req.query.type !== 'All') filter.type = req.query.type;
    const records = await LeaveRequest.find(filter)
      .populate('user', 'firstName lastName email department designation jobDetails personalInfo')
      .populate('reviewedBy', 'firstName lastName email')
      .sort({ createdAt: -1 });
    res.json(successResponse(records, 'Leave requests retrieved'));
  }),
  get: asyncHandler(async (req, res) =>
    res.json(
      successResponse(
        await owned(LeaveRequest, req.params.id, req.user),
        'Leave request retrieved'
      )
    )
  ),
  review: asyncHandler(async (req, res) => {
    if (!isHrOrAdmin(req.user)) throw createForbiddenError('Only HR and administrators can review leave requests');
    if (!['Approved', 'Rejected', 'Pending'].includes(req.body.status)) throw createValidationError('Invalid leave status');
    const record = await LeaveRequest.findById(req.params.id);
    if (!record) throw createNotFoundError('Leave request not found');

    record.status = req.body.status;
    record.reviewedBy = req.user.userId;
    record.reviewedAt = new Date();

    if (req.body.status === 'Rejected') {
      const reason = req.body.rejectionReason || req.body.reviewNote || '';
      if (!reason.trim()) throw createValidationError('Rejection reason is required');
      record.rejectionReason = reason.trim();
      record.reviewNote = reason.trim();
    } else if (req.body.status === 'Approved') {
      record.reviewNote = (req.body.reviewNote || req.body.approvalNote || '').trim();
      record.rejectionReason = '';
    } else {
      record.reviewNote = (req.body.reviewNote || '').trim();
    }

    await record.save();

    if (['Approved', 'Rejected'].includes(record.status)) {
      const from = record.startDate.toISOString().slice(0, 10), to = record.endDate.toISOString().slice(0, 10);
      const notePart = record.reviewNote ? ` Reason/Note: ${record.reviewNote}` : '';
      await Notification.create({
        recipient: record.user,
        title: `Leave request ${record.status.toLowerCase()}`,
        message: `Your ${record.type} leave request from ${from} to ${to} has been ${record.status.toLowerCase()}.${notePart}`,
        type: record.status === 'Approved' ? 'Success' : 'Warning'
      });
    }

    const populated = await LeaveRequest.findById(record._id)
      .populate('user', 'firstName lastName email department designation jobDetails personalInfo')
      .populate('reviewedBy', 'firstName lastName email');
    res.json(successResponse(populated, `Leave request ${record.status.toLowerCase()} successfully`));
  }),
  update: asyncHandler(async (req, res) => {
    const record = await LeaveRequest.findById(req.params.id);
    if (!record) throw createNotFoundError('Leave request not found');

    const canEditOthers = isHrOrAdmin(req.user);
    if (!canEditOthers && String(record.user) !== String(req.user.userId)) {
      throw createForbiddenError('You can only edit your own leave requests');
    }

    const { type, startDate, endDate, reason } = req.body;
    if (type) record.type = type;
    if (startDate) record.startDate = new Date(startDate);
    if (endDate) record.endDate = new Date(endDate);
    if (reason) record.reason = String(reason).trim();

    if (new Date(record.endDate) < new Date(record.startDate)) {
      throw createValidationError('End date must be on or after start date');
    }

    await record.save();

    const populated = await LeaveRequest.findById(record._id)
      .populate('user', 'firstName lastName email department designation jobDetails personalInfo')
      .populate('reviewedBy', 'firstName lastName email');

    res.json(successResponse(populated, 'Leave request updated successfully'));
  }),
  delete: asyncHandler(async (req, res) => {
    const record = await LeaveRequest.findById(req.params.id);
    if (!record) throw createNotFoundError('Leave request not found');
    const canDeleteOthers = isHrOrAdmin(req.user);
    if (!canDeleteOthers && String(record.user) !== String(req.user.userId)) {
      throw createForbiddenError('You can only cancel or delete your own leave requests');
    }
    await LeaveRequest.findByIdAndDelete(req.params.id);
    res.json(successResponse({ id: req.params.id }, 'Leave request deleted successfully'));
  }),
};
