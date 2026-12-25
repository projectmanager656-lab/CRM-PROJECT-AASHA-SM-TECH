import mongoose from 'mongoose';
import crypto from 'crypto';
import User from '../models/User.js';
import Department from '../models/Department.js';
import EmployeeHistory from '../models/EmployeeHistory.js';
import Onboarding from '../models/Onboarding.js';
import Resignation from '../models/Resignation.js';
import OfferLetter from '../models/OfferLetter.js';
import ExperienceLetter from '../models/ExperienceLetter.js';
import RecommendationLetter from '../models/RecommendationLetter.js';
import Document from '../models/Document.js';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import CompanySetting from '../models/CompanySetting.js';
import CorporateIdCard from '../models/CorporateIdCard.js';
import Payroll from '../models/Payroll.js';
import PerformanceReview from '../models/PerformanceReview.js';
import { TrainingAssignment, TrainingCertification } from '../models/Training.js';
import Asset from '../models/Asset.js';
import AccessAudit from '../models/AccessAudit.js';
import FullAndFinalSettlement from '../models/FullAndFinalSettlement.js';
import HRSupportRequest from '../models/HRSupportRequest.js';
import InternalTransfer from '../models/InternalTransfer.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createdResponse, successResponse } from '../utils/apiResponse.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';

const generateLetterNumber = () => `REC-${Math.floor(10000 + Math.random() * 90000)}`;

const performerName = (user) => {
  if (!user) return 'Super Admin';
  if (user.firstName || user.lastName) return `${user.firstName || ''} ${user.lastName || ''}`.trim();
  return user.email || 'Admin';
};

