import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import apiClient from '../../../../../services/apiClient';
import UserLayout from '../components/UserLayout';
import './HRReports.css';

const OFFICIAL_DEPARTMENTS = ['All', 'HR', 'Finance', 'Business Development', 'Digital Marketing', 'Video Editor', 'Tech'];

const formatDate = (val) => {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (e) {
    return String(val);
  }
};

const formatINR = (val) => {
  if (val == null || isNaN(val)) return '₹0';
  return `₹${Number(val).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const initialsFor = (name, email) => {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return 'EM';
};

export default function HRReports() {
  const navigate = useNavigate();

  // Navigation Tabs: 10 Workspaces
  // 'overview' | 'workforce' | 'attendance' | 'leave' | 'payroll' | 'performance' | 'recruitment' | 'assets' | 'department_analytics' | 'employee_360'
  const [activeTab, setActiveTab] = useState('overview');

  // Loading and error states
  const [loading, setLoading] = useState(true);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [deptLoading, setDeptLoading] = useState(false);
  const [emp360Loading, setEmp360Loading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Primary Data Sources from MongoDB Atlas
  const [overviewData, setOverviewData] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [attendances, setAttendances] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [payrolls, setPayrolls] = useState([]);
  const [performanceReviews, setPerformanceReviews] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [assets, setAssets] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);

  // Department Analytics state
  const [selectedDeptName, setSelectedDeptName] = useState('Tech');
  const [deptAnalyticsData, setDeptAnalyticsData] = useState(null);

  // Employee 360 state
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [employee360Data, setEmployee360Data] = useState(null);

  // Search and Global Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDept, setFilterDept] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  // 1. Load Overview Aggregation and Domain Datasets
  const fetchAllReportData = useCallback(async () => {
    setLoading(true);
    setOverviewLoading(true);
    setError('');

    try {
      const [
        overviewRes,
        usersRes,
        deptRes,
        attRes,
        leaveRes,
        payRes,
        perfRes,
        candRes,
        assetRes,
        tasksRes,
        projRes,
      ] = await Promise.all([
        apiClient.get('/reports/hr/overview').catch(() => ({ data: { data: null } })),
        apiClient.get('/users').catch(() => ({ data: { data: [] } })),
        apiClient.get('/admin/departments').catch(() => apiClient.get('/departments')).catch(() => ({ data: { data: [] } })),
        apiClient.get('/attendance').catch(() => ({ data: { data: [] } })),
        apiClient.get('/leave-requests').catch(() => ({ data: { data: [] } })),
        apiClient.get('/payroll').catch(() => ({ data: { data: [] } })),
        apiClient.get('/performance').catch(() => ({ data: { data: [] } })),
        apiClient.get('/recruitment/candidates').catch(() => ({ data: { data: [] } })),
        apiClient.get('/assets').catch(() => ({ data: { data: { assets: [] } } })),
        apiClient.get('/tasks').catch(() => ({ data: { data: [] } })),
        apiClient.get('/projects').catch(() => ({ data: { data: [] } })),
      ]);

      setOverviewData(overviewRes.data?.data || null);

      const allEmps = (usersRes.data?.data || []).filter((u) => u.role === 'employee');
      setEmployees(allEmps);
      setDepartments(deptRes.data?.data || []);
      setAttendances(attRes.data?.data || []);
      setLeaveRequests(leaveRes.data?.data || []);
      setPayrolls(payRes.data?.data || []);
      setPerformanceReviews(perfRes.data?.data || []);
      setCandidates(candRes.data?.data || []);
      setAssets(assetRes.data?.data?.assets || assetRes.data?.data || []);
      setTasks(tasksRes.data?.data || []);
      setProjects(projRes.data?.data || []);

      if (allEmps.length > 0 && !selectedEmployeeId) {
        setSelectedEmployeeId(allEmps[0]._id);
      }
    } catch (err) {
      console.error('Failed to load reports data', err);
      setError('Unable to load reporting datasets from server.');
    } finally {
      setLoading(false);
      setOverviewLoading(false);
    }
  }, [selectedEmployeeId]);

  useEffect(() => {
    fetchAllReportData();
  }, [fetchAllReportData]);

  // 2. Load Department Analytics when Department tab is active or selected department changes
  const fetchDeptAnalytics = useCallback(async (deptName) => {
    if (!deptName) return;
    setDeptLoading(true);
    try {
      const res = await apiClient.get('/reports/hr/department-analytics', {
        params: { department: deptName },
      });
      setDeptAnalyticsData(res.data?.data || null);
    } catch (err) {
      console.error('Failed to load department analytics', err);
    } finally {
      setDeptLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'department_analytics') {
      fetchDeptAnalytics(selectedDeptName);
    }
  }, [activeTab, selectedDeptName, fetchDeptAnalytics]);

  // 3. Load Employee 360 Dossier when Employee 360 tab is active or employee changes
  const fetchEmployee360 = useCallback(async (userId) => {
    if (!userId) return;
    setEmp360Loading(true);
    try {
      const res = await apiClient.get(`/reports/hr/employee-360/${userId}`);
      setEmployee360Data(res.data?.data || null);
    } catch (err) {
      console.error('Failed to load employee 360', err);
    } finally {
      setEmp360Loading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'employee_360' && selectedEmployeeId) {
      fetchEmployee360(selectedEmployeeId);
    }
  }, [activeTab, selectedEmployeeId, fetchEmployee360]);

  // Filtered Datasets based on search and global filters
  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      const name = e.personalInfo?.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || e.email;
      const dept = e.jobDetails?.department || e.department || 'Unassigned';
      const status = e.isActive ? 'Active' : 'Inactive';

      const matchesSearch = !searchTerm || name.toLowerCase().includes(searchTerm.toLowerCase()) || e.email.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesDept = filterDept === 'All' || dept.toLowerCase() === filterDept.toLowerCase();
      const matchesStatus = filterStatus === 'All' || status.toLowerCase() === filterStatus.toLowerCase();

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [employees, searchTerm, filterDept, filterStatus]);

  const filteredAttendance = useMemo(() => {
    return attendances.filter((a) => {
      const empName = a.user ? `${a.user.firstName || ''} ${a.user.lastName || ''}`.trim() || a.user.email : '';
      const dept = a.user?.department || '—';
      const matchesSearch = !searchTerm || empName.toLowerCase().includes(searchTerm.toLowerCase()) || (a.date && a.date.includes(searchTerm));
      const matchesDept = filterDept === 'All' || dept.toLowerCase() === filterDept.toLowerCase();
      const matchesStatus = filterStatus === 'All' || (a.status || '').toLowerCase() === filterStatus.toLowerCase();
      const matchesDateFrom = !filterDateFrom || a.date >= filterDateFrom;
      const matchesDateTo = !filterDateTo || a.date <= filterDateTo;

      return matchesSearch && matchesDept && matchesStatus && matchesDateFrom && matchesDateTo;
    });
  }, [attendances, searchTerm, filterDept, filterStatus, filterDateFrom, filterDateTo]);

  const filteredLeaves = useMemo(() => {
    return leaveRequests.filter((l) => {
      const empName = l.user ? `${l.user.firstName || ''} ${l.user.lastName || ''}`.trim() || l.user.email : '';
      const dept = l.user?.department || '—';
      const matchesSearch = !searchTerm || empName.toLowerCase().includes(searchTerm.toLowerCase()) || (l.reason && l.reason.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesDept = filterDept === 'All' || dept.toLowerCase() === filterDept.toLowerCase();
      const matchesStatus = filterStatus === 'All' || (l.status || '').toLowerCase() === filterStatus.toLowerCase();

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [leaveRequests, searchTerm, filterDept, filterStatus]);

  const filteredPayrolls = useMemo(() => {
    return payrolls.filter((p) => {
      const empName = p.user ? `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() || p.user.email : '';
      const dept = p.user?.department || '—';
      const matchesSearch = !searchTerm || empName.toLowerCase().includes(searchTerm.toLowerCase()) || (p.payPeriod && p.payPeriod.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesDept = filterDept === 'All' || dept.toLowerCase() === filterDept.toLowerCase();
      const matchesStatus = filterStatus === 'All' || (p.status || '').toLowerCase() === filterStatus.toLowerCase();

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [payrolls, searchTerm, filterDept, filterStatus]);

  const filteredPerformance = useMemo(() => {
    return performanceReviews.filter((r) => {
      const empName = r.user ? `${r.user.firstName || ''} ${r.user.lastName || ''}`.trim() || r.user.email : '';
      const dept = r.user?.department || '—';
      const matchesSearch = !searchTerm || empName.toLowerCase().includes(searchTerm.toLowerCase()) || (r.reviewCycle && r.reviewCycle.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesDept = filterDept === 'All' || dept.toLowerCase() === filterDept.toLowerCase();
      const matchesStatus = filterStatus === 'All' || (r.status || '').toLowerCase() === filterStatus.toLowerCase();

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [performanceReviews, searchTerm, filterDept, filterStatus]);

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const matchesSearch = !searchTerm || (c.name && c.name.toLowerCase().includes(searchTerm.toLowerCase())) || (c.email && c.email.toLowerCase().includes(searchTerm.toLowerCase())) || (c.appliedPosition && c.appliedPosition.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesDept = filterDept === 'All' || (c.department && c.department.toLowerCase() === filterDept.toLowerCase());
      const matchesStatus = filterStatus === 'All' || (c.status && c.status.toLowerCase() === filterStatus.toLowerCase()) || (c.stage && c.stage.toLowerCase() === filterStatus.toLowerCase());

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [candidates, searchTerm, filterDept, filterStatus]);

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      const assignedName = a.assignedTo ? (a.assignedTo.personalInfo?.fullName || `${a.assignedTo.firstName || ''} ${a.assignedTo.lastName || ''}`.trim() || a.assignedTo.email) : '';
      const matchesSearch = !searchTerm || (a.assetName && a.assetName.toLowerCase().includes(searchTerm.toLowerCase())) || (a.assetCode && a.assetCode.toLowerCase().includes(searchTerm.toLowerCase())) || (a.brand && a.brand.toLowerCase().includes(searchTerm.toLowerCase())) || assignedName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesDept = filterDept === 'All' || (a.department && a.department.toLowerCase() === filterDept.toLowerCase());
      const matchesStatus = filterStatus === 'All' || (a.status && a.status.toLowerCase() === filterStatus.toLowerCase());

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [assets, searchTerm, filterDept, filterStatus]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const assignedName = t.assignedTo ? `${t.assignedTo.firstName || ''} ${t.assignedTo.lastName || ''}`.trim() || t.assignedTo.email : '';
      const projName = t.projectId?.name || '';
      const matchesSearch = !searchTerm ||
        (t.title && t.title.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (t.description && t.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
        assignedName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        projName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesDept = filterDept === 'All' || (t.department && t.department.toLowerCase() === filterDept.toLowerCase());
      const matchesStatus = filterStatus === 'All' || (t.status && t.status.toLowerCase() === filterStatus.toLowerCase());

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [tasks, searchTerm, filterDept, filterStatus]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const ownerName = p.owner ? `${p.owner.firstName || ''} ${p.owner.lastName || ''}`.trim() || p.owner.email : '';
      const clientName = p.clientId?.companyName || p.clientId?.clientName || '';
      const matchesSearch = !searchTerm ||
        (p.name && p.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
        ownerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        clientName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesDept = filterDept === 'All' || (p.department && p.department.toLowerCase() === filterDept.toLowerCase());
      const matchesStatus = filterStatus === 'All' || (p.status && p.status.toLowerCase() === filterStatus.toLowerCase());

      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [projects, searchTerm, filterDept, filterStatus]);

  // Helper to auto-fit Excel column widths
  const autoFitColumns = (jsonRows) => {
    if (!jsonRows || jsonRows.length === 0) return [];
    const keys = Object.keys(jsonRows[0] || {});
    return keys.map((key) => {
      let maxLen = String(key).length;
      jsonRows.forEach((row) => {
        const val = row[key];
        const len = val != null ? String(val).length : 0;
        if (len > maxLen) maxLen = len;
      });
      return { wch: Math.min(Math.max(maxLen + 3, 14), 60) };
    });
  };

  // Real Excel (.xlsx) Multi-Sheet Export Engine using SheetJS
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();
      const dateStamp = new Date().toISOString().slice(0, 10);
      let filename = `HR_${activeTab}_Report_${dateStamp}.xlsx`;

      if (activeTab === 'overview') {
        filename = `HR_Executive_Overview_Report_${dateStamp}.xlsx`;

        // Sheet 1: Executive KPI Metrics
        const kpiRows = [
          { 'Metric Category': 'Total Workforce', 'Metric Value': overviewData?.totalEmployees || 0, 'Notes / Subtext': `${overviewData?.activeEmployees || 0} Active Staff` },
          { 'Metric Category': "Today's Attendance Rate", 'Metric Value': `${overviewData?.todayAttendance?.attendanceRatePercent || 0}%`, 'Notes / Subtext': `${overviewData?.todayAttendance?.present || 0} Present, ${overviewData?.todayAttendance?.late || 0} Late` },
          { 'Metric Category': 'Pending Leave Approvals', 'Metric Value': overviewData?.leaveMetrics?.pending || 0, 'Notes / Subtext': `${overviewData?.leaveMetrics?.onLeaveToday || 0} currently on leave` },
          { 'Metric Category': 'Monthly Gross Payroll (INR)', 'Metric Value': overviewData?.payrollMetrics?.totalGross || 0, 'Notes / Subtext': `Net: ₹${overviewData?.payrollMetrics?.totalNet || 0}` },
          { 'Metric Category': 'Average Performance Score', 'Metric Value': overviewData?.performanceMetrics?.averageScore ? `${overviewData.performanceMetrics.averageScore} / 5.0` : '—', 'Notes / Subtext': `${overviewData?.performanceMetrics?.totalReviews || 0} Reviews Completed` },
          { 'Metric Category': 'Open Job Requisitions', 'Metric Value': overviewData?.recruitmentMetrics?.openPositions || 0, 'Notes / Subtext': `${overviewData?.recruitmentMetrics?.totalCandidates || 0} Candidates in pipeline` },
          { 'Metric Category': 'Corporate Asset Fleet Valuation (INR)', 'Metric Value': overviewData?.assetMetrics?.totalValuation || 0, 'Notes / Subtext': `${overviewData?.assetMetrics?.total || 0} Total Assets` },
          { 'Metric Category': 'Total Tasks Assigned', 'Metric Value': overviewData?.taskMetrics?.total || 0, 'Notes / Subtext': `${overviewData?.taskMetrics?.completed || 0} Completed (${overviewData?.taskMetrics?.completionRate || 0}%), ${overviewData?.taskMetrics?.overdue || 0} Overdue` },
          { 'Metric Category': 'Total Projects Managed', 'Metric Value': overviewData?.projectMetrics?.total || 0, 'Notes / Subtext': `${overviewData?.projectMetrics?.active || 0} Active, ${overviewData?.projectMetrics?.totalMembersAllocated || 0} Members Allocated` },
        ];
        const wsKPI = XLSX.utils.json_to_sheet(kpiRows);
        wsKPI['!cols'] = autoFitColumns(kpiRows);
        XLSX.utils.book_append_sheet(wb, wsKPI, 'Executive Summary');

        // Sheet 2: Workforce Roster
        const empRows = filteredEmployees.map((e) => ({
          'Employee ID': e.jobDetails?.employeeId || `EMP-${String(e._id).slice(-5).toUpperCase()}`,
          'Full Name': e.personalInfo?.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || e.email,
          'Email Address': e.email || '',
          'Phone Number': e.personalInfo?.phone || e.phone || '—',
          'Department': e.jobDetails?.department || e.department || 'Unassigned',
          'Designation': e.jobDetails?.designation || e.designation || 'Staff',
          'Employment Status': e.isActive ? 'Active' : 'Inactive',
          'Joining Date': formatDate(e.jobDetails?.joiningDate || e.createdAt),
        }));
        const wsEmp = XLSX.utils.json_to_sheet(empRows);
        wsEmp['!cols'] = autoFitColumns(empRows);
        XLSX.utils.book_append_sheet(wb, wsEmp, 'Workforce Directory');

        // Sheet 3: Department Breakdown
        const deptRows = Object.entries(overviewData?.departmentHeadcounts || {}).map(([dept, count]) => ({
          'Department Name': dept,
          'Headcount': count,
          'Percentage of Total': `${overviewData?.totalEmployees > 0 ? Math.round((count / overviewData.totalEmployees) * 100) : 0}%`,
        }));
        const wsDept = XLSX.utils.json_to_sheet(deptRows);
        wsDept['!cols'] = autoFitColumns(deptRows);
        XLSX.utils.book_append_sheet(wb, wsDept, 'Department Distribution');

      } else if (activeTab === 'workforce') {
        filename = `HR_Workforce_Directory_${dateStamp}.xlsx`;
        const rows = filteredEmployees.map((e) => ({
          'Employee ID': e.jobDetails?.employeeId || `EMP-${String(e._id).slice(-5).toUpperCase()}`,
          'Full Name': e.personalInfo?.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || e.email,
          'Email Address': e.email || '',
          'Phone Number': e.personalInfo?.phone || e.phone || '—',
          'Department': e.jobDetails?.department || e.department || 'Unassigned',
          'Designation': e.jobDetails?.designation || e.designation || 'Staff',
          'Employment Status': e.isActive ? 'Active' : 'Inactive',
          'Joining Date': formatDate(e.jobDetails?.joiningDate || e.createdAt),
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Workforce Directory');

      } else if (activeTab === 'attendance') {
        filename = `HR_Attendance_Log_Report_${dateStamp}.xlsx`;
        const rows = filteredAttendance.map((a) => ({
          'Log Date': a.date || '',
          'Employee Name': a.user ? `${a.user.firstName || ''} ${a.user.lastName || ''}`.trim() || a.user.email : '—',
          'Department': a.user?.department || '—',
          'Check In Time': a.checkIn ? new Date(a.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
          'Check Out Time': a.checkOut ? new Date(a.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
          'Total Working Minutes': a.totalWorkingMinutes || 0,
          'Total Working Hours': a.totalWorkingMinutes ? `${Math.floor(a.totalWorkingMinutes / 60)}h ${a.totalWorkingMinutes % 60}m` : '0h 0m',
          'Attendance Status': a.status || '—',
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Attendance Logs');

      } else if (activeTab === 'leave') {
        filename = `HR_Leave_Requests_Report_${dateStamp}.xlsx`;
        const rows = filteredLeaves.map((l) => ({
          'Employee Name': l.user ? `${l.user.firstName || ''} ${l.user.lastName || ''}`.trim() || l.user.email : '—',
          'Department': l.user?.department || '—',
          'Leave Category': l.type || '—',
          'Start Date': formatDate(l.startDate),
          'End Date': formatDate(l.endDate),
          'Reason / Notes': l.reason || '—',
          'Approval Status': l.status || '—',
          'Request Date': formatDate(l.createdAt),
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Leave Requests');

      } else if (activeTab === 'payroll') {
        filename = `HR_Payroll_Summary_Report_${dateStamp}.xlsx`;
        const rows = filteredPayrolls.map((p) => ({
          'Employee Name': p.user ? `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() || p.user.email : '—',
          'Department': p.user?.department || '—',
          'Pay Period': p.payPeriod || '—',
          'Disbursement Date': formatDate(p.effectiveDate || p.createdAt),
          'Gross Salary (INR)': p.gross || 0,
          'Total Deductions (INR)': p.totalDeduction || p.deductions || 0,
          'Net Payout (INR)': p.net || 0,
          'Payment Status': p.status || '—',
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Payroll Summary');

      } else if (activeTab === 'performance') {
        filename = `HR_Performance_Reviews_Report_${dateStamp}.xlsx`;
        const rows = filteredPerformance.map((r) => ({
          'Employee Name': r.user ? `${r.user.firstName || ''} ${r.user.lastName || ''}`.trim() || r.user.email : '—',
          'Department': r.user?.department || '—',
          'Review Cycle': r.reviewCycle || '—',
          'Overall Score (1-5)': r.overallScore ? Number(r.overallScore).toFixed(1) : '—',
          'Productivity (1-5)': r.ratings?.productivity || '—',
          'Quality of Work (1-5)': r.ratings?.qualityOfWork || '—',
          'Teamwork (1-5)': r.ratings?.teamwork || '—',
          'Communication (1-5)': r.ratings?.communication || '—',
          'Problem Solving (1-5)': r.ratings?.problemSolving || '—',
          'Review Status': r.status || '—',
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Performance Appraisals');

      } else if (activeTab === 'recruitment') {
        filename = `HR_Hiring_Pipeline_Report_${dateStamp}.xlsx`;
        const rows = filteredCandidates.map((c) => ({
          'Candidate Name': c.name || '',
          'Email Address': c.email || '',
          'Applied Position': c.appliedPosition || '—',
          'Department': c.department || '—',
          'Experience Level': c.experience || '—',
          'Pipeline Stage': c.stage || 'Applied',
          'Hiring Status': c.status || 'Pending',
          'Application Date': formatDate(c.createdAt),
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Candidate Pipeline');

      } else if (activeTab === 'assets') {
        filename = `HR_Asset_Inventory_Report_${dateStamp}.xlsx`;
        const rows = filteredAssets.map((a) => ({
          'Asset Name': a.assetName || '',
          'Asset Code': a.assetCode || '',
          'Category': a.category || '',
          'Brand / Manufacturer': a.brand || '—',
          'Model / Specs': a.model || '—',
          'Serial Number': a.serialNumber || '—',
          'Assigned Employee': a.assignedTo
            ? (a.assignedTo.personalInfo?.fullName || `${a.assignedTo.firstName || ''} ${a.assignedTo.lastName || ''}`.trim() || a.assignedTo.email)
            : 'Unallocated (In Stock)',
          'Condition': a.condition || 'Good',
          'Lifecycle Status': a.status || 'Available',
          'Purchase Cost (INR)': a.purchaseCost || 0,
          'Purchase Date': formatDate(a.purchaseDate),
          'Warranty Expiry': formatDate(a.warrantyExpiry),
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Asset Inventory');

      } else if (activeTab === 'tasks') {
        filename = `HR_Task_Allocation_Report_${dateStamp}.xlsx`;
        const rows = filteredTasks.map((t) => ({
          'Task Title': t.title,
          'Project': t.projectId?.name || t.projectId || 'Unassigned',
          'Department': t.department || '—',
          'Assigned Employee': t.assignedTo ? `${t.assignedTo.firstName || ''} ${t.assignedTo.lastName || ''}`.trim() || t.assignedTo.email : 'Unassigned',
          'Priority': t.priority || 'Medium',
          'Status': t.status || 'Pending',
          'Due Date': formatDate(t.dueDate),
          'Created By': t.createdBy ? `${t.createdBy.firstName || ''} ${t.createdBy.lastName || ''}`.trim() || t.createdBy.email : 'System',
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Task Allocation');

      } else if (activeTab === 'projects') {
        filename = `HR_Project_Allocation_Report_${dateStamp}.xlsx`;
        const rows = filteredProjects.map((p) => ({
          'Project Name': p.name,
          'Client': p.clientId?.companyName || p.clientId?.clientName || 'Internal',
          'Category': p.category || 'Development',
          'Department': p.department || 'Tech',
          'Project Manager / Owner': p.owner ? `${p.owner.firstName || ''} ${p.owner.lastName || ''}`.trim() || p.owner.email : '—',
          'Allocated Team Members': Array.isArray(p.sharedWith) ? p.sharedWith.length : 0,
          'Budget (INR)': p.budget || 0,
          'Actual Cost (INR)': p.actualCost || 0,
          'Progress (%)': `${p.progress || 0}%`,
          'Status': p.status || 'Active',
          'Start Date': formatDate(p.startDate),
          'Deadline': formatDate(p.endDate || p.deadline),
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = autoFitColumns(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Project Allocation');

      } else if (activeTab === 'department_analytics' && deptAnalyticsData) {
        filename = `HR_Department_${deptAnalyticsData.departmentName}_Analytics_${dateStamp}.xlsx`;

        // Sheet 1: Department Overview
        const summaryRows = [
          { 'Metric': 'Department Name', 'Value': deptAnalyticsData.departmentName },
          { 'Metric': 'Department Manager', 'Value': deptAnalyticsData.manager },
          { 'Metric': 'Total Staff Headcount', 'Value': deptAnalyticsData.headcount },
          { 'Metric': 'Active Staff Count', 'Value': deptAnalyticsData.activeCount },
          { 'Metric': 'Monthly Gross Payroll (INR)', 'Value': deptAnalyticsData.totalGrossSalary },
          { 'Metric': 'Monthly Net Payroll (INR)', 'Value': deptAnalyticsData.totalNetSalary },
          { 'Metric': 'Average Performance Rating', 'Value': deptAnalyticsData.averagePerformanceScore || '—' },
          { 'Metric': 'Assigned Hardware Fleet Count', 'Value': deptAnalyticsData.totalAssetsCount },
          { 'Metric': 'Total Hardware Fleet Value (INR)', 'Value': deptAnalyticsData.totalAssetValuation },
          { 'Metric': 'Open Job Requisitions', 'Value': deptAnalyticsData.openPositionsCount },
        ];
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        wsSummary['!cols'] = autoFitColumns(summaryRows);
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Department Summary');

        // Sheet 2: Staff Roster
        const rosterRows = (deptAnalyticsData.employeeRoster || []).map((e) => ({
          'Employee ID': e.employeeCode,
          'Full Name': e.name,
          'Email Address': e.email,
          'Designation': e.designation,
          'Attendance Logs Count': e.attendanceCount,
          'Leaves Taken Count': e.leavesCount,
          'Last Net Salary (INR)': e.lastNetSalary,
          'Performance Score': e.performanceScore || '—',
          'Assigned Hardware Count': e.assignedAssetsCount,
        }));
        const wsRoster = XLSX.utils.json_to_sheet(rosterRows);
        wsRoster['!cols'] = autoFitColumns(rosterRows);
        XLSX.utils.book_append_sheet(wb, wsRoster, 'Staff Roster');

      } else if (activeTab === 'employee_360' && employee360Data) {
        filename = `HR_Employee_360_${employee360Data.profile.employeeId}_${dateStamp}.xlsx`;

        // Sheet 1: Profile & Summary Metrics
        const profileRows = [
          { 'Field': 'Full Name', 'Value': employee360Data.profile.fullName },
          { 'Field': 'Employee ID', 'Value': employee360Data.profile.employeeId },
          { 'Field': 'Email Address', 'Value': employee360Data.profile.email },
          { 'Field': 'Phone Number', 'Value': employee360Data.profile.phone },
          { 'Field': 'Department', 'Value': employee360Data.profile.department },
          { 'Field': 'Designation', 'Value': employee360Data.profile.designation },
          { 'Field': 'Employment Status', 'Value': employee360Data.profile.employmentStatus },
          { 'Field': 'Employment Type', 'Value': employee360Data.profile.employmentType },
          { 'Field': 'Joining Date', 'Value': formatDate(employee360Data.profile.joiningDate) },
          { 'Field': 'Reporting Manager', 'Value': employee360Data.profile.reportingManager },
          { 'Field': 'Work Location', 'Value': employee360Data.profile.workLocation },
          { 'Field': 'Attendance Rate', 'Value': `${employee360Data.attendanceSummary?.attendanceRatePercent || 0}%` },
          { 'Field': 'Total Days Recorded', 'Value': employee360Data.attendanceSummary?.totalDaysRecorded || 0 },
          { 'Field': 'Approved Leaves Count', 'Value': employee360Data.leaveSummary?.approved || 0 },
          { 'Field': 'Pending Leaves Count', 'Value': employee360Data.leaveSummary?.pending || 0 },
          { 'Field': 'Base Compensation (INR)', 'Value': employee360Data.payrollSummary?.baseSalary || 0 },
          { 'Field': 'Average Performance Rating', 'Value': employee360Data.performanceSummary?.averageScore || '—' },
          { 'Field': 'Verified Documents Vault Count', 'Value': employee360Data.documentSummary?.verified || 0 },
          { 'Field': 'Assigned Hardware Count', 'Value': employee360Data.assetSummary?.assignedCount || 0 },
          { 'Field': 'Total Hardware Fleet Valuation (INR)', 'Value': employee360Data.assetSummary?.totalValuation || 0 },
        ];
        const wsProfile = XLSX.utils.json_to_sheet(profileRows);
        wsProfile['!cols'] = autoFitColumns(profileRows);
        XLSX.utils.book_append_sheet(wb, wsProfile, 'Profile & Summary');

        // Sheet 2: Recent Attendance Logs
        if (employee360Data.attendanceSummary?.recentLogs?.length > 0) {
          const attRows = employee360Data.attendanceSummary.recentLogs.map((a) => ({
            'Log Date': a.date,
            'Check In': a.checkIn ? new Date(a.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
            'Check Out': a.checkOut ? new Date(a.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
            'Total Working Minutes': a.totalWorkingMinutes || 0,
            'Status': a.status || '—',
          }));
          const wsAtt = XLSX.utils.json_to_sheet(attRows);
          wsAtt['!cols'] = autoFitColumns(attRows);
          XLSX.utils.book_append_sheet(wb, wsAtt, 'Attendance Logs');
        }

        // Sheet 3: Recent Leave Requests
        if (employee360Data.leaveSummary?.recentRequests?.length > 0) {
          const leaveRows = employee360Data.leaveSummary.recentRequests.map((l) => ({
            'Leave Type': l.type,
            'Start Date': formatDate(l.startDate),
            'End Date': formatDate(l.endDate),
            'Reason': l.reason || '—',
            'Status': l.status || '—',
          }));
          const wsLeave = XLSX.utils.json_to_sheet(leaveRows);
          wsLeave['!cols'] = autoFitColumns(leaveRows);
          XLSX.utils.book_append_sheet(wb, wsLeave, 'Leave Requests');
        }

        // Sheet 4: Payroll History
        if (employee360Data.payrollSummary?.recentPayrolls?.length > 0) {
          const payRows = employee360Data.payrollSummary.recentPayrolls.map((p) => ({
            'Pay Period': p.payPeriod,
            'Disbursement Date': formatDate(p.effectiveDate || p.createdAt),
            'Gross Salary (INR)': p.gross || 0,
            'Deductions (INR)': p.totalDeduction || p.deductions || 0,
            'Net Payout (INR)': p.net || 0,
            'Status': p.status || '—',
          }));
          const wsPay = XLSX.utils.json_to_sheet(payRows);
          wsPay['!cols'] = autoFitColumns(payRows);
          XLSX.utils.book_append_sheet(wb, wsPay, 'Payroll History');
        }

        // Sheet 5: Performance Reviews
        if (employee360Data.performanceSummary?.reviewsList?.length > 0) {
          const perfRows = employee360Data.performanceSummary.reviewsList.map((r) => ({
            'Review Cycle': r.reviewCycle,
            'Overall Score (1-5)': r.overallScore ? Number(r.overallScore).toFixed(1) : '—',
            'Productivity (1-5)': r.ratings?.productivity || '—',
            'Quality of Work (1-5)': r.ratings?.qualityOfWork || '—',
            'Teamwork (1-5)': r.ratings?.teamwork || '—',
            'Communication (1-5)': r.ratings?.communication || '—',
            'Status': r.status || '—',
          }));
          const wsPerf = XLSX.utils.json_to_sheet(perfRows);
          wsPerf['!cols'] = autoFitColumns(perfRows);
          XLSX.utils.book_append_sheet(wb, wsPerf, 'Performance Reviews');
        }

        // Sheet 6: Assigned Hardware
        if (employee360Data.assetSummary?.assignedAssets?.length > 0) {
          const assetRows = employee360Data.assetSummary.assignedAssets.map((a) => ({
            'Asset Name': a.assetName,
            'Asset Code': a.assetCode,
            'Category': a.category,
            'Brand / Model': `${a.brand || ''} ${a.model || ''}`.trim(),
            'Condition': a.condition || 'Good',
            'Purchase Cost (INR)': a.purchaseCost || 0,
          }));
          const wsAsset = XLSX.utils.json_to_sheet(assetRows);
          wsAsset['!cols'] = autoFitColumns(assetRows);
          XLSX.utils.book_append_sheet(wb, wsAsset, 'Hardware Assets');
        }

        // Sheet 7: Documents Vault
        if (employee360Data.documentSummary?.documentsList?.length > 0) {
          const docRows = employee360Data.documentSummary.documentsList.map((d) => ({
            'Document Title': d.title || d.documentType || 'Document',
            'Category': d.category || 'General',
            'Verification Status': d.status || 'Pending',
            'Upload Date': formatDate(d.createdAt),
          }));
          const wsDoc = XLSX.utils.json_to_sheet(docRows);
          wsDoc['!cols'] = autoFitColumns(docRows);
          XLSX.utils.book_append_sheet(wb, wsDoc, 'Document Vault');
        }
      }

      // Generate actual binary XLSX workbook and trigger download
      XLSX.writeFile(wb, filename);

      setSuccess('Excel report exported successfully.');
    } catch (err) {
      console.error('Failed to export Excel report', err);
      setError('Unable to export Excel report. Please try again.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setFilterDept('All');
    setFilterStatus('All');
    setFilterDateFrom('');
    setFilterDateTo('');
  };

  return (
    <UserLayout pageTitle="Reports & Analytics Center">
      <div className="hr-rep-container">
        {/* ─── 1. Header Toolbar ─── */}
        <div className="hr-rep-header">
          <div className="hr-rep-title-meta">
            <h2>HR Reports & Analytics Center</h2>
            <p>Unified enterprise reporting, department intelligence, cross-module analytics & employee 360° dossiers.</p>
          </div>
          <div className="hr-rep-header-actions">
            <button type="button" className="hr-rep-btn secondary" onClick={fetchAllReportData} title="Refresh live MongoDB Atlas data">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
              Refresh
            </button>
            <button type="button" className="hr-rep-btn secondary" onClick={handleExportExcel} title="Export current filtered report to Microsoft Excel (.xlsx)">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="8" y1="13" x2="16" y2="13" />
                <line x1="8" y1="17" x2="16" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
              Export Excel
            </button>
            <button type="button" className="hr-rep-btn primary" onClick={handlePrint} title="Print or save as PDF">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              Print / PDF
            </button>
          </div>
        </div>

        {/* ─── Feedback Alerts ─── */}
        {error && (
          <div className="hr-rep-alert error">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>✕</button>
          </div>
        )}
        {success && (
          <div className="hr-rep-alert success">
            <span>{success}</span>
            <button type="button" onClick={() => setSuccess('')}>✕</button>
          </div>
        )}

        {/* ─── 2. 10 Navigation Workspaces Bar ─── */}
        <div className="hr-rep-tabs-wrap">
          <div className="hr-rep-tabs">
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => setActiveTab('overview')}
            >
              📊 Executive Overview
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'workforce' ? 'active' : ''}`}
              onClick={() => setActiveTab('workforce')}
            >
              👥 Workforce ({employees.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'attendance' ? 'active' : ''}`}
              onClick={() => setActiveTab('attendance')}
            >
              ⏱️ Attendance ({attendances.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'leave' ? 'active' : ''}`}
              onClick={() => setActiveTab('leave')}
            >
              🏖️ Leave ({leaveRequests.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'payroll' ? 'active' : ''}`}
              onClick={() => setActiveTab('payroll')}
            >
              💰 Payroll ({payrolls.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'performance' ? 'active' : ''}`}
              onClick={() => setActiveTab('performance')}
            >
              ⭐ Performance ({performanceReviews.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'recruitment' ? 'active' : ''}`}
              onClick={() => setActiveTab('recruitment')}
            >
              🎯 Hiring ({candidates.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'assets' ? 'active' : ''}`}
              onClick={() => setActiveTab('assets')}
            >
              💻 Assets ({assets.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
              onClick={() => setActiveTab('tasks')}
            >
              📋 Tasks ({tasks.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'projects' ? 'active' : ''}`}
              onClick={() => setActiveTab('projects')}
            >
              🚀 Projects ({projects.length})
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'department_analytics' ? 'active' : ''}`}
              onClick={() => setActiveTab('department_analytics')}
            >
              🏢 Department 360°
            </button>
            <button
              type="button"
              className={`hr-rep-tab-btn ${activeTab === 'employee_360' ? 'active' : ''}`}
              onClick={() => setActiveTab('employee_360')}
            >
              👤 Employee 360°
            </button>
          </div>
        </div>

        {/* ─── 3. Global Filters Toolbar (Applicable across report tabs) ─── */}
        {activeTab !== 'overview' && activeTab !== 'department_analytics' && activeTab !== 'employee_360' && (
          <div className="hr-rep-filter-toolbar">
            <div className="hr-rep-search-wrap">
              <svg className="hr-rep-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="hr-rep-search-input"
                placeholder="Search by employee, email, code, position, or asset..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            {/* Department Filter */}
            <select
              className="hr-rep-select"
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
            >
              {OFFICIAL_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>{dept === 'All' ? 'All Departments' : dept}</option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              className="hr-rep-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active / Present / Approved / Paid</option>
              <option value="Pending">Pending</option>
              <option value="Inactive">Inactive / Rejected / Under Repair</option>
            </select>

            {/* Date Range Filters (Attendance) */}
            {activeTab === 'attendance' && (
              <div className="hr-rep-date-inputs">
                <input
                  type="date"
                  className="hr-rep-date-picker"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  title="From Date"
                />
                <span>to</span>
                <input
                  type="date"
                  className="hr-rep-date-picker"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  title="To Date"
                />
              </div>
            )}

            {(searchTerm || filterDept !== 'All' || filterStatus !== 'All' || filterDateFrom || filterDateTo) && (
              <button type="button" className="hr-rep-reset-btn" onClick={handleResetFilters}>
                Clear Filters
              </button>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 1: EXECUTIVE OVERVIEW DASHBOARD
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="hr-rep-workspace">
            {overviewLoading ? (
              <div className="hr-rep-loading">
                <div className="hr-rep-spinner" />
                <p>Aggregating executive HR analytics from MongoDB Atlas...</p>
              </div>
            ) : !overviewData ? (
              <div className="hr-rep-empty">No overview data available.</div>
            ) : (
              <>
                {/* 8 Executive KPI Metric Cards */}
                <div className="hr-rep-kpi-grid">
                  {/* Card 1: Total Workforce */}
                  <div className="hr-rep-kpi-card blue" onClick={() => setActiveTab('workforce')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Total Workforce</span>
                      <strong className="hr-rep-kpi-value">{overviewData.totalEmployees}</strong>
                    </div>
                  </div>

                  {/* Card 2: Today's Attendance */}
                  <div className="hr-rep-kpi-card emerald" onClick={() => setActiveTab('attendance')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Today's Attendance</span>
                      <strong className="hr-rep-kpi-value">{overviewData.todayAttendance?.attendanceRatePercent || 0}%</strong>
                    </div>
                  </div>

                  {/* Card 3: Leave Pipeline */}
                  <div className="hr-rep-kpi-card amber" onClick={() => setActiveTab('leave')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Pending Leaves</span>
                      <strong className="hr-rep-kpi-value">{overviewData.leaveMetrics?.pending || 0}</strong>
                    </div>
                  </div>

                  {/* Card 4: Monthly Payroll */}
                  <div className="hr-rep-kpi-card purple" onClick={() => setActiveTab('payroll')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="12" y1="1" x2="12" y2="23" />
                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Gross Payroll</span>
                      <strong className="hr-rep-kpi-value">{formatINR(overviewData.payrollMetrics?.totalGross)}</strong>
                    </div>
                  </div>

                  {/* Card 5: Performance Rating */}
                  <div className="hr-rep-kpi-card orange" onClick={() => setActiveTab('performance')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Avg Performance</span>
                      <strong className="hr-rep-kpi-value">{overviewData.performanceMetrics?.averageScore ? `${overviewData.performanceMetrics.averageScore} / 5.0` : '—'}</strong>
                    </div>
                  </div>

                  {/* Card 6: Hiring & Recruitment */}
                  <div className="hr-rep-kpi-card indigo" onClick={() => setActiveTab('recruitment')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M16 8l-8 8" />
                        <path d="M8 8h8v8" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Open Positions</span>
                      <strong className="hr-rep-kpi-value">{overviewData.recruitmentMetrics?.openPositions || 0}</strong>
                    </div>
                  </div>

                  {/* Card 7: Asset Valuation */}
                  <div className="hr-rep-kpi-card cyan" onClick={() => setActiveTab('assets')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="2" y="3" width="20" height="14" rx="2" />
                        <line x1="8" y1="21" x2="16" y2="21" />
                        <line x1="12" y1="17" x2="12" y2="21" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Asset Valuation</span>
                      <strong className="hr-rep-kpi-value">{formatINR(overviewData.assetMetrics?.totalValuation)}</strong>
                    </div>
                  </div>

                  {/* Card 8: Active Departments */}
                  <div className="hr-rep-kpi-card slate" onClick={() => setActiveTab('department_analytics')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 21h18M3 7v14M21 7v14M9 21V11M15 21V11M3 7l9-4 9 4" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Departments</span>
                      <strong className="hr-rep-kpi-value">{Object.keys(overviewData.departmentHeadcounts || {}).length || 6}</strong>
                    </div>
                  </div>

                  {/* Card 9: Task Allocation */}
                  <div className="hr-rep-kpi-card emerald" onClick={() => setActiveTab('tasks')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="9 11 12 14 22 4" />
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Tasks Allocated</span>
                      <strong className="hr-rep-kpi-value">{overviewData.taskMetrics?.total ?? tasks.length}</strong>
                      <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 600 }}>
                        {overviewData.taskMetrics?.completed ?? 0} Done ({overviewData.taskMetrics?.completionRate ?? 0}%)
                      </span>
                    </div>
                  </div>

                  {/* Card 10: Project Allocation */}
                  <div className="hr-rep-kpi-card blue" onClick={() => setActiveTab('projects')}>
                    <div className="hr-rep-kpi-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="12 2 2 7 12 12 22 7 12 2" />
                        <polyline points="2 17 12 22 22 17" />
                        <polyline points="2 12 12 17 22 12" />
                      </svg>
                    </div>
                    <div className="hr-rep-kpi-body">
                      <span className="hr-rep-kpi-label">Active Projects</span>
                      <strong className="hr-rep-kpi-value">{overviewData.projectMetrics?.active ?? 0}</strong>
                      <span style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: 600 }}>
                        {overviewData.projectMetrics?.total ?? projects.length} Projects Total
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4 Visual Breakdown Charts Grid */}
                <div className="hr-rep-charts-grid">
                  {/* Chart 1: Department Headcount Distribution */}
                  <div className="hr-rep-chart-card">
                    <div className="hr-rep-card-title-row">
                      <h4>Workforce by Department</h4>
                      <span className="hr-rep-chart-badge">{overviewData.totalEmployees} Staff</span>
                    </div>
                    <div className="hr-rep-bar-list">
                      {Object.entries(overviewData.departmentHeadcounts || {}).map(([dept, count]) => {
                        const pct = overviewData.totalEmployees > 0 ? Math.round((count / overviewData.totalEmployees) * 100) : 0;
                        return (
                          <div key={dept} className="hr-rep-bar-row">
                            <div className="hr-rep-bar-label-area">
                              <span>{dept}</span>
                              <strong>{count} ({pct}%)</strong>
                            </div>
                            <div className="hr-rep-progress-bg">
                              <div className="hr-rep-progress-fill orange" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Chart 2: Today's Attendance Distribution */}
                  <div className="hr-rep-chart-card">
                    <div className="hr-rep-card-title-row">
                      <h4>Today's Attendance Pulse</h4>
                      <span className="hr-rep-chart-badge green">{overviewData.todayAttendance?.attendanceRatePercent || 0}% Punctuality</span>
                    </div>
                    <div className="hr-rep-pulse-stats">
                      <div className="hr-rep-pulse-item green">
                        <span className="pulse-dot" />
                        <div>
                          <strong>{overviewData.todayAttendance?.present || 0}</strong>
                          <small>Present on Time</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item yellow">
                        <span className="pulse-dot" />
                        <div>
                          <strong>{overviewData.todayAttendance?.late || 0}</strong>
                          <small>Late Arrivals</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item red">
                        <span className="pulse-dot" />
                        <div>
                          <strong>{overviewData.leaveMetrics?.onLeaveToday || 0}</strong>
                          <small>Approved Leave</small>
                        </div>
                      </div>
                    </div>
                    <div className="hr-rep-attendance-bar-wrap">
                      <div
                        className="att-segment present"
                        style={{ width: `${Math.max(5, (overviewData.todayAttendance?.present / (overviewData.activeEmployees || 1)) * 100)}%` }}
                        title="Present"
                      />
                      <div
                        className="att-segment late"
                        style={{ width: `${Math.max(5, (overviewData.todayAttendance?.late / (overviewData.activeEmployees || 1)) * 100)}%` }}
                        title="Late"
                      />
                      <div
                        className="att-segment leave"
                        style={{ width: `${Math.max(5, (overviewData.leaveMetrics?.onLeaveToday / (overviewData.activeEmployees || 1)) * 100)}%` }}
                        title="On Leave"
                      />
                    </div>
                  </div>

                  {/* Chart 3: Payroll Expenditure Breakdown */}
                  <div className="hr-rep-chart-card">
                    <div className="hr-rep-card-title-row">
                      <h4>Compensation & Payroll</h4>
                      <span className="hr-rep-chart-badge purple">{formatINR(overviewData.payrollMetrics?.totalGross)}</span>
                    </div>
                    <div className="hr-rep-payroll-summary-pills">
                      <div className="payroll-pill-col">
                        <span>Net Payouts</span>
                        <strong style={{ color: '#059669' }}>{formatINR(overviewData.payrollMetrics?.totalNet)}</strong>
                      </div>
                      <div className="payroll-pill-col">
                        <span>Total Deductions</span>
                        <strong style={{ color: '#dc2626' }}>- {formatINR(overviewData.payrollMetrics?.totalDeductions)}</strong>
                      </div>
                    </div>
                    <div className="hr-rep-status-counts-row">
                      <span><strong>{overviewData.payrollMetrics?.paid || 0}</strong> Disbursed</span>
                      <span><strong>{overviewData.payrollMetrics?.processed || 0}</strong> Processed</span>
                      <span><strong>{overviewData.payrollMetrics?.pending || 0}</strong> Pending</span>
                    </div>
                  </div>

                  {/* Chart 4: Hardware Asset Allocation */}
                  <div className="hr-rep-chart-card">
                    <div className="hr-rep-card-title-row">
                      <h4>Asset & Hardware Fleet</h4>
                      <span className="hr-rep-chart-badge blue">{overviewData.assetMetrics?.total || 0} Assets</span>
                    </div>
                    <div className="hr-rep-pulse-stats">
                      <div className="hr-rep-pulse-item purple">
                        <div>
                          <strong>{overviewData.assetMetrics?.allocated || 0}</strong>
                          <small>Allocated (In Use)</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item green">
                        <div>
                          <strong>{overviewData.assetMetrics?.available || 0}</strong>
                          <small>Available (In Stock)</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item yellow">
                        <div>
                          <strong>{overviewData.assetMetrics?.underRepair || 0}</strong>
                          <small>Under Maintenance</small>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Chart 5: Task Status & Priority Allocation */}
                  <div className="hr-rep-chart-card">
                    <div className="hr-rep-card-title-row">
                      <h4>Task Allocation & Status</h4>
                      <span className="hr-rep-chart-badge emerald">{overviewData.taskMetrics?.total || tasks.length} Tasks</span>
                    </div>
                    <div className="hr-rep-pulse-stats">
                      <div className="hr-rep-pulse-item green">
                        <div>
                          <strong>{overviewData.taskMetrics?.completed || 0}</strong>
                          <small>Completed ({overviewData.taskMetrics?.completionRate || 0}%)</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item purple">
                        <div>
                          <strong>{overviewData.taskMetrics?.inProgress || 0}</strong>
                          <small>In Progress</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item yellow">
                        <div>
                          <strong>{overviewData.taskMetrics?.pending || 0}</strong>
                          <small>Pending</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item red">
                        <div>
                          <strong>{overviewData.taskMetrics?.overdue || 0}</strong>
                          <small>Overdue</small>
                        </div>
                      </div>
                    </div>
                    <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {Object.entries(overviewData.taskMetrics?.byPriority || {}).map(([prio, cnt]) => (
                        <span key={prio} style={{ fontSize: '0.72rem', background: '#f8fafc', padding: '0.2rem 0.55rem', borderRadius: '6px', border: '1px solid #e2e8f0', color: '#475569' }}>
                          <strong>{prio}:</strong> {cnt}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Chart 6: Project Portfolio & Progress Allocation */}
                  <div className="hr-rep-chart-card">
                    <div className="hr-rep-card-title-row">
                      <h4>Project Portfolio & Progress</h4>
                      <span className="hr-rep-chart-badge blue">{overviewData.projectMetrics?.total || projects.length} Projects</span>
                    </div>
                    <div className="hr-rep-pulse-stats">
                      <div className="hr-rep-pulse-item green">
                        <div>
                          <strong>{overviewData.projectMetrics?.active || 0}</strong>
                          <small>Active</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item purple">
                        <div>
                          <strong>{overviewData.projectMetrics?.completed || 0}</strong>
                          <small>Completed</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item yellow">
                        <div>
                          <strong>{overviewData.projectMetrics?.planning || 0}</strong>
                          <small>Planning</small>
                        </div>
                      </div>
                      <div className="hr-rep-pulse-item blue">
                        <div>
                          <strong>{overviewData.projectMetrics?.avgProgress || 0}%</strong>
                          <small>Avg Progress</small>
                        </div>
                      </div>
                    </div>
                    <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', background: '#eff6ff', padding: '0.2rem 0.55rem', borderRadius: '6px', border: '1px solid #bfdbfe', color: '#1d4ed8' }}>
                        👥 <strong>{overviewData.projectMetrics?.totalMembersAllocated || 0}</strong> Members Allocated
                      </span>
                      {Object.entries(overviewData.projectMetrics?.byDepartment || {}).map(([dept, cnt]) => (
                        <span key={dept} style={{ fontSize: '0.72rem', background: '#f8fafc', padding: '0.2rem 0.55rem', borderRadius: '6px', border: '1px solid #e2e8f0', color: '#475569' }}>
                          <strong>{dept}:</strong> {cnt}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 2: WORKFORCE ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'workforce' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Workforce Directory & Headcount Report</h4>
                  <small>Showing {filteredEmployees.length} employee accounts from MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/employees')}>
                  Manage in Employees →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Employee ID</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Phone</th>
                      <th>Joining Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.length === 0 ? (
                      <tr><td colSpan="7" className="hr-rep-empty">No employees match filters.</td></tr>
                    ) : (
                      filteredEmployees.map((e) => (
                        <tr key={e._id}>
                          <td>
                            <div className="hr-rep-user-cell">
                              <div className="hr-rep-avatar">{initialsFor(e.personalInfo?.fullName || `${e.firstName || ''} ${e.lastName || ''}`, e.email)}</div>
                              <div>
                                <strong>{e.personalInfo?.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || e.email}</strong>
                                <small>{e.email}</small>
                              </div>
                            </div>
                          </td>
                          <td><span className="hr-rep-code">{e.jobDetails?.employeeId || `EMP-${String(e._id).slice(-5).toUpperCase()}`}</span></td>
                          <td><span className="hr-rep-pill dept">{e.jobDetails?.department || e.department || 'Unassigned'}</span></td>
                          <td>{e.jobDetails?.designation || e.designation || 'Staff'}</td>
                          <td>{e.personalInfo?.phone || e.phone || '—'}</td>
                          <td>{formatDate(e.jobDetails?.joiningDate || e.createdAt)}</td>
                          <td>
                            <span className={`hr-rep-status-badge ${e.isActive ? 'active' : 'inactive'}`}>
                              {e.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 3: ATTENDANCE ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'attendance' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Daily Attendance & Punctuality Log Report</h4>
                  <small>Showing {filteredAttendance.length} punch records from MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/attendance')}>
                  Manage in Attendance →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Check In</th>
                      <th>Check Out</th>
                      <th>Working Hours</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAttendance.length === 0 ? (
                      <tr><td colSpan="7" className="hr-rep-empty">No attendance records found.</td></tr>
                    ) : (
                      filteredAttendance.map((a) => (
                        <tr key={a._id}>
                          <td><strong>{a.date}</strong></td>
                          <td>{a.user ? `${a.user.firstName || ''} ${a.user.lastName || ''}`.trim() || a.user.email : '—'}</td>
                          <td><span className="hr-rep-pill dept">{a.user?.department || '—'}</span></td>
                          <td>{a.checkIn ? new Date(a.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                          <td>{a.checkOut ? new Date(a.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                          <td>{a.totalWorkingMinutes ? `${Math.floor(a.totalWorkingMinutes / 60)}h ${a.totalWorkingMinutes % 60}m` : '—'}</td>
                          <td>
                            <span className={`hr-rep-status-badge ${a.status === 'Present' ? 'active' : a.status === 'Late' ? 'yellow' : 'inactive'}`}>
                              {a.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 4: LEAVE ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'leave' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Leave Applications & Utilization Report</h4>
                  <small>Showing {filteredLeaves.length} leave requests from MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/leave-requests')}>
                  Manage in Leave Requests →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Leave Type</th>
                      <th>Start Date</th>
                      <th>End Date</th>
                      <th>Reason</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLeaves.length === 0 ? (
                      <tr><td colSpan="7" className="hr-rep-empty">No leave requests found.</td></tr>
                    ) : (
                      filteredLeaves.map((l) => (
                        <tr key={l._id}>
                          <td><strong>{l.user ? `${l.user.firstName || ''} ${l.user.lastName || ''}`.trim() || l.user.email : '—'}</strong></td>
                          <td><span className="hr-rep-pill dept">{l.user?.department || '—'}</span></td>
                          <td><span className="hr-rep-pill type">{l.type}</span></td>
                          <td>{formatDate(l.startDate)}</td>
                          <td>{formatDate(l.endDate)}</td>
                          <td>{l.reason || '—'}</td>
                          <td>
                            <span className={`hr-rep-status-badge ${l.status === 'Approved' ? 'active' : l.status === 'Pending' ? 'yellow' : 'inactive'}`}>
                              {l.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 5: PAYROLL ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'payroll' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Payroll & Salary Disbursement Report</h4>
                  <small>Showing {filteredPayrolls.length} payroll records from MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/payroll')}>
                  Manage in Payroll →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Pay Period</th>
                      <th>Effective Date</th>
                      <th>Gross Salary</th>
                      <th>Deductions</th>
                      <th>Net Payout</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayrolls.length === 0 ? (
                      <tr><td colSpan="7" className="hr-rep-empty">No payroll records found.</td></tr>
                    ) : (
                      filteredPayrolls.map((p) => (
                        <tr key={p._id}>
                          <td><strong>{p.user ? `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() || p.user.email : '—'}</strong></td>
                          <td>{p.payPeriod || '—'}</td>
                          <td>{formatDate(p.effectiveDate)}</td>
                          <td>{formatINR(p.gross)}</td>
                          <td style={{ color: '#dc2626' }}>- {formatINR(p.totalDeduction || p.deductions)}</td>
                          <td><strong style={{ color: '#059669' }}>{formatINR(p.net)}</strong></td>
                          <td>
                            <span className={`hr-rep-status-badge ${p.status === 'Paid' ? 'active' : p.status === 'Processed' ? 'yellow' : 'inactive'}`}>
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 6: PERFORMANCE ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'performance' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Performance Appraisals & Competency Rating Report</h4>
                  <small>Showing {filteredPerformance.length} review evaluations from MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/performance')}>
                  Manage in Performance →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Review Cycle</th>
                      <th>Overall Score</th>
                      <th>Productivity</th>
                      <th>Quality</th>
                      <th>Teamwork</th>
                      <th>Communication</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPerformance.length === 0 ? (
                      <tr><td colSpan="8" className="hr-rep-empty">No performance reviews found.</td></tr>
                    ) : (
                      filteredPerformance.map((r) => (
                        <tr key={r._id}>
                          <td><strong>{r.user ? `${r.user.firstName || ''} ${r.user.lastName || ''}`.trim() || r.user.email : '—'}</strong></td>
                          <td>{r.reviewCycle || '—'}</td>
                          <td><strong style={{ color: '#ea580c' }}>{r.overallScore ? `${Number(r.overallScore).toFixed(1)} / 5.0` : '—'}</strong></td>
                          <td>{r.ratings?.productivity || '—'}/5</td>
                          <td>{r.ratings?.qualityOfWork || '—'}/5</td>
                          <td>{r.ratings?.teamwork || '—'}/5</td>
                          <td>{r.ratings?.communication || '—'}/5</td>
                          <td>
                            <span className={`hr-rep-status-badge ${r.status === 'Completed' ? 'active' : 'yellow'}`}>
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 7: RECRUITMENT ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'recruitment' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Recruitment Funnel & Candidate Pipeline Report</h4>
                  <small>Showing {filteredCandidates.length} candidate applicants from MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/recruitment')}>
                  Manage in Recruitment →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Candidate Name</th>
                      <th>Email</th>
                      <th>Applied Position</th>
                      <th>Department</th>
                      <th>Experience</th>
                      <th>Current Stage</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCandidates.length === 0 ? (
                      <tr><td colSpan="7" className="hr-rep-empty">No candidate applications found.</td></tr>
                    ) : (
                      filteredCandidates.map((c) => (
                        <tr key={c._id}>
                          <td><strong>{c.name}</strong></td>
                          <td>{c.email}</td>
                          <td>{c.appliedPosition || '—'}</td>
                          <td><span className="hr-rep-pill dept">{c.department || '—'}</span></td>
                          <td>{c.experience || '—'}</td>
                          <td><span className="hr-rep-pill type">{c.stage || 'Applied'}</span></td>
                          <td>
                            <span className={`hr-rep-status-badge ${c.status === 'Hired' ? 'active' : c.status === 'Rejected' ? 'inactive' : 'yellow'}`}>
                              {c.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 8: ASSET ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'assets' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Hardware & Corporate Asset Inventory Report</h4>
                  <small>Showing {filteredAssets.length} asset records from MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/assets')}>
                  Manage in Assets →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Asset Name</th>
                      <th>Asset Code</th>
                      <th>Category</th>
                      <th>Brand / Model</th>
                      <th>Assigned Employee</th>
                      <th>Condition</th>
                      <th>Status</th>
                      <th>Purchase Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAssets.length === 0 ? (
                      <tr><td colSpan="8" className="hr-rep-empty">No asset inventory records found.</td></tr>
                    ) : (
                      filteredAssets.map((a) => (
                        <tr key={a._id}>
                          <td><strong>{a.assetName}</strong></td>
                          <td><span className="hr-rep-code">{a.assetCode}</span></td>
                          <td><span className="hr-rep-pill type">{a.category}</span></td>
                          <td>{a.brand} {a.model}</td>
                          <td>{a.assignedTo ? (a.assignedTo.personalInfo?.fullName || `${a.assignedTo.firstName || ''} ${a.assignedTo.lastName || ''}`.trim() || a.assignedTo.email) : 'Unallocated (In Stock)'}</td>
                          <td>{a.condition || 'Good'}</td>
                          <td>
                            <span className={`hr-rep-status-badge ${a.status === 'Allocated' ? 'active' : a.status === 'Available' ? 'green' : 'yellow'}`}>
                              {a.status}
                            </span>
                          </td>
                          <td><strong>{formatINR(a.purchaseCost)}</strong></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE: TASK MANAGEMENT & ALLOCATION REPORT
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'tasks' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Task Allocation & Workforce Assignment Report</h4>
                  <small>Showing {filteredTasks.length} tasks allocated across employees in MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/task-allocation')}>
                  Manage in Task Allocation →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Task Title</th>
                      <th>Project</th>
                      <th>Department</th>
                      <th>Assigned Employee</th>
                      <th>Priority</th>
                      <th>Due Date</th>
                      <th>Status</th>
                      <th>Created By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTasks.length === 0 ? (
                      <tr><td colSpan="8" className="hr-rep-empty">No tasks matching selected filters found.</td></tr>
                    ) : (
                      filteredTasks.map((t) => {
                        const isOverdue = t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'Completed';
                        return (
                          <tr key={t._id}>
                            <td>
                              <strong>{t.title}</strong>
                              {t.description && (
                                <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {t.description}
                                </span>
                              )}
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: '#0f172a' }}>
                                {t.projectId?.name || 'Unassigned'}
                              </span>
                            </td>
                            <td><span className="hr-rep-pill dept">{t.department || '—'}</span></td>
                            <td>
                              {t.assignedTo ? (
                                <div>
                                  <strong style={{ fontSize: '0.85rem', color: '#1e293b' }}>
                                    {t.assignedTo.firstName || ''} {t.assignedTo.lastName || ''}
                                  </strong>
                                  <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                                    {t.assignedTo.email}
                                  </span>
                                </div>
                              ) : (
                                <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Unassigned</span>
                              )}
                            </td>
                            <td>
                              <span className={`hr-rep-status-badge ${t.priority === 'Urgent' || t.priority === 'High' ? 'inactive' : t.priority === 'Medium' ? 'yellow' : 'active'}`}>
                                {t.priority || 'Medium'}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: isOverdue ? '#dc2626' : '#475569', fontWeight: isOverdue ? 700 : 500 }}>
                                {formatDate(t.dueDate)}
                                {isOverdue && <span style={{ display: 'block', fontSize: '0.7rem', color: '#dc2626' }}>⚠️ Overdue</span>}
                              </span>
                            </td>
                            <td>
                              <span className={`hr-rep-status-badge ${t.status === 'Completed' ? 'active' : t.status === 'In Progress' ? 'blue' : 'yellow'}`}>
                                {t.status || 'Pending'}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                {t.createdBy ? `${t.createdBy.firstName || ''} ${t.createdBy.lastName || ''}`.trim() || t.createdBy.email : 'System'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE: PROJECT MANAGEMENT & ALLOCATION REPORT
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'projects' && (
          <div className="hr-rep-workspace">
            <div className="hr-rep-table-card">
              <div className="hr-rep-card-header">
                <div>
                  <h4>Project Allocation & Portfolio Management Report</h4>
                  <small>Showing {filteredProjects.length} projects allocated to workforce teams in MongoDB Atlas</small>
                </div>
                <button type="button" className="hr-rep-action-link" onClick={() => navigate('/user/project-allocation')}>
                  Manage in Project Allocation →
                </button>
              </div>

              <div className="hr-rep-table-wrap">
                <table className="hr-rep-table">
                  <thead>
                    <tr>
                      <th>Project Name</th>
                      <th>Client</th>
                      <th>Category / Dept</th>
                      <th>Project Manager / Owner</th>
                      <th>Team Allocated</th>
                      <th>Budget</th>
                      <th>Progress</th>
                      <th>Status</th>
                      <th>Timeline</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProjects.length === 0 ? (
                      <tr><td colSpan="9" className="hr-rep-empty">No projects matching selected filters found.</td></tr>
                    ) : (
                      filteredProjects.map((p) => {
                        const memberCount = Array.isArray(p.sharedWith) ? p.sharedWith.length : 0;
                        const clientName = p.clientId?.companyName || p.clientId?.clientName || 'Internal Client';
                        return (
                          <tr key={p._id}>
                            <td>
                              <strong>{p.name}</strong>
                              {p.description && (
                                <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {p.description}
                                </span>
                              )}
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: '#0f172a' }}>{clientName}</span>
                            </td>
                            <td>
                              <span className="hr-rep-pill type">{p.category || 'Tech'}</span>
                              <span className="hr-rep-pill dept" style={{ marginLeft: '4px' }}>{p.department || 'Tech'}</span>
                            </td>
                            <td>
                              {p.owner ? (
                                <div>
                                  <strong style={{ fontSize: '0.85rem', color: '#1e293b' }}>
                                    {p.owner.firstName || ''} {p.owner.lastName || ''}
                                  </strong>
                                  <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                                    {p.owner.email}
                                  </span>
                                </div>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>Unassigned</span>
                              )}
                            </td>
                            <td>
                              <span style={{ fontWeight: 700, color: '#2563eb' }}>
                                {memberCount} {memberCount === 1 ? 'Member' : 'Members'}
                              </span>
                            </td>
                            <td>
                              <strong>{formatINR(p.budget || 0)}</strong>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <div style={{ flex: 1, height: '6px', background: '#f1f5f9', borderRadius: '3px', overflow: 'hidden', minWidth: '60px' }}>
                                  <div style={{ width: `${Math.min(100, Math.max(0, p.progress || 0))}%`, height: '100%', background: (p.progress || 0) >= 100 ? '#10b981' : '#2563eb', borderRadius: '3px' }} />
                                </div>
                                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>{p.progress || 0}%</span>
                              </div>
                            </td>
                            <td>
                              <span className={`hr-rep-status-badge ${p.status === 'Completed' ? 'active' : p.status === 'Active' || p.status === 'In Progress' ? 'blue' : 'yellow'}`}>
                                {p.status || 'Active'}
                              </span>
                            </td>
                            <td>
                              <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                                <span>{formatDate(p.startDate)}</span>
                                <span style={{ margin: '0 4px', color: '#94a3b8' }}>&rarr;</span>
                                <span>{formatDate(p.endDate || p.deadline)}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 9: DEPARTMENT 360° CONSOLIDATED ANALYTICS
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'department_analytics' && (
          <div className="hr-rep-workspace">
            {/* Department Selector Banner */}
            <div className="hr-rep-dept-selector-bar">
              <label>
                <strong>Select Department:</strong>
              </label>
              <select
                className="hr-rep-dept-select"
                value={selectedDeptName}
                onChange={(e) => setSelectedDeptName(e.target.value)}
              >
                {OFFICIAL_DEPARTMENTS.filter((d) => d !== 'All').map((dept) => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>
            </div>

            {deptLoading ? (
              <div className="hr-rep-loading">
                <div className="hr-rep-spinner" />
                <p>Consolidating department analytics for {selectedDeptName}...</p>
              </div>
            ) : !deptAnalyticsData ? (
              <div className="hr-rep-empty">No department analytics found for {selectedDeptName}.</div>
            ) : (
              <>
                {/* Department Header Profile */}
                <div className="hr-rep-dept-profile-card">
                  <div className="hr-rep-dept-avatar">
                    {selectedDeptName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="hr-rep-dept-meta">
                    <h3>{deptAnalyticsData.departmentName} Department</h3>
                    <p>
                      <strong>Department Manager:</strong> {deptAnalyticsData.manager} •{' '}
                      <strong>Headcount:</strong> {deptAnalyticsData.headcount} Staff ({deptAnalyticsData.activeCount} Active)
                    </p>
                  </div>
                </div>

                {/* 6 Department KPI Cards */}
                <div className="hr-rep-kpi-grid">
                  <div className="hr-rep-kpi-card purple">
                    <span className="hr-rep-kpi-label">Monthly Gross Payroll</span>
                    <strong className="hr-rep-kpi-value">{formatINR(deptAnalyticsData.totalGrossSalary)}</strong>
                  </div>

                  <div className="hr-rep-kpi-card orange">
                    <span className="hr-rep-kpi-label">Avg Performance Rating</span>
                    <strong className="hr-rep-kpi-value">{deptAnalyticsData.averagePerformanceScore ? `${deptAnalyticsData.averagePerformanceScore} / 5.0` : '—'}</strong>
                  </div>

                  <div className="hr-rep-kpi-card cyan">
                    <span className="hr-rep-kpi-label">Hardware Assets Fleet</span>
                    <strong className="hr-rep-kpi-value">{deptAnalyticsData.totalAssetsCount} Assets</strong>
                  </div>

                  <div className="hr-rep-kpi-card emerald">
                    <span className="hr-rep-kpi-label">Open Requisitions</span>
                    <strong className="hr-rep-kpi-value">{deptAnalyticsData.openPositionsCount} Positions</strong>
                  </div>

                  <div className="hr-rep-kpi-card blue">
                    <span className="hr-rep-kpi-label">Department Tasks</span>
                    <strong className="hr-rep-kpi-value">{deptAnalyticsData.tasksSummary?.total || 0} Tasks</strong>
                    <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 600 }}>
                      {deptAnalyticsData.tasksSummary?.completed || 0} Done &bull; {deptAnalyticsData.tasksSummary?.pending || 0} Pending
                    </span>
                  </div>

                  <div className="hr-rep-kpi-card slate">
                    <span className="hr-rep-kpi-label">Department Projects</span>
                    <strong className="hr-rep-kpi-value">{deptAnalyticsData.projectsSummary?.total || 0} Projects</strong>
                    <span style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: 600 }}>
                      {deptAnalyticsData.projectsSummary?.active || 0} Active Projects
                    </span>
                  </div>
                </div>

                {/* Department Staff Roster Table */}
                <div className="hr-rep-table-card">
                  <div className="hr-rep-card-header">
                    <h4>Department Staff Roster & Performance Overview</h4>
                    <small>{deptAnalyticsData.employeeRoster?.length || 0} Staff members in {deptAnalyticsData.departmentName}</small>
                  </div>

                  <div className="hr-rep-table-wrap">
                    <table className="hr-rep-table">
                      <thead>
                        <tr>
                          <th>Employee</th>
                          <th>Employee ID</th>
                          <th>Designation</th>
                          <th>Attendance Count</th>
                          <th>Leaves Taken</th>
                          <th>Last Net Salary</th>
                          <th>Performance</th>
                          <th>Assets</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(!deptAnalyticsData.employeeRoster || deptAnalyticsData.employeeRoster.length === 0) ? (
                          <tr><td colSpan="8" className="hr-rep-empty">No staff members assigned to {deptAnalyticsData.departmentName} yet.</td></tr>
                        ) : (
                          deptAnalyticsData.employeeRoster.map((s) => (
                            <tr key={s._id}>
                              <td>
                                <strong>{s.name}</strong>
                                <br />
                                <small style={{ color: '#64748b' }}>{s.email}</small>
                              </td>
                              <td><span className="hr-rep-code">{s.employeeCode}</span></td>
                              <td>{s.designation}</td>
                              <td>{s.attendanceCount} logs</td>
                              <td>{s.leavesCount} requests</td>
                              <td><strong>{formatINR(s.lastNetSalary)}</strong></td>
                              <td>
                                {s.performanceScore ? (
                                  <strong style={{ color: '#ea580c' }}>{Number(s.performanceScore).toFixed(1)} / 5.0</strong>
                                ) : '—'}
                              </td>
                              <td>{s.assignedAssetsCount} assigned</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WORKSPACE 10: EMPLOYEE 360° CONSOLIDATED DOSSIER
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === 'employee_360' && (
          <div className="hr-rep-workspace">
            {/* Employee Selector Bar */}
            <div className="hr-rep-dept-selector-bar">
              <label>
                <strong>Select Employee:</strong>
              </label>
              <select
                className="hr-rep-dept-select"
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
              >
                {employees.map((emp) => {
                  const name = emp.personalInfo?.fullName || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email;
                  const code = emp.jobDetails?.employeeId || `EMP-${String(emp._id).slice(-5).toUpperCase()}`;
                  const dept = emp.jobDetails?.department || emp.department || '—';
                  return (
                    <option key={emp._id} value={emp._id}>
                      {name} ({code}) — {dept}
                    </option>
                  );
                })}
              </select>
            </div>

            {emp360Loading ? (
              <div className="hr-rep-loading">
                <div className="hr-rep-spinner" />
                <p>Loading 360° dossier from MongoDB Atlas...</p>
              </div>
            ) : !employee360Data ? (
              <div className="hr-rep-empty">Select an employee to view their 360° dossier.</div>
            ) : (
              <>
                {/* Employee Profile Header Banner */}
                <div className="hr-rep-dossier-header-card">
                  <div className="hr-rep-dossier-avatar">
                    {initialsFor(employee360Data.profile.fullName, employee360Data.profile.email)}
                  </div>
                  <div className="hr-rep-dossier-meta">
                    <h3>{employee360Data.profile.fullName}</h3>
                    <div className="hr-rep-dossier-badges">
                      <span className="hr-rep-code">{employee360Data.profile.employeeId}</span>
                      <span className="hr-rep-pill dept">{employee360Data.profile.department}</span>
                      <span className="hr-rep-pill type">{employee360Data.profile.designation}</span>
                      <span className={`hr-rep-status-badge ${employee360Data.profile.isActive ? 'active' : 'inactive'}`}>
                        {employee360Data.profile.employmentStatus}
                      </span>
                    </div>
                    <p style={{ margin: '0.4rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      <strong>Email:</strong> {employee360Data.profile.email} • <strong>Phone:</strong> {employee360Data.profile.phone} •{' '}
                      <strong>Joined:</strong> {formatDate(employee360Data.profile.joiningDate)} • <strong>Manager:</strong> {employee360Data.profile.reportingManager}
                    </p>
                  </div>
                </div>

                {/* 6 Cross-Module Dossier KPI Summary Cards */}
                <div className="hr-rep-kpi-grid">
                  {/* Attendance Card */}
                  <div className="hr-rep-kpi-card emerald">
                    <span className="hr-rep-kpi-label">Attendance Rate</span>
                    <strong className="hr-rep-kpi-value">{employee360Data.attendanceSummary?.attendanceRatePercent || 0}%</strong>
                  </div>

                  {/* Leaves Card */}
                  <div className="hr-rep-kpi-card amber">
                    <span className="hr-rep-kpi-label">Leave Utilization</span>
                    <strong className="hr-rep-kpi-value">{employee360Data.leaveSummary?.approved || 0} Days Approved</strong>
                  </div>

                  {/* Compensation Card */}
                  <div className="hr-rep-kpi-card purple">
                    <span className="hr-rep-kpi-label">Base Compensation</span>
                    <strong className="hr-rep-kpi-value">{formatINR(employee360Data.payrollSummary?.baseSalary)}</strong>
                  </div>

                  {/* Performance Card */}
                  <div className="hr-rep-kpi-card orange">
                    <span className="hr-rep-kpi-label">Performance Rating</span>
                    <strong className="hr-rep-kpi-value">
                      {employee360Data.performanceSummary?.latestReview?.overallScore
                        ? `${Number(employee360Data.performanceSummary.latestReview.overallScore).toFixed(1)} / 5.0`
                        : '—'}
                    </strong>
                  </div>

                  {/* Document Card */}
                  <div className="hr-rep-kpi-card blue">
                    <span className="hr-rep-kpi-label">Documents Vault</span>
                    <strong className="hr-rep-kpi-value">{employee360Data.documentSummary?.verified || 0} Verified</strong>
                  </div>

                  {/* Assets Card */}
                  <div className="hr-rep-kpi-card cyan">
                    <span className="hr-rep-kpi-label">Assigned Hardware</span>
                    <strong className="hr-rep-kpi-value">{employee360Data.assetSummary?.assignedCount || 0} Assets</strong>
                  </div>

                  {/* Tasks Card */}
                  <div className="hr-rep-kpi-card emerald">
                    <span className="hr-rep-kpi-label">Assigned Tasks</span>
                    <strong className="hr-rep-kpi-value">{employee360Data.taskSummary?.total || 0} Tasks</strong>
                    <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 600 }}>
                      {employee360Data.taskSummary?.completed || 0} Done &bull; {employee360Data.taskSummary?.pending || 0} Pending
                    </span>
                  </div>

                  {/* Projects Card */}
                  <div className="hr-rep-kpi-card slate">
                    <span className="hr-rep-kpi-label">Allocated Projects</span>
                    <strong className="hr-rep-kpi-value">{employee360Data.projectSummary?.total || 0} Projects</strong>
                    <span style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: 600 }}>
                      {employee360Data.projectSummary?.active || 0} Active
                    </span>
                  </div>
                </div>

                {/* Detailed Sections Grid */}
                <div className="hr-rep-dossier-sections-grid">
                  {/* Assigned Assets Card */}
                  <div className="hr-rep-table-card">
                    <div className="hr-rep-card-header">
                      <h4>Corporate Hardware Allocated</h4>
                    </div>
                    {(!employee360Data.assetSummary?.assignedAssets || employee360Data.assetSummary.assignedAssets.length === 0) ? (
                      <div className="hr-rep-empty">No hardware currently allocated.</div>
                    ) : (
                      <div className="hr-rep-table-wrap">
                        <table className="hr-rep-table">
                          <thead>
                            <tr>
                              <th>Asset</th>
                              <th>Code</th>
                              <th>Category</th>
                              <th>Condition</th>
                              <th>Cost</th>
                            </tr>
                          </thead>
                          <tbody>
                            {employee360Data.assetSummary.assignedAssets.map((a) => (
                              <tr key={a._id}>
                                <td><strong>{a.assetName}</strong></td>
                                <td><span className="hr-rep-code">{a.assetCode}</span></td>
                                <td>{a.category}</td>
                                <td>{a.condition || 'Good'}</td>
                                <td>{formatINR(a.purchaseCost)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Document Repository Card */}
                  <div className="hr-rep-table-card">
                    <div className="hr-rep-card-header">
                      <h4>Credentials & Document Vault</h4>
                    </div>
                    {(!employee360Data.documentSummary?.documentsList || employee360Data.documentSummary.documentsList.length === 0) ? (
                      <div className="hr-rep-empty">No documents uploaded yet.</div>
                    ) : (
                      <div className="hr-rep-table-wrap">
                        <table className="hr-rep-table">
                          <thead>
                            <tr>
                              <th>Document Title</th>
                              <th>Category</th>
                              <th>Status</th>
                              <th>Uploaded</th>
                            </tr>
                          </thead>
                          <tbody>
                            {employee360Data.documentSummary.documentsList.map((d) => (
                              <tr key={d._id}>
                                <td><strong>{d.title || d.documentType}</strong></td>
                                <td>{d.category || 'General'}</td>
                                <td>
                                  <span className={`hr-rep-status-badge ${d.status === 'Verified' ? 'active' : 'yellow'}`}>
                                    {d.status}
                                  </span>
                                </td>
                                <td>{formatDate(d.createdAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Assigned Tasks Card */}
                  <div className="hr-rep-table-card">
                    <div className="hr-rep-card-header">
                      <h4>Assigned Tasks & Allocation</h4>
                      <small>{employee360Data.taskSummary?.total || 0} Total Tasks ({employee360Data.taskSummary?.completed || 0} Completed)</small>
                    </div>
                    {(!employee360Data.taskSummary?.assignedTasks || employee360Data.taskSummary.assignedTasks.length === 0) ? (
                      <div className="hr-rep-empty">No tasks currently assigned to this employee.</div>
                    ) : (
                      <div className="hr-rep-table-wrap">
                        <table className="hr-rep-table">
                          <thead>
                            <tr>
                              <th>Task Title</th>
                              <th>Priority</th>
                              <th>Status</th>
                              <th>Due Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {employee360Data.taskSummary.assignedTasks.map((t) => (
                              <tr key={t._id}>
                                <td><strong>{t.title}</strong></td>
                                <td>
                                  <span className={`hr-rep-status-badge ${t.priority === 'Urgent' || t.priority === 'High' ? 'inactive' : 'yellow'}`}>
                                    {t.priority || 'Medium'}
                                  </span>
                                </td>
                                <td>
                                  <span className={`hr-rep-status-badge ${t.status === 'Completed' ? 'active' : 'blue'}`}>
                                    {t.status || 'Pending'}
                                  </span>
                                </td>
                                <td>{formatDate(t.dueDate)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Allocated Projects Card */}
                  <div className="hr-rep-table-card">
                    <div className="hr-rep-card-header">
                      <h4>Allocated Projects Portfolio</h4>
                      <small>{employee360Data.projectSummary?.total || 0} Total Projects ({employee360Data.projectSummary?.active || 0} Active)</small>
                    </div>
                    {(!employee360Data.projectSummary?.assignedProjects || employee360Data.projectSummary.assignedProjects.length === 0) ? (
                      <div className="hr-rep-empty">No projects allocated to this employee yet.</div>
                    ) : (
                      <div className="hr-rep-table-wrap">
                        <table className="hr-rep-table">
                          <thead>
                            <tr>
                              <th>Project Name</th>
                              <th>Category</th>
                              <th>Status</th>
                              <th>Progress</th>
                            </tr>
                          </thead>
                          <tbody>
                            {employee360Data.projectSummary.assignedProjects.map((p) => (
                              <tr key={p._id}>
                                <td><strong>{p.name}</strong></td>
                                <td><span className="hr-rep-pill type">{p.category || 'Tech'}</span></td>
                                <td>
                                  <span className={`hr-rep-status-badge ${p.status === 'Completed' ? 'active' : 'blue'}`}>
                                    {p.status || 'Active'}
                                  </span>
                                </td>
                                <td>{p.progress || 0}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </UserLayout>
  );
}
