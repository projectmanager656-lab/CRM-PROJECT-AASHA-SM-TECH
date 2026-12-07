import { useCallback, useEffect, useState } from 'react';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';

const CHANGE_TYPES = [
  'All',
  'Joining',
  'Transfer',
  'Promotion',
  'Designation Change',
  'Status Change',
  'Manager Change',
  'Location Change',
  'Other',
];

export default function ActivityLogs() {
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [changeType, setChangeType] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchActivity = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/super-admin/activity-logs', {
        params: { search: search || undefined, changeType },
      });
      const payload = res.data?.data || {};
      setLogs(Array.isArray(payload.logs) ? payload.logs : []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load activity logs.');
    } finally {
      setLoading(false);
    }
  }, [search, changeType]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  return (
    <SuperAdminLayout pageTitle="Activity Logs">
      <div className="page-card">
        <div className="page-header-row">
          <div>
            <div className="section-kicker">Workforce Telemetry</div>
            <h2>Organizational Activity Logs</h2>
            <p className="section-subtitle">
              Live lifecycle events, department transfers, exits, and administrative actions from `employeehistories`.
            </p>
          </div>
          <button type="button" className="secondary-btn" onClick={fetchActivity} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh Activity'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', margin: '1rem 0' }}>
          <input
            type="text"
            className="superadmin-resource-search"
            style={{ flex: '1 1 260px', margin: 0 }}
            placeholder="Search employee, action, reason, or actor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={changeType}
            onChange={(e) => setChangeType(e.target.value)}
            style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            {CHANGE_TYPES.map((ct) => (
              <option key={ct} value={ct}>{ct === 'All' ? 'All Event Types' : ct}</option>
            ))}
          </select>
        </div>

        {error && <div className="resource-message error">{error}</div>}

        {loading ? (
          <div className="resource-empty">Loading activity logs...</div>
        ) : logs.length === 0 ? (
          <div className="resource-empty">No activity logs recorded for current filters.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee</th>
                  <th>Event Type</th>
                  <th>Action</th>
                  <th>Transition</th>
                  <th>Performed By</th>
                  <th>Reason / Notes</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const transition =
                    log.previousDepartment && log.newDepartment
                      ? `${log.previousDepartment} -> ${log.newDepartment}`
                      : log.previousStatus && log.newStatus
                        ? `${log.previousStatus} -> ${log.newStatus}`
                        : '—';
                  return (
                    <tr key={log._id}>
                      <td>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</td>
                      <td><strong>{log.employeeName || '—'}</strong></td>
                      <td>{log.changeType || 'Other'}</td>
                      <td>{log.action || '—'}</td>
                      <td>{transition}</td>
                      <td>{log.performedByName || 'System Admin'}</td>
                      <td>{log.reason || log.remarks || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  );
}
