import User from '../models/User.js';
import Department from '../models/Department.js';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Payroll from '../models/Payroll.js';
import PerformanceReview from '../models/PerformanceReview.js';
import JobRequisition from '../models/JobRequisition.js';
import Candidate from '../models/Candidate.js';
import Asset from '../models/Asset.js';
import Task from '../models/Task.js';
import Project from '../models/Project.js';
import '../models/Client.js'; // Ensure Client schema registered for populate

export class HRMetricsService {
  /**
   * Canonical Workforce Metrics
   * In this system, an employee is defined as a user with role === 'employee'.
   * Administrative accounts (admin, super_admin) manage portal operations.
   */
  static async getWorkforceMetrics() {
    const allUsers = await User.find({}).lean();

    const employees = allUsers.filter((u) => u.role === 'employee');
    const totalEmployees = employees.length;

    let activeEmployees = 0;
    let inactiveEmployees = 0;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    let newJoinersCount = 0;

    const departmentHeadcounts = {};
    const designationCounts = {};

    employees.forEach((u) => {
      const isActive = u.isActive !== false && u.employmentStatus !== 'Exited' && u.employmentStatus !== 'Terminated';
      if (isActive) {
        activeEmployees += 1;
      } else {
        inactiveEmployees += 1;
      }

      if (u.createdAt && new Date(u.createdAt) >= thirtyDaysAgo) {
        newJoinersCount += 1;
      }

      const dept = u.jobDetails?.department || u.department || 'Unassigned';
      departmentHeadcounts[dept] = (departmentHeadcounts[dept] || 0) + 1;

      const desig = u.jobDetails?.designation || u.designation || 'Staff';
      designationCounts[desig] = (designationCounts[desig] || 0) + 1;
    });

    return {
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      newJoinersCount,
      totalRegisteredAccounts: allUsers.length,
      adminAccountsCount: allUsers.filter((u) => u.role !== 'employee').length,
      departmentHeadcounts,
      designationCounts,
    };
  }

  /**
   * Canonical Task Metrics from MongoDB tasks collection
   */
  static async getTaskMetrics() {
    const tasks = await Task.find({}).lean();
    const now = new Date();

    let completed = 0;
    let inProgress = 0;
    let pending = 0;
    let overdue = 0;

    const priorityCounts = { Low: 0, Medium: 0, High: 0, Urgent: 0 };
    const departmentCounts = {};

    tasks.forEach((t) => {
      const st = t.status || 'Pending';
      if (st === 'Completed') completed += 1;
      else if (st === 'In Progress') inProgress += 1;
      else pending += 1;

      if (st === 'Overdue' || (t.dueDate && new Date(t.dueDate) < now && st !== 'Completed')) {
        overdue += 1;
      }

      const prio = t.priority || 'Medium';
      if (priorityCounts[prio] !== undefined) priorityCounts[prio] += 1;

      const dept = t.department || 'General';
      departmentCounts[dept] = (departmentCounts[dept] || 0) + 1;
    });

    const completionRatePercent = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;

    return {
      total: tasks.length,
      completed,
      inProgress,
      pending,
      overdue,
      completionRatePercent,
      completionRate: completionRatePercent,
      priorityCounts,
      departmentCounts,
    };
  }

