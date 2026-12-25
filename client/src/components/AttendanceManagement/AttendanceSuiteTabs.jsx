import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import apiClient from '../../services/apiClient';

const fmtTime = (val) => (val ? new Date(val).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');
const fmtHours = (mins) => (mins != null ? `${Math.floor(mins / 60)}h ${mins % 60}m` : '0h 0m');
const fmtDateTime = (val) => (val ? new Date(val).toLocaleString() : '—');

export default function AttendanceSuiteTabs({
  activeTab,
  rosterMeta,
  users,
  records,
  summaryStats,
  calendarData,
  calendarMonth,
  setCalendarMonth,
  regularizations,
  shifts,
  policies,
  setPolicies,
  holidays,
  holidayYear,
  setHolidayYear,
  overtimeRecords,
  auditLogs,
  tabLoading,
  onJumpToDate,
  onRefreshTab,
  onRefreshSummaryAndList,
  setGlobalError,
  setGlobalSuccess,
}) {
  // Regularization Review Modal State
  const [reviewingReg, setReviewingReg] = useState(null);
  const [reviewDecision, setReviewDecision] = useState('Approved');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  // Shift Modal State
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [shiftForm, setShiftForm] = useState({
    name: '',
    code: '',
    startTime: '09:30',
    endTime: '18:30',
    breakMinutes: 60,
    graceMinutes: 15,
    requiredMinutes: 480,
    isDefault: false,
    description: '',
  });

  // Shift Assignment Modal State
  const [assigningShift, setAssigningShift] = useState(null);
  const [assignDepts, setAssignDepts] = useState([]);
  const [assignEmpIds, setAssignEmpIds] = useState([]);

  // Holiday Modal State
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [holidayForm, setHolidayForm] = useState({
    title: '',
    date: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    holidayType: 'Company',
    department: 'All',
    isOptionalHoliday: false,
    description: '',
  });

  // Policy IP string helper
  const [ipText, setIpText] = useState((policies?.allowedIpAddresses || []).join(', '));
  React.useEffect(() => {
    if (policies?.allowedIpAddresses) {
      setIpText(policies.allowedIpAddresses.join(', '));
    }
  }, [policies?.allowedIpAddresses]);

  // Month Calendar Grid Cells
  const monthGridDays = useMemo(() => {
    const [y, m] = (calendarMonth || new Date().toISOString().slice(0, 7)).split('-').map(Number);
    const firstDow = new Date(y, m - 1, 1).getDay();
    const totalDays = new Date(y, m, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        day: d,
        dateStr,
        info: calendarData?.days?.[dateStr] || null,
      });
    }
    return cells;
  }, [calendarMonth, calendarData]);

  // Regularization Handlers
  const handleReviewReg = async (e) => {
    e.preventDefault();
    if (!reviewingReg) return;
    setSaving(true);
    setGlobalError('');
    try {
      await apiClient.patch(`/attendance/regularizations/${reviewingReg._id}/review`, {
        status: reviewDecision,
        remarks: reviewRemarks,
      });
      setReviewingReg(null);
      setReviewRemarks('');
      setGlobalSuccess(`Regularization request ${reviewDecision.toLowerCase()}.`);
      await Promise.all([onRefreshTab('regularization'), onRefreshSummaryAndList()]);
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to review regularization request.');
    } finally {
      setSaving(false);
    }
  };

  // Shift Handlers
  const openShiftForm = (shift = null) => {
    if (shift) {
      setEditingShift(shift);
      setShiftForm({
        name: shift.name || '',
        code: shift.code || '',
        startTime: shift.startTime || '09:30',
        endTime: shift.endTime || '18:30',
        breakMinutes: shift.breakMinutes ?? 60,
        graceMinutes: shift.graceMinutes ?? 15,
        requiredMinutes: shift.requiredMinutes ?? 480,
        isDefault: Boolean(shift.isDefault),
        description: shift.description || '',
      });
    } else {
      setEditingShift(null);
      setShiftForm({
        name: '',
        code: '',
        startTime: '09:30',
        endTime: '18:30',
        breakMinutes: 60,
        graceMinutes: 15,
        requiredMinutes: 480,
        isDefault: false,
        description: '',
      });
    }
    setShowShiftModal(true);
  };

  const handleSaveShift = async (e) => {
    e.preventDefault();
    setSaving(true);
    setGlobalError('');
    try {
      if (editingShift) {
        await apiClient.put(`/attendance/shifts/${editingShift._id}`, shiftForm);
        setGlobalSuccess('Shift updated successfully.');
      } else {
        await apiClient.post('/attendance/shifts', shiftForm);
        setGlobalSuccess('Shift created successfully.');
      }
      setShowShiftModal(false);
      await onRefreshTab('shifts');
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to save shift.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveShift = async (shiftId) => {
    if (!window.confirm('Archive this shift template?')) return;
    try {
      await apiClient.delete(`/attendance/shifts/${shiftId}`);
      setGlobalSuccess('Shift archived.');
      await onRefreshTab('shifts');
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to archive shift.');
    }
  };

  const openAssignShift = (shift) => {
    setAssigningShift(shift);
    setAssignDepts(shift.departments || []);
    setAssignEmpIds((shift.assignedEmployees || []).map((e) => e._id || e));
  };

  const handleSaveAssignShift = async (e) => {
    e.preventDefault();
    if (!assigningShift) return;
    setSaving(true);
    setGlobalError('');
    try {
      await apiClient.post(`/attendance/shifts/${assigningShift._id}/assign`, {
        departments: assignDepts,
        employeeIds: assignEmpIds,
      });
      setAssigningShift(null);
      setGlobalSuccess('Shift assignments saved to MongoDB.');
      await onRefreshTab('shifts');
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to assign shift.');
    } finally {
      setSaving(false);
    }
  };

  // Policy Save Handler
  const handleSavePolicy = async (e) => {
    e.preventDefault();
    if (!policies) return;
    setSaving(true);
    setGlobalError('');
    try {
      const payload = {
        ...policies,
        allowedIpAddresses: ipText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = await apiClient.put('/attendance/policies', payload);
      setPolicies(res.data?.data || payload);
      setGlobalSuccess('Attendance policies saved to MongoDB.');
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to save attendance policies.');
    } finally {
      setSaving(false);
    }
  };

  // Holiday Handlers
  const openHolidayForm = (h = null) => {
    if (h) {
      setEditingHoliday(h);
      setHolidayForm({
        title: h.title || '',
        date: h.startAt ? new Date(h.startAt).toISOString().slice(0, 10) : '',
        endDate: h.endAt ? new Date(h.endAt).toISOString().slice(0, 10) : '',
        holidayType: h.holidayType || 'Company',
        department: h.department || 'All',
        isOptionalHoliday: Boolean(h.isOptionalHoliday),
        description: h.description || '',
      });
    } else {
      setEditingHoliday(null);
      setHolidayForm({
        title: '',
        date: new Date().toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
        holidayType: 'Company',
        department: 'All',
        isOptionalHoliday: false,
        description: '',
      });
    }
    setShowHolidayModal(true);
  };

  const handleSaveHoliday = async (e) => {
    e.preventDefault();
    setSaving(true);
    setGlobalError('');
    try {
      if (editingHoliday) {
        await apiClient.put(`/attendance/holidays/${editingHoliday._id}`, holidayForm);
        setGlobalSuccess('Holiday updated & synced with Calendar.');
      } else {
        await apiClient.post('/attendance/holidays', holidayForm);
        setGlobalSuccess('Holiday added & synced with Calendar.');
      }
      setShowHolidayModal(false);
      await onRefreshTab('holidays');
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to save holiday.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHoliday = async (id) => {
    if (!window.confirm('Remove this holiday?')) return;
    try {
      await apiClient.delete(`/attendance/holidays/${id}`);
      setGlobalSuccess('Holiday removed.');
      await onRefreshTab('holidays');
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to remove holiday.');
    }
  };

  // Overtime Review Handler
  const handleOvertimeDecision = async (recId, overtimeStatus) => {
    try {
      await apiClient.patch(`/attendance/${recId}/overtime`, {
        overtimeStatus,
        remarks: `Marked ${overtimeStatus} in Overtime Tracking`,
      });
      setGlobalSuccess(`Overtime ${overtimeStatus.toLowerCase()}.`);
      await Promise.all([onRefreshTab('overtime'), onRefreshSummaryAndList()]);
    } catch (err) {
      setGlobalError(err.response?.data?.message || 'Unable to update overtime status.');
    }
  };

  // CSV & Excel Exports
  const handleDownloadCsv = async () => {
    try {
      const res = await apiClient.get('/attendance/export', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `attendance_report_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setGlobalError('Failed to export CSV.');
    }
  };

  const handleDownloadExcel = () => {
    const wb = XLSX.utils.book_new();
    const deptRows = (summaryStats?.departmentBreakdown || []).map((d) => ({
      Department: d.department,
      'Total Employees': d.totalEmployees,
      Present: d.present,
      Late: d.late,
      'Half Day': d.halfDay,
      Absent: d.absent,
      'On Leave': d.onLeave,
      WFH: d.workFromHome,
      'Attendance Rate (%)': d.totalEmployees > 0 ? Math.round(((d.present + d.late + d.halfDay) / d.totalEmployees) * 100) : 0,
    }));
    const logRows = (records || []).map((r) => ({
      Employee: r.employeeName || `${r.user?.firstName || ''} ${r.user?.lastName || ''}`.trim() || 'Employee',
      Department: r.department || r.user?.department || '—',
      Shift: r.shift?.name || 'Standard Shift',
      Date: r.date,
      Status: r.status,
      'Work Mode': r.workMode || 'Office',
      'Check In': fmtTime(r.checkIn),
      'Check Out': fmtTime(r.checkOut),
      Hours: fmtHours(r.totalWorkingMinutes),
      'Late (mins)': r.lateMinutes || 0,
      'Overtime (mins)': r.overtimeMinutes || 0,
      'OT Status': r.overtimeStatus || 'None',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(deptRows.length ? deptRows : [{ Info: 'No department summary' }]), 'Department Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(logRows.length ? logRows : [{ Info: 'No attendance logs' }]), 'Attendance Logs');
    XLSX.writeFile(wb, `Attendance_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  if (tabLoading) {
    return <div className="attendance-table admin-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>Loading module data from MongoDB...</div>;
  }

  return (
    <>
      {/* ─── TAB: ATTENDANCE CALENDAR ─── */}
      {activeTab === 'calendar' && (
        <div className="admin-card att-panel-card">
          <div className="att-subtab-toolbar">
            <div>
              <h3 className="att-overview-title" style={{ margin: 0 }}>Monthly Attendance Calendar</h3>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Click any day to inspect daily attendance logs. Holidays sync automatically with HR Calendar.</span>
            </div>
            <input
              type="month"
              className="att-input att-date-input"
              value={calendarMonth}
              onChange={(e) => setCalendarMonth(e.target.value)}
            />
          </div>
          <div className="att-cal-grid">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="att-cal-head">{d}</div>
            ))}
            {monthGridDays.map((cell, idx) =>
              !cell ? (
                <div key={`empty-${idx}`} className="att-cal-cell empty" />
              ) : (
                <button
                  type="button"
                  key={cell.dateStr}
                  className={`att-cal-cell ${cell.info?.holidays?.length ? 'holiday' : ''}`}
                  onClick={() => onJumpToDate(cell.dateStr)}
                >
                  <div className="att-cal-day">{cell.day}</div>
                  {cell.info?.holidays?.map((h) => (
                    <span key={h._id} className="att-cal-pill hol" title={h.title}>{h.title}</span>
                  ))}
                  {cell.info && (
                    <div className="att-cal-badges">
                      {cell.info.present > 0 && <span className="att-cal-pill p">P:{cell.info.present}</span>}
                      {cell.info.late > 0 && <span className="att-cal-pill l">L:{cell.info.late}</span>}
                      {cell.info.halfDay > 0 && <span className="att-cal-pill hd">HD:{cell.info.halfDay}</span>}
                      {cell.info.absent > 0 && <span className="att-cal-pill a">A:{cell.info.absent}</span>}
                      {cell.info.onLeave > 0 && <span className="att-cal-pill lv">Lv:{cell.info.onLeave}</span>}
                    </div>
                  )}
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* ─── TAB: REGULARIZATION ─── */}
      {activeTab === 'regularization' && (
        <div className="attendance-table admin-card">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Department</th>
                <th>Date</th>
                <th>Type &amp; Mode</th>
                <th>Requested Time</th>
                <th>Reason</th>
                <th>Status</th>
                <th className="att-th-actions">Action</th>
              </tr>
            </thead>
            <tbody>
              {regularizations.length === 0 ? (
                <tr><td colSpan="8" style={{ textAlign: 'center', padding: '2rem' }}>No regularization requests found.</td></tr>
              ) : (
                regularizations.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <strong>{r.employee?.personalInfo?.fullName || `${r.employee?.firstName || ''} ${r.employee?.lastName || ''}`.trim() || r.employee?.email}</strong>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{r.employee?.email}</div>
                    </td>
                    <td>{r.department || r.employee?.department || '—'}</td>
                    <td>{r.date}</td>
                    <td>
                      <span className="att-badge-neutral">{r.requestType}</span>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>{r.requestedWorkMode || 'Office'}</div>
                    </td>
                    <td>{fmtTime(r.requestedCheckIn)} – {fmtTime(r.requestedCheckOut)}</td>
                    <td style={{ maxWidth: '220px' }}>{r.reason}</td>
                    <td><span className={`att-status-select ${(r.status || 'Pending').toLowerCase()}`}>{r.status}</span></td>
                    <td className="att-td-actions">
                      {r.status === 'Pending' && rosterMeta.canApprove ? (
                        <div className="att-actions">
                          <button type="button" className="att-btn-sm att-btn-approve" onClick={() => { setReviewingReg(r); setReviewDecision('Approved'); setReviewRemarks(''); }}>Approve</button>
                          <button type="button" className="att-btn-sm att-btn-danger" onClick={() => { setReviewingReg(r); setReviewDecision('Rejected'); setReviewRemarks(''); }}>Reject</button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{r.reviewedByName ? `By ${r.reviewedByName}` : '—'}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── TAB: SHIFT MANAGEMENT ─── */}
      {activeTab === 'shifts' && (
        <div className="admin-card att-panel-card">
          <div className="att-subtab-toolbar">
            <div>
              <h3 className="att-overview-title" style={{ margin: 0 }}>Shift Schedules &amp; Assignments</h3>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Configure department or employee-specific working hours and grace windows.</span>
            </div>
            {rosterMeta.canManageConfig && (
              <button type="button" className="att-btn att-btn-primary" onClick={() => openShiftForm()}>
                + Create Shift
              </button>
            )}
          </div>
          <div className="attendance-table">
            <table>
              <thead>
                <tr>
                  <th>Shift</th>
                  <th>Timing</th>
                  <th>Grace / Break</th>
                  <th>Departments</th>
                  <th>Assigned Staff</th>
                  <th className="att-th-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shifts.length === 0 ? (
                  <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>No custom shifts defined yet. Default company policy hours apply.</td></tr>
                ) : (
                  shifts.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <strong>{s.name}</strong> <span className="att-badge-neutral">{s.code}</span>
                        {s.isDefault && <span className="att-badge-orange" style={{ marginLeft: '6px' }}>Default</span>}
                      </td>
                      <td>{s.startTime} – {s.endTime} ({fmtHours(s.requiredMinutes)})</td>
                      <td>{s.graceMinutes}m grace / {s.breakMinutes}m break</td>
                      <td>{(s.departments || []).length ? s.departments.join(', ') : 'None'}</td>
                      <td>{(s.assignedEmployees || []).length} employee(s)</td>
                      <td className="att-td-actions">
                        {rosterMeta.canManageConfig && (
                          <div className="att-actions">
                            <button type="button" className="att-btn-sm att-btn-outline" onClick={() => openAssignShift(s)}>Assign</button>
                            <button type="button" className="att-btn-sm" onClick={() => openShiftForm(s)}>Edit</button>
                            <button type="button" className="att-btn-sm att-btn-danger" onClick={() => handleArchiveShift(s._id)}>Archive</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── TAB: ATTENDANCE POLICIES ─── */}
      {activeTab === 'policies' && policies && (
        <div className="admin-card att-panel-card">
          <h3 className="att-overview-title">Company Attendance &amp; Tracking Policies</h3>
          <form onSubmit={handleSavePolicy} className="att-policy-grid">
            <label className="att-form-group">
              <span>Standard Work Start Time</span>
              <input type="time" value={policies.workStartTime || '09:30'} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, workStartTime: e.target.value })} />
            </label>
            <label className="att-form-group">
              <span>Standard Work End Time</span>
              <input type="time" value={policies.workEndTime || '18:30'} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, workEndTime: e.target.value })} />
            </label>
            <label className="att-form-group">
              <span>Required Working Hours / Day</span>
              <input type="number" step="0.5" min="1" max="24" value={policies.requiredWorkingHours ?? 8} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, requiredWorkingHours: Number(e.target.value) })} />
            </label>
            <label className="att-form-group">
              <span>Grace Period (Minutes)</span>
              <input type="number" min="0" max="180" value={policies.graceMinutes ?? 15} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, graceMinutes: Number(e.target.value) })} />
            </label>
            <label className="att-form-group">
              <span>Half Day Threshold (Minutes)</span>
              <input type="number" min="60" max="480" value={policies.halfDayThresholdMinutes ?? 240} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, halfDayThresholdMinutes: Number(e.target.value) })} />
            </label>
            <label className="att-form-group">
              <span>Overtime Threshold After Required (Mins)</span>
              <input type="number" min="0" max="240" value={policies.overtimeThresholdMinutes ?? 30} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, overtimeThresholdMinutes: Number(e.target.value) })} />
            </label>
            <label className="att-form-group">
              <span>Regularization Window (Days)</span>
              <input type="number" min="1" max="90" value={policies.regularizationWindowDays ?? 7} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, regularizationWindowDays: Number(e.target.value) })} />
            </label>
            <div className="att-form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', justifyContent: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={policies.overtimeEnabled !== false} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, overtimeEnabled: e.target.checked })} />
                <span>Enable Overtime Tracking</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={policies.wfhAllowed !== false} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, wfhAllowed: e.target.checked })} />
                <span>Allow Work From Home (WFH) Punch-In</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={Boolean(policies.enableAttendancePhoto)} disabled={!rosterMeta.canManageConfig} onChange={(e) => setPolicies({ ...policies, enableAttendancePhoto: e.target.checked })} />
                <span>Require Attendance Photo Verification</span>
              </label>
            </div>

            {/* Sensitive GPS / IP fields are ONLY returned by backend and rendered for authorized HR/Admin roles */}
            {policies.allowedIpAddresses !== undefined && (
              <>
                <div className="att-form-group" style={{ gridColumn: '1 / -1', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                  <strong>Network &amp; Geofence Controls (Restricted to Authorized Administrators / HR)</strong>
                </div>
                <label className="att-form-group">
                  <span>Enable Office IP Whitelist</span>
                  <input type="checkbox" style={{ width: 'auto' }} checked={Boolean(policies.enableIpValidation)} disabled={rosterMeta.accessMode !== 'company'} onChange={(e) => setPolicies({ ...policies, enableIpValidation: e.target.checked })} />
                </label>
                <label className="att-form-group">
                  <span>Allowed Office IPs (comma-separated)</span>
                  <input type="text" value={ipText} onChange={(e) => setIpText(e.target.value)} disabled={rosterMeta.accessMode !== 'company'} />
                </label>
                <label className="att-form-group">
                  <span>Enable GPS Radius Check</span>
                  <input type="checkbox" style={{ width: 'auto' }} checked={Boolean(policies.enableGpsValidation)} disabled={rosterMeta.accessMode !== 'company'} onChange={(e) => setPolicies({ ...policies, enableGpsValidation: e.target.checked })} />
                </label>
                <label className="att-form-group">
                  <span>Office Latitude / Longitude / Radius (m)</span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input type="number" step="any" placeholder="Lat" value={policies.officeLatitude ?? ''} onChange={(e) => setPolicies({ ...policies, officeLatitude: e.target.value ? Number(e.target.value) : null })} />
                    <input type="number" step="any" placeholder="Lng" value={policies.officeLongitude ?? ''} onChange={(e) => setPolicies({ ...policies, officeLongitude: e.target.value ? Number(e.target.value) : null })} />
                    <input type="number" placeholder="Radius" value={policies.allowedGpsRadius ?? 100} onChange={(e) => setPolicies({ ...policies, allowedGpsRadius: Number(e.target.value) })} />
                  </div>
                </label>
              </>
            )}

            {rosterMeta.canManageConfig && (
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="att-btn att-btn-primary" disabled={saving}>
                  {saving ? 'Saving Policy...' : 'Save Attendance Policy'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* ─── TAB: HOLIDAY MANAGEMENT ─── */}
      {activeTab === 'holidays' && (
        <div className="admin-card att-panel-card">
          <div className="att-subtab-toolbar">
            <div>
              <h3 className="att-overview-title" style={{ margin: 0 }}>Holiday Calendar Management ({holidayYear})</h3>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Managed in CalendarEvents (`Holiday`) so holidays reflect across Attendance &amp; HR Calendar.</span>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select className="att-input att-select-input" value={holidayYear} onChange={(e) => setHolidayYear(Number(e.target.value))}>
                {[holidayYear - 1, holidayYear, holidayYear + 1].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              {rosterMeta.canManageConfig && (
                <button type="button" className="att-btn att-btn-primary" onClick={() => openHolidayForm()}>+ Add Holiday</button>
              )}
            </div>
          </div>
          <div className="attendance-table">
            <table>
              <thead>
                <tr>
                  <th>Holiday Name</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Scope</th>
                  <th className="att-th-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {holidays.length === 0 ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', padding: '2rem' }}>No holidays scheduled for {holidayYear}.</td></tr>
                ) : (
                  holidays.map((h) => (
                    <tr key={h._id}>
                      <td>
                        <strong>{h.title}</strong>
                        {h.description && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{h.description}</div>}
                      </td>
                      <td>{new Date(h.startAt).toLocaleDateString()}</td>
                      <td><span className="att-badge-neutral">{h.holidayType || 'Company'}</span></td>
                      <td>{h.department || 'All'}</td>
                      <td className="att-td-actions">
                        {rosterMeta.canManageConfig && (
                          <div className="att-actions">
                            <button type="button" className="att-btn-sm" onClick={() => openHolidayForm(h)}>Edit</button>
                            <button type="button" className="att-btn-sm att-btn-danger" onClick={() => handleDeleteHoliday(h._id)}>Remove</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── TAB: OVERTIME TRACKING ─── */}
      {activeTab === 'overtime' && (
        <div className="attendance-table admin-card">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Department</th>
                <th>Date</th>
                <th>Worked Hours</th>
                <th>Overtime</th>
                <th>OT Status</th>
                <th className="att-th-actions">Action</th>
              </tr>
            </thead>
            <tbody>
              {overtimeRecords.length === 0 ? (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>No overtime entries recorded for this period.</td></tr>
              ) : (
                overtimeRecords.map((r) => (
                  <tr key={r._id}>
                    <td><strong>{r.user?.personalInfo?.fullName || `${r.user?.firstName || ''} ${r.user?.lastName || ''}`.trim() || r.user?.email}</strong></td>
                    <td>{r.department || r.user?.department || '—'}</td>
                    <td>{r.date}</td>
                    <td>{fmtHours(r.totalWorkingMinutes)}</td>
                    <td><strong style={{ color: '#ea580c' }}>{fmtHours(r.overtimeMinutes)}</strong></td>
                    <td><span className={`att-status-select ${(r.overtimeStatus || 'Pending').toLowerCase()}`}>{r.overtimeStatus || 'Pending'}</span></td>
                    <td className="att-td-actions">
                      {rosterMeta.canApprove && r.overtimeStatus !== 'Approved' && (
                        <div className="att-actions">
                          <button type="button" className="att-btn-sm att-btn-approve" onClick={() => handleOvertimeDecision(r._id, 'Approved')}>Approve</button>
                          <button type="button" className="att-btn-sm att-btn-danger" onClick={() => handleOvertimeDecision(r._id, 'Rejected')}>Reject</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── TAB: ATTENDANCE REPORTS & EXPORTS ─── */}
      {activeTab === 'reports' && (
        <div className="admin-card att-panel-card">
          <div className="att-subtab-toolbar">
            <div>
              <h3 className="att-overview-title" style={{ margin: 0 }}>Department Attendance Analytics &amp; Reports</h3>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Live department breakdown from MongoDB Atlas ({summaryStats?.date}).</span>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="att-btn att-btn-secondary" onClick={handleDownloadCsv}>Export CSV</button>
              <button type="button" className="att-btn att-btn-primary" onClick={handleDownloadExcel}>Export Excel (.xlsx)</button>
            </div>
          </div>
          <div className="attendance-table">
            <table>
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Headcount</th>
                  <th>Present</th>
                  <th>Late</th>
                  <th>Half Day</th>
                  <th>WFH</th>
                  <th>On Leave</th>
                  <th>Absent / Unmarked</th>
                  <th>Attendance Rate</th>
                </tr>
              </thead>
              <tbody>
                {(summaryStats?.departmentBreakdown || []).map((d) => {
                  const pct = d.totalEmployees > 0 ? Math.round(((d.present + d.late + d.halfDay) / d.totalEmployees) * 100) : 0;
                  return (
                    <tr key={d.department}>
                      <td><strong>{d.department}</strong></td>
                      <td>{d.totalEmployees}</td>
                      <td style={{ color: '#047857', fontWeight: 600 }}>{d.present}</td>
                      <td style={{ color: '#b45309', fontWeight: 600 }}>{d.late}</td>
                      <td>{d.halfDay}</td>
                      <td style={{ color: '#7c3aed', fontWeight: 600 }}>{d.workFromHome}</td>
                      <td style={{ color: '#1d4ed8', fontWeight: 600 }}>{d.onLeave}</td>
                      <td style={{ color: '#b91c1c', fontWeight: 600 }}>{d.absent}</td>
                      <td><strong>{pct}%</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── TAB: AUDIT HISTORY ─── */}
      {activeTab === 'audit' && (
        <div className="attendance-table admin-card">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Source</th>
                <th>Subject</th>
                <th>Department</th>
                <th>Action</th>
                <th>Performed By</th>
                <th>Reason / Notes</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>No attendance audit logs recorded yet.</td></tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{fmtDateTime(log.createdAt)}</td>
                    <td><span className="att-badge-neutral">{log.source}</span></td>
                    <td><strong>{log.subject}</strong></td>
                    <td>{log.department}</td>
                    <td>{log.action}</td>
                    <td>{log.performedByName}</td>
                    <td>{log.reason || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL: REVIEW REGULARIZATION */}
      {reviewingReg && (
        <div className="att-modal-overlay">
          <div className="att-modal">
            <h3>{reviewDecision} Regularization Request</h3>
            <p style={{ fontSize: '0.85rem', color: '#475569' }}>
              Date: <strong>{reviewingReg.date}</strong> • Type: <strong>{reviewingReg.requestType}</strong>
            </p>
            <form onSubmit={handleReviewReg}>
              <div className="att-form-group">
                <label>Decision</label>
                <select value={reviewDecision} onChange={(e) => setReviewDecision(e.target.value)}>
                  <option value="Approved">Approve &amp; Update Attendance</option>
                  <option value="Rejected">Reject Request</option>
                </select>
              </div>
              <div className="att-form-group">
                <label>Remarks</label>
                <textarea rows="3" value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} required={reviewDecision === 'Rejected'} placeholder="Add review remarks..." />
              </div>
              <div className="att-modal-actions">
                <button type="button" className="att-btn" onClick={() => setReviewingReg(null)}>Cancel</button>
                <button type="submit" className="att-btn att-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Submit Decision'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT SHIFT */}
      {showShiftModal && (
        <div className="att-modal-overlay">
          <div className="att-modal">
            <h3>{editingShift ? 'Edit Shift' : 'Create Shift'}</h3>
            <form onSubmit={handleSaveShift}>
              <div className="att-form-group">
                <label>Shift Name</label>
                <input type="text" required value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} placeholder="e.g. General Day Shift" />
              </div>
              <div className="att-form-group">
                <label>Shift Code</label>
                <input type="text" required value={shiftForm.code} onChange={(e) => setShiftForm({ ...shiftForm, code: e.target.value.toUpperCase() })} placeholder="e.g. GEN-DAY" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="att-form-group">
                  <label>Start Time</label>
                  <input type="time" required value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })} />
                </div>
                <div className="att-form-group">
                  <label>End Time</label>
                  <input type="time" required value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                <div className="att-form-group">
                  <label>Grace (m)</label>
                  <input type="number" min="0" value={shiftForm.graceMinutes} onChange={(e) => setShiftForm({ ...shiftForm, graceMinutes: Number(e.target.value) })} />
                </div>
                <div className="att-form-group">
                  <label>Break (m)</label>
                  <input type="number" min="0" value={shiftForm.breakMinutes} onChange={(e) => setShiftForm({ ...shiftForm, breakMinutes: Number(e.target.value) })} />
                </div>
                <div className="att-form-group">
                  <label>Req (m)</label>
                  <input type="number" min="60" value={shiftForm.requiredMinutes} onChange={(e) => setShiftForm({ ...shiftForm, requiredMinutes: Number(e.target.value) })} />
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                <input type="checkbox" checked={shiftForm.isDefault} onChange={(e) => setShiftForm({ ...shiftForm, isDefault: e.target.checked })} />
                <span>Set as Company Default Shift</span>
              </label>
              <div className="att-modal-actions">
                <button type="button" className="att-btn" onClick={() => setShowShiftModal(false)}>Cancel</button>
                <button type="submit" className="att-btn att-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Shift'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN SHIFT */}
      {assigningShift && (
        <div className="att-modal-overlay">
          <div className="att-modal large">
            <h3>Assign Shift: {assigningShift.name}</h3>
            <form onSubmit={handleSaveAssignShift}>
              <div className="att-form-group">
                <label>Departments</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {(rosterMeta.departments || []).map((dept) => {
                    const checked = assignDepts.includes(dept);
                    return (
                      <label key={dept} className={`att-dept-chip ${checked ? 'active' : ''}`} style={{ cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          style={{ display: 'none' }}
                          checked={checked}
                          onChange={() =>
                            setAssignDepts((prev) => (prev.includes(dept) ? prev.filter((x) => x !== dept) : [...prev, dept]))
                          }
                        />
                        {dept}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="att-form-group">
                <label>Specific Employees (Overrides Department Shift)</label>
                <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.5rem' }}>
                  {users.map((u) => {
                    const uid = String(u._id);
                    const checked = assignEmpIds.some((id) => String(id) === uid);
                    return (
                      <label key={uid} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.25rem 0', fontSize: '0.825rem' }}>
                        <input
                          type="checkbox"
                          style={{ width: 'auto' }}
                          checked={checked}
                          onChange={() =>
                            setAssignEmpIds((prev) => (checked ? prev.filter((id) => String(id) !== uid) : [...prev, uid]))
                          }
                        />
                        <span>{u.name || `${u.firstName} ${u.lastName}`} — <em>{u.department || 'General'}</em></span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="att-modal-actions">
                <button type="button" className="att-btn" onClick={() => setAssigningShift(null)}>Cancel</button>
                <button type="submit" className="att-btn att-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Assignments'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT HOLIDAY */}
      {showHolidayModal && (
        <div className="att-modal-overlay">
          <div className="att-modal">
            <h3>{editingHoliday ? 'Edit Holiday' : 'Add Company Holiday'}</h3>
            <form onSubmit={handleSaveHoliday}>
              <div className="att-form-group">
                <label>Holiday Title</label>
                <input type="text" required value={holidayForm.title} onChange={(e) => setHolidayForm({ ...holidayForm, title: e.target.value })} placeholder="e.g. Republic Day" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="att-form-group">
                  <label>Start Date</label>
                  <input type="date" required value={holidayForm.date} onChange={(e) => setHolidayForm({ ...holidayForm, date: e.target.value, endDate: e.target.value })} />
                </div>
                <div className="att-form-group">
                  <label>End Date</label>
                  <input type="date" required value={holidayForm.endDate} onChange={(e) => setHolidayForm({ ...holidayForm, endDate: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="att-form-group">
                  <label>Holiday Type</label>
                  <select value={holidayForm.holidayType} onChange={(e) => setHolidayForm({ ...holidayForm, holidayType: e.target.value })}>
                    <option value="National">National</option>
                    <option value="Company">Company</option>
                    <option value="Regional">Regional</option>
                    <option value="Optional">Optional</option>
                  </select>
                </div>
                <div className="att-form-group">
                  <label>Department Scope</label>
                  <select value={holidayForm.department} onChange={(e) => setHolidayForm({ ...holidayForm, department: e.target.value })}>
                    <option value="All">All Departments</option>
                    {(rosterMeta.departments || []).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="att-form-group">
                <label>Description</label>
                <textarea rows="2" value={holidayForm.description} onChange={(e) => setHolidayForm({ ...holidayForm, description: e.target.value })} />
              </div>
              <div className="att-modal-actions">
                <button type="button" className="att-btn" onClick={() => setShowHolidayModal(false)}>Cancel</button>
                <button type="submit" className="att-btn att-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Holiday'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
