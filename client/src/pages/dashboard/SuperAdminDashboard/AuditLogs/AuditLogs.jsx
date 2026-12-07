import { useCallback, useEffect, useState } from 'react';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ totalCount: 0, successCount: 0, deniedCount: 0, failedCount: 0 });
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/super-admin/audit-logs', {
        params: { search: search || undefined, result: resultFilter },
      });
      const payload = res.data?.data || {};
      setLogs(Array.isArray(payload.logs) ? payload.logs : []);
      setSummary(payload.summary || { totalCount: 0, successCount: 0, deniedCount: 0, failedCount: 0 });
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load access audit logs.');
    } finally {
      setLoading(false);
    }
  }, [search, resultFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <SuperAdminLayout pageTitle="Audit Logs">
      <div className="page-card">
        <div className="page-header-row">
          <div>
            <div className="section-kicker">Compliance &amp; Security</div>
            <h2>Access Audit Logs</h2>
            <p className="section-subtitle">
              Real-time RBAC, module access, and privilege change audit trail from MongoDB Atlas (`accessaudits`).
            </p>
          </div>
          <button type="button" className="secondary-btn" onClick={fetchLogs} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh Logs'}
          </button>
        </div>

        <div className="stats-grid" style={{ marginTop: '1.25rem', marginBottom: '1.25rem' }}>
          <div className="stat-card">
            <span className="stat-label">Total Audit Events</span>
            <strong className="stat-value">{summary.totalCount ?? 0}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Succeeded</span>
            <strong className="stat-value" style={{ color: '#059669' }}>{summary.successCount ?? 0}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Denied</span>
            <strong className="stat-value" style={{ color: '#d97706' }}>{summary.deniedCount ?? 0}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Failed</span>
            <strong className="stat-value" style={{ color: '#dc2626' }}>{summary.failedCount ?? 0}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <input
            type="text"
            className="superadmin-resource-search"
            style={{ flex: '1 1 260px', margin: 0 }}
            placeholder="Search employee, actor, module, or action..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value)}
            style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          >
            <option value="All">All Results</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="DENIED">DENIED</option>
            <option value="FAILED">FAILED</option>
          </select>
        </div>

        {error && <div className="resource-message error">{error}</div>}

        {loading ? (
          <div className="resource-empty">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="resource-empty">No audit events recorded matching current filters.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Subject</th>
                  <th>Action</th>
                  <th>Module</th>
                  <th>Result</th>
                  <th>Performed By</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</td>
                    <td>
                      <strong>{log.employeeName || '—'}</strong>
                      {log.department && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{log.department}</div>}
                    </td>
                    <td>{log.action || '—'}</td>
                    <td>{log.moduleName || log.moduleKey || 'Core'}</td>
                    <td>
                      <span
                        className="sac-kpi-pill"
                        style={{
                          background: log.result === 'SUCCESS' ? '#dcfce7' : log.result === 'DENIED' ? '#fef3c7' : '#fee2e2',
                          color: log.result === 'SUCCESS' ? '#166534' : log.result === 'DENIED' ? '#92400e' : '#991b1b',
                        }}
                      >
                        {log.result || 'SUCCESS'}
                      </span>
                    </td>
                    <td>{log.performedByName || 'System Admin'}</td>
                    <td>{log.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  );
}