  /**
   * Canonical Project Metrics from MongoDB projects collection
   */
  static async getProjectMetrics() {
    const projects = await Project.find({}).lean();

    let active = 0;
    let completed = 0;
    let planning = 0;
    let onHold = 0;

    const departmentCounts = {};
    const categoryCounts = { Tech: 0, 'Non-Tech': 0 };
    const allocatedMemberIds = new Set();
    let totalProgressSum = 0;

    projects.forEach((p) => {
      const st = p.status || 'Planning';
      if (st === 'Active') active += 1;
      else if (st === 'Completed') completed += 1;
      else if (st === 'On Hold') onHold += 1;
      else planning += 1;

      const cat = p.category || 'Tech';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

      const dept = p.department || 'Tech';
      departmentCounts[dept] = (departmentCounts[dept] || 0) + 1;

      if (p.owner) allocatedMemberIds.add(String(p.owner));
      if (Array.isArray(p.sharedWith)) {
        p.sharedWith.forEach((m) => {
          if (m) allocatedMemberIds.add(String(m));
        });
      }

      totalProgressSum += Number(p.progress || (st === 'Completed' ? 100 : st === 'Active' ? 50 : 0));
    });

    return {
      total: projects.length,
      active, // In Progress / Active operational projects
      completed,
      planning,
      onHold,
      allocatedMembersCount: allocatedMemberIds.size,
      averageProgressPercent: projects.length > 0 ? Math.round(totalProgressSum / projects.length) : 0,
      departmentCounts,
      categoryCounts,
    };
  }

