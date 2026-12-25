import CompanySetting from '../models/CompanySetting.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/apiResponse.js';
import { createForbiddenError } from '../utils/apiError.js';
import { effectiveDepartment, isHrDepartment } from '../middleware/auth.middleware.js';

const allowed = [
  'companyName',
  'companyContact',
  'officeAddress',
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
  'allowedIpAddresses',
  'enableIpValidation',
  'officeLatitude',
  'officeLongitude',
  'allowedGpsRadius',
  'enableGpsValidation',
  'enableAttendancePhoto',
];

const getSetting = () =>
  CompanySetting.findOneAndUpdate(
    { key: 'company' },
    { $setOnInsert: { key: 'company' } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

export const canViewSensitiveCompanySettings = (user = {}) => {
  const role = String(user?.role || '').trim().toLowerCase();
  if (['admin', 'super_admin'].includes(role)) return true;
  if (isHrDepartment(effectiveDepartment(user))) return true;
  return String(user?.rbacRoleKey || '').trim().toLowerCase().includes('hr');
};

export const sanitizeCompanySetting = (doc, user) => {
  const obj = typeof doc?.toObject === 'function' ? doc.toObject() : { ...(doc || {}) };
  if (canViewSensitiveCompanySettings(user)) return obj;
  // Redact sensitive network / GPS geofence configuration for non-HR/non-Admin users
  return {
    _id: obj._id,
    key: obj.key,
    companyName: obj.companyName || '',
    companyContact: obj.companyContact || '',
    officeAddress: obj.officeAddress || '',
    requiredWorkingHours: obj.requiredWorkingHours ?? 8,
    workStartTime: obj.workStartTime || '09:30',
    workEndTime: obj.workEndTime || '18:30',
    graceMinutes: obj.graceMinutes ?? 15,
    halfDayThresholdMinutes: obj.halfDayThresholdMinutes ?? 240,
    overtimeEnabled: obj.overtimeEnabled !== false,
    overtimeThresholdMinutes: obj.overtimeThresholdMinutes ?? 30,
    wfhAllowed: obj.wfhAllowed !== false,
    regularizationWindowDays: obj.regularizationWindowDays ?? 7,
    weekendDays: Array.isArray(obj.weekendDays) ? obj.weekendDays : [0],
    enableIpValidation: Boolean(obj.enableIpValidation),
    enableGpsValidation: Boolean(obj.enableGpsValidation),
    enableAttendancePhoto: Boolean(obj.enableAttendancePhoto),
  };
};

export const CompanySettingController = {
  get: asyncHandler(async (req, res) => {
    const setting = await getSetting();
    res.json(successResponse(sanitizeCompanySetting(setting, req.user), 'Company configuration retrieved'));
  }),
  update: asyncHandler(async (req, res) => {
    if (!['admin', 'super_admin'].includes(req.user.role)) throw createForbiddenError('Only administrators can update company configuration');
    const changes = Object.fromEntries(allowed.filter((key) => req.body[key] !== undefined).map((key) => [key, req.body[key]]));
    if (changes.allowedIpAddresses) changes.allowedIpAddresses = changes.allowedIpAddresses.map((ip) => String(ip).trim()).filter(Boolean);
    const setting = await CompanySetting.findOneAndUpdate({ key: 'company' }, { $set: changes, $setOnInsert: { key: 'company' } }, { new: true, upsert: true, runValidators: true });
    res.json(successResponse(setting, 'Company configuration updated'));
  }),
};
