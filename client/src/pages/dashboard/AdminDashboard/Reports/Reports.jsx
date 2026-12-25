import { useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import './Reports.css';

const reportTypes = [
  {
    id: 'REP-001',
    type: 'Employee Directory & Headcount',
    category: 'Human Resources',
    description: 'Comprehensive roster with designation, department, joining date, and active employment status.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    id: 'REP-002',
    type: 'Monthly Attendance & Shifts',
    category: 'Workforce Operations',
    description: 'Daily check-in logs, total present days, absenteeism rates, and shift completion metrics.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
  },
  {
    id: 'REP-003',
    type: 'Leave Utilization & Approvals',
    category: 'HR Management',
    description: 'Summary of approved, pending, and rejected leave requests with leave balance tracking.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    id: 'REP-004',
    type: 'Payroll & Compensation Disbursal',
    category: 'Finance & Accounts',
    description: 'Detailed monthly salary disbursements, tax deductions, bonuses, and net payouts in INR.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },
  {
    id: 'REP-005',
    type: 'Project Delivery & Milestones',
    category: 'Projects & Operations',
    description: 'Status of active client projects, completion percentages, deliverables, and team allocations.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    id: 'REP-006',
    type: 'Task Performance & Backlog',
    category: 'Task Management',
    description: 'High-priority task execution, SLA compliance, pending task aging, and team throughput.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="9 11 12 14 22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
];

export default function Reports({ Layout = AdminLayout }) {
  const [selectedType, setSelectedType] = useState('All');
  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [generating, setGenerating] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const handleGenerate = (type = 'Selected Report') => {
    setGenerating(true);
    setSuccessMsg('');
    setTimeout(() => {
      setGenerating(false);
      setSuccessMsg(`${type} generated successfully in background.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    }, 600);
  };

  return (
    <Layout pageTitle="Reports & Analytics">
      <div className="admin-page admin-mgmt-container">
        {/* Page Header */}
        <div className="admin-mgmt-header">
          <div className="admin-mgmt-title-area">
            <h2>Reports &amp; Analytics Suite</h2>
            <p>Generate, customize, and export real-time organizational performance and compliance reports.</p>
          </div>
          <button
            type="button"
            className="admin-mgmt-btn-primary"
            onClick={() => handleGenerate('Executive Summary')}
            disabled={generating}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            {generating ? 'Exporting...' : 'Export Executive Summary'}
          </button>
        </div>

        {/* 4 Compact Summary Cards */}
        <div className="admin-mgmt-kpi-grid">
          <div className="admin-mgmt-kpi-card">
            <div className="admin-mgmt-kpi-icon" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </div>
            <div className="admin-mgmt-kpi-content">
              <span className="admin-mgmt-kpi-label">AVAILABLE TEMPLATES</span>
              <strong className="admin-mgmt-kpi-value">6</strong>
            </div>
          </div>

          <div className="admin-mgmt-kpi-card">
            <div className="admin-mgmt-kpi-icon" style={{ background: '#ecfdf5', color: '#047857' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <div className="admin-mgmt-kpi-content">
              <span className="admin-mgmt-kpi-label">FORMATS SUPPORTED</span>
              <strong className="admin-mgmt-kpi-value">PDF, CSV</strong>
            </div>
          </div>

          <div className="admin-mgmt-kpi-card">
            <div className="admin-mgmt-kpi-icon" style={{ background: '#fffbeb', color: '#b45309' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div className="admin-mgmt-kpi-content">
              <span className="admin-mgmt-kpi-label">DATA SOURCE</span>
              <strong className="admin-mgmt-kpi-value">MongoDB Atlas</strong>
            </div>
          </div>

          <div className="admin-mgmt-kpi-card">
            <div className="admin-mgmt-kpi-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div className="admin-mgmt-kpi-content">
              <span className="admin-mgmt-kpi-label">ACCESS TIER</span>
              <strong className="admin-mgmt-kpi-value">Admin Role</strong>
            </div>
          </div>
        </div>

        {successMsg && (
          <div className="admin-mgmt-message success" style={{ marginBottom: '1.25rem' }}>
            {successMsg}
          </div>
        )}

        {/* Filter Configuration Card */}
        <div className="report-filters admin-card">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '0.45rem', fontWeight: '600', fontSize: '0.82rem', color: '#334155' }}>
                Select Report Module
              </label>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}
              >
                <option value="All">All Report Modules</option>
                {reportTypes.map((rep) => (
                  <option key={rep.id} value={rep.type}>{rep.type}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.45rem', fontWeight: '600', fontSize: '0.82rem', color: '#334155' }}>
                Reporting Month / Period
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.45rem', fontWeight: '600', fontSize: '0.82rem', color: '#334155' }}>
                Target Department
              </label>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}
              >
                <option value="All Departments">All Departments</option>
                <option value="HR">Human Resources</option>
                <option value="Business Development">Business Development</option>
                <option value="Finance">Finance &amp; Accounts</option>
                <option value="IT">IT Operations</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem' }}>
            <button
              type="button"
              className="primary-btn"
              onClick={() => handleGenerate(selectedType === 'All' ? 'Consolidated Report' : selectedType)}
              disabled={generating}
            >
              {generating ? 'Processing…' : 'Generate Selected Report'}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => handleGenerate('Print Summary')}
            >
              Print / Save View
            </button>
          </div>
        </div>

        {/* 6 Report Templates Grid */}
        <div className="reports-grid">
          {reportTypes
            .filter((rep) => selectedType === 'All' || rep.type === selectedType)
            .map((rep) => (
              <article key={rep.id} className="report-card admin-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.85rem' }}>
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '10px',
                      background: '#fff7ed',
                      color: '#ea580c',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid #ffedd5',
                    }}
                  >
                    <span style={{ width: '20px', height: '20px' }}>{rep.icon}</span>
                  </div>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      padding: '0.2rem 0.55rem',
                      borderRadius: '4px',
                      background: '#f8fafc',
                      color: '#64748b',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    {rep.category}
                  </span>
                </div>

                <h3>{rep.type}</h3>
                <p>{rep.description}</p>

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ flex: 1 }}
                    onClick={() => handleGenerate(rep.type)}
                    data-tooltip="Generate and view live report"
                  >
                    Generate Report
                  </button>
                </div>
              </article>
            ))}
        </div>
      </div>
    </Layout>
  );
}
