import React, { useEffect, useMemo, useState } from 'react';
import apiClient from '../../services/apiClient';
import AttendanceSuiteTabs from './AttendanceSuiteTabs';
import './AttendanceManagement.css';

const message = (error) => error.response?.data?.message || 'Unable to process request.';
const showTime = (value) => (value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');
const showHours = (mins) => (mins != null && mins > 0 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : '—');
const toLocalISO = (date) => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const getEmployeeName = (u, record) => {
  const emp = u || record?.employee;
  if (record?.employeeName && record.employeeName !== 'Unknown Employee') return record.employeeName;
  if (!emp) return record?.isOrphaned ? (record?.employeeName || 'Former Employee') : '—';
  if (typeof emp === 'string') return emp;
  if (emp.name) return emp.name;
  const name = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
  if (name) return name;
  if (emp.personalInfo?.fullName) return emp.personalInfo.fullName;
  if (emp.email) return emp.email.split('@')[0];
  return record?.employeeName && record.employeeName !== 'Unknown Employee' ? record.employeeName : (record?.isOrphaned ? 'Former Employee' : '—');
};

const EMPLOYEE_TABS = [
  { key: 'daily', label: 'Daily Attendance' },
  { key: 'calendar', label: 'Attendance Calendar' },
  { key: 'regularization', label: 'Regularization' },
  { key: 'shifts', label: 'Shift Management' },
  { key: 'policies', label: 'Attendance Policies' },
  { key: 'holidays', label: 'Holiday Management' },
  { key: 'overtime', label: 'Overtime Tracking' },
  { key: 'reports', label: 'Attendance Reports' },
  { key: 'audit', label: 'Audit History' },
];

export default function AttendanceManagement({ Layout, title = "Attendance Management" }) {
  // Main Toggle: 'Employee' vs 'Training'
  const [attendanceType, setAttendanceType] = useState('Employee');

  /* ─────────────────────────────────────────────────────────────
     EMPLOYEE ATTENDANCE STATE & LOGIC
  ───────────────────────────────────────────────────────────── */
  const [activeTab, setActiveTab] = useState('daily');
  const [records, setRecords] = useState([]);
  const [date, setDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Company-wide & Scoped Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [employeeFilter, setEmployeeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [workModeFilter, setWorkModeFilter] = useState('All');
  const [missingPunchOnly, setMissingPunchOnly] = useState(false);

  // Suite Data States (real MongoDB Atlas)
  const [users, setUsers] = useState([]);
  const [rosterMeta, setRosterMeta] = useState({
    accessMode: 'company',
    canManageConfig: true,
    canApprove: true,
    departments: [],
  });
  const [summaryStats, setSummaryStats] = useState({
    date: new Date().toISOString().slice(0, 10),
    totalEmployees: 0,
    present: 0,
    absent: 0,
    late: 0,
    halfDay: 0,
    onLeave: 0,
    workFromHome: 0,
    pendingRegularization: 0,
    missingPunches: 0,
    totalOvertimeMinutes: 0,
    departmentBreakdown: [],
  });
  const [calendarMonth, setCalendarMonth] = useState(new Date().toISOString().slice(0, 7));
  const [calendarData, setCalendarData] = useState(null);
  const [regularizations, setRegularizations] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [policies, setPolicies] = useState(null);
  const [holidays, setHolidays] = useState([]);
  const [holidayYear, setHolidayYear] = useState(new Date().getFullYear());
  const [overtimeRecords, setOvertimeRecords] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Modals: Mark/Edit + Employee History Drawer
  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [formData, setFormData] = useState({ id: '', user: '', date: '', checkIn: '', checkOut: '', status: 'Present', workMode: 'Office', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [historyModalEmployee, setHistoryModalEmployee] = useState(null);
  const [historyRecords, setHistoryRecords] = useState([]);

  const loadRoster = async () => {
    try {
      const response = await apiClient.get('/attendance/roster');
      const data = response.data?.data || {};
      setUsers(data.employees || []);
      setRosterMeta({
        accessMode: data.accessMode || 'company',
        canManageConfig: Boolean(data.canManageConfig),
        canApprove: Boolean(data.canApprove),
        departments: data.departments || [],
      });
    } catch (e) {
      console.error('Failed to load attendance roster', e);
    }
  };

  const loadSummary = async () => {
    try {
      const params = {};
      if (date) params.date = date;
      if (departmentFilter && departmentFilter !== 'All') params.department = departmentFilter;
      const res = await apiClient.get('/attendance/summary', { params });
      if (res.data?.data) setSummaryStats(res.data.data);
    } catch (e) {
      console.error('Failed to load attendance summary', e);
    }
  };

  const loadEmployeeAttendance = async () => {
    setLoading(true);
    try {
      const params = {};
      if (date) params.date = date;
      else if (monthFilter) params.month = monthFilter;
      if (departmentFilter && departmentFilter !== 'All') params.department = departmentFilter;
      if (employeeFilter && employeeFilter !== 'All') params.user = employeeFilter;
      if (workModeFilter && workModeFilter !== 'All') params.workMode = workModeFilter;
      if (missingPunchOnly) params.missingPunch = 'true';

      const response = await apiClient.get('/attendance', { params });
      setRecords(response.data?.data || []);
      setError('');
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  };

  const loadTabData = async (tabKey) => {
    if (tabKey === 'daily') return;
    setTabLoading(true);
    try {
      if (tabKey === 'calendar') {
        const res = await apiClient.get('/attendance/calendar', {
          params: {
            month: calendarMonth,
            department: departmentFilter !== 'All' ? departmentFilter : undefined,
          },
        });
        setCalendarData(res.data?.data || null);
      } else if (tabKey === 'regularization') {
        const res = await apiClient.get('/attendance/regularizations', {
          params: { department: departmentFilter !== 'All' ? departmentFilter : undefined },
        });
        setRegularizations(res.data?.data || []);
      } else if (tabKey === 'shifts') {
        const res = await apiClient.get('/attendance/shifts');
        setShifts(res.data?.data || []);
      } else if (tabKey === 'policies') {
        const res = await apiClient.get('/attendance/policies');
        setPolicies(res.data?.data || null);
      } else if (tabKey === 'holidays') {
        const res = await apiClient.get('/attendance/holidays', { params: { year: holidayYear } });
        setHolidays(res.data?.data || []);
      } else if (tabKey === 'overtime') {
        const res = await apiClient.get('/attendance/overtime', {
          params: {
            month: monthFilter || undefined,
            department: departmentFilter !== 'All' ? departmentFilter : undefined,
          },
        });
        setOvertimeRecords(res.data?.data || []);
      } else if (tabKey === 'reports') {
        await Promise.all([loadSummary(), loadEmployeeAttendance()]);
      } else if (tabKey === 'audit') {
        const res = await apiClient.get('/attendance/audit-history', {
          params: { department: departmentFilter !== 'All' ? departmentFilter : undefined },
        });
        setAuditLogs(res.data?.data || []);
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setTabLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, []);

  useEffect(() => {
    if (attendanceType === 'Employee') {
      loadSummary();
      loadEmployeeAttendance();
    }
  }, [date, monthFilter, departmentFilter, employeeFilter, workModeFilter, missingPunchOnly, attendanceType]);

  useEffect(() => {
    if (attendanceType === 'Employee' && activeTab !== 'daily') {
      loadTabData(activeTab);
    }
  }, [activeTab, calendarMonth, holidayYear, departmentFilter, attendanceType]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      const name = getEmployeeName(r.user, r).toLowerCase();
      const email = (r.user?.email || r.employee?.email || '').toLowerCase();
      const dept = (r.department || r.user?.department || '').toLowerCase();
      const q = searchQuery.toLowerCase();
      const matchesSearch = !q || name.includes(q) || email.includes(q) || dept.includes(q);
      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Work From Home' ? r.workMode === 'WFH' : r.status === statusFilter);
      return matchesSearch && matchesStatus;
    });
  }, [records, searchQuery, statusFilter]);

  const openModal = (record = null) => {
    setError('');
    if (record) {
      setIsEdit(true);
      setFormData({
        id: record._id,
        user: record.user?._id || '',
        date: record.date,
        checkIn: record.checkIn ? toLocalISO(record.checkIn) : '',
        checkOut: record.checkOut ? toLocalISO(record.checkOut) : '',
        status: record.status,
        workMode: record.workMode || 'Office',
        notes: record.notes || '',
      });
    } else {
      setIsEdit(false);
      const dStr = date || new Date().toISOString().slice(0, 10);
      setFormData({
        id: '',
        user: employeeFilter !== 'All' ? employeeFilter : '',
        date: dStr,
        checkIn: `${dStr}T09:30`,
        checkOut: '',
        status: 'Present',
        workMode: 'Office',
        notes: '',
      });
    }
    setShowModal(true);
  };

  const openEmployeeHistory = async (record) => {
    const empId = record?.user?._id || record?.employeeId;
    if (!empId) return;
    setHistoryModalEmployee({
      _id: empId,
      name: getEmployeeName(record.user, record),
      department: record.department || record.user?.department || '—',
    });
    try {
      const res = await apiClient.get('/attendance', { params: { user: empId } });
      setHistoryRecords(res.data?.data || []);
    } catch (err) {
      setError(message(err));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        ...formData,
        checkIn: formData.checkIn ? new Date(formData.checkIn).toISOString() : undefined,
        checkOut: formData.checkOut ? new Date(formData.checkOut).toISOString() : undefined,
      };
      if (!payload.checkOut) delete payload.checkOut;
      if (isEdit) {
        await apiClient.put(`/attendance/${payload.id}`, payload);
        setSuccessMsg('Attendance updated and audit entry recorded.');
      } else {
        await apiClient.post('/attendance', { ...payload, manual: true });
        setSuccessMsg('Manual attendance created in MongoDB.');
      }
      setShowModal(false);
      await Promise.all([loadEmployeeAttendance(), loadSummary()]);
    } catch (err) {
      setError(message(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Archive this attendance record? (Audit history will remain preserved in MongoDB.)')) return;
    try {
      await apiClient.delete(`/attendance/${id}`);
      setSuccessMsg('Attendance archived safely.');
      await Promise.all([loadEmployeeAttendance(), loadSummary()]);
    } catch (err) {
      setError(message(err));
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      await apiClient.put(`/attendance/${id}`, { status: newStatus, reason: `Quick status update to ${newStatus}` });
      setSuccessMsg(`Attendance status updated to ${newStatus}.`);
      await Promise.all([loadEmployeeAttendance(), loadSummary()]);
    } catch (err) {
      setError(message(err));
    }
  };


  /* ─────────────────────────────────────────────────────────────
     TRAINING ATTENDANCE STATE & LOGIC (REAL MONGODB PERSISTENCE)
  ───────────────────────────────────────────────────────────── */
  const [trainingPrograms, setTrainingPrograms] = useState([]);
  const [selectedTraining, setSelectedTraining] = useState('All');
  const [trainingSessions, setTrainingSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState('All');
  const [trainingAssignments, setTrainingAssignments] = useState([]);
  const [trainingAttendanceRecords, setTrainingAttendanceRecords] = useState([]);
  
  // Training Filters
  const [trainingStatusFilter, setTrainingStatusFilter] = useState('All');
  const [trainingSearchQuery, setTrainingSearchQuery] = useState('');
  const [trainingDate, setTrainingDate] = useState('');

  // Training Mark Modal State
  const [showTrainingModal, setShowTrainingModal] = useState(false);
  const [isTrainingEdit, setIsTrainingEdit] = useState(false);
  const [trainingFormData, setTrainingFormData] = useState({
    id: '',
    program: '',
    session: '',
    date: new Date().toISOString().slice(0, 10),
    remarks: ''
  });
  const [traineeRows, setTraineeRows] = useState([]);
  const [trainingSubmitting, setTrainingSubmitting] = useState(false);

  const loadTrainingData = async () => {
    setLoading(true);
    try {
      const [progsRes, sessRes, assignRes, attRes] = await Promise.all([
        apiClient.get('/training/programs').catch(() => ({ data: { data: [] } })),
        apiClient.get('/training/sessions').catch(() => ({ data: { data: [] } })),
        apiClient.get('/training/assignments').catch(() => ({ data: { data: [] } })),
        apiClient.get('/training/attendance').catch(() => ({ data: { data: [] } }))
      ]);
      setTrainingPrograms(progsRes.data?.data || []);
      setTrainingSessions(sessRes.data?.data || []);
      setTrainingAssignments(assignRes.data?.data || []);
      setTrainingAttendanceRecords(attRes.data?.data || []);
      setError('');
    } catch (e) {
      console.error('Failed to load training data', e);
      setError(message(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (attendanceType === 'Training') {
      loadTrainingData();
    }
  }, [attendanceType]);

  // Dynamic Sessions based on selected Training Program
  const availableSessions = useMemo(() => {
    if (selectedTraining === 'All' || !selectedTraining) return trainingSessions;
    return trainingSessions.filter((s) => {
      const pId = typeof s.program === 'object' ? s.program?._id : s.program;
      return pId === selectedTraining;
    });
  }, [trainingSessions, selectedTraining]);

  // Dynamic Assignments / Trainees based on selected Training Program
  const availableAssignments = useMemo(() => {
    if (selectedTraining === 'All' || !selectedTraining) return trainingAssignments;
    return trainingAssignments.filter((a) => {
      const pId = typeof a.program === 'object' ? a.program?._id : a.program;
      return pId === selectedTraining;
    });
  }, [trainingAssignments, selectedTraining]);

  // Filtered Training Attendance Records for display table
  const filteredTrainingRecords = useMemo(() => {
    return trainingAttendanceRecords.filter((r) => {
      // Program filter
      if (selectedTraining !== 'All' && selectedTraining) {
        const progId = r.session?.program?._id || r.session?.program;
        if (progId !== selectedTraining) return false;
      }
      // Session filter
      if (selectedSession !== 'All' && selectedSession) {
        const sessId = r.session?._id || r.session;
        if (sessId !== selectedSession) return false;
      }
      // Status filter
      if (trainingStatusFilter !== 'All' && r.status !== trainingStatusFilter) return false;
      // Date filter
      if (trainingDate) {
        const rDate = r.date ? new Date(r.date).toISOString().slice(0, 10) : '';
        if (rDate !== trainingDate) return false;
      }
      // Search Query
      if (trainingSearchQuery) {
        const empName = getEmployeeName(r.employee).toLowerCase();
        const empEmail = r.employee?.email ? r.employee.email.toLowerCase() : '';
        const q = trainingSearchQuery.toLowerCase();
        if (!empName.includes(q) && !empEmail.includes(q)) return false;
      }
      return true;
    });
  }, [trainingAttendanceRecords, selectedTraining, selectedSession, trainingStatusFilter, trainingDate, trainingSearchQuery]);

  // Training Dynamic Attendance Summary (KPIs)
  const trainingSummary = useMemo(() => {
    const assignedEmpIds = new Set(availableAssignments.map((a) => a.employee?._id || a.employee).filter(Boolean));
    const totalTrainees = assignedEmpIds.size || (availableAssignments.length > 0 ? availableAssignments.length : users.length);
    
    const present = filteredTrainingRecords.filter((x) => x.status === 'Present').length;
    const late = filteredTrainingRecords.filter((x) => x.status === 'Late').length;
    const absent = filteredTrainingRecords.filter((x) => x.status === 'Absent').length;
    const leave = filteredTrainingRecords.filter((x) => x.status === 'Half Day' || x.status === 'Leave' || x.status === 'Excused').length;
    
    const pct = totalTrainees > 0 
      ? Math.min(100, Math.round(((present + late) / totalTrainees) * 100))
      : (filteredTrainingRecords.length > 0 ? Math.round(((present + late) / filteredTrainingRecords.length) * 100) : 0);

    return {
      totalTrainees,
      present,
      late,
      absent,
      leave,
      pct
    };
  }, [availableAssignments, filteredTrainingRecords, users]);

  // Open Training Mark Attendance Modal
  const openTrainingModal = (record = null) => {
    setError('');
    if (record) {
      setIsTrainingEdit(true);
      const progId = record.session?.program?._id || record.session?.program || '';
      const sessId = record.session?._id || record.session || '';
      setTrainingFormData({
        id: record._id,
        program: progId,
        session: sessId,
        date: record.date ? new Date(record.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
        remarks: record.remarks || ''
      });
      setTraineeRows([{
        employee: record.employee?._id || record.employee,
        name: getEmployeeName(record.employee),
        email: record.employee?.email || '',
        status: record.status || 'Present',
        checkIn: record.checkIn || '09:00',
        checkOut: record.checkOut || '17:00',
        remarks: record.remarks || ''
      }]);
    } else {
      setIsTrainingEdit(false);
      const firstProg = selectedTraining !== 'All' ? selectedTraining : (trainingPrograms[0]?._id || '');
      const progSessions = trainingSessions.filter((s) => (s.program?._id || s.program) === firstProg);
      const firstSess = selectedSession !== 'All' ? selectedSession : (progSessions[0]?._id || trainingSessions[0]?._id || '');
      
      setTrainingFormData({
        id: '',
        program: firstProg,
        session: firstSess,
        date: new Date().toISOString().slice(0, 10),
        remarks: ''
      });

      // Load Trainees assigned to firstProg or all employees
      populateTraineeRows(firstProg);
    }
    setShowTrainingModal(true);
  };

  const populateTraineeRows = (progId) => {
    let assigned = trainingAssignments;
    if (progId && progId !== 'All') {
      assigned = trainingAssignments.filter((a) => (a.program?._id || a.program) === progId);
    }

    if (assigned.length > 0) {
      const rows = assigned.map((a) => {
        const emp = a.employee;
        return {
          employee: emp?._id || emp,
          name: getEmployeeName(emp),
          email: emp?.email || '',
          status: 'Present',
          checkIn: '09:00',
          checkOut: '17:00',
          remarks: ''
        };
      });
      setTraineeRows(rows);
    } else {
      // Fallback to active users
      const rows = users.map((u) => ({
        employee: u._id,
        name: getEmployeeName(u),
        email: u.email || '',
        status: 'Present',
        checkIn: '09:00',
        checkOut: '17:00',
        remarks: ''
      }));
      setTraineeRows(rows);
    }
  };

  const handleProgramSelectInModal = (progId) => {
    const progSessions = trainingSessions.filter((s) => (s.program?._id || s.program) === progId);
    setTrainingFormData({
      ...trainingFormData,
      program: progId,
      session: progSessions[0]?._id || ''
    });
    populateTraineeRows(progId);
  };

  const handleMarkAllPresent = () => {
    setTraineeRows((prev) => prev.map((r) => ({ ...r, status: 'Present' })));
  };

  const handleTrainingSubmit = async (e) => {
    e.preventDefault();
    setTrainingSubmitting(true);
    setError('');

    try {
      if (!trainingFormData.session) throw new Error('Please select a Training Session');
      if (!traineeRows || traineeRows.length === 0) throw new Error('No trainees available to mark attendance');

      if (isTrainingEdit && trainingFormData.id) {
        // Update single record
        const singleRow = traineeRows[0];
        await apiClient.put(`/training/attendance/${trainingFormData.id}`, {
          session: trainingFormData.session,
          employee: singleRow.employee,
          date: trainingFormData.date,
          status: singleRow.status,
          checkIn: singleRow.checkIn,
          checkOut: singleRow.checkOut,
          remarks: singleRow.remarks
        });
      } else {
        // Bulk upsert records to prevent duplicates for (session, employee)
        const payloadRecords = traineeRows.map((r) => ({
          employee: r.employee,
          date: trainingFormData.date,
          status: r.status,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          remarks: r.remarks
        }));

        await apiClient.post('/training/attendance', {
          session: trainingFormData.session,
          records: payloadRecords
        });
      }

      setShowTrainingModal(false);
      loadTrainingData();
    } catch (err) {
      setError(message(err));
    } finally {
      setTrainingSubmitting(false);
    }
  };

  const handleTrainingStatusChange = async (id, newStatus) => {
    try {
      await apiClient.put(`/training/attendance/${id}`, { status: newStatus });
      loadTrainingData();
    } catch (err) {
      alert(message(err));
    }
  };

  const handleTrainingDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this training attendance record?')) return;
    try {
      await apiClient.delete(`/training/attendance/${id}`);
      loadTrainingData();
    } catch (err) {
      alert(message(err));
    }
  };

  /* ─────────────────────────────────────────────────────────────
     RENDER CONTENT: UNIFIED DUAL-MODE PAGE
  ───────────────────────────────────────────────────────────── */
  const content = (
    <div className="admin-page att-management-page">
      {/* Top Page Header */}
      <div className="admin-page-header att-page-header">
        <div className="att-header-left">
          <h2 className="att-page-title">{title}</h2>
        </div>

        <div className="att-header-actions">
          <div className="att-type-toggle">
            <span className="att-type-label">Attendance Type:</span>
            <select
              value={attendanceType}
              onChange={(e) => setAttendanceType(e.target.value)}
              className="att-type-select"
            >
              <option value="Employee">Employee Attendance</option>
              <option value="Training">Training Attendance</option>
            </select>
          </div>

          {attendanceType === 'Employee' ? (
            <button className="att-btn att-btn-primary att-btn-mark" onClick={() => openModal()}>
              + Mark Attendance
            </button>
          ) : (
            <button className="att-btn att-btn-primary att-btn-mark" onClick={() => openTrainingModal()}>
              + Mark Training Attendance
            </button>
          )}
        </div>
      </div>

      {error && !showModal && !showTrainingModal && (
        <div className="admin-resource-message error" style={{ marginBottom: '1rem' }}>{error}</div>
      )}
      {successMsg && (
        <div className="admin-resource-message success" style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>&times;</button>
        </div>
      )}

      {/* 2. Dynamic Summary Cards (KPIs) — Placed BEFORE Search/Filters */}
      {attendanceType === 'Employee' ? (
        <div className="att-overview-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <h3 className="att-overview-title" style={{ margin: 0 }}>
              Company-wide Attendance Overview ({summaryStats.date})
              {rosterMeta.accessMode === 'department' && ' — Department Scoped'}
            </h3>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {summaryStats.missingPunches > 0 && (
                <button
                  type="button"
                  className={`att-alert-pill ${missingPunchOnly ? 'active' : ''}`}
                  onClick={() => { setActiveTab('daily'); setMissingPunchOnly((v) => !v); }}
                >
                  ⚠ Missing Punches: {summaryStats.missingPunches}
                </button>
              )}
              <button
                type="button"
                className="att-alert-pill ot"
                onClick={() => setActiveTab('overtime')}
              >
                ⏱ Overtime Logged: {showHours(summaryStats.totalOvertimeMinutes)}
              </button>
            </div>
          </div>

          <div className="att-kpi-grid att-kpi-grid-8">
            <div className="att-kpi-card slate">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Total Employees</span>
                <strong className="att-kpi-value">{summaryStats.totalEmployees}</strong>
              </div>
            </div>

            <div className="att-kpi-card green">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Present</span>
                <strong className="att-kpi-value">{summaryStats.present}</strong>
              </div>
            </div>

            <div className="att-kpi-card red">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Absent</span>
                <strong className="att-kpi-value">{summaryStats.absent}</strong>
              </div>
            </div>

            <div className="att-kpi-card amber">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Late</span>
                <strong className="att-kpi-value">{summaryStats.late}</strong>
              </div>
            </div>

            <div className="att-kpi-card blue">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Half Day</span>
                <strong className="att-kpi-value">{summaryStats.halfDay}</strong>
              </div>
            </div>

            <div className="att-kpi-card indigo">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">On Leave</span>
                <strong className="att-kpi-value">{summaryStats.onLeave}</strong>
              </div>
            </div>

            <div className="att-kpi-card purple">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Work From Home</span>
                <strong className="att-kpi-value">{summaryStats.workFromHome}</strong>
              </div>
            </div>

            <div className="att-kpi-card orange" style={{ cursor: 'pointer' }} onClick={() => setActiveTab('regularization')}>
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /></svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Pending Regularization</span>
                <strong className="att-kpi-value">{summaryStats.pendingRegularization}</strong>
              </div>
            </div>
          </div>

          {/* 9 Workspace Tabs */}
          <div className="att-tabs-bar" role="tablist">
            {EMPLOYEE_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={activeTab === t.key}
                className={`att-tab-btn ${activeTab === t.key ? 'active' : ''}`}
                onClick={() => setActiveTab(t.key)}
              >
                {t.label}
                {t.key === 'regularization' && summaryStats.pendingRegularization > 0 && (
                  <span className="att-tab-count">{summaryStats.pendingRegularization}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="att-overview-panel">
          <h3 className="att-overview-title">Training Attendance Summary & KPIs</h3>
          <div className="att-kpi-grid training-grid">
            <div className="att-kpi-card blue">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Total Trainees</span>
                <strong className="att-kpi-value">{trainingSummary.totalTrainees}</strong>
              </div>
            </div>

            <div className="att-kpi-card green">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Present</span>
                <strong className="att-kpi-value">{trainingSummary.present}</strong>
              </div>
            </div>

            <div className="att-kpi-card amber">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Late</span>
                <strong className="att-kpi-value">{trainingSummary.late}</strong>
              </div>
            </div>

            <div className="att-kpi-card red">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Absent</span>
                <strong className="att-kpi-value">{trainingSummary.absent}</strong>
              </div>
            </div>

            <div className="att-kpi-card purple">
              <div className="att-kpi-icon-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </div>
              <div className="att-kpi-body">
                <span className="att-kpi-label">Attendance Rate</span>
                <strong className="att-kpi-value">{trainingSummary.pct}%</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Search & Filter Bar — Placed AFTER KPI cards */}
      {attendanceType === 'Employee' ? (
        activeTab === 'daily' && (
          <>
            {/* Department-wise Analytics Filter Strip */}
            {(summaryStats.departmentBreakdown || []).length > 0 && (
              <div className="att-dept-strip">
                <button
                  type="button"
                  className={`att-dept-chip ${departmentFilter === 'All' ? 'active' : ''}`}
                  onClick={() => setDepartmentFilter('All')}
                >
                  All Departments ({summaryStats.totalEmployees})
                </button>
                {(summaryStats.departmentBreakdown || []).map((d) => (
                  <button
                    key={d.department}
                    type="button"
                    className={`att-dept-chip ${departmentFilter === d.department ? 'active' : ''}`}
                    onClick={() => setDepartmentFilter(d.department)}
                  >
                    {d.department}: {d.present + d.late + d.halfDay}/{d.totalEmployees}
                  </button>
                ))}
              </div>
            )}

            <div className="att-filter-bar">
              <input
                type="text"
                placeholder="Search employee, email, department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="att-input att-search-input"
              />
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="att-input att-select-input"
              >
                <option value="All">All Departments</option>
                {(rosterMeta.departments || []).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className="att-input att-select-input"
              >
                <option value="All">All Employees</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>{u.name || `${u.firstName} ${u.lastName}`}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="att-input att-select-input"
              >
                <option value="All">All Status</option>
                <option value="Present">Present</option>
                <option value="Absent">Absent</option>
                <option value="Late">Late</option>
                <option value="Half Day">Half Day</option>
                <option value="Work From Home">Work From Home</option>
              </select>
              <select
                value={workModeFilter}
                onChange={(e) => setWorkModeFilter(e.target.value)}
                className="att-input att-select-input"
              >
                <option value="All">All Modes</option>
                <option value="Office">Office</option>
                <option value="WFH">WFH</option>
                <option value="Field">Field</option>
              </select>
              <input
                type="date"
                value={date}
                onChange={(e) => { setDate(e.target.value); if (e.target.value) setMonthFilter(''); }}
                className="att-input att-date-input"
                title="Filter by Date"
              />
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => { setMonthFilter(e.target.value); if (e.target.value) setDate(''); }}
                className="att-input att-date-input"
                title="Filter by Month"
              />
              {(date || monthFilter || departmentFilter !== 'All' || employeeFilter !== 'All' || statusFilter !== 'All' || workModeFilter !== 'All' || missingPunchOnly || searchQuery) && (
                <button
                  type="button"
                  className="att-btn-sm att-btn-outline"
                  onClick={() => {
                    setDate('');
                    setMonthFilter('');
                    setDepartmentFilter('All');
                    setEmployeeFilter('All');
                    setStatusFilter('All');
                    setWorkModeFilter('All');
                    setMissingPunchOnly(false);
                    setSearchQuery('');
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>
          </>
        )
      ) : (
        <div className="att-filter-bar">
          <select
            value={selectedTraining}
            onChange={(e) => {
              setSelectedTraining(e.target.value);
              setSelectedSession('All');
            }}
            className="att-input att-select-input"
          >
            <option value="All">All Trainings</option>
            {trainingPrograms.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>

          <select
            value={selectedSession}
            onChange={(e) => setSelectedSession(e.target.value)}
            className="att-input att-select-input"
          >
            <option value="All">All Sessions</option>
            {availableSessions.map((s) => (
              <option key={s._id} value={s._id}>{s.sessionTitle}</option>
            ))}
          </select>

          <select
            value={trainingStatusFilter}
            onChange={(e) => setTrainingStatusFilter(e.target.value)}
            className="att-input att-select-input"
          >
            <option value="All">All Status</option>
            <option value="Present">Present</option>
            <option value="Late">Late</option>
            <option value="Absent">Absent</option>
            <option value="Half Day">Half Day</option>
            <option value="Leave">Leave</option>
            <option value="Excused">Excused</option>
          </select>

          <input
            type="text"
            placeholder="Search trainee..."
            value={trainingSearchQuery}
            onChange={(e) => setTrainingSearchQuery(e.target.value)}
            className="att-input att-search-input"
          />
        </div>
      )}

      {/* Dynamic Data Table */}
      {attendanceType === 'Employee' ? (
        activeTab === 'daily' ? (
          <div className="attendance-table admin-card">
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Shift</th>
                  <th>Date</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                  <th>Hours / Mode</th>
                  <th>Status</th>
                  <th className="att-th-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="9" style={{ textAlign: 'center', padding: '2rem' }}>Loading attendance records...</td></tr>
                ) : filteredRecords.length ? (
                  filteredRecords.map((record) => (
                    <tr key={record._id}>
                      <td>
                        <strong>{getEmployeeName(record.user, record)}</strong>
                        {record.user?.email && <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{record.user.email}</div>}
                      </td>
                      <td><span className="att-badge-neutral">{record.department || record.user?.department || '—'}</span></td>
                      <td style={{ fontSize: '0.78rem', color: '#475569' }}>{record.shift?.name || 'Standard'}</td>
                      <td>{record.date}</td>
                      <td>{showTime(record.checkIn)}</td>
                      <td>{showTime(record.checkOut)}</td>
                      <td>
                        <div>{showHours(record.totalWorkingMinutes)}</div>
                        <div style={{ display: 'flex', gap: '4px', marginTop: '2px', flexWrap: 'wrap' }}>
                          {record.workMode === 'WFH' && <span className="att-badge-purple">WFH</span>}
                          {record.overtimeMinutes > 0 && <span className="att-badge-orange">+{showHours(record.overtimeMinutes)} OT</span>}
                          {record.lateMinutes > 0 && <span className="att-badge-amber">{record.lateMinutes}m late</span>}
                        </div>
                      </td>
                      <td>
                        <select
                          className={`att-status-select ${record.status.toLowerCase().replace(' ', '-')}`}
                          value={record.status}
                          onChange={(e) => handleStatusChange(record._id, e.target.value)}
                        >
                          <option value="Present">Present</option>
                          <option value="Absent">Absent</option>
                          <option value="Late">Late</option>
                          <option value="Half Day">Half Day</option>
                        </select>
                      </td>
                      <td className="att-td-actions">
                        <div className="att-actions">
                          <button type="button" className="att-btn-sm" onClick={() => openModal(record)}>Edit</button>
                          <button type="button" className="att-btn-sm att-btn-outline" onClick={() => openEmployeeHistory(record)}>History</button>
                          {rosterMeta.accessMode === 'company' && (
                            <button type="button" className="att-btn-sm att-btn-danger" onClick={() => handleDelete(record._id)}>Archive</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan="9" style={{ textAlign: 'center', padding: '2rem' }}>No attendance records found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <AttendanceSuiteTabs
            activeTab={activeTab}
            rosterMeta={rosterMeta}
            users={users}
            records={records}
            summaryStats={summaryStats}
            calendarData={calendarData}
            calendarMonth={calendarMonth}
            setCalendarMonth={setCalendarMonth}
            regularizations={regularizations}
            shifts={shifts}
            policies={policies}
            setPolicies={setPolicies}
            holidays={holidays}
            holidayYear={holidayYear}
            setHolidayYear={setHolidayYear}
            overtimeRecords={overtimeRecords}
            auditLogs={auditLogs}
            tabLoading={tabLoading}
            onJumpToDate={(dStr) => {
              setMonthFilter('');
              setDate(dStr);
              setActiveTab('daily');
            }}
            onRefreshTab={loadTabData}
            onRefreshSummaryAndList={() => Promise.all([loadSummary(), loadEmployeeAttendance()])}
            setGlobalError={setError}
            setGlobalSuccess={setSuccessMsg}
          />
        )
      ) : (
        <div className="attendance-table admin-card">
          <table>
            <thead>
              <tr>
                <th>Trainee</th>
                <th>Training Program</th>
                <th>Session</th>
                <th>Date</th>
                <th>Check In</th>
                <th>Check Out</th>
                <th>Status</th>
                <th className="att-th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="8" style={{textAlign:'center', padding: '2rem'}}>Loading training attendance records...</td></tr>
              ) : filteredTrainingRecords.length ? (
                filteredTrainingRecords.map((record) => (
                  <tr key={record._id}>
                    <td>
                      <div>
                        <strong>{getEmployeeName(record.employee)}</strong>
                        {record.employee?.email && <div style={{ fontSize: '0.725rem', color: '#64748b' }}>{record.employee.email}</div>}
                      </div>
                    </td>
                    <td>{record.session?.program?.name || record.session?.course?.title || 'Training'}</td>
                    <td>{record.session?.sessionTitle || 'Session'}</td>
                    <td>{record.date ? new Date(record.date).toLocaleDateString() : '—'}</td>
                    <td>{record.checkIn || '09:00'}</td>
                    <td>{record.checkOut || '17:00'}</td>
                    <td>
                      <select 
                        className={`att-status-select ${(record.status || 'Present').toLowerCase().replace(' ', '-')}`}
                        value={record.status || 'Present'}
                        onChange={(e) => handleTrainingStatusChange(record._id, e.target.value)}
                      >
                        <option value="Present">Present</option>
                        <option value="Late">Late</option>
                        <option value="Absent">Absent</option>
                        <option value="Half Day">Half Day</option>
                        <option value="Leave">Leave</option>
                        <option value="Excused">Excused</option>
                      </select>
                    </td>
                    <td className="att-td-actions">
                      <div className="att-actions">
                        <button className="att-btn-sm" onClick={() => openTrainingModal(record)}>Edit</button>
                        <button className="att-btn-sm att-btn-danger" onClick={() => handleTrainingDelete(record._id)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="8" style={{textAlign:'center', padding: '2rem'}}>No training attendance records found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* EMPLOYEE ATTENDANCE MODAL (PRESERVED) */}
      {showModal && (
        <div className="att-modal-overlay">
          <div className="att-modal">
            <h3>{isEdit ? 'Edit Attendance' : 'Mark Attendance'}</h3>
            {error && <div className="admin-resource-message error" style={{ marginBottom: '1rem' }}>{error}</div>}
            <form onSubmit={handleSubmit}>
              <div className="att-form-group">
                <label>Employee</label>
                <select 
                  value={formData.user} 
                  onChange={e => setFormData({...formData, user: e.target.value})}
                  disabled={isEdit}
                  required
                >
                  <option value="">Select Employee</option>
                  {users.map(u => (
                    <option key={u._id} value={u._id}>{u.name || `${u.firstName} ${u.lastName}`} ({u.department || 'General'})</option>
                  ))}
                </select>
              </div>
              <div className="att-form-group">
                <label>Date</label>
                <input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} disabled={isEdit} required />
              </div>
              <div className="att-form-group">
                <label>Check In</label>
                <input type="datetime-local" value={formData.checkIn} onChange={e => setFormData({...formData, checkIn: e.target.value})} required />
              </div>
              <div className="att-form-group">
                <label>Check Out (Optional)</label>
                <input type="datetime-local" value={formData.checkOut} onChange={e => setFormData({...formData, checkOut: e.target.value})} />
              </div>
              <div className="att-form-group">
                <label>Status</label>
                <select value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})} required>
                  <option value="Present">Present</option>
                  <option value="Absent">Absent</option>
                  <option value="Late">Late</option>
                  <option value="Half Day">Half Day</option>
                </select>
              </div>
              <div className="att-form-group">
                <label>Work Mode</label>
                <select value={formData.workMode || 'Office'} onChange={e => setFormData({...formData, workMode: e.target.value})}>
                  <option value="Office">Office</option>
                  <option value="WFH">Work From Home (WFH)</option>
                  <option value="Field">Field / Client Site</option>
                </select>
              </div>
              <div className="att-form-group">
                <label>Notes (Optional)</label>
                <textarea value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} />
              </div>
              <div className="att-modal-actions">
                <button type="button" className="att-btn" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="att-btn att-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : (isEdit ? 'Save Changes' : 'Mark Attendance')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EMPLOYEE HISTORY MODAL */}
      {historyModalEmployee && (
        <div className="att-modal-overlay">
          <div className="att-modal large">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0 }}>{historyModalEmployee.name} — Attendance History</h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Department: {historyModalEmployee.department}</span>
              </div>
              <button type="button" className="att-btn-sm att-btn-outline" onClick={() => setHistoryModalEmployee(null)}>Close</button>
            </div>
            <div className="attendance-table" style={{ maxHeight: '420px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Mode</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Hours</th>
                    <th>Status</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {historyRecords.length === 0 ? (
                    <tr><td colSpan="7" style={{ textAlign: 'center', padding: '1.5rem' }}>No attendance history found.</td></tr>
                  ) : (
                    historyRecords.map((hr) => (
                      <tr key={hr._id}>
                        <td>{hr.date}</td>
                        <td>{hr.workMode || 'Office'}</td>
                        <td>{showTime(hr.checkIn)}</td>
                        <td>{showTime(hr.checkOut)}</td>
                        <td>{showHours(hr.totalWorkingMinutes)}</td>
                        <td><span className={`att-status-select ${(hr.status || 'Present').toLowerCase().replace(' ', '-')}`}>{hr.status}</span></td>
                        <td>{hr.notes || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TRAINING ATTENDANCE MODAL (SESSION-BASED MARK ATTENDANCE) */}
      {showTrainingModal && (
        <div className="att-modal-overlay">
          <div className="att-modal large">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>{isTrainingEdit ? 'Edit Training Attendance' : 'Mark Session Training Attendance'}</h3>
              <button
                type="button"
                className="att-btn att-btn-sm"
                onClick={handleMarkAllPresent}
                title="Set status of all listed trainees to Present"
              >
                ✓ Mark All Present
              </button>
            </div>

            {error && <div className="admin-resource-message error" style={{ marginBottom: '1rem' }}>{error}</div>}

            <form onSubmit={handleTrainingSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div className="att-form-group" style={{ marginBottom: 0 }}>
                  <label>Training Program</label>
                  <select
                    value={trainingFormData.program}
                    onChange={(e) => handleProgramSelectInModal(e.target.value)}
                    required
                  >
                    <option value="">Select Training Program</option>
                    {trainingPrograms.map((p) => (
                      <option key={p._id} value={p._id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                <div className="att-form-group" style={{ marginBottom: 0 }}>
                  <label>Session</label>
                  <select
                    value={trainingFormData.session}
                    onChange={(e) => setTrainingFormData({ ...trainingFormData, session: e.target.value })}
                    required
                  >
                    <option value="">Select Session</option>
                    {trainingSessions
                      .filter((s) => !trainingFormData.program || (s.program?._id || s.program) === trainingFormData.program)
                      .map((s) => (
                        <option key={s._id} value={s._id}>{s.sessionTitle}</option>
                      ))}
                  </select>
                </div>

                <div className="att-form-group" style={{ marginBottom: 0 }}>
                  <label>Date</label>
                  <input
                    type="date"
                    value={trainingFormData.date}
                    onChange={(e) => setTrainingFormData({ ...trainingFormData, date: e.target.value })}
                    required
                  />
                </div>
              </div>

              {/* Trainees List Table */}
              <div style={{ marginTop: '1rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '0.5rem' }}>
                  Assigned Trainees ({traineeRows.length})
                </label>
                <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                  <table className="att-trainees-table">
                    <thead>
                      <tr>
                        <th>Trainee Name</th>
                        <th>Status</th>
                        <th>Check In</th>
                        <th>Check Out</th>
                        <th>Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {traineeRows.length === 0 ? (
                        <tr><td colSpan="5" style={{ textAlign: 'center', color: '#64748b' }}>No trainees assigned to this training program.</td></tr>
                      ) : (
                        traineeRows.map((row, idx) => (
                          <tr key={row.employee || idx}>
                            <td>
                              <strong>{row.name}</strong>
                              {row.email && <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{row.email}</div>}
                            </td>
                            <td>
                              <select
                                value={row.status}
                                onChange={(e) => {
                                  const updated = [...traineeRows];
                                  updated[idx].status = e.target.value;
                                  setTraineeRows(updated);
                                }}
                                className={`att-status-select ${row.status.toLowerCase().replace(' ', '-')}`}
                              >
                                <option value="Present">Present</option>
                                <option value="Late">Late</option>
                                <option value="Absent">Absent</option>
                                <option value="Half Day">Half Day</option>
                                <option value="Leave">Leave</option>
                                <option value="Excused">Excused</option>
                              </select>
                            </td>
                            <td>
                              <input
                                type="time"
                                value={row.checkIn}
                                onChange={(e) => {
                                  const updated = [...traineeRows];
                                  updated[idx].checkIn = e.target.value;
                                  setTraineeRows(updated);
                                }}
                                style={{ width: '90px', padding: '0.25rem', fontSize: '0.8rem' }}
                              />
                            </td>
                            <td>
                              <input
                                type="time"
                                value={row.checkOut}
                                onChange={(e) => {
                                  const updated = [...traineeRows];
                                  updated[idx].checkOut = e.target.value;
                                  setTraineeRows(updated);
                                }}
                                style={{ width: '90px', padding: '0.25rem', fontSize: '0.8rem' }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                placeholder="Remarks..."
                                value={row.remarks}
                                onChange={(e) => {
                                  const updated = [...traineeRows];
                                  updated[idx].remarks = e.target.value;
                                  setTraineeRows(updated);
                                }}
                                style={{ width: '100%', padding: '0.25rem', fontSize: '0.8rem' }}
                              />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="att-modal-actions" style={{ marginTop: '1.25rem' }}>
                <button type="button" className="att-btn" onClick={() => setShowTrainingModal(false)}>Cancel</button>
                <button type="submit" className="att-btn att-btn-primary" disabled={trainingSubmitting}>
                  {trainingSubmitting ? 'Saving...' : 'Save Training Attendance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  return Layout ? <Layout pageTitle="Attendance">{content}</Layout> : content;
}
