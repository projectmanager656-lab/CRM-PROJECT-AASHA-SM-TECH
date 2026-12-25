import { useContext, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import apiClient from '../../../../../services/apiClient';
import { AppContext } from '../../../../../context/AppContext';
import UserLayout from '../components/UserLayout';
import AttendanceManagement from '../../../../../components/AttendanceManagement/AttendanceManagement';
import '../components/ResourceModule.css';

const hours = (m) => (m == null ? '-' : `${Math.floor(m / 60)}h ${m % 60}m`);
const getLocation = () =>
  new Promise((resolve, reject) =>
    !navigator.geolocation
      ? resolve({})
      : navigator.geolocation.getCurrentPosition(
          (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
          () => reject(new Error('Location permission was denied.')),
          { enableHighAccuracy: true, timeout: 10000 }
        )
  );

export default function AttendancePage() {
  const { user } = useContext(AppContext);
  const { id } = useParams();
  const navigate = useNavigate();

  const [accessMode, setAccessMode] = useState(null); // 'company' | 'department' | 'self'
  const [items, setItems] = useState([]);
  const [detail, setDetail] = useState(null);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [workMode, setWorkMode] = useState('Office');
  const [myShift, setMyShift] = useState(null);
  const [policy, setPolicy] = useState(null);
  const [holidays, setHolidays] = useState([]);
  const [regularizations, setRegularizations] = useState([]);
  const [showRegModal, setShowRegModal] = useState(false);
  const [regForm, setRegForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    requestType: 'Missing Punch',
    requestedCheckIn: `${new Date().toISOString().slice(0, 10)}T09:30`,
    requestedCheckOut: `${new Date().toISOString().slice(0, 10)}T18:30`,
    requestedStatus: 'Present',
    requestedWorkMode: 'Office',
    reason: '',
  });
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const deptNorm = String(user?.department || user?.jobDetails?.department || '').trim().toUpperCase();
  const roleNorm = String(user?.role || '').trim().toLowerCase();
  const rbacNorm = String(user?.rbacRoleKey || '').trim().toLowerCase();
  const isKnownHrOrAdmin =
    ['admin', 'super_admin'].includes(roleNorm) ||
    ['HR', 'HUMAN RESOURCES', 'HUMAN RESOURCE', 'HR DEPARTMENT', 'HR & ADMIN', 'PEOPLE & HR'].includes(deptNorm) ||
    rbacNorm.includes('hr');

  useEffect(() => {
    let active = true;
    apiClient
      .get('/attendance/roster')
      .then((res) => {
        if (!active) return;
        setAccessMode(res.data?.data?.accessMode || (isKnownHrOrAdmin ? 'company' : 'self'));
      })
      .catch(() => {
        if (!active) return;
        setAccessMode(isKnownHrOrAdmin ? 'company' : 'self');
      });
    return () => {
      active = false;
    };
  }, [isKnownHrOrAdmin]);

  const isManagerView = accessMode === 'company' || accessMode === 'department';

  const load = async () => {
    setLoading(true);
    try {
      if (id) {
        const r = await apiClient.get(`/attendance/${id}`);
        setDetail(r.data.data);
      } else {
        const [attRes, shiftRes, polRes, holRes, regRes] = await Promise.all([
          apiClient.get('/attendance', { params: { month } }),
          apiClient.get('/attendance/shifts').catch(() => ({ data: { data: [] } })),
          apiClient.get('/attendance/policies').catch(() => ({ data: { data: null } })),
          apiClient.get('/attendance/holidays').catch(() => ({ data: { data: [] } })),
          apiClient.get('/attendance/regularizations').catch(() => ({ data: { data: [] } })),
        ]);
        setItems(attRes.data?.data || []);
        setMyShift((shiftRes.data?.data || [])[0] || null);
        setPolicy(polRes.data?.data || null);
        setHolidays((holRes.data?.data || []).slice(0, 5));
        setRegularizations(regRes.data?.data || []);
      }
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load attendance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (accessMode === 'self' || (accessMode && id)) {
      load();
    }
  }, [id, month, accessMode]);

  if ((isKnownHrOrAdmin || isManagerView) && !id) {
    return (
      <AttendanceManagement
        Layout={UserLayout}
        title={accessMode === 'department' ? 'Department Attendance Management' : 'Attendance Management'}
      />
    );
  }

  const punch = async (action, recordId) => {
    setError('');
    setSuccess('');
    try {
      const payload = workMode === 'WFH' && action === 'in' ? { workMode: 'WFH' } : { ...(await getLocation()), workMode };
      if (action === 'in') {
        await apiClient.post('/attendance', payload);
      } else {
        await apiClient.patch(`/attendance/${recordId}/checkout`, payload);
      }
      setSuccess(action === 'in' ? 'Punched in successfully.' : 'Punched out successfully.');
      load();
    } catch (e) {
      setError(e.response?.data?.message || e.message || 'Unable to record attendance.');
    }
  };

  const openRegModal = (record = null) => {
    const targetDate = record?.date || new Date().toISOString().slice(0, 10);
    setRegForm({
      date: targetDate,
      requestType: record && !record.checkOut ? 'Missing Punch' : 'Time Correction',
      requestedCheckIn: record?.checkIn ? new Date(record.checkIn).toISOString().slice(0, 16) : `${targetDate}T09:30`,
      requestedCheckOut: record?.checkOut ? new Date(record.checkOut).toISOString().slice(0, 16) : `${targetDate}T18:30`,
      requestedStatus: 'Present',
      requestedWorkMode: record?.workMode || 'Office',
      reason: '',
    });
    setShowRegModal(true);
  };

  const submitRegularization = async (e) => {
    e.preventDefault();
    setRegSubmitting(true);
    setError('');
    try {
      await apiClient.post('/attendance/regularizations', regForm);
      setShowRegModal(false);
      setSuccess('Attendance regularization request submitted for review.');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to submit regularization request.');
    } finally {
      setRegSubmitting(false);
    }
  };

  const cancelRegularization = async (regId) => {
    if (!window.confirm('Cancel this pending regularization request?')) return;
    try {
      await apiClient.delete(`/attendance/regularizations/${regId}`);
      setSuccess('Regularization request cancelled.');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to cancel request.');
    }
  };

  const active = items.find((x) => !x.checkOut && x.status !== 'Absent');

  return (
    <UserLayout pageTitle="Attendance">
      <section className="resource-module">
        <div className="resource-toolbar">
          <div>
            <span className="page-kicker">Employee Records</span>
            <h2>{id ? 'Attendance Details' : 'My Attendance & Schedule'}</h2>
          </div>
          <div className="resource-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {id ? (
              <button type="button" className="ghost-btn" onClick={() => navigate('/user/attendance')}>Back</button>
            ) : (
              <>
                {policy?.wfhAllowed !== false && !active && (
                  <select
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value)}
                    aria-label="Work Mode"
                    style={{ padding: '0.45rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  >
                    <option value="Office">Work Mode: Office</option>
                    <option value="WFH">Work Mode: WFH</option>
                  </select>
                )}
                <button type="button" className="primary-btn" onClick={() => punch('in')}>Punch In</button>
                {active && <button type="button" className="ghost-btn" onClick={() => punch('out', active._id)}>Punch Out</button>}
                <button type="button" className="ghost-btn" onClick={() => openRegModal()}>+ Request Regularization</button>
              </>
            )}
          </div>
        </div>

        {error && <div className="resource-message error">{error}</div>}
        {success && <div className="resource-message success">{success}</div>}

        {!id && (myShift || policy || holidays.length > 0) && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem 1rem' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>ASSIGNED SHIFT</div>
              <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>
                {myShift ? `${myShift.name} (${myShift.startTime} - ${myShift.endTime})` : `Standard (${policy?.workStartTime || '09:30'} - ${policy?.workEndTime || '18:30'})`}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                Grace: {myShift?.graceMinutes ?? policy?.graceMinutes ?? 15} mins • Required: {policy?.requiredWorkingHours ?? 8}h/day
              </div>
            </div>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem 1rem' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>UPCOMING HOLIDAYS</div>
              {holidays.length ? (
                <div style={{ fontSize: '0.82rem', color: '#0f172a', marginTop: '0.25rem' }}>
                  {holidays.slice(0, 2).map((h) => (
                    <div key={h._id}>
                      <strong>{new Date(h.startAt).toLocaleDateString()}</strong> — {h.title}
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '0.25rem' }}>No holidays scheduled</div>
              )}
            </div>
          </div>
        )}

        {loading ? (
          <div className="resource-empty">Loading...</div>
        ) : id && detail ? (
          <div className="resource-details">
            {[
              ['Date', detail.date],
              ['Department', detail.department || detail.user?.department],
              ['Status', detail.status],
              ['Work Mode', detail.workMode || 'Office'],
              ['Shift', detail.shift?.name ? `${detail.shift.name} (${detail.shift.startTime}-${detail.shift.endTime})` : '-'],
              ['Punch In', detail.checkIn && new Date(detail.checkIn).toLocaleString()],
              ['Punch Out', detail.checkOut && new Date(detail.checkOut).toLocaleString()],
              ['Total Working Hours', hours(detail.totalWorkingMinutes)],
              ['Required Working Hours', hours(detail.requiredWorkingMinutes)],
              ['Late Minutes', detail.lateMinutes ? `${detail.lateMinutes} mins` : '0 mins'],
              ['Overtime', detail.overtimeMinutes ? `${hours(detail.overtimeMinutes)} (${detail.overtimeStatus || 'Pending'})` : 'None'],
              ['Location Status', detail.checkInLocation?.status],
            ].map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{v || '-'}</strong>
              </div>
            ))}
            {!detail.checkOut && (
              <button type="button" className="primary-btn" onClick={() => punch('out', detail._id)}>Punch Out</button>
            )}
          </div>
        ) : (
          <>
            <input className="resource-search" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            {items.length ? (
              <div className="resource-table-wrap">
                <table className="resource-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Mode</th>
                      <th>Punch In</th>
                      <th>Punch Out</th>
                      <th>Working Hours</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((x) => (
                      <tr key={x._id}>
                        <td>{x.date}</td>
                        <td>{x.status}</td>
                        <td>{x.workMode || 'Office'}</td>
                        <td>{new Date(x.checkIn).toLocaleTimeString()}</td>
                        <td>{x.checkOut ? new Date(x.checkOut).toLocaleTimeString() : '-'}</td>
                        <td>{hours(x.totalWorkingMinutes)}</td>
                        <td style={{ display: 'flex', gap: '0.4rem' }}>
                          <button type="button" className="table-action" onClick={() => navigate(`/user/attendance/${x._id}`)}>View</button>
                          {!x.checkOut && (
                            <button type="button" className="table-action" onClick={() => openRegModal(x)}>Regularize</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="resource-empty">No attendance records for this month.</div>
            )}

            {regularizations.length > 0 && (
              <div style={{ marginTop: '1.5rem' }}>
                <h3 style={{ marginBottom: '0.75rem', fontSize: '1rem', color: '#0f172a' }}>My Regularization Requests</h3>
                <div className="resource-table-wrap">
                  <table className="resource-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Requested Time</th>
                        <th>Status</th>
                        <th>Review Remarks</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {regularizations.map((r) => (
                        <tr key={r._id}>
                          <td>{r.date}</td>
                          <td>{r.requestType}</td>
                          <td>
                            {r.requestedCheckIn ? new Date(r.requestedCheckIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'} -{' '}
                            {r.requestedCheckOut ? new Date(r.requestedCheckOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                          </td>
                          <td>{r.status}</td>
                          <td>{r.reviewRemarks || '-'}</td>
                          <td>
                            {r.status === 'Pending' && (
                              <button type="button" className="table-action" onClick={() => cancelRegularization(r._id)}>Cancel</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {showRegModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
            <div style={{ background: '#fff', borderRadius: '10px', padding: '1.25rem', width: '100%', maxWidth: '460px' }}>
              <h3 style={{ marginTop: 0 }}>Request Attendance Regularization</h3>
              <form onSubmit={submitRegularization} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem' }}>
                  <span>Date</span>
                  <input type="date" value={regForm.date} onChange={(e) => setRegForm({ ...regForm, date: e.target.value })} required />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem' }}>
                  <span>Request Type</span>
                  <select value={regForm.requestType} onChange={(e) => setRegForm({ ...regForm, requestType: e.target.value })}>
                    <option value="Missing Punch">Missing Punch</option>
                    <option value="Time Correction">Time Correction</option>
                    <option value="Work From Home">Work From Home</option>
                    <option value="Full Day Correction">Full Day Correction</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem' }}>
                  <span>Requested Check In</span>
                  <input type="datetime-local" value={regForm.requestedCheckIn} onChange={(e) => setRegForm({ ...regForm, requestedCheckIn: e.target.value })} required />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem' }}>
                  <span>Requested Check Out</span>
                  <input type="datetime-local" value={regForm.requestedCheckOut} onChange={(e) => setRegForm({ ...regForm, requestedCheckOut: e.target.value })} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem' }}>
                  <span>Work Mode</span>
                  <select value={regForm.requestedWorkMode} onChange={(e) => setRegForm({ ...regForm, requestedWorkMode: e.target.value })}>
                    <option value="Office">Office</option>
                    <option value="WFH">WFH</option>
                    <option value="Field">Field</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem' }}>
                  <span>Reason</span>
                  <textarea rows="3" value={regForm.reason} onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })} required placeholder="Explain the punch correction or work mode reason..." />
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <button type="button" className="ghost-btn" onClick={() => setShowRegModal(false)}>Cancel</button>
                  <button type="submit" className="primary-btn" disabled={regSubmitting}>{regSubmitting ? 'Submitting...' : 'Submit Request'}</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </UserLayout>
  );
}
