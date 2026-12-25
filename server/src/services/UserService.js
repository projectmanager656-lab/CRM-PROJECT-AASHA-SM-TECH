import User from '../models/User.js';
import Department from '../models/Department.js';
import EmployeeHistory from '../models/EmployeeHistory.js';
import InternalTransfer from '../models/InternalTransfer.js';
import {
  createForbiddenError,
  createNotFoundError,
  createValidationError,
} from '../utils/apiError.js';
import {
  effectiveDepartment,
  isFinanceDepartment,
  isHrDepartment,
} from '../middleware/auth.middleware.js';

const allowedRoles = ['employee'];
const OFFICIAL_DEPARTMENTS = [
  'HR',
  'Finance',
  'Business Development',
  'Digital Marketing',
  'Video Editor',
  'Tech',
  'IT',
];

/**
 * Validates department dynamically against official list AND active Department Master records.
 */
const isValidDepartment = async (dept) => {
  const trimmed = String(dept || '').trim();
  if (!trimmed) return true;
  if (OFFICIAL_DEPARTMENTS.some((d) => d.toLowerCase() === trimmed.toLowerCase())) return true;
  try {
    const exists = await Department.findOne({
      name: { $regex: `^${trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
      status: 'Active',
    });
    return !!exists;
  } catch (err) {
    return true;
  }
};

/**
 * Returns performer display name from User collection.
 */
const getPerformerName = async (userId) => {
  if (!userId) return 'HR Administrator';
  try {
    const user = await User.findById(userId).select('firstName lastName email personalInfo');
    if (!user) return 'HR Administrator';
    return (
      user.personalInfo?.fullName ||
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      user.email ||
      'HR Administrator'
    );
  } catch (err) {
    return 'HR Administrator';
  }
};

export class UserService {
  static async getAllUsers(filters = {}, currentUser = null) {
    const query = {};
    if (filters.department) query.department = String(filters.department).trim();

    const role = String(currentUser?.role || '').trim().toLowerCase();
    const rbacKey = String(currentUser?.rbacRoleKey || '').trim().toLowerCase();
    const dept = effectiveDepartment(currentUser || {});
    const isPrivileged =
      !currentUser ||
      ['admin', 'super_admin'].includes(role) ||
      isHrDepartment(dept) ||
      isFinanceDepartment(dept) ||
      rbacKey.includes('hr') ||
      rbacKey.includes('finance');

    if (!isPrivileged) {
      const safeUsers = await User.find(query)
        .select('firstName lastName email department designation role isActive employmentStatus personalInfo.fullName personalInfo.profilePhoto jobDetails.department jobDetails.designation')
        .sort({ createdAt: -1 })
        .lean();

      return safeUsers.map((u) => {
        const resolvedDept = u.jobDetails?.department || u.department || '';
        const resolvedDesig = u.jobDetails?.designation || u.designation || '';
        const fullName =
          u.personalInfo?.fullName ||
          [u.firstName, u.lastName].filter(Boolean).join(' ').trim() ||
          u.email;
        return {
          _id: u._id,
          id: u._id,
          firstName: u.firstName || '',
          lastName: u.lastName || '',
          name: fullName,
          email: u.email || '',
          department: resolvedDept,
          designation: resolvedDesig,
          role: u.role || 'employee',
          isActive: u.isActive !== false,
          employmentStatus: u.employmentStatus || 'Active',
          personalInfo: {
            fullName,
            profilePhoto: u.personalInfo?.profilePhoto || '',
          },
          jobDetails: {
            department: resolvedDept,
            designation: resolvedDesig,
          },
        };
      });
    }

    const users = await User.find(query).sort({ createdAt: -1 });
    return users.map((user) => user.toJSON());
  }

  static async getUserById(id) {
    const user = await User.findById(id);

    if (!user) {
      throw createNotFoundError('User not found');
    }

    return user.toJSON();
  }

  static async createUser(userData, currentUserId = null) {
    const personalInfo = userData.personalInfo || {};
    const jobDetails = userData.jobDetails || {};
    const bankDetails = userData.bankDetails || {};

    let fullName = (personalInfo.fullName || userData.fullName || '').trim();
    let firstName = userData.firstName?.trim() || '';
    let lastName = userData.lastName?.trim() || '';

    if (fullName && (!firstName || !lastName)) {
      const parts = fullName.split(/\s+/);
      firstName = parts[0] || 'Employee';
      lastName = parts.slice(1).join(' ') || ' ';
    } else if (firstName && !fullName) {
      fullName = [firstName, lastName].filter(Boolean).join(' ');
    }

    const email = (personalInfo.email || userData.email || '').trim().toLowerCase();
    const phone = (personalInfo.phoneNumber || userData.phone || '').trim();
    const department = (jobDetails.department || userData.department || '').trim();
    const designation = (jobDetails.designation || userData.designation || '').trim();
    const role = userData.role || 'employee';
    const isActive = userData.isActive !== undefined ? userData.isActive : true;
    const employmentStatus = userData.employmentStatus || 'Active';

    // Auto-generate password if not provided in form
    const password = userData.password || `Pass@${Math.floor(1000 + Math.random() * 9000)}`;

    if (!firstName || !email) {
      throw createValidationError('Full name and email address are required');
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw createValidationError('User with this email already exists');
    }

    const selectedRole = allowedRoles.includes(role) ? role : 'employee';
    const selectedDepartment = String(department || '').trim();
    if (selectedDepartment) {
      const valid = await isValidDepartment(selectedDepartment);
      if (!valid) {
        throw createValidationError('Please select a valid official or active department');
      }
    }

    const performerName = await getPerformerName(currentUserId);
    const joiningDate = jobDetails.joiningDate || new Date().toISOString().slice(0, 10);
    const workLocation = jobDetails.workLocation || personalInfo.address || userData.location || '';

    const joiningHistory = {
      changeType: 'Joining',
      action: 'Employee Onboarded',
      previousDepartment: '',
      newDepartment: selectedDepartment,
      previousDesignation: '',
      newDesignation: designation,
      previousManager: '',
      newManager: jobDetails.reportingManager || '',
      previousStatus: '',
      newStatus: employmentStatus,
      previousLocation: '',
      newLocation: workLocation,
      effectiveDate: new Date(joiningDate),
      reason: 'Initial Onboarding',
      remarks: 'Employee account created in system',
      performedBy: currentUserId || null,
      performedByName: performerName,
      createdAt: new Date(),
    };

    const user = await User.create({
      firstName,
      lastName,
      email,
      password,
      phone,
      department: selectedDepartment,
      designation,
      location: workLocation,
      role: selectedRole,
      isActive,
      employmentStatus,
      personalInfo: {
        profilePhoto: personalInfo.profilePhoto || '',
        fullName: fullName || `${firstName} ${lastName}`.trim(),
        email,
        phoneNumber: phone,
        dateOfBirth: personalInfo.dateOfBirth || '',
        gender: personalInfo.gender || '',
        address: personalInfo.address || '',
      },
      jobDetails: {
        employeeId: jobDetails.employeeId || `EMP-${Date.now().toString().slice(-5)}`,
        department: selectedDepartment,
        designation,
        joiningDate,
        employmentType: jobDetails.employmentType || 'Full Time',
        reportingManager: jobDetails.reportingManager || '',
        workLocation,
        probationEndDate: jobDetails.probationEndDate || '',
        confirmationDate: jobDetails.confirmationDate || '',
        noticePeriodDays: jobDetails.noticePeriodDays || 30,
      },
      bankDetails: {
        accountHolderName: bankDetails.accountHolderName || '',
        bankName: bankDetails.bankName || '',
        accountNumber: bankDetails.accountNumber || '',
        ifscCode: bankDetails.ifscCode ? bankDetails.ifscCode.toUpperCase() : '',
        branchName: bankDetails.branchName || '',
      },
      lifecycleHistory: [joiningHistory],
    });

    // Also persist in EmployeeHistory collection
    try {
      await EmployeeHistory.create({
        employee: user._id,
        employeeName: fullName || `${firstName} ${lastName}`.trim(),
        employeeId: user.jobDetails?.employeeId || '',
        ...joiningHistory,
      });
    } catch (err) {
      console.error('Failed to log EmployeeHistory collection entry on user create:', err);
    }

    return user.toJSON();
  }

  static async updateUser(id, updateData, currentUserId = null) {
    const user = await User.findById(id);

    if (!user) {
      throw createNotFoundError('User not found');
    }

    const personalInfo = updateData.personalInfo;
    const jobDetails = updateData.jobDetails;
    const bankDetails = updateData.bankDetails;

    if (personalInfo) {
      if (personalInfo.fullName) {
        const parts = personalInfo.fullName.trim().split(/\s+/);
        user.firstName = parts[0] || user.firstName;
        user.lastName = parts.slice(1).join(' ') || user.lastName;
      }
      if (personalInfo.phoneNumber !== undefined) user.phone = personalInfo.phoneNumber.trim();
      if (personalInfo.address !== undefined) user.location = personalInfo.address.trim();
      user.personalInfo = { ...(user.personalInfo?.toObject ? user.personalInfo.toObject() : user.personalInfo || {}), ...personalInfo };
    }

    if (jobDetails) {
      if (jobDetails.department !== undefined) {
        const valid = await isValidDepartment(jobDetails.department);
        if (!valid) throw createValidationError('Please select a valid official or active department');
        user.department = jobDetails.department.trim();
      }
      if (jobDetails.designation !== undefined) user.designation = jobDetails.designation.trim();
      if (jobDetails.workLocation !== undefined) user.location = jobDetails.workLocation.trim();
      user.jobDetails = { ...(user.jobDetails?.toObject ? user.jobDetails.toObject() : user.jobDetails || {}), ...jobDetails };
    }

    if (bankDetails) {
      if (bankDetails.ifscCode) bankDetails.ifscCode = bankDetails.ifscCode.toUpperCase();
      user.bankDetails = { ...(user.bankDetails?.toObject ? user.bankDetails.toObject() : user.bankDetails || {}), ...bankDetails };
    }

    const {
      firstName,
      lastName,
      email,
      password,
      phone,
      department,
      designation,
      role,
      isActive,
      employmentStatus,
      workLocation,
    } = updateData;

    if (firstName !== undefined) user.firstName = firstName.trim();
    if (lastName !== undefined) user.lastName = lastName.trim();
    if (phone !== undefined) user.phone = phone.trim();
    if (workLocation !== undefined) {
      user.location = workLocation.trim();
      if (!user.jobDetails) user.jobDetails = {};
      user.jobDetails.workLocation = workLocation.trim();
    }

    if (department !== undefined) {
      const selectedDepartment = department.trim();
      if (selectedDepartment) {
        const valid = await isValidDepartment(selectedDepartment);
        if (!valid) throw createValidationError('Please select a valid official or active department');
      }
      user.department = selectedDepartment;
      if (!user.jobDetails) user.jobDetails = {};
      user.jobDetails.department = selectedDepartment;
    }
    if (designation !== undefined) {
      user.designation = designation.trim();
      if (!user.jobDetails) user.jobDetails = {};
      user.jobDetails.designation = designation.trim();
    }

    if (email !== undefined) {
      const normalizedEmail = email.trim().toLowerCase();
      if (normalizedEmail !== user.email) {
        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
          throw createValidationError('User with this email already exists');
        }
      }
      user.email = normalizedEmail;
    }

    if (role !== undefined) {
      if (!allowedRoles.includes(role)) {
        throw createValidationError('Invalid role selected');
      }
      user.role = role;
    }

    // Handle employmentStatus update if explicitly passed
    if (employmentStatus !== undefined) {
      const allowedStatuses = ['Active', 'Probation', 'On Leave', 'Notice Period', 'Inactive', 'Exited', 'Terminated'];
      if (!allowedStatuses.includes(employmentStatus)) {
        throw createValidationError(`Invalid employment status. Allowed: ${allowedStatuses.join(', ')}`);
      }
      user.employmentStatus = employmentStatus;
      // Only set isActive false if fully deactivating
      if (['Inactive', 'Exited', 'Terminated'].includes(employmentStatus)) {
        user.isActive = false;
      } else {
        user.isActive = true;
      }
    }

    if (typeof isActive === 'boolean') {
      if (currentUserId && currentUserId === id && isActive === false) {
        throw createForbiddenError('You cannot deactivate your own account');
      }
      user.isActive = isActive;
      user.accessStatus = isActive ? 'Active' : 'Revoked';
      user.sessionRevokedAt = isActive ? null : new Date();
    }

    if (!user.personalInfo) user.personalInfo = {};
    user.personalInfo.fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.personalInfo.fullName || '';
    if (user.email) user.personalInfo.email = user.email;
    if (user.phone !== undefined) user.personalInfo.phoneNumber = user.phone;

    if (password) {
      if (password.length < 6) {
        throw createValidationError('Password must be at least 6 characters');
      }
      user.password = password;
    }

    await user.save();
    return user.toJSON();
  }

  static async transferEmployee(id, transferData, currentUserId = null) {
    const user = await User.findById(id);
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const {
      department,
      designation,
      reportingManager,
      workLocation,
      changeType = 'Transfer',
      effectiveDate,
      reason,
      remarks,
    } = transferData;

    if (department) {
      const valid = await isValidDepartment(department);
      if (!valid) {
        throw createValidationError('Please select a valid official or active department');
      }
    }

    const previousDepartment = user.jobDetails?.department || user.department || '';
    const previousDesignation = user.jobDetails?.designation || user.designation || '';
    const previousManager = user.jobDetails?.reportingManager || '';
    const previousLocation = user.jobDetails?.workLocation || user.location || '';

    const newDept = department !== undefined ? department.trim() : previousDepartment;
    const newDesig = designation !== undefined ? designation.trim() : previousDesignation;
    const newMgr = reportingManager !== undefined ? reportingManager.trim() : previousManager;
    const newLoc = workLocation !== undefined ? workLocation.trim() : previousLocation;

    const performerName = await getPerformerName(currentUserId);
    const effDate = effectiveDate ? new Date(effectiveDate) : new Date();

    // Update User model
    user.department = newDept;
    user.designation = newDesig;
    if (newLoc) user.location = newLoc;

    if (!user.jobDetails) user.jobDetails = {};
    user.jobDetails.department = newDept;
    user.jobDetails.designation = newDesig;
    user.jobDetails.reportingManager = newMgr;
    user.jobDetails.workLocation = newLoc;

    const actionText =
      changeType === 'Promotion'
        ? `Promoted to ${newDesig} (${newDept})`
        : changeType === 'Transfer'
        ? `Transferred from ${previousDepartment || 'General'} to ${newDept}`
        : changeType === 'Designation Change'
        ? `Designation updated from ${previousDesignation || '—'} to ${newDesig}`
        : `Role/Assignment updated to ${newDept} - ${newDesig}`;

    const historyEvent = {
      changeType: changeType || 'Transfer',
      action: actionText,
      previousDepartment,
      newDepartment: newDept,
      previousDesignation,
      newDesignation: newDesig,
      previousManager,
      newManager: newMgr,
      previousLocation,
      newLocation: newLoc,
      effectiveDate: effDate,
      reason: String(reason || '').trim(),
      remarks: String(remarks || '').trim(),
      performedBy: currentUserId || null,
      performedByName: performerName,
      createdAt: new Date(),
    };

    if (!Array.isArray(user.lifecycleHistory)) {
      user.lifecycleHistory = [];
    }
    user.lifecycleHistory.unshift(historyEvent);

    await user.save();

    // Also record in EmployeeHistory & InternalTransfer collections
    try {
      const empFullName = user.personalInfo?.fullName
        || [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
        || user.email;
      await Promise.all([
        EmployeeHistory.create({
          employee: user._id,
          employeeName: empFullName,
          employeeId: user.jobDetails?.employeeId || '',
          ...historyEvent,
        }),
        InternalTransfer.create({
          employee: user._id,
          employeeName: empFullName,
          employeeCode: user.jobDetails?.employeeId || '',
          changeType: changeType || 'Department Transfer',
          previousDepartment,
          newDepartment: newDept,
          previousDesignation,
          newDesignation: newDesig,
          previousReportingManager: previousManager,
          newReportingManager: newMgr,
          previousWorkLocation: previousLocation,
          newWorkLocation: newLoc,
          effectiveDate: effDate,
          reason: String(reason || 'HR Transfer').trim() || 'HR Transfer',
          remarks: String(remarks || '').trim(),
          status: 'Applied',
          requestedBy: currentUserId || null,
          requestedByName: performerName,
          reviewedBy: currentUserId || null,
          reviewedByName: performerName,
          reviewedAt: new Date(),
          appliedAt: new Date(),
        }),
      ]);
    } catch (err) {
      console.error('Failed to log EmployeeHistory/InternalTransfer entry on transfer:', err);
    }

    return user.toJSON();
  }

  static async updateEmployeeStatus(id, statusData, currentUserId = null) {
    const user = await User.findById(id);
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const { status, reason, remarks, effectiveDate } = statusData;
    const allowedStatuses = ['Active', 'Probation', 'On Leave', 'Notice Period', 'Inactive', 'Exited', 'Terminated'];
    if (!status || !allowedStatuses.includes(status)) {
      throw createValidationError(`Invalid status. Allowed values: ${allowedStatuses.join(', ')}`);
    }

    const previousStatus = user.employmentStatus || (user.isActive ? 'Active' : 'Inactive');
    const performerName = await getPerformerName(currentUserId);
    const effDate = effectiveDate ? new Date(effectiveDate) : new Date();

    user.employmentStatus = status;

    // SAFETY RULE 2:
    // Only set isActive=false for full account deactivations (Inactive, Exited, Terminated).
    // Routine module status changes (Probation, On Leave, Notice Period, Active) keep isActive=true!
    if (['Inactive', 'Exited', 'Terminated'].includes(status)) {
      if (currentUserId && currentUserId === id) {
        throw createForbiddenError('You cannot deactivate your own account');
      }
      user.isActive = false;
      if (status === 'Exited' && !user.exitDate) {
        user.exitDate = effDate;
      }
    } else {
      user.isActive = true;
    }

    const historyEvent = {
      changeType: 'Status Change',
      action: `Status changed from ${previousStatus} to ${status}`,
      previousStatus,
      newStatus: status,
      effectiveDate: effDate,
      reason: String(reason || '').trim(),
      remarks: String(remarks || '').trim(),
      performedBy: currentUserId || null,
      performedByName: performerName,
      createdAt: new Date(),
    };

    if (!Array.isArray(user.lifecycleHistory)) {
      user.lifecycleHistory = [];
    }
    user.lifecycleHistory.unshift(historyEvent);

    await user.save();

    // Also record in EmployeeHistory collection
    try {
      await EmployeeHistory.create({
        employee: user._id,
        employeeName:
          user.personalInfo?.fullName ||
          [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
          user.email,
        employeeId: user.jobDetails?.employeeId || '',
        ...historyEvent,
      });
    } catch (err) {
      console.error('Failed to log EmployeeHistory collection entry on status update:', err);
    }

    return user.toJSON();
  }

  static async getEmployeeHistory(id) {
    const user = await User.findById(id).select('lifecycleHistory personalInfo firstName lastName email jobDetails');
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const collectionHistory = await EmployeeHistory.find({ employee: id })
      .sort({ effectiveDate: -1, createdAt: -1 })
      .lean();

    if (collectionHistory && collectionHistory.length > 0) {
      return collectionHistory;
    }

    return (user.lifecycleHistory || []).sort(
      (a, b) => new Date(b.effectiveDate || b.createdAt) - new Date(a.effectiveDate || a.createdAt)
    );
  }

  static async deactivateUser(id, currentUserId) {
    const user = await User.findById(id);

    if (!user) {
      throw createNotFoundError('User not found');
    }

    if (currentUserId && currentUserId === id) {
      throw createForbiddenError('You cannot deactivate your own account');
    }

    user.isActive = false;
    user.employmentStatus = 'Inactive';
    await user.save();

    return user.toJSON();
  }

  static async listTransfers(employeeId = null) {
    const filter = employeeId ? { employee: employeeId } : {};
    const dueTransfers = await InternalTransfer.find({
      ...filter,
      status: 'Approved',
      effectiveDate: { $lte: new Date() },
    });
    for (const tr of dueTransfers) {
      await this.applyTransferToUser(tr);
    }
    return InternalTransfer.find(filter).sort({ createdAt: -1 }).lean();
  }

  static async applyTransferToUser(transferDoc) {
    const user = await User.findById(transferDoc.employee);
    if (!user) return transferDoc;

    if (transferDoc.newDepartment) {
      user.department = transferDoc.newDepartment;
      if (!user.jobDetails) user.jobDetails = {};
      user.jobDetails.department = transferDoc.newDepartment;
    }
    if (transferDoc.newDesignation) {
      user.designation = transferDoc.newDesignation;
      if (!user.jobDetails) user.jobDetails = {};
      user.jobDetails.designation = transferDoc.newDesignation;
    }
    if (transferDoc.newReportingManager) {
      if (!user.jobDetails) user.jobDetails = {};
      user.jobDetails.reportingManager = transferDoc.newReportingManager;
    }
    if (transferDoc.newWorkLocation) {
      user.location = transferDoc.newWorkLocation;
      if (!user.jobDetails) user.jobDetails = {};
      user.jobDetails.workLocation = transferDoc.newWorkLocation;
    }

    const historyEvent = {
      changeType: transferDoc.changeType || 'Department Transfer',
      action: `${transferDoc.changeType}: ${transferDoc.newDepartment || user.department} - ${transferDoc.newDesignation || user.designation}`,
      previousDepartment: transferDoc.previousDepartment,
      newDepartment: transferDoc.newDepartment,
      previousDesignation: transferDoc.previousDesignation,
      newDesignation: transferDoc.newDesignation,
      previousManager: transferDoc.previousReportingManager,
      newManager: transferDoc.newReportingManager,
      previousLocation: transferDoc.previousWorkLocation,
      newLocation: transferDoc.newWorkLocation,
      effectiveDate: transferDoc.effectiveDate,
      reason: transferDoc.reason,
      remarks: transferDoc.remarks,
      performedBy: transferDoc.reviewedBy || transferDoc.requestedBy,
      performedByName: transferDoc.reviewedByName || transferDoc.requestedByName || 'HR',
      createdAt: new Date(),
    };

    if (!Array.isArray(user.lifecycleHistory)) user.lifecycleHistory = [];
    user.lifecycleHistory.unshift(historyEvent);
    await user.save();

    await EmployeeHistory.create({
      employee: user._id,
      employeeName: transferDoc.employeeName || user.email,
      employeeId: transferDoc.employeeCode || user.jobDetails?.employeeId || '',
      ...historyEvent,
    }).catch(() => {});

    transferDoc.status = 'Applied';
    transferDoc.appliedAt = new Date();
    await transferDoc.save();
    return transferDoc;
  }

  static async createTransferRequest(id, transferData, currentUserId = null) {
    const user = await User.findById(id);
    if (!user) throw createNotFoundError('Employee not found');

    const pending = await InternalTransfer.findOne({ employee: user._id, status: 'Pending' });
    if (pending) {
      throw createValidationError('A pending internal transfer request already exists for this employee');
    }

    const newDept = (transferData.newDepartment ?? transferData.department ?? user.department ?? '').trim();
    const newDesig = (transferData.newDesignation ?? transferData.designation ?? user.designation ?? '').trim();
    const newMgr = (transferData.newReportingManager ?? transferData.reportingManager ?? user.jobDetails?.reportingManager ?? '').trim();
    const newLoc = (transferData.newWorkLocation ?? transferData.workLocation ?? user.jobDetails?.workLocation ?? user.location ?? '').trim();

    if (newDept) {
      const valid = await isValidDepartment(newDept);
      if (!valid) throw createValidationError('Please select a valid active department');
    }

    const previousDepartment = user.jobDetails?.department || user.department || '';
    const previousDesignation = user.jobDetails?.designation || user.designation || '';
    const previousReportingManager = user.jobDetails?.reportingManager || '';
    const previousWorkLocation = user.jobDetails?.workLocation || user.location || '';

    if (
      newDept === previousDepartment &&
      newDesig === previousDesignation &&
      newMgr === previousReportingManager &&
      newLoc === previousWorkLocation
    ) {
      throw createValidationError('At least one employment field must change for an internal transfer');
    }

    const performerName = await getPerformerName(currentUserId);
    const empName = user.personalInfo?.fullName || [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;

    const doc = await InternalTransfer.create({
      employee: user._id,
      employeeName: empName,
      employeeCode: user.jobDetails?.employeeId || '',
      changeType: transferData.changeType || 'Department Transfer',
      previousDepartment,
      newDepartment: newDept,
      previousDesignation,
      newDesignation: newDesig,
      previousReportingManager,
      newReportingManager: newMgr,
      newReportingManagerId: transferData.newReportingManagerId || null,
      previousWorkLocation,
      newWorkLocation: newLoc,
      effectiveDate: transferData.effectiveDate ? new Date(transferData.effectiveDate) : new Date(),
      reason: String(transferData.reason || 'Internal Transfer').trim(),
      remarks: String(transferData.remarks || '').trim(),
      status: 'Pending',
      requestedBy: currentUserId || null,
      requestedByName: performerName,
    });

    if (transferData.autoApprove) {
      return this.decideTransferRequest(doc._id, { decision: 'Approved', decisionNotes: 'Auto-approved by HR' }, currentUserId);
    }
    return doc;
  }

  static async decideTransferRequest(transferId, { decision, decisionNotes = '' }, currentUserId = null) {
    const tr = await InternalTransfer.findById(transferId);
    if (!tr) throw createNotFoundError('Transfer request not found');
    if (tr.status !== 'Pending') throw createValidationError(`Transfer request is already ${tr.status}`);
    if (!['Approved', 'Rejected'].includes(decision)) {
      throw createValidationError('Decision must be Approved or Rejected');
    }

    const performerName = await getPerformerName(currentUserId);
    tr.status = decision;
    tr.decisionNotes = decisionNotes;
    tr.reviewedBy = currentUserId || null;
    tr.reviewedByName = performerName;
    tr.reviewedAt = new Date();
    await tr.save();

    if (decision === 'Approved' && new Date(tr.effectiveDate) <= new Date()) {
      await this.applyTransferToUser(tr);
    }

    return tr;
  }
}

export default UserService;