  /**
   * Consolidated HR Overview Data for Dashboard & Reports
   */
  static async getConsolidatedOverview() {
    const todayStr = new Date().toISOString().slice(0, 10);

    const [
      workforce,
      taskMetrics,
      projectMetrics,
      attendances,
      leaveRequests,
      payrolls,
      performanceReviews,
      jobs,
      candidates,
      assets,
      departments,
    ] = await Promise.all([
      this.getWorkforceMetrics(),
      this.getTaskMetrics(),
      this.getProjectMetrics(),
      Attendance.find({}).lean(),
      LeaveRequest.find({}).lean(),
      Payroll.find({}).lean(),
      PerformanceReview.find({}).lean(),
      JobRequisition.find({}).lean(),
      Candidate.find({}).lean(),
      Asset.find({}).lean(),
      Department.find({}).lean(),
    ]);

    // Attendance
    const todayAttendances = attendances.filter((a) => a.date === todayStr);
    let presentToday = 0;
    let lateToday = 0;
    let halfDayToday = 0;
    let absentToday = 0;
    let totalWorkingMins = 0;

    todayAttendances.forEach((a) => {
      if (a.status === 'Present') presentToday += 1;
      else if (a.status === 'Late') lateToday += 1;
      else if (a.status === 'Half Day') halfDayToday += 1;
      else if (a.status === 'Absent') absentToday += 1;
      totalWorkingMins += Number(a.totalWorkingMinutes || 0);
    });

    const activeEmpCount = workforce.activeEmployees;
    const attendanceRatePercent = activeEmpCount > 0
      ? Math.round(((presentToday + lateToday + halfDayToday) / activeEmpCount) * 100)
      : 0;

    // Leave
    let pendingLeaves = 0;
    let approvedLeaves = 0;
    let onLeaveToday = 0;
    const leaveTypeCounts = {};

    leaveRequests.forEach((l) => {
      if (l.status === 'Pending') pendingLeaves += 1;
      else if (l.status === 'Approved') {
        approvedLeaves += 1;
        const start = l.startDate ? new Date(l.startDate).toISOString().slice(0, 10) : '';
        const end = l.endDate ? new Date(l.endDate).toISOString().slice(0, 10) : '';
        if (start && end && todayStr >= start && todayStr <= end) {
          onLeaveToday += 1;
        }
      }
      const t = l.type || l.leaveType || 'Other';
      leaveTypeCounts[t] = (leaveTypeCounts[t] || 0) + 1;
    });

    // Payroll
    let totalPayrollGross = 0;
    let totalPayrollNet = 0;
    let payrollProcessedCount = 0;
    let payrollPaidCount = 0;
    let payrollPendingCount = 0;

    payrolls.forEach((p) => {
      totalPayrollGross += Number(p.gross || 0);
      totalPayrollNet += Number(p.net || 0);
      if (p.status === 'Paid') payrollPaidCount += 1;
      else if (p.status === 'Processed') payrollProcessedCount += 1;
      else payrollPendingCount += 1;
    });

    // Performance
    let totalScoreSum = 0;
    let completedReviewsCount = 0;
    const ratingDistribution = { excellent: 0, good: 0, average: 0, needsImprovement: 0 };

    performanceReviews.forEach((r) => {
      const score = Number(r.overallRating || r.overallScore || 0);
      if (score > 0) {
        totalScoreSum += score;
        completedReviewsCount += 1;
        if (score >= 4.5) ratingDistribution.excellent += 1;
        else if (score >= 3.5) ratingDistribution.good += 1;
        else if (score >= 2.5) ratingDistribution.average += 1;
        else ratingDistribution.needsImprovement += 1;
      }
    });

    const averagePerformanceScore = completedReviewsCount > 0
      ? Number((totalScoreSum / completedReviewsCount).toFixed(2))
      : 0;

    // Recruitment
    const openPositionsCount = jobs.filter((j) => j.status === 'Open').length;
    const stageCounts = { applied: 0, shortlisted: 0, interview: 0, hired: 0, rejected: 0 };
    candidates.forEach((c) => {
      const st = (c.stage || 'Applied').toLowerCase();
      if (st.includes('interview')) stageCounts.interview += 1;
      else if (st.includes('shortlist')) stageCounts.shortlisted += 1;
      else if (st.includes('hire')) stageCounts.hired += 1;
      else if (st.includes('reject')) stageCounts.rejected += 1;
      else stageCounts.applied += 1;
    });

    // Assets
    let totalAssetValuation = 0;
    let allocatedAssetsCount = 0;
    assets.forEach((a) => {
      totalAssetValuation += Number(a.purchaseCost || 0);
      if (a.status === 'Allocated') allocatedAssetsCount += 1;
    });

    return {
      // 1. Workforce
      totalEmployees: workforce.totalEmployees,
      activeEmployees: workforce.activeEmployees,
      inactiveEmployees: workforce.inactiveEmployees,
      newJoinersCount: workforce.newJoinersCount,
      totalRegisteredAccounts: workforce.totalRegisteredAccounts,
      departmentHeadcounts: workforce.departmentHeadcounts,
      designationCounts: workforce.designationCounts,

      // 2. Attendance
      todayAttendance: {
        present: presentToday,
        late: lateToday,
        halfDay: halfDayToday,
        absent: absentToday,
        totalWorkingHours: Number((totalWorkingMins / 60).toFixed(1)),
        attendanceRatePercent,
        totalLogs: todayAttendances.length,
      },

      // 3. Leaves
      leaveMetrics: {
        pending: pendingLeaves,
        approved: approvedLeaves,
        onLeaveToday,
        typeDistribution: leaveTypeCounts,
        typeCounts: leaveTypeCounts,
      },

      // 4. Payroll
      payrollMetrics: {
        totalGross: totalPayrollGross,
        totalNet: totalPayrollNet,
        totalDeductions: 0,
        paid: payrollPaidCount,
        processed: payrollProcessedCount,
        pending: payrollPendingCount,
        totalRecords: payrolls.length,
      },

      // 5. Performance
      performanceMetrics: {
        averageScore: averagePerformanceScore,
        completedReviews: completedReviewsCount,
        totalReviews: completedReviewsCount,
        ratingDistribution,
      },

      // 6. Recruitment
      recruitmentMetrics: {
        totalJobs: jobs.length,
        openPositions: openPositionsCount,
        totalCandidates: candidates.length,
        hired: 0,
        conversionRatePercent: 0,
        stageCounts,
      },

      // 7. Assets
      assetMetrics: {
        total: assets.length,
        totalAssets: assets.length,
        available: assets.length - allocatedAssetsCount,
        allocated: allocatedAssetsCount,
        allocatedAssets: allocatedAssetsCount,
        underRepair: 0,
        lostDamaged: 0,
        totalValuation: totalAssetValuation,
      },

      // 8. Tasks
      taskMetrics,

      // 9. Projects
      projectMetrics,

      // 10. Departments
      departmentsCount: departments.length,
    };
  }
}

export default HRMetricsService;
