import { useCallback, useEffect, useState } from 'react';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';

const formatBytes = (bytes) => {
  if (bytes == null) return '—';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
};

export default function DatabaseBackup() {
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStatus = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/super-admin/database-backup');
      setStatusData(res.data?.data || null);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to inspect database cluster status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleDownloadSnapshot = () => {
    if (!statusData) return;
    const blob = new Blob([JSON.stringify(statusData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mongodb-cluster-summary-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const db = statusData?.database || {};
  const collections = statusData?.collections || [];

  return (
    <SuperAdminLayout pageTitle="Database Backup">
      <div className="page-card">
        <div className="page-header-row">
          <div>
            <div className="section-kicker">Infrastructure</div>
            <h2>MongoDB Atlas Cluster &amp; Snapshot Telemetry</h2>
            <p className="section-subtitle">
              Live database storage metrics and collection document counts (masked credentials).
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button type="button" className="secondary-btn" onClick={fetchStatus} disabled={loading}>
              {loading ? 'Checking...' : 'Refresh Status'}
            </button>
            <button type="button" className="primary-btn" onClick={handleDownloadSnapshot} disabled={!statusData}>
              Export Telemetry JSON
            </button>
          </div>
        </div>

        {error && <div className="resource-message error" style={{ marginTop: '1rem' }}>{error}</div>}

        {loading ? (
          <div className="resource-empty">Querying MongoDB Atlas cluster telemetry...</div>
        ) : statusData ? (
          <>
            <div className="stats-grid" style={{ marginTop: '1.25rem', marginBottom: '1.25rem' }}>
              <div className="stat-card">
                <span className="stat-label">Cluster State</span>
                <strong className="stat-value" style={{ textTransform: 'capitalize' }}>{db.state || '—'}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">Database Name</span>
                <strong className="stat-value" style={{ fontSize: '1.05rem' }}>{db.name || '—'}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">Data Size</span>
                <strong className="stat-value">{formatBytes(db.dataSizeBytes)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">Storage Size</span>
                <strong className="stat-value">{formatBytes(db.storageSizeBytes)}</strong>
              </div>
            </div>

            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Collection Name</th>
                    <th>Document Count</th>
                    <th>Cluster Host</th>
                  </tr>
                </thead>
                <tbody>
                  {collections.map((col) => (
                    <tr key={col.name}>
                      <td><code>{col.name}</code></td>
                      <td><strong>{col.count}</strong></td>
                      <td>{db.cluster || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </SuperAdminLayout>
  );
}
