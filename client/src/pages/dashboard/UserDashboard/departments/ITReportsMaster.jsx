import React, { useEffect, useState } from 'react';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITReportsMaster({ isEmbedded = false, onNavigateTab }) {
  const [reportType, setReportType] = useState('technical_requests');
  const [dateRange, setDateRange] = useState('last_30_days');
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const handleGenerateReport = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post('/it/reports/generate', {
        reportType,
        dateRange,
      });
      setReportData(res.data?.data || null);
      showToast('Report generated successfully from MongoDB Atlas records');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate IT report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleGenerateReport();
  }, [reportType, dateRange]);

  const handleExportCSV = () => {
    if (!reportData || !reportData.records || reportData.records.length === 0) {
      showToast('No records available to export');
      return;
    }
    const records = reportData.records;
    const headers = Object.keys(records[0]).filter((k) => k !== '_id' && k !== '__v' && k !== 'secretValue');
    const csvRows = [];
    csvRows.push(headers.join(','));

    records.forEach((row) => {
      const values = headers.map((header) => {
        const val = row[header];
        if (val === null || val === undefined) return '';
        if (typeof val === 'object') return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
        return `"${String(val).replace(/"/g, '""')}"`;
      });
      csvRows.push(values.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IT_Report_${reportType}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    showToast('CSV export downloaded');
  };

  const getReportName = (type) => {
    switch (type) {
      case 'technical_requests': return 'Technical Requests Operational Report';
      case 'projects': return 'IT Projects & Delivery Milestones Report';
      case 'tasks': return 'Engineering Tasks & Logged Effort Report';
      case 'bugs': return 'Defect Backlog & QA Verification Summary';
      case 'tickets': return 'Helpdesk SLA Performance & Resolution Report';
      case 'infrastructure': return 'Infrastructure Expirations & Contract Renewals';
      default: return 'IT Analytics Summary';
    }
  };

  const records = reportData?.records || [];
  const summary = reportData?.summary || {};
  const summaryKeys = Object.keys(summary);

  return (
    <div className="it-module-container" data-testid="it-reports-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">IT Department Operational Reports &amp; Analytics</h2>
          <p className="it-module-desc">
            Generate and export permission-scoped real-time analytics from MongoDB Atlas operational records.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={handleExportCSV}
            disabled={!records.length}
            id="btn-export-csv"
            data-testid="export-csv-btn"
          >
            <span>📥</span> Export CSV
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={handleGenerateReport}
            disabled={loading}
            id="btn-generate-report"
          >
            <span>↻</span> {loading ? 'Generating...' : 'Regenerate'}
          </button>
        </div>
      </div>

      {/* ── Report Filter Controls Toolbar ── */}
      <div className="it-filter-toolbar">
        <div className="it-filter-group">
          <select
            className="it-select"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            id="select-report-type"
            data-testid="report-type-select"
            aria-label="Select Report Type"
          >
            <option value="technical_requests">Technical Requests Audit</option>
            <option value="projects">IT Projects &amp; Milestones</option>
            <option value="tasks">Tasks &amp; Engineering Work Logs</option>
            <option value="bugs">Defect Triage &amp; QA Sign-offs</option>
            <option value="tickets">Support Tickets &amp; SLA Performance</option>
            <option value="infrastructure">Hosting, Domain &amp; SSL Expiry</option>
          </select>

          <select
            className="it-select"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            id="select-date-range"
            aria-label="Select Date Range"
          >
            <option value="today">Today</option>
            <option value="last_7_days">Last 7 Days</option>
            <option value="last_30_days">Last 30 Days</option>
            <option value="this_quarter">This Quarter</option>
            <option value="all_time">All Time</option>
          </select>
        </div>

        <div style={{ fontSize: '0.82rem', color: 'var(--it-slate-600)', fontWeight: 600 }}>
          {records.length} record{records.length !== 1 ? 's' : ''} evaluated
        </div>
      </div>

      {toast && (
        <div className="it-alert-banner it-alert-success">
          <span>✓ {toast}</span>
        </div>
      )}

      {error && (
        <div className="it-alert-banner it-alert-error">
          <span>⚠️ {error}</span>
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={handleGenerateReport}>
            Retry
          </button>
        </div>
      )}

      {/* ── Summary KPI Tiles ── */}
      {summaryKeys.length > 0 && (
        <div className="it-kpi-grid">
          {summaryKeys.slice(0, 4).map((k, idx) => (
            <div key={k} className={`it-kpi-card ${idx === 0 ? 'kpi-blue' : idx === 1 ? 'kpi-green' : idx === 2 ? 'kpi-amber' : 'kpi-purple'}`}>
              <div className="it-kpi-header">
                <span className="it-kpi-label">{k.replace(/([A-Z])/g, ' $1').trim()}</span>
              </div>
              <div className="it-kpi-value">{summary[k]}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Report Results Table ── */}
      <div className="it-table-container">
        {loading ? (
          <div className="it-state-box">
            <div className="it-skeleton-row" style={{ width: '80%' }} />
            <div className="it-skeleton-row" style={{ width: '60%' }} />
            <div className="it-skeleton-row" style={{ width: '70%' }} />
            <p className="it-state-desc" style={{ marginTop: '8px' }}>
              Aggregating live analytics from MongoDB Atlas...
            </p>
          </div>
        ) : records.length === 0 ? (
          <div className="it-state-box">
            <span className="it-state-icon">📈</span>
            <h3 className="it-state-title">No Records for Selected Period</h3>
            <p className="it-state-desc">
              Change the date range or select a different report type to inspect historical entries.
            </p>
          </div>
        ) : (
          <table className="it-mgmt-table" data-testid="it-reports-table">
            <thead>
              <tr>
                {Object.keys(records[0])
                  .filter((k) => k !== '_id' && k !== '__v' && k !== 'secretValue')
                  .slice(0, 7)
                  .map((h) => (
                    <th key={h}>{h.replace(/([A-Z])/g, ' $1').trim()}</th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {records.slice(0, 50).map((row, idx) => (
                <tr key={idx}>
                  {Object.keys(records[0])
                    .filter((k) => k !== '_id' && k !== '__v' && k !== 'secretValue')
                    .slice(0, 7)
                    .map((h) => {
                      const val = row[h];
                      return (
                        <td key={h}>
                          {val === null || val === undefined
                            ? '—'
                            : typeof val === 'object'
                            ? JSON.stringify(val).slice(0, 30)
                            : typeof val === 'boolean'
                            ? val ? 'Yes' : 'No'
                            : String(val)}
                        </td>
                      );
                    })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