export const GlobalEmployeeController = {
  // 1. Dashboard Overview Analytics (Real MongoDB Aggregations)
  getDashboardAnalytics: asyncHandler(async (req, res) => {
    const today = new Date();
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

    const [
      totalEmployees,
      activeEmployees,
      probationCount,
      onLeaveCount,
      noticePeriodCount,
      terminatedCount,
      pendingOnboardingCount,
      allUsers,
      recentHistory,
      pendingClearances,
      allDepartments
    ] = await Promise.all([
      User.countDocuments({ role: { $in: ['employee', 'manager', 'user'] } }),
      User.countDocuments({ role: { $in: ['employee', 'manager', 'user'] }, isActive: true, employmentStatus: { $in: ['Active', null] } }),
      User.countDocuments({ role: { $in: ['employee', 'manager', 'user'] }, employmentStatus: 'Probation' }),
      User.countDocuments({ role: { $in: ['employee', 'manager', 'user'] }, employmentStatus: 'On Leave' }),
      User.countDocuments({ role: { $in: ['employee', 'manager', 'user'] }, employmentStatus: 'Notice Period' }),
      User.countDocuments({ role: { $in: ['employee', 'manager', 'user'] }, employmentStatus: { $in: ['Terminated', 'Exited', 'Resigned'] } }),
      Onboarding.countDocuments({ status: { $ne: 'Completed' } }),
      User.find({ role: { $in: ['employee', 'manager', 'user'] } })
        .select('firstName lastName email department designation employmentStatus jobDetails personalInfo createdAt')
        .lean(),
      EmployeeHistory.find().sort({ createdAt: -1 }).limit(15).lean(),
      Resignation.find({ status: { $in: ['Submitted', 'Under Review', 'Notice Period', 'Offboarding', 'Exit Clearance'] } })
        .populate('user', 'firstName lastName email department designation jobDetails')
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      Department.find({ status: 'Active' }).select('name code').lean()
    ]);

    // Count new joiners (within last 60 days)
    const newJoinersCount = allUsers.filter((u) => {
      const joinDate = u.jobDetails?.joiningDate ? new Date(u.jobDetails.joiningDate) : new Date(u.createdAt);
      return !isNaN(joinDate.getTime()) && joinDate >= sixtyDaysAgo;
    }).length;

    // Department Distribution
    const deptDistributionMap = new Map();
    for (const d of allDepartments) {
      deptDistributionMap.set(d.name, 0);
    }
    for (const u of allUsers) {
      const dept = u.department || u.jobDetails?.department || 'Unassigned';
      deptDistributionMap.set(dept, (deptDistributionMap.get(dept) || 0) + 1);
    }
    const departmentDistribution = Array.from(deptDistributionMap.entries()).map(([name, count]) => ({
      department: name,
      count,
    })).sort((a, b) => b.count - a.count);

    // Employment Status Distribution
    const statusDistributionMap = {};
    for (const u of allUsers) {
      const st = u.employmentStatus || (u.isActive ? 'Active' : 'Inactive');
      statusDistributionMap[st] = (statusDistributionMap[st] || 0) + 1;
    }
    const statusDistribution = Object.keys(statusDistributionMap).map((st) => ({
      status: st,
      count: statusDistributionMap[st],
    }));

    // Employment Type Distribution
    const typeDistributionMap = {};
    for (const u of allUsers) {
      const t = u.jobDetails?.employmentType || 'Full Time';
      typeDistributionMap[t] = (typeDistributionMap[t] || 0) + 1;
    }
    const employmentTypeDistribution = Object.keys(typeDistributionMap).map((t) => ({
      type: t,
      count: typeDistributionMap[t],
    }));

    // Upcoming Birthdays and Work Anniversaries in next 30 days
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();

    const upcomingBirthdays = [];
    const workAnniversaries = [];

    for (const u of allUsers) {
      const name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email;
      // Birthday check
      if (u.personalInfo?.dateOfBirth) {
        const dob = new Date(u.personalInfo.dateOfBirth);
        if (!isNaN(dob.getTime())) {
          const dobMonth = dob.getMonth();
          const dobDay = dob.getDate();
          if (dobMonth === currentMonth && dobDay >= currentDay) {
            upcomingBirthdays.push({
              id: u._id,
              name,
              department: u.department || 'N/A',
              date: u.personalInfo.dateOfBirth,
              daysLeft: dobDay - currentDay,
            });
          }
        }
      }

      // Work anniversary check
      const jDateStr = u.jobDetails?.joiningDate || u.createdAt;
      if (jDateStr) {
        const jd = new Date(jDateStr);
        if (!isNaN(jd.getTime())) {
          const jdMonth = jd.getMonth();
          const jdDay = jd.getDate();
          const years = today.getFullYear() - jd.getFullYear();
          if (years > 0 && jdMonth === currentMonth && jdDay >= currentDay) {
            workAnniversaries.push({
              id: u._id,
              name,
              department: u.department || 'N/A',
              joiningDate: jDateStr,
              yearsCompleted: years,
              daysLeft: jdDay - currentDay,
            });
          }
        }
      }
    }

    upcomingBirthdays.sort((a, b) => a.daysLeft - b.daysLeft);
    workAnniversaries.sort((a, b) => a.daysLeft - b.daysLeft);

    res.json(successResponse({
      kpis: {
        totalEmployees,
        activeEmployees,
        probationCount,
        onLeaveCount,
        newJoinersCount,
        noticePeriodCount,
        terminatedCount,
        pendingOnboardingCount,
      },
      departmentDistribution,
      statusDistribution,
      employmentTypeDistribution,
      upcomingBirthdays: upcomingBirthdays.slice(0, 10),
      workAnniversaries: workAnniversaries.slice(0, 10),
      recentActivities: recentHistory,
      pendingClearances,
    }, 'Global employee dashboard analytics retrieved'));
  }),

  // 2. Comprehensive Employee 360 Details
  getEmployee360: asyncHandler(async (req, res) => {
    const { id } = req.params;

    let user = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      user = await User.findById(id).lean();
    }
    if (!user) {
      user = await User.findOne({ 'jobDetails.employeeId': id }).lean();
    }
    if (!user) {
      user = await User.findOne({ email: id.toLowerCase() }).lean();
    }
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const userId = user._id;

    const [
      history,
      transfers,
      documents,
      offerLetters,
      experienceLetters,
      recommendationLetters,
      attendance,
      attendanceCount,
      leaves,
      leavesCount,
      payroll,
      payrollCount,
      performance,
      performanceCount,
      trainingAssignments,
      trainingCertifications,
      assets,
      accessHistory,
      projects,
      tasks,
      tasksCount,
      resignation,
      fnfSettlement,
      onboardingRecord,
      supportRequests,
    ] = await Promise.all([
      EmployeeHistory.find({ employee: userId }).sort({ createdAt: -1 }).lean(),
      InternalTransfer.find({ employee: userId }).sort({ createdAt: -1 }).lean(),
      Document.find({ owner: userId, isArchived: { $ne: true } }).sort({ createdAt: -1 }).lean(),
      OfferLetter.find({ $or: [{ convertedEmployee: userId }] }).sort({ createdAt: -1 }).lean(),
      ExperienceLetter.find({ employee: userId, isDeleted: false }).sort({ createdAt: -1 }).lean(),
      RecommendationLetter.find({ employee: userId, isDeleted: false }).sort({ createdAt: -1 }).lean(),
      Attendance.find({ user: userId }).sort({ date: -1 }).limit(60).lean(),
      Attendance.countDocuments({ user: userId }),
      LeaveRequest.find({ user: userId }).sort({ createdAt: -1 }).limit(60).lean(),
      LeaveRequest.countDocuments({ user: userId }),
      Payroll.find({ user: userId }).sort({ year: -1, month: -1, createdAt: -1 }).lean(),
      Payroll.countDocuments({ user: userId }),
      PerformanceReview.find({ user: userId }).sort({ createdAt: -1 }).lean(),
      PerformanceReview.countDocuments({ user: userId }),
      TrainingAssignment.find({ employee: userId }).populate('program', 'title category').populate('course', 'title').sort({ createdAt: -1 }).lean(),
      TrainingCertification.find({ employee: userId }).sort({ createdAt: -1 }).lean(),
      Asset.find({ assignedTo: userId }).sort({ createdAt: -1 }).lean(),
      AccessAudit.find({ employee: userId }).sort({ createdAt: -1 }).limit(60).lean(),
      Project.find({ $or: [{ owner: userId }, { sharedWith: userId }, { 'team.user': userId }] }).sort({ createdAt: -1 }).lean(),
      Task.find({ $or: [{ assignedTo: userId }, { 'memberResponsibilities.user': userId }] }).sort({ createdAt: -1 }).limit(60).lean(),
      Task.countDocuments({ $or: [{ assignedTo: userId }, { 'memberResponsibilities.user': userId }] }),
      Resignation.findOne({ user: userId }).sort({ createdAt: -1 }).lean(),
      FullAndFinalSettlement.findOne({ user: userId }).sort({ createdAt: -1 }).lean(),
      Onboarding.findOne({ employee: userId }).sort({ createdAt: -1 }).lean(),
      HRSupportRequest.find({ employee: userId }).sort({ createdAt: -1 }).lean(),
    ]);

    const counts = {
      attendance: attendanceCount,
      leaves: leavesCount,
      payroll: payrollCount,
      performance: performanceCount,
      training: trainingAssignments.length + trainingCertifications.length,
      documents: documents.length,
      assets: assets.length,
      accessHistory: accessHistory.length,
      projects: projects.length,
      tasks: tasksCount,
      history: history.length,
      transfers: transfers.length,
      supportRequests: supportRequests.length,
    };

    res.json(successResponse({
      user,
      counts,
      history,
      transfers,
      documents,
      offerLetters,
      experienceLetters,
      recommendationLetters,
      attendance,
      leaves,
      payroll,
      performance,
      training: { assignments: trainingAssignments, certifications: trainingCertifications },
      assets,
      accessHistory,
      projects,
      tasks,
      resignation,
      fullAndFinalSettlement: fnfSettlement,
      onboarding: onboardingRecord,
      supportRequests,
    }, 'Employee 360 profile retrieved successfully'));
  }),

  // 3. Centralized Department Transfer & Role Promotion
  transferDepartment: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const {
      newDepartment,
      newDesignation,
      newReportingManager,
      newLocation,
      effectiveDate,
      reason,
      remarks,
    } = req.body;

    if (!newDepartment) {
      throw createValidationError('New department is required for transfer');
    }

    const user = await User.findById(id);
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const previousDepartment = user.department || user.jobDetails?.department || 'Unassigned';
    const previousDesignation = user.designation || user.jobDetails?.designation || 'Staff';
    const previousManager = user.jobDetails?.reportingManager || 'Not Set';
    const previousLocation = user.location || user.jobDetails?.workLocation || 'Office';

    // Update User Record
    user.department = newDepartment;
    if (newDesignation) user.designation = newDesignation;
    if (newLocation) user.location = newLocation;

    if (!user.jobDetails) user.jobDetails = {};
    user.jobDetails.department = newDepartment;
    if (newDesignation) user.jobDetails.designation = newDesignation;
    if (newReportingManager) user.jobDetails.reportingManager = newReportingManager;
    if (newLocation) user.jobDetails.workLocation = newLocation;

    await user.save();

    // Audit in EmployeeHistory
    const historyEntry = await EmployeeHistory.create({
      employee: user._id,
      employeeName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      employeeId: user.jobDetails?.employeeId || '',
      changeType: 'Transfer',
      action: `Department Transferred from ${previousDepartment} to ${newDepartment}`,
      previousDepartment,
      newDepartment,
      previousDesignation,
      newDesignation: newDesignation || previousDesignation,
      previousManager,
      newManager: newReportingManager || previousManager,
      previousLocation,
      newLocation: newLocation || previousLocation,
      effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
      reason: reason || 'Company operational department transfer',
      remarks: remarks || '',
      performedBy: req.user?._id || null,
      performedByName: performerName(req.user),
    });

    res.json(successResponse({
      user,
      history: historyEntry,
    }, `Employee transferred to ${newDepartment} successfully`));
  }),

  // 4. Employee Lifecycle Status Management & Controlled Exit Initiation
  initiateExit: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const {
      exitType = 'Resignation', // 'Resignation' | 'Termination' | 'Contract Completion' | 'Retirement'
      reason,
      lastWorkingDay,
      noticePeriodDays = 30,
      remarks,
    } = req.body;

    if (!reason || !lastWorkingDay) {
      throw createValidationError('Reason and last working day are required to initiate exit');
    }

    const user = await User.findById(id);
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const previousStatus = user.employmentStatus || 'Active';
    const newStatus = exitType === 'Termination' ? 'Terminated' : 'Notice Period';

    user.employmentStatus = newStatus;
    user.terminationReason = reason;
    user.terminationDate = new Date(lastWorkingDay);
    user.terminationComments = remarks || '';
    user.exitDate = new Date(lastWorkingDay);
    await user.save();

    // Create or update Resignation / Exit Clearance record
    let resignationRecord = await Resignation.findOne({ user: user._id });
    if (!resignationRecord) {
      resignationRecord = new Resignation({
        user: user._id,
        resignationDate: new Date(),
        proposedLastWorkingDay: new Date(lastWorkingDay),
        approvedLastWorkingDay: new Date(lastWorkingDay),
        noticePeriodDays,
        reason: `[${exitType}] ${reason}`,
        employeeComments: remarks || '',
        status: exitType === 'Termination' ? 'Exit Clearance' : 'Notice Period',
        reviewedBy: req.user?._id || null,
        reviewDate: new Date(),
        hrRemarks: `Exit initiated as ${exitType} by ${performerName(req.user)}`,
        clearanceChecklist: {
          companyAssets: { status: 'Pending' },
          idCard: { status: 'Pending' },
          documents: { status: 'Pending' },
          finance: { status: 'Pending' },
        },
      });
    } else {
      resignationRecord.status = exitType === 'Termination' ? 'Exit Clearance' : 'Notice Period';
      resignationRecord.approvedLastWorkingDay = new Date(lastWorkingDay);
      resignationRecord.reason = `[${exitType}] ${reason}`;
    }
    await resignationRecord.save();

    // Log in EmployeeHistory
    await EmployeeHistory.create({
      employee: user._id,
      employeeName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      employeeId: user.jobDetails?.employeeId || '',
      changeType: 'Status Change',
      action: `Exit Initiated: ${exitType} (${newStatus})`,
      previousStatus,
      newStatus,
      effectiveDate: new Date(lastWorkingDay),
      reason,
      remarks: remarks || `Exit initiated by ${performerName(req.user)}`,
      performedBy: req.user?._id || null,
      performedByName: performerName(req.user),
    });

    res.json(successResponse({
      user,
      resignation: resignationRecord,
    }, `Exit process initiated for ${user.firstName || 'Employee'}`));
  }),

  // 5. Update Exit Clearance Checklist & Finalize Termination
  updateExitClearance: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const {
      clearanceItem, // 'companyAssets' | 'idCard' | 'documents' | 'finance' | 'taskHandover'
      status = 'Completed',
      remarks,
      finalizeExit = false,
    } = req.body;

    const user = await User.findById(id);
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const resignationRecord = await Resignation.findOne({ user: user._id });
    if (!resignationRecord) {
      throw createNotFoundError('No exit record found for this employee');
    }

    if (clearanceItem) {
      if (!resignationRecord.clearanceChecklist) {
        resignationRecord.clearanceChecklist = {};
      }
      resignationRecord.clearanceChecklist[clearanceItem] = {
        status,
        completedBy: performerName(req.user),
        completedDate: new Date(),
        remarks: remarks || '',
      };
    }

    if (finalizeExit) {
      resignationRecord.status = 'Completed';
      user.employmentStatus = 'Terminated';
      user.isActive = false;
      user.accessStatus = 'Revoked';
      user.sessionRevokedAt = new Date();
      await user.save();

      await EmployeeHistory.create({
        employee: user._id,
        employeeName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        employeeId: user.jobDetails?.employeeId || '',
        changeType: 'Status Change',
        action: 'Exit Clearance Finalized & Access Revoked',
        previousStatus: user.employmentStatus,
        newStatus: 'Terminated',
        effectiveDate: new Date(),
        reason: 'All clearances completed',
        remarks: `Final clearance approved by ${performerName(req.user)}`,
        performedBy: req.user?._id || null,
        performedByName: performerName(req.user),
      });
    }

    await resignationRecord.save();

    res.json(successResponse({
      user,
      resignation: resignationRecord,
    }, finalizeExit ? 'Employee exit finalized and access revoked' : 'Clearance checklist updated'));
  }),

  // 6. Recommendation Letter Management
  listRecommendationLetters: asyncHandler(async (req, res) => {
    const { search, department, status } = req.query;
    const filter = { isDeleted: false };

    if (department && department !== 'All') {
      filter.department = department;
    }
    if (status && status !== 'All') {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { employeeName: { $regex: search, $options: 'i' } },
        { letterNumber: { $regex: search, $options: 'i' } },
        { designation: { $regex: search, $options: 'i' } },
        { employeeId: { $regex: search, $options: 'i' } },
      ];
    }

    const letters = await RecommendationLetter.find(filter)
      .populate('employee', 'firstName lastName email department designation jobDetails')
      .sort({ createdAt: -1 })
      .lean();

    res.json(successResponse(letters, 'Recommendation letters retrieved'));
  }),

  createRecommendationLetter: asyncHandler(async (req, res) => {
    const {
      employeeId,
      skillsAndStrengths,
      performanceHighlights,
      recommendationPurpose,
      recommendingManager,
      authorizedSignatory,
      signatoryDesignation,
      customContent,
    } = req.body;

    if (!employeeId) {
      throw createValidationError('Employee selection is required');
    }

    const employee = await User.findById(employeeId);
    if (!employee) {
      throw createNotFoundError('Selected employee not found');
    }

    const empName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || employee.email;
    const dept = employee.department || employee.jobDetails?.department || 'Operations';
    const desig = employee.designation || employee.jobDetails?.designation || 'Specialist';
    const joinDate = employee.jobDetails?.joiningDate ? new Date(employee.jobDetails.joiningDate) : employee.createdAt;

    const letterNumber = generateLetterNumber();

    const letter = await RecommendationLetter.create({
      letterNumber,
      employee: employee._id,
      employeeName: empName,
      employeeId: employee.jobDetails?.employeeId || '',
      designation: desig,
      department: dept,
      joiningDate: joinDate,
      skillsAndStrengths: skillsAndStrengths || 'Exemplary leadership, dedication, problem solving and team collaboration.',
      performanceHighlights: performanceHighlights || 'Consistently met and exceeded key performance deliverables.',
      recommendationPurpose: recommendationPurpose || 'Higher Studies / Professional Career Progression',
      recommendingManager: recommendingManager || performerName(req.user),
      authorizedSignatory: authorizedSignatory || 'Director of Operations',
      signatoryDesignation: signatoryDesignation || 'Authorized Signatory',
      status: 'Draft',
      content: customContent || '',
      history: [{
        action: 'CREATED',
        performedBy: req.user?._id || null,
        performedByName: performerName(req.user),
        note: 'Recommendation letter draft created',
        timestamp: new Date(),
      }],
    });

    res.status(201).json(createdResponse(letter, 'Recommendation letter created successfully'));
  }),

  updateRecommendationLetter: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const letter = await RecommendationLetter.findById(id);
    if (!letter || letter.isDeleted) {
      throw createNotFoundError('Recommendation letter not found');
    }

    const fields = [
      'skillsAndStrengths',
      'performanceHighlights',
      'recommendationPurpose',
      'recommendingManager',
      'authorizedSignatory',
      'signatoryDesignation',
      'content',
      'status',
    ];

    for (const f of fields) {
      if (req.body[f] !== undefined) letter[f] = req.body[f];
    }

    letter.history.push({
      action: 'UPDATED',
      performedBy: req.user?._id || null,
      performedByName: performerName(req.user),
      note: 'Letter details modified',
      timestamp: new Date(),
    });

    await letter.save();
    res.json(successResponse(letter, 'Recommendation letter updated'));
  }),

  issueRecommendationLetter: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const letter = await RecommendationLetter.findById(id);
    if (!letter || letter.isDeleted) {
      throw createNotFoundError('Recommendation letter not found');
    }

    letter.status = 'Issued';
    letter.issueDate = new Date();
    letter.history.push({
      action: 'ISSUED',
      performedBy: req.user?._id || null,
      performedByName: performerName(req.user),
      note: 'Official recommendation letter issued to employee',
      timestamp: new Date(),
    });

    await letter.save();
    res.json(successResponse(letter, 'Recommendation letter issued officially'));
  }),

  deleteRecommendationLetter: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const letter = await RecommendationLetter.findById(id);
    if (!letter) {
      throw createNotFoundError('Letter not found');
    }
    letter.isDeleted = true;
    await letter.save();
    res.json(successResponse(null, 'Recommendation letter removed'));
  }),

  // 7. Corporate ID Card Verification & Payload Generator
  generateIdCardPayload: asyncHandler(async (req, res) => {
    const { id } = req.params;

    const user = await User.findById(id).lean();
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const empId = user.jobDetails?.employeeId || `EMP-${String(user._id).slice(-5).toUpperCase()}`;
    const name = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const dept = user.department || user.jobDetails?.department || 'General';
    const desig = user.designation || user.jobDetails?.designation || 'Staff';
    const photo = user.personalInfo?.profilePhoto || '';
    const phone = user.personalInfo?.phoneNumber || user.phone || 'N/A';
    const emergencyContact = user.emergencyContact || 'N/A';
    const joinDate = user.jobDetails?.joiningDate || user.createdAt;
    const bloodGroup = user.personalInfo?.bloodGroup || 'O+';

    // Verification Hash Code for QR / Security Verification
    const verificationString = `AASHA-SM-TECH|${empId}|${name}|${dept}|${user.email}`;
    const verificationCode = crypto.createHash('sha256').update(verificationString).digest('hex').slice(0, 16).toUpperCase();

    const companySetting = await CompanySetting.findOne().lean();

    res.json(successResponse({
      companyName: companySetting?.companyName || 'AASHA SM TECHNOLOGIES',
      tagline: 'Enterprise Technology & Management Systems',
      website: 'www.aashasmtech.com',
      employee: {
        id: user._id,
        name,
        employeeId: empId,
        department: dept,
        designation: desig,
        photo,
        email: user.email,
        phone,
        emergencyContact,
        bloodGroup,
        joiningDate: joinDate ? new Date(joinDate).toLocaleDateString('en-GB') : 'N/A',
        status: user.employmentStatus || 'Active',
      },
      verificationCode,
      generatedAt: new Date().toISOString(),
    }, 'ID Card verification data generated successfully'));
  }),

  // 8. Centralized Employee Document Upload
  uploadEmployeeDocument: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { name, category, documentType, fileUrl, storedName, mimeType, size, description } = req.body;

    if (!name || !category) {
      throw createValidationError('Document name and category are required');
    }

    const user = await User.findById(id);
    if (!user) {
      throw createNotFoundError('Employee not found');
    }

    const docId = `DOC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const document = await Document.create({
      documentId: docId,
      owner: user._id,
      name,
      category,
      documentType: documentType || category,
      department: user.department || 'General',
      storedName: storedName || `${docId}.pdf`,
      mimeType: mimeType || 'application/pdf',
      size: size || 1024,
      fileUrl: fileUrl || '',
      description: description || '',
      uploadedBy: req.user?._id || null,
      verificationStatus: 'Verified',
      history: [{
        action: 'UPLOADED',
        performedBy: req.user?._id || null,
        performedByName: performerName(req.user),
        date: new Date(),
        remarks: 'Document uploaded via Global Employee Management',
      }],
    });

    res.status(201).json(createdResponse(document, 'Employee document stored successfully'));
  }),

  // 9. Corporate ID Card Dashboard KPIs
  getIdCardDashboard: asyncHandler(async (req, res) => {
    const now = new Date();
    const [
      totalCards,
      activeCards,
      pendingCards,
      reissuedCards,
      deactivatedCards,
      expiredCards,
      recentCards,
    ] = await Promise.all([
      CorporateIdCard.countDocuments({ isDeleted: false }),
      CorporateIdCard.countDocuments({ isDeleted: false, cardStatus: 'Active' }),
      CorporateIdCard.countDocuments({ isDeleted: false, cardStatus: 'Pending' }),
      CorporateIdCard.countDocuments({ isDeleted: false, cardStatus: 'Reissued' }),
      CorporateIdCard.countDocuments({ isDeleted: false, cardStatus: 'Deactivated' }),
      CorporateIdCard.countDocuments({
        isDeleted: false,
        $or: [
          { cardStatus: 'Expired' },
          { validUntil: { $lt: now }, cardStatus: { $ne: 'Deactivated' } },
        ],
      }),
      CorporateIdCard.find({ isDeleted: false })
        .populate('employee', 'firstName lastName email department designation')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
    ]);

    res.json(
      successResponse({
        totalCards,
        activeCards,
        pendingCards,
        reissuedCards,
        deactivatedCards,
        expiredCards,
        recentCards,
      }, 'ID Card dashboard analytics fetched successfully')
    );
  }),

  // 10. List All Corporate ID Cards with Multi-Filters
  listIdCards: asyncHandler(async (req, res) => {
    const { search, department, cardStatus, dateFrom, dateTo } = req.query;
    const filter = { isDeleted: false };

    if (department && department !== 'All') {
      filter.department = department;
    }

    if (cardStatus && cardStatus !== 'All') {
      filter.cardStatus = cardStatus;
    }

    if (dateFrom || dateTo) {
      filter.issueDate = {};
      if (dateFrom) filter.issueDate.$gte = new Date(dateFrom);
      if (dateTo) filter.issueDate.$lte = new Date(dateTo);
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { employeeName: { $regex: q, $options: 'i' } },
        { employeeId: { $regex: q, $options: 'i' } },
        { cardNumber: { $regex: q, $options: 'i' } },
        { employeeEmail: { $regex: q, $options: 'i' } },
      ];
    }

    const cards = await CorporateIdCard.find(filter)
      .populate('employee', 'firstName lastName email department designation personalInfo jobDetails')
      .populate('issuedBy', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .lean();

    res.json(successResponse(cards, 'Corporate ID cards retrieved successfully'));
  }),

  // 11. Get Single ID Card by ID
  getIdCardById: asyncHandler(async (req, res) => {
    const card = await CorporateIdCard.findOne({ _id: req.params.id, isDeleted: false })
      .populate('employee', 'firstName lastName email department designation personalInfo jobDetails bankDetails')
      .populate('issuedBy', 'firstName lastName email')
      .lean();

    if (!card) {
      throw createNotFoundError('Corporate ID Card not found');
    }

    res.json(successResponse(card, 'ID Card details retrieved successfully'));
  }),

  // 12. Generate New Corporate ID Card
  generateIdCard: asyncHandler(async (req, res) => {
    const {
      employeeId,
      cardNumber,
      bloodGroup,
      emergencyContact,
      validUntil,
      cardTheme,
      notes,
      employeePhoto,
    } = req.body;

    if (!employeeId) {
      throw createValidationError('Employee selection is required');
    }

    const user = await User.findById(employeeId);
    if (!user) {
      throw createNotFoundError('Employee not found in organization records');
    }

    const uniqueCardNumber =
      cardNumber && cardNumber.trim()
        ? cardNumber.trim()
        : `AST-IDC-${Math.floor(10000 + Math.random() * 90000)}`;

    const existingCardNumber = await CorporateIdCard.findOne({
      cardNumber: uniqueCardNumber,
      isDeleted: false,
    });
    if (existingCardNumber) {
      throw createValidationError(`Card number ${uniqueCardNumber} already exists`);
    }

    const name =
      user.personalInfo?.fullName ||
      `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
      user.email;
    const empCode = user.jobDetails?.employeeId || user.employeeId || `EMP-${user._id.toString().slice(-5).toUpperCase()}`;
    const dept = user.jobDetails?.department || user.department || 'General';
    const desig = user.jobDetails?.designation || user.designation || 'Staff';
    const photo = employeePhoto || user.personalInfo?.profilePhoto || user.profilePicture || '';
    const jDate = user.jobDetails?.joiningDate || user.createdAt;

    const verificationHash = crypto
      .createHash('sha256')
      .update(`${uniqueCardNumber}:${empCode}:${user._id}:${Date.now()}`)
      .digest('hex');

    const card = await CorporateIdCard.create({
      cardNumber: uniqueCardNumber,
      employee: user._id,
      employeeId: empCode,
      employeeName: name,
      employeeEmail: user.email,
      employeePhoto: photo,
      department: dept,
      designation: desig,
      joiningDate: jDate,
      bloodGroup: bloodGroup || user.personalInfo?.bloodGroup || 'O+',
      emergencyContact: emergencyContact || user.personalInfo?.emergencyContactNumber || user.phone || '',
      cardStatus: 'Active',
      issueDate: new Date(),
      validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000),
      version: 1,
      cardTheme: cardTheme || 'classic-blue',
      barcode: `AST*${empCode}*${uniqueCardNumber}`,
      verificationHash,
      issuedBy: req.user?._id || null,
      issuedByName: performerName(req.user),
      notes: notes || '',
      history: [
        {
          action: 'GENERATED',
          reason: 'Initial corporate ID card generated',
          previousStatus: '',
          newStatus: 'Active',
          changedAt: new Date(),
          changedBy: req.user?._id || null,
          changedByName: performerName(req.user),
          details: { uniqueCardNumber, version: 1 },
        },
      ],
    });

    res.status(201).json(createdResponse(card, 'Corporate ID Card generated and saved successfully'));
  }),

  // 13. Edit ID Card (Card-specific fields without altering employee master ID)
  updateIdCard: asyncHandler(async (req, res) => {
    const card = await CorporateIdCard.findOne({ _id: req.params.id, isDeleted: false });
    if (!card) {
      throw createNotFoundError('Corporate ID Card not found');
    }

    const {
      bloodGroup,
      emergencyContact,
      validUntil,
      cardTheme,
      notes,
      employeePhoto,
      cardStatus,
      editReason,
    } = req.body;

    const prevStatus = card.cardStatus;

    if (bloodGroup !== undefined) card.bloodGroup = bloodGroup;
    if (emergencyContact !== undefined) card.emergencyContact = emergencyContact;
    if (validUntil !== undefined) card.validUntil = new Date(validUntil);
    if (cardTheme !== undefined) card.cardTheme = cardTheme;
    if (notes !== undefined) card.notes = notes;
    if (employeePhoto !== undefined) card.employeePhoto = employeePhoto;
    if (cardStatus && ['Active', 'Pending', 'Reissued', 'Deactivated', 'Expired'].includes(cardStatus)) {
      card.cardStatus = cardStatus;
    }

    card.history.push({
      action: 'UPDATED',
      reason: editReason || 'Card details and presentation customized',
      previousStatus: prevStatus,
      newStatus: card.cardStatus,
      changedAt: new Date(),
      changedBy: req.user?._id || null,
      changedByName: performerName(req.user),
      details: {
        bloodGroup: card.bloodGroup,
        emergencyContact: card.emergencyContact,
        cardTheme: card.cardTheme,
      },
    });

    await card.save();
    res.json(successResponse(card, 'Corporate ID Card updated successfully'));
  }),

  // 14. Reissue ID Card (Replacement for lost, damaged, or changed cards)
  reissueIdCard: asyncHandler(async (req, res) => {
    const card = await CorporateIdCard.findOne({ _id: req.params.id, isDeleted: false });
    if (!card) {
      throw createNotFoundError('Corporate ID Card not found');
    }

    const { reason, notes, newCardTheme, employeePhoto } = req.body;
    if (!reason) {
      throw createValidationError('Reissue reason is required');
    }

    const prevCardNumber = card.cardNumber;
    const nextVersion = (card.version || 1) + 1;
    const newCardNumber = `AST-IDC-${Math.floor(10000 + Math.random() * 90000)}`;

    const verificationHash = crypto
      .createHash('sha256')
      .update(`${newCardNumber}:${card.employeeId}:${card.employee}:${Date.now()}`)
      .digest('hex');

    card.cardNumber = newCardNumber;
    card.version = nextVersion;
    card.cardStatus = 'Active';
    card.issueDate = new Date();
    card.validUntil = new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000);
    card.verificationHash = verificationHash;
    if (newCardTheme) card.cardTheme = newCardTheme;
    if (employeePhoto) card.employeePhoto = employeePhoto;
    if (notes) card.notes = notes;

    card.history.push({
      action: 'REISSUED',
      reason: reason || 'Card replacement reissued',
      previousStatus: card.cardStatus,
      newStatus: 'Active',
      changedAt: new Date(),
      changedBy: req.user?._id || null,
      changedByName: performerName(req.user),
      details: {
        previousCardNumber: prevCardNumber,
        newCardNumber,
        version: nextVersion,
        reissueReason: reason,
      },
    });

    await card.save();
    res.json(successResponse(card, `ID Card reissued with new Card #${newCardNumber} (v${nextVersion})`));
  }),

  // 15. Deactivate ID Card
  deactivateIdCard: asyncHandler(async (req, res) => {
    const card = await CorporateIdCard.findOne({ _id: req.params.id, isDeleted: false });
    if (!card) {
      throw createNotFoundError('Corporate ID Card not found');
    }

    const { deactivationReason } = req.body;
    if (!deactivationReason) {
      throw createValidationError('Deactivation reason is required');
    }

    const prevStatus = card.cardStatus;
    card.cardStatus = 'Deactivated';
    card.deactivationReason = deactivationReason;
    card.deactivatedAt = new Date();

    card.history.push({
      action: 'DEACTIVATED',
      reason: deactivationReason,
      previousStatus: prevStatus,
      newStatus: 'Deactivated',
      changedAt: new Date(),
      changedBy: req.user?._id || null,
      changedByName: performerName(req.user),
      details: { deactivationReason },
    });

    await card.save();
    res.json(successResponse(card, 'Corporate ID Card deactivated successfully'));
  }),

  // 16. Get ID Card History
  getIdCardHistory: asyncHandler(async (req, res) => {
    const card = await CorporateIdCard.findOne({ _id: req.params.id, isDeleted: false })
      .select('cardNumber employeeName employeeId history version')
      .lean();

    if (!card) {
      throw createNotFoundError('Corporate ID Card not found');
    }

    res.json(successResponse({
      cardNumber: card.cardNumber,
      employeeName: card.employeeName,
      employeeId: card.employeeId,
      version: card.version,
      history: (card.history || []).sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt)),
    }, 'ID Card audit history retrieved successfully'));
  }),
};

export default GlobalEmployeeController;
