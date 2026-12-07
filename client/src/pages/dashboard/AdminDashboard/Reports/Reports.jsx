import { useState } from 'react';
import apiClient from '../../../../services/apiClient';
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
  const [errorMsg, setErrorMsg] = useState('');
  const [generatedPreview, setGeneratedPreview] = useState(null);

  const extractList = (res) => {
    const d = res?.data?.data !== undefined ? res.data.data : res?.data;
    if (Array.isArray(d)) return d;
    if (Array.isArray(d?.projects)) return d.projects;
    if (Array.isArray(d?.tasks)) return d.tasks;
    if (Array.isArray(d?.users)) return d.users;
    return [];
  };

  const matchesDept = (deptVal) => {
    if (!selectedDept || selectedDept === 'All Departments') return true;
    return String(deptVal || '').trim().toLowerCase() === selectedDept.trim().toLowerCase();
  };

  const matchesMonth = (dateVal) => {
    if (!selectedMonth || !dateVal) return true;
    return String(dateVal).slice(0, 7) === selectedMonth;
  };

  const escapeCsvCell = (val) => {
    const str = val == null ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const downloadCsv = (filename, headers, rows) => {
    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(',')),
    ];
    const blob = new Blob([csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const openPrintView = (title, headers, rows) => {
    const popup = window.open('', '_blank');
    if (!popup) return;
    const tableHead = headers.map((h) => `<th>${h}</th>`).join('');
    const tableRows = rows
      .map((r) => `<tr>${headers.map((h) => `<td>${r[h] ?? '—'}</td>`).join('')}</tr>`)
      .join('');
    popup.document.write(`<!doctype html><html><head><title>${title}</title><style>body{font-family:Arial,sans-serif;margin:28px;color:#0f172a}h1{font-size:20px;margin:0 0 6px}p{color:#64748b;margin:0 0 18px;font-size:13px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left}th{background:#f8fafc;font-weight:700}</style></head><body><h1>${title}</h1><p>Department: ${selectedDept} | Period: ${selectedMonth} | Records: ${rows.length}</p><table><thead><tr>${tableHead}</tr></thead><tbody>${tableRows}</tbody></table><script>window.print();</script></body></html>`);
    popup.document.close();
  };

  const handleGenerate = async (type = 'Selected Report', mode = 'csv') => {
    setGenerating(true);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      let headers = [];
      let rows = [];

      if (type === 'Employee Directory & Headcount') {
        const res = await apiClient.get('/users');
        const users = extractList(res).filter((u) => matchesDept(u.jobDetails?.department || u.department));
        headers = ['Name', 'Email', 'Department', 'Designation', 'Role', 'Status'];
        rows = users.map((u) => ({
          Name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
          Email: u.email || '—',
          Department: u.jobDetails?.department || u.department || 'Unassigned',
          Designation: u.jobDetails?.designation || u.designation || '—',
          Role: u.role || 'employee',
          Status: u.employmentStatus || (u.isActive !== false ? 'Active' : 'Inactive'),
        }));
      } else if (type === 'Monthly Attendance & Shifts') {
        const res = await apiClient.get('/attendance');
        const records = extractList(res).filter(
          (a) => matchesDept(a.user?.department || a.employee?.department) && matchesMonth(a.date || a.createdAt)
        );
        headers = ['Employee', 'Department', 'Date', 'Status', 'Check In', 'Check Out'];
        rows = records.map((a) => ({
          Employee: a.employeeName || a.user?.name || `${a.user?.firstName || ''} ${a.user?.lastName || ''}`.trim() || 'Employee',
          Department: a.user?.department || a.employee?.department || '—',
          Date: String(a.date || a.createdAt || '').slice(0, 10),
          Status: a.status || '—',
          'Check In': a.checkIn || '—',
          'Check Out': a.checkOut || '—',
        }));
      } else if (type === 'Leave Utilization & Approvals') {
        const res = await apiClient.get('/leave-requests');
        const leaves = extractList(res).filter(
          (l) => matchesDept(l.user?.department || l.department) && matchesMonth(l.startDate || l.createdAt)
        );
        headers = ['Employee', 'Leave Type', 'From', 'To', 'Status', 'Reason'];
        rows = leaves.map((l) => ({
          Employee: `${l.user?.firstName || ''} ${l.user?.lastName || ''}`.trim() || l.employeeName || 'Employee',
          'Leave Type': l.leaveType || l.type || 'Leave',
          From: String(l.startDate || l.fromDate || '').slice(0, 10),
          To: String(l.endDate || l.toDate || '').slice(0, 10),
          Status: l.status || 'Pending',
          Reason: l.reason || '—',
        }));
      } else if (type === 'Payroll & Compensation Disbursal') {
        const res = await apiClient.get('/payroll');
        const payrolls = extractList(res).filter(
          (p) => matchesDept(p.user?.department) && (!selectedMonth || p.payPeriod === selectedMonth || matchesMonth(p.effectiveDate))
        );
        headers = ['Employee', 'Department', 'Pay Period', 'Gross (INR)', 'Deductions (INR)', 'Net Salary (INR)', 'Status'];
        rows = payrolls.map((p) => ({
          Employee: `${p.user?.firstName || ''} ${p.user?.lastName || ''}`.trim() || 'Employee',
          Department: p.user?.department || '—',
          'Pay Period': p.payPeriod || '—',
          'Gross (INR)': Number(p.gross || 0),
          'Deductions (INR)': Number(p.totalDeduction || 0),
          'Net Salary (INR)': Number(p.net || 0),
          Status: p.status || 'Pending',
        }));
      } else if (type === 'Project Delivery & Milestones') {
        const res = await apiClient.get('/projects?limit=500');
        const projects = extractList(res).filter((p) => matchesDept(p.department || p.category));
        headers = ['Project Name', 'Category', 'Department', 'Status', 'Progress (%)', 'Due Date'];
        rows = projects.map((p) => ({
          'Project Name': p.name || 'Untitled Project',
          Category: p.category || '—',
          Department: p.department || '—',
          Status: p.status || 'Planning',
          'Progress (%)': Number(p.progress || 0),
          'Due Date': p.dueDate ? String(p.dueDate).slice(0, 10) : '—',
        }));
      } else if (type === 'Task Performance & Backlog') {
        const res = await apiClient.get('/tasks?limit=500');
        const tasks = extractList(res).filter((t) => matchesDept(t.department));
        headers = ['Task Title', 'Department', 'Priority', 'Status', 'Progress (%)', 'Due Date'];
        rows = tasks.map((t) => ({
          'Task Title': t.title || 'Untitled Task',
          Department: t.department || '—',
          Priority: t.priority || 'Medium',
          Status: t.status || 'To Do',
          'Progress (%)': Number(t.progress || 0),
          'Due Date': t.dueDate ? String(t.dueDate).slice(0, 10) : '—',
        }));
      } else {
        const [usersRes, deptsRes, projectsRes, tasksRes, leavesRes, invoicesRes] = await Promise.all([
          apiClient.get('/users'),
          apiClient.get('/admin/departments'),
          apiClient.get('/projects?limit=500'),
          apiClient.get('/tasks?limit=500'),
          apiClient.get('/leave-requests'),
          apiClient.get('/invoices'),
        ]);
        const users = extractList(usersRes);
        const depts = extractList(deptsRes);
        const projects = extractList(projectsRes);
        const tasks = extractList(tasksRes);
        const leaves = extractList(leavesRes);
        const invoices = extractList(invoicesRes);
        headers = ['Metric', 'Value', 'Scope'];
        rows = [
          { Metric: 'Total Employees', Value: users.length, Scope: selectedDept },
          { Metric: 'Active Departments', Value: depts.filter((d) => d.status === 'Active').length, Scope: 'Organization' },
          { Metric: 'Total Projects', Value: projects.length, Scope: selectedDept },
          { Metric: 'Completed Tasks', Value: tasks.filter((t) => t.status === 'Completed').length, Scope: selectedDept },
          { Metric: 'Pending Leave Requests', Value: leaves.filter((l) => l.status === 'Pending').length, Scope: selectedMonth },
          { Metric: 'Total Invoices', Value: invoices.length, Scope: 'Organization' },
        ];
      }

      setGeneratedPreview({ title: type, headers, rows });

      if (mode === 'print') {
        openPrintView(type, headers, rows);
        setSuccessMsg(`${type} print view opened with ${rows.length} live database record(s).`);
      } else {
        const slug = type.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        downloadCsv(`${slug}-${selectedMonth || 'all'}.csv`, headers, rows);
        setSuccessMsg(`${type} exported (${rows.length} live database record(s)).`);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Unable to generate report from live CRM database.');
    } finally {
      setGenerating(false);
    }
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

        {errorMsg && (
          <div className="admin-mgmt-message error" style={{ marginBottom: '1.25rem' }}>
            {errorMsg}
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
              onClick={() => handleGenerate(selectedType === 'All' ? 'Executive Summary' : selectedType, 'csv')}
              disabled={generating}
            >
              {generating ? 'Processing…' : 'Generate Selected Report'}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => handleGenerate(selectedType === 'All' ? 'Executive Summary' : selectedType, 'print')}
              disabled={generating}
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
                    onClick={() => handleGenerate(rep.type, 'csv')}
                    disabled={generating}
                    data-tooltip="Export live CSV report"
                  >
                    Generate Report
                  </button>
                </div>
              </article>
            ))}
        </div>

        {generatedPreview && (
          <div className="admin-card" style={{ marginTop: '1.25rem', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>{generatedPreview.title} ({generatedPreview.rows.length} records)</h3>
              <button type="button" className="secondary-btn" onClick={() => setGeneratedPreview(null)}>
                Close Preview
              </button>
            </div>
            {generatedPreview.rows.length === 0 ? (
              <p style={{ color: '#64748b', margin: 0 }}>No records matched the selected filters.</p>
            ) : (
              <table className="admin-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    {generatedPreview.headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {generatedPreview.rows.slice(0, 25).map((row, idx) => (
                    <tr key={idx}>
                      {generatedPreview.headers.map((h) => (
                        <td key={h}>{row[h] ?? '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
