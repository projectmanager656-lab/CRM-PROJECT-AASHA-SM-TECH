import { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';
import './Departments.css';

// SVG Icons
const IconBuilding = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
    <path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
  </svg>
);

const IconUsers = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const IconShield = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

const IconSearch = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const IconCheck = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const IconArrowLeft = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

const IconPlus = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const IconSettings = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

const AVAILABLE_MODULES = [
  { key: 'dashboard', label: 'Admin Dashboard' },
  { key: 'employees', label: 'Employee Management' },
  { key: 'departments', label: 'Departments Management' },
  { key: 'crm', label: 'CRM (Leads & Clients)' },
  { key: 'projects', label: 'Projects Delivery' },
  { key: 'tasks', label: 'Tasks Monitoring' },
  { key: 'hrms', label: 'HRMS & Operations' },
  { key: 'attendance', label: 'Attendance Management' },
  { key: 'leave-requests', label: 'Leave Requests & Approvals' },
  { key: 'payroll', label: 'Payroll & Compensation' },
  { key: 'finance', label: 'Finance & Invoices' },
  { key: 'it', label: 'IT Department Operations' },
  { key: 'reports', label: 'Reports & Analytics' },
  { key: 'documents', label: 'Company Documents' }
];

export default function Departments() {
  const navigate = useNavigate();

  // Main states
  const [departments, setDepartments] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters & Search
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState('name-asc');

  // Selected Department for Dedicated Workspace
  const [selectedDeptId, setSelectedDeptId] = useState(null);
  const [workspaceData, setWorkspaceData] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [newDeptForm, setNewDeptForm] = useState({ name: '', code: '', description: '', status: 'Active' });

  const [showAssignHeadModal, setShowAssignHeadModal] = useState(false);
  const [selectedHeadId, setSelectedHeadId] = useState('');

  const [showAssignAdminModal, setShowAssignAdminModal] = useState(false);
  const [selectedAdminId, setSelectedAdminId] = useState('');

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferEmployeeId, setTransferEmployeeId] = useState('');

  const [showAdminAccessModal, setShowAdminAccessModal] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState(null);
  const [adminAccessForm, setAdminAccessForm] = useState({
    allowedModules: [],
    assignedDepartments: [],
    isActive: true,
    designation: ''
  });

  const [impactData, setImpactData] = useState(null);
  const [showImpactModal, setShowImpactModal] = useState(false);

  // 1. Fetch Main Department List & Stats
  const fetchDepartments = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [deptRes, statsRes] = await Promise.all([
        apiClient.get('/admin/departments'),
        apiClient.get('/admin/departments/overview-stats')
      ]);
      setDepartments(deptRes.data?.data || []);
      setStats(statsRes.data?.data || null);
    } catch (err) {
      console.error('Error fetching departments:', err);
      setError(err.response?.data?.message || 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  // 2. Fetch Workspace Data when department is selected
  const fetchWorkspace = useCallback(async (id) => {
    try {
      setWorkspaceLoading(true);
      setError('');
      const res = await apiClient.get(`/admin/departments/${id}/workspace`);
      setWorkspaceData(res.data?.data || null);
    } catch (err) {
      console.error('Error loading department workspace:', err);
      setError(err.response?.data?.message || 'Failed to load department workspace');
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const handleOpenWorkspace = (dept) => {
    setSelectedDeptId(dept._id);
    setActiveTab('overview');
    fetchWorkspace(dept._id);
  };

  const handleBackToMain = () => {
    setSelectedDeptId(null);
    setWorkspaceData(null);
    fetchDepartments();
  };

  // Filtered & Sorted Departments
  const filteredDepartments = useMemo(() => {
    return departments
      .filter((dept) => {
        const matchesSearch =
          !search ||
          dept.name?.toLowerCase().includes(search.toLowerCase()) ||
          dept.code?.toLowerCase().includes(search.toLowerCase()) ||
          dept.description?.toLowerCase().includes(search.toLowerCase());

        const matchesStatus = statusFilter === 'All' || dept.status === statusFilter;

        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '');
        if (sortBy === 'name-desc') return (b.name || '').localeCompare(a.name || '');
        if (sortBy === 'employees-desc') return (b.totalEmployees || 0) - (a.totalEmployees || 0);
        if (sortBy === 'projects-desc') return (b.activeProjects || 0) - (a.activeProjects || 0);
        return 0;
      });
  }, [departments, search, statusFilter, sortBy]);

  // Handle Add Department
  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    if (!newDeptForm.name.trim()) return;
    try {
      await apiClient.post('/admin/departments', newDeptForm);
      setSuccess(`Department "${newDeptForm.name}" created successfully!`);
      setShowAddModal(false);
      setNewDeptForm({ name: '', code: '', description: '', status: 'Active' });
      fetchDepartments();
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create department');
    }
  };

  // Handle Assign Head
  const handleSaveHead = async () => {
    if (!workspaceData?.department?._id) return;
    try {
      await apiClient.post(`/admin/departments/${workspaceData.department._id}/assign-head`, {
        managerId: selectedHeadId || null
      });
      setSuccess('Department Head updated successfully!');
      setShowAssignHeadModal(false);
      fetchWorkspace(workspaceData.department._id);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign department head');
    }
  };

  // Handle Assign Admin
  const handleSaveAdmin = async (action = 'assign') => {
    if (!workspaceData?.department?._id || !selectedAdminId) return;
    try {
      await apiClient.post(`/admin/departments/${workspaceData.department._id}/assign-admin`, {
        adminId: selectedAdminId,
        action
      });
      setSuccess(`Admin successfully ${action === 'assign' ? 'assigned to' : 'removed from'} department!`);
      setShowAssignAdminModal(false);
      fetchWorkspace(workspaceData.department._id);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update department admin');
    }
  };

  // Handle Transfer Employee
  const handleTransferEmployee = async () => {
    if (!workspaceData?.department?._id || !transferEmployeeId) return;
    try {
      await apiClient.post(`/admin/departments/${workspaceData.department._id}/transfer-employee`, {
        employeeId: transferEmployeeId,
        newDepartmentName: workspaceData.department.name
      });
      setSuccess('Employee successfully transferred to this department!');
      setShowTransferModal(false);
      setTransferEmployeeId('');
      fetchWorkspace(workspaceData.department._id);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to transfer employee');
    }
  };

  // Handle Admin Access Permissions Update
  const handleOpenAdminAccessModal = (admin) => {
    setEditingAdmin(admin);
    setAdminAccessForm({
      allowedModules: Array.isArray(admin.allowedModules) ? admin.allowedModules : [],
      assignedDepartments: Array.isArray(admin.assignedDepartments) ? admin.assignedDepartments : [admin.department].filter(Boolean),
      isActive: admin.isActive !== false,
      designation: admin.designation || 'Administrator'
    });
    setShowAdminAccessModal(true);
  };

  const handleSaveAdminAccess = async () => {
    if (!editingAdmin?._id) return;
    try {
      await apiClient.put(`/admin/departments/admin-access/${editingAdmin._id}`, adminAccessForm);
      setSuccess(`Access & permissions updated for ${editingAdmin.email}!`);
      setShowAdminAccessModal(false);
      if (workspaceData?.department?._id) {
        fetchWorkspace(workspaceData.department._id);
      }
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update admin permissions');
    }
  };

  // Handle Super Admin direct Leave Action
  const handleLeaveAction = async (leaveId, status) => {
    try {
      await apiClient.post(`/admin/departments/leave-action/${leaveId}`, { status });
      setSuccess(`Leave marked as ${status}!`);
      if (workspaceData?.department?._id) {
        fetchWorkspace(workspaceData.department._id);
      }
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || `Failed to update leave request`);
    }
  };

  // Pre-deactivation Impact Check
  const handleCheckImpact = async (deptId) => {
    try {
      const res = await apiClient.get(`/admin/departments/${deptId}/impact`);
      setImpactData(res.data?.data || null);
      setShowImpactModal(true);
    } catch (err) {
      console.error(err);
    }
  };

  // CSV Report Exporter
  const handleExportCSV = (filename, rows) => {
    if (!rows || !rows.length) return;
    const separator = ',';
    const keys = Object.keys(rows[0]);
    const csvContent =
      keys.join(separator) +
      '\n' +
      rows
        .map((row) => {
          return keys
            .map((k) => {
              let cell = row[k] === null || row[k] === undefined ? '' : row[k];
              cell = cell instanceof Date ? cell.toLocaleString() : cell.toString().replace(/"/g, '""');
              if (cell.search(/("|,|\n)/g) >= 0) cell = `"${cell}"`;
              return cell;
            })
            .join(separator);
        })
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <SuperAdminLayout pageTitle={selectedDeptId ? `Department Management · ${workspaceData?.department?.name || 'Loading...'}` : "Departments Management"}>
      <div className="dept-mgmt-container">
        {/* Global Notifications */}
        {error && (
          <div className="dept-alert dept-alert-error">
            <span>⚠️</span> {error}
            <button style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => setError('')}>✕</button>
          </div>
        )}
        {success && (
          <div className="dept-alert dept-alert-success">
            <span>✓</span> {success}
            <button style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => setSuccess('')}>✕</button>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            VIEW 1: MAIN DEPARTMENTS DIRECTORY
            ═══════════════════════════════════════════════════════════════ */}
        {!selectedDeptId ? (
          <>
            {/* Header */}
            <div className="dept-mgmt-header">
              <div className="dept-mgmt-title-area">
                <h1>
                  <IconBuilding /> Departments Management
                </h1>
                <p>Manage, monitor and control all company departments, employees, administrators and departmental operations from one central location.</p>
              </div>
              <div className="dept-mgmt-header-actions">
                <button className="dept-btn-secondary" onClick={fetchDepartments} disabled={loading}>
                  Refresh
                </button>
                <button className="dept-btn-primary" onClick={() => setShowAddModal(true)}>
                  <IconPlus /> Add Department
                </button>
              </div>
            </div>

            {/* KPI Dashboard */}
            <div className="dept-kpi-grid">
              <div className="dept-kpi-card">
                <div className="dept-kpi-info">
                  <span className="dept-kpi-label">Total Departments</span>
                  <span className="dept-kpi-value">{stats?.totalDepartments ?? departments.length}</span>
                  <span className="dept-kpi-sub">Registered units</span>
                </div>
                <div className="dept-kpi-icon-wrap dept-kpi-icon-blue">
                  <IconBuilding />
                </div>
              </div>

              <div className="dept-kpi-card">
                <div className="dept-kpi-info">
                  <span className="dept-kpi-label">Active Departments</span>
                  <span className="dept-kpi-value">{stats?.activeDepartments ?? departments.filter(d => d.status === 'Active').length}</span>
                  <span className="dept-kpi-sub">Operating units</span>
                </div>
                <div className="dept-kpi-icon-wrap dept-kpi-icon-green">
                  <IconCheck />
                </div>
              </div>

              <div className="dept-kpi-card">
                <div className="dept-kpi-info">
                  <span className="dept-kpi-label">Total Employees</span>
                  <span className="dept-kpi-value">{stats?.totalEmployees ?? '...'}</span>
                  <span className="dept-kpi-sub">Active staff members</span>
                </div>
                <div className="dept-kpi-icon-wrap dept-kpi-icon-purple">
                  <IconUsers />
                </div>
              </div>

              <div className="dept-kpi-card">
                <div className="dept-kpi-info">
                  <span className="dept-kpi-label">Department Admins</span>
                  <span className="dept-kpi-value">{stats?.departmentAdmins ?? '...'}</span>
                  <span className="dept-kpi-sub">Admin panel managers</span>
                </div>
                <div className="dept-kpi-icon-wrap dept-kpi-icon-amber">
                  <IconShield />
                </div>
              </div>

              <div className="dept-kpi-card">
                <div className="dept-kpi-info">
                  <span className="dept-kpi-label">Unassigned Staff</span>
                  <span className="dept-kpi-value" style={{ color: stats?.unassignedEmployees > 0 ? '#e11d48' : '#059669' }}>
                    {stats?.unassignedEmployees ?? 0}
                  </span>
                  <span className="dept-kpi-sub">{stats?.unassignedEmployees > 0 ? 'Action required' : 'All staff assigned'}</span>
                </div>
                <div className="dept-kpi-icon-wrap dept-kpi-icon-rose">
                  <IconUsers />
                </div>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="dept-filter-bar">
              <div className="dept-search-wrap">
                <span className="dept-search-icon"><IconSearch /></span>
                <input
                  type="text"
                  className="dept-search-input"
                  placeholder="Search department name, code, or description..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="dept-select-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>

              <select
                className="dept-select-filter"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="name-asc">Sort: Name (A-Z)</option>
                <option value="name-desc">Sort: Name (Z-A)</option>
                <option value="employees-desc">Sort: Most Employees</option>
                <option value="projects-desc">Sort: Most Projects</option>
              </select>

              {(search || statusFilter !== 'All') && (
                <button
                  className="dept-btn-secondary"
                  onClick={() => { setSearch(''); setStatusFilter('All'); }}
                >
                  Reset
                </button>
              )}

              <span className="dept-filter-count">
                Showing {filteredDepartments.length} of {departments.length} departments
              </span>
            </div>

            {/* Complete Department Directory Table */}
            <div className="dept-table-container">
              <div className="dept-table-scroll">
                <table className="dept-table">
                  <thead>
                    <tr>
                      <th style={{ width: '220px' }}>Department</th>
                      <th style={{ width: '150px' }}>Head / Manager</th>
                      <th style={{ width: '130px' }}>Assigned Admin</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Total Staff</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Active Staff</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Projects</th>
                      <th style={{ width: '240px' }}>Members Preview</th>
                      <th style={{ width: '100px' }}>Status</th>
                      <th style={{ width: '170px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan="9" style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                          Loading company departments and statistics...
                        </td>
                      </tr>
                    ) : filteredDepartments.length === 0 ? (
                      <tr>
                        <td colSpan="9" style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                          No departments matching your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredDepartments.map((dept) => {
                        const managerName = dept.manager
                          ? `${dept.manager.firstName || ''} ${dept.manager.lastName || ''}`.trim() || dept.manager.email
                          : 'Not Assigned';

                        const adminName = dept.adminUsers && dept.adminUsers.length > 0
                          ? `${dept.adminUsers[0].firstName || ''} ${dept.adminUsers[0].lastName || ''}`.trim() || dept.adminUsers[0].email
                          : 'Unassigned';

                        return (
                          <tr key={dept._id}>
                            <td className="dept-name-cell">
                              <span className="dept-code-badge">{dept.code || 'DEPT'}</span>
                              <span>{dept.name}</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: dept.manager ? 500 : 400, color: dept.manager ? '#0f172a' : '#94a3b8' }}>
                                {managerName}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontSize: '0.8rem', color: dept.adminUsers?.length ? '#2563eb' : '#94a3b8' }}>
                                {adminName}
                                {dept.adminUsers?.length > 1 ? ` (+${dept.adminUsers.length - 1})` : ''}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center', fontWeight: 600 }}>
                              {dept.totalEmployees || 0}
                            </td>
                            <td style={{ textAlign: 'center', color: '#059669', fontWeight: 600 }}>
                              {dept.activeEmployees || 0}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{ background: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>
                                {dept.activeProjects || 0}
                              </span>
                            </td>
                            <td>
                              <div className="dept-member-names-preview" title={dept.formattedMemberNames}>
                                {dept.formattedMemberNames || 'No assigned members'}
                              </div>
                            </td>
                            <td>
                              <span className={`dept-status-badge ${dept.status === 'Active' ? 'dept-status-active' : 'dept-status-inactive'}`}>
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                                {dept.status}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <div className="dept-row-actions" style={{ justifyContent: 'flex-end' }}>
                                <button
                                  className="dept-action-manage-btn"
                                  onClick={() => handleOpenWorkspace(dept)}
                                  title="Open dedicated department workspace"
                                >
                                  Manage Department →
                                </button>
                                <button
                                  className="dept-action-icon-btn"
                                  onClick={() => handleCheckImpact(dept._id)}
                                  title="Impact check"
                                >
                                  ℹ️
                                </button>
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
          </>
        ) : (
          /* ═══════════════════════════════════════════════════════════════
             VIEW 2: DEDICATED FULL-WIDTH DEPARTMENT MANAGEMENT WORKSPACE
             ═══════════════════════════════════════════════════════════════ */
          <div className="dept-workspace-container">
            {/* Workspace Header */}
            <div className="dept-ws-header-card">
              <div className="dept-ws-header-top">
                <button className="dept-ws-back-btn" onClick={handleBackToMain}>
                  <IconArrowLeft /> Back to Departments
                </button>
                <div className="dept-ws-header-meta">
                  <span className={`dept-status-badge ${workspaceData?.department?.status === 'Active' ? 'dept-status-active' : 'dept-status-inactive'}`}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                    {workspaceData?.department?.status || 'Active'}
                  </span>
                  <button className="dept-btn-secondary" onClick={() => fetchWorkspace(selectedDeptId)} disabled={workspaceLoading}>
                    Refresh Workspace
                  </button>
                </div>
              </div>

              <div className="dept-ws-title-row">
                <span className="dept-code-badge" style={{ fontSize: '0.9rem', padding: '0.25rem 0.6rem' }}>
                  {workspaceData?.department?.code || 'DEPT'}
                </span>
                <h2 className="dept-ws-title">
                  {workspaceData?.department?.name || 'Department Workspace'}
                </h2>
              </div>
              <p className="dept-ws-desc">
                {workspaceData?.department?.description || 'Company operational department workspace for full administration, employee management, structure, and project monitoring.'}
              </p>

              {/* Quick Details Chips */}
              <div className="dept-ws-quick-chips">
                <span className="dept-ws-chip">
                  Head: <strong>{workspaceData?.department?.manager ? `${workspaceData.department.manager.firstName || ''} ${workspaceData.department.manager.lastName || ''}`.trim() : 'Unassigned'}</strong>
                </span>
                <span className="dept-ws-chip">
                  Admins: <strong>{workspaceData?.admins?.length || 0} Account(s)</strong>
                </span>
                <span className="dept-ws-chip">
                  Total Staff: <strong>{workspaceData?.summary?.totalEmployees || 0}</strong>
                </span>
                <span className="dept-ws-chip">
                  Active Projects: <strong>{workspaceData?.summary?.activeProjectsCount || 0}</strong>
                </span>
                <span className="dept-ws-chip">
                  Pending Leaves: <strong style={{ color: workspaceData?.summary?.pendingLeavesCount > 0 ? '#e11d48' : '#059669' }}>{workspaceData?.summary?.pendingLeavesCount || 0}</strong>
                </span>
                <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
                  <button className="dept-btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }} onClick={() => setShowAssignHeadModal(true)}>
                    Assign Head
                  </button>
                  <button className="dept-btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }} onClick={() => setShowAssignAdminModal(true)}>
                    Assign Admin
                  </button>
                  <button className="dept-btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }} onClick={() => setShowTransferModal(true)}>
                    Transfer Staff In
                  </button>
                </div>
              </div>
            </div>

            {/* Workspace 12-Tab Navigation Bar */}
            <div className="dept-ws-tabs-bar">
              {[
                { id: 'overview', label: 'Overview', icon: '📊' },
                { id: 'employees', label: 'Employees & Team', icon: '👥', badge: workspaceData?.employees?.length },
                { id: 'structure', label: 'Department Structure', icon: '🌳' },
                { id: 'admins', label: 'Admin Management', icon: '🛡️', badge: workspaceData?.admins?.length },
                { id: 'roles', label: 'Roles & Access', icon: '🔑' },
                { id: 'projects', label: 'Projects & Tasks', icon: '💼', badge: workspaceData?.projects?.length },
                { id: 'attendance', label: 'Attendance', icon: '⏱️', badge: workspaceData?.attendance?.stats?.present !== undefined ? `${workspaceData.attendance.stats.present} Present` : undefined },
                { id: 'leaves', label: 'Leave Management', icon: '📅', badge: workspaceData?.summary?.pendingLeavesCount || undefined },
                { id: 'performance', label: 'Performance & Workload', icon: '📈' },
                { id: 'reports', label: 'Reports & Analytics', icon: '📑' },
                { id: 'settings', label: 'Department Settings', icon: '⚙️' },
                { id: 'activity', label: 'Activity History', icon: '📜' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  className={`dept-ws-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && <span className="dept-ws-tab-badge">{tab.badge}</span>}
                </button>
              ))}
            </div>

            {/* Workspace Content Panes */}
            {workspaceLoading ? (
              <div className="dept-ws-pane" style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                Loading department workspace data...
              </div>
            ) : (
              <>
                {/* ── TAB 1: OVERVIEW ── */}
                {activeTab === 'overview' && (() => {
                  const deptDomain = workspaceData?.departmentSpecificMetrics?.domain || 'COMMON';
                  const domainData = workspaceData?.departmentSpecificMetrics?.data || {};
                  const formatCurrency = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

                  return (
                    <div className="dept-ws-pane">
                      <div className="dept-pane-title-row">
                        <div>
                          <h3>{workspaceData?.department?.name} — Operational Control Center</h3>
                          <p>
                            {deptDomain === 'FINANCE' && 'Financial operations, billing pipelines, receivables and expense tracking.'}
                            {deptDomain === 'IT' && 'IT infrastructure, service desk tickets, software bugs, and technical asset renewals.'}
                            {deptDomain === 'BUSINESS_DEVELOPMENT' && 'Sales pipeline, prospective leads, corporate deals, and target tracking.'}
                            {deptDomain === 'HR' && 'Human capital management, employee lifecycle, leaves, and talent recruitment.'}
                            {deptDomain === 'ADMIN' && 'Enterprise governance, administrative panel access, and company-wide oversight.'}
                            {deptDomain === 'COMMON' && 'Real-time department metrics, staffing health, attendance rate, and active deliveries.'}
                          </p>
                        </div>
                      </div>

                      {/* Dynamic Department-Specific KPI Cards */}
                      <div className="dept-kpi-grid" style={{ marginBottom: '1.5rem' }}>
                        {deptDomain === 'FINANCE' && (
                          <>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Total Receivables</span>
                                <span className="dept-kpi-value">{formatCurrency(domainData.totalReceivables)}</span>
                                <span className="dept-kpi-sub">{domainData.pendingInvoicesCount || 0} pending invoices</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-blue"><IconBuilding /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Revenue Collected</span>
                                <span className="dept-kpi-value">{formatCurrency(domainData.totalRevenue)}</span>
                                <span className="dept-kpi-sub">{domainData.paidInvoicesCount || 0} invoices paid</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-green"><IconCheck /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Operating Expenses</span>
                                <span className="dept-kpi-value">{formatCurrency(domainData.totalExpenses)}</span>
                                <span className="dept-kpi-sub">{domainData.totalInvoices || 0} invoices logged</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-amber"><IconSettings /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Pending Approvals</span>
                                <span className="dept-kpi-value" style={{ color: domainData.pendingApprovals > 0 ? '#e11d48' : '#059669' }}>
                                  {domainData.pendingApprovals || 0}
                                </span>
                                <span className="dept-kpi-sub">Awaiting verification</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-purple"><IconShield /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Overdue Invoices</span>
                                <span className="dept-kpi-value" style={{ color: domainData.overdueInvoicesCount > 0 ? '#e11d48' : '#059669' }}>
                                  {domainData.overdueInvoicesCount || 0}
                                </span>
                                <span className="dept-kpi-sub">Urgent settlement required</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-rose"><IconUsers /></div>
                            </div>
                          </>
                        )}

                        {deptDomain === 'IT' && (
                          <>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Open Tickets</span>
                                <span className="dept-kpi-value">{domainData.openTicketsCount || 0}</span>
                                <span className="dept-kpi-sub">of {domainData.totalTickets || 0} total tickets</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-blue"><IconBuilding /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Critical & High Bugs</span>
                                <span className="dept-kpi-value" style={{ color: domainData.criticalBugsCount > 0 ? '#e11d48' : '#059669' }}>
                                  {domainData.criticalBugsCount || 0}
                                </span>
                                <span className="dept-kpi-sub">of {domainData.openBugsCount || 0} open bugs</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-rose"><IconSettings /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Pending Requests</span>
                                <span className="dept-kpi-value">{domainData.pendingRequestsCount || 0}</span>
                                <span className="dept-kpi-sub">Technical assistance tasks</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-amber"><IconShield /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">IT Assets & Infra</span>
                                <span className="dept-kpi-value">{domainData.totalAssets || 0}</span>
                                <span className="dept-kpi-sub">Servers, domains & SSL</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-purple"><IconUsers /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Renewals (30 Days)</span>
                                <span className="dept-kpi-value" style={{ color: domainData.expiringAssetsCount > 0 ? '#e11d48' : '#059669' }}>
                                  {domainData.expiringAssetsCount || 0}
                                </span>
                                <span className="dept-kpi-sub">Upcoming SSL & domain exp</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-green"><IconCheck /></div>
                            </div>
                          </>
                        )}

                        {deptDomain === 'BUSINESS_DEVELOPMENT' && (
                          <>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Pipeline Value</span>
                                <span className="dept-kpi-value">{formatCurrency(domainData.pipelineValue)}</span>
                                <span className="dept-kpi-sub">{domainData.activeDealsCount || 0} active deals</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-blue"><IconBuilding /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Active Leads</span>
                                <span className="dept-kpi-value">{domainData.activeLeadsCount || 0}</span>
                                <span className="dept-kpi-sub">{domainData.qualifiedLeadsCount || 0} qualified</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-green"><IconCheck /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Closed Won Deals</span>
                                <span className="dept-kpi-value" style={{ color: '#059669' }}>{domainData.wonDealsCount || 0}</span>
                                <span className="dept-kpi-sub">of {domainData.totalDeals || 0} total deals</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-purple"><IconShield /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Active Clients</span>
                                <span className="dept-kpi-value">{domainData.clientsCount || 0}</span>
                                <span className="dept-kpi-sub">Corporate client accounts</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-amber"><IconUsers /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Sales Targets</span>
                                <span className="dept-kpi-value">{domainData.targetsCount || 0}</span>
                                <span className="dept-kpi-sub">Target plans tracked</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-rose"><IconSettings /></div>
                            </div>
                          </>
                        )}

                        {deptDomain === 'HR' && (
                          <>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Active Staff</span>
                                <span className="dept-kpi-value">{domainData.activeStaff ?? workspaceData?.summary?.activeEmployees ?? 0}</span>
                                <span className="dept-kpi-sub">of {domainData.totalStaff ?? workspaceData?.summary?.totalEmployees ?? 0} total</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-blue"><IconUsers /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">On Probation</span>
                                <span className="dept-kpi-value">{domainData.probationCount || 0}</span>
                                <span className="dept-kpi-sub">Evaluation in progress</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-amber"><IconSettings /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Pending Leaves</span>
                                <span className="dept-kpi-value" style={{ color: (domainData.pendingLeaves ?? workspaceData?.summary?.pendingLeavesCount) > 0 ? '#e11d48' : '#059669' }}>
                                  {domainData.pendingLeaves ?? workspaceData?.summary?.pendingLeavesCount ?? 0}
                                </span>
                                <span className="dept-kpi-sub">Awaiting Super Admin decision</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-rose"><IconCheck /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Recruitment Pipeline</span>
                                <span className="dept-kpi-value">{domainData.activeRecruitment || 0}</span>
                                <span className="dept-kpi-sub">Candidates active</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-purple"><IconBuilding /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Resignations & Exits</span>
                                <span className="dept-kpi-value" style={{ color: domainData.pendingResignations > 0 ? '#e11d48' : '#64748b' }}>
                                  {domainData.pendingResignations || 0}
                                </span>
                                <span className="dept-kpi-sub">Pending settlement</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-green"><IconShield /></div>
                            </div>
                          </>
                        )}

                        {(deptDomain === 'ADMIN' || deptDomain === 'COMMON') && (
                          <>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Active Staff</span>
                                <span className="dept-kpi-value">{workspaceData?.summary?.activeEmployees || 0}</span>
                                <span className="dept-kpi-sub">of {workspaceData?.summary?.totalEmployees || 0} total</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-blue"><IconUsers /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Today Attendance</span>
                                <span className="dept-kpi-value">{workspaceData?.summary?.attendanceToday?.attendanceRate || 0}%</span>
                                <span className="dept-kpi-sub">{workspaceData?.summary?.attendanceToday?.present || 0} present today</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-green"><IconCheck /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Active Projects</span>
                                <span className="dept-kpi-value">{workspaceData?.summary?.activeProjectsCount || 0}</span>
                                <span className="dept-kpi-sub">{workspaceData?.summary?.completedProjectsCount || 0} completed</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-purple"><IconBuilding /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Pending Tasks</span>
                                <span className="dept-kpi-value">{workspaceData?.summary?.pendingTasksCount || 0}</span>
                                <span className="dept-kpi-sub" style={{ color: workspaceData?.summary?.overdueTasksCount > 0 ? '#e11d48' : '#64748b' }}>
                                  {workspaceData?.summary?.overdueTasksCount || 0} overdue
                                </span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-amber"><IconSettings /></div>
                            </div>
                            <div className="dept-kpi-card">
                              <div className="dept-kpi-info">
                                <span className="dept-kpi-label">Assigned Admins</span>
                                <span className="dept-kpi-value">{workspaceData?.admins?.length || 0}</span>
                                <span className="dept-kpi-sub">Department administration</span>
                              </div>
                              <div className="dept-kpi-icon-wrap dept-kpi-icon-rose"><IconShield /></div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* 3-Column / Multi-Section Grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                        {/* Section 1: Department Metadata */}
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                          <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>Department Details</h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.84rem' }}>
                            <div><span style={{ color: '#64748b' }}>Official Name:</span> <strong>{workspaceData?.department?.name}</strong></div>
                            <div><span style={{ color: '#64748b' }}>Department Code:</span> <span className="dept-code-badge">{workspaceData?.department?.code}</span></div>
                            <div><span style={{ color: '#64748b' }}>Department Head:</span> <strong>{workspaceData?.department?.manager ? `${workspaceData.department.manager.firstName} ${workspaceData.department.manager.lastName}` : 'Unassigned'}</strong></div>
                            <div><span style={{ color: '#64748b' }}>Assigned Admins:</span> <strong>{workspaceData?.admins?.length || 0} Account(s)</strong></div>
                            <div><span style={{ color: '#64748b' }}>Operational Domain:</span> <span className="dept-code-badge" style={{ background: '#e0e7ff', color: '#3730a3' }}>{deptDomain}</span></div>
                            <div><span style={{ color: '#64748b' }}>Established:</span> {new Date(workspaceData?.department?.createdAt).toLocaleDateString()}</div>
                          </div>
                        </div>

                        {/* Section 2: Department-Specific Operational Snapshot */}
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                          <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                            {deptDomain === 'FINANCE' && 'Financial Snapshot'}
                            {deptDomain === 'IT' && 'Technical Service Snapshot'}
                            {deptDomain === 'BUSINESS_DEVELOPMENT' && 'Sales & Pipeline Snapshot'}
                            {deptDomain === 'HR' && 'Human Resources Snapshot'}
                            {(deptDomain === 'ADMIN' || deptDomain === 'COMMON') && 'Operations Snapshot'}
                          </h4>

                          {deptDomain === 'FINANCE' && (
                            <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Total Invoices on Record:</span>
                                <strong>{domainData.totalInvoices || 0}</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Paid Settlement Rate:</span>
                                <strong style={{ color: '#059669' }}>
                                  {domainData.totalInvoices ? Math.round(((domainData.paidInvoicesCount || 0) / domainData.totalInvoices) * 100) : 0}%
                                </strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Pending Verification:</span>
                                <strong style={{ color: domainData.pendingApprovals > 0 ? '#e11d48' : '#334155' }}>
                                  {domainData.pendingApprovals || 0} Requests
                                </strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                                <span style={{ color: '#64748b' }}>Payroll Records:</span>
                                <strong>{domainData.payrollRecordsCount || 0} logged</strong>
                              </div>
                            </div>
                          )}

                          {deptDomain === 'IT' && (
                            <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Ticket Resolution Rate:</span>
                                <strong style={{ color: '#059669' }}>
                                  {domainData.totalTickets ? Math.round(((domainData.resolvedTicketsCount || 0) / domainData.totalTickets) * 100) : 100}%
                                </strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>High/Critical Bugs:</span>
                                <strong style={{ color: domainData.criticalBugsCount > 0 ? '#e11d48' : '#059669' }}>
                                  {domainData.criticalBugsCount || 0}
                                </strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Pending Technical Requests:</span>
                                <strong>{domainData.pendingRequestsCount || 0}</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                                <span style={{ color: '#64748b' }}>SSL & Domain Renewals Due:</span>
                                <strong style={{ color: domainData.expiringAssetsCount > 0 ? '#d97706' : '#334155' }}>
                                  {domainData.expiringAssetsCount || 0} in 30 days
                                </strong>
                              </div>
                            </div>
                          )}

                          {deptDomain === 'BUSINESS_DEVELOPMENT' && (
                            <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Lead Qualification Rate:</span>
                                <strong style={{ color: '#059669' }}>
                                  {domainData.totalLeads ? Math.round(((domainData.qualifiedLeadsCount || 0) / domainData.totalLeads) * 100) : 0}%
                                </strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Active Deal Opportunities:</span>
                                <strong>{domainData.activeDealsCount || 0} deals</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Closed Won Revenue Deals:</span>
                                <strong style={{ color: '#059669' }}>{domainData.wonDealsCount || 0} deals</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                                <span style={{ color: '#64748b' }}>Target Monitoring:</span>
                                <strong>{domainData.targetsCount || 0} active milestones</strong>
                              </div>
                            </div>
                          )}

                          {deptDomain === 'HR' && (
                            <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Today Attendance Rate:</span>
                                <strong style={{ color: '#059669' }}>{workspaceData?.summary?.attendanceToday?.attendanceRate || 0}%</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Probationary Headcount:</span>
                                <strong>{domainData.probationCount || 0} employees</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Pending Leave Applications:</span>
                                <strong style={{ color: (domainData.pendingLeaves ?? workspaceData?.summary?.pendingLeavesCount) > 0 ? '#e11d48' : '#059669' }}>
                                  {domainData.pendingLeaves ?? workspaceData?.summary?.pendingLeavesCount ?? 0}
                                </strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                                <span style={{ color: '#64748b' }}>Candidates in Hiring Funnel:</span>
                                <strong>{domainData.activeRecruitment || 0} candidates</strong>
                              </div>
                            </div>
                          )}

                          {(deptDomain === 'ADMIN' || deptDomain === 'COMMON') && (
                            <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Staff Present Today:</span>
                                <strong style={{ color: '#059669' }}>{workspaceData?.summary?.attendanceToday?.present || 0} / {workspaceData?.summary?.totalEmployees || 0}</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Project Delivery Rate:</span>
                                <strong>
                                  {workspaceData?.summary?.activeProjectsCount + workspaceData?.summary?.completedProjectsCount > 0
                                    ? Math.round((workspaceData.summary.completedProjectsCount / (workspaceData.summary.activeProjectsCount + workspaceData.summary.completedProjectsCount)) * 100)
                                    : 100}%
                                </strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ color: '#64748b' }}>Task Completion Ratio:</span>
                                <strong>{workspaceData?.summary?.pendingTasksCount || 0} pending</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                                <span style={{ color: '#64748b' }}>Administrative Admins:</span>
                                <strong>{workspaceData?.admins?.length || 0} assigned</strong>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Section 3: Department-Specific Quick Operations */}
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                          <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>Quick Operations</h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                            {deptDomain === 'FINANCE' && (
                              <>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/super-admin/invoices')}>
                                  💳 Open Invoices & Billing Center →
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/super-admin/payroll')}>
                                  💰 Staff Payroll & Compensation →
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('employees')}>
                                  👥 Department Staff Directory ({workspaceData?.employees?.length || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('admins')}>
                                  🛡️ Control Finance Admin Accounts ({workspaceData?.admins?.length || 0})
                                </button>
                              </>
                            )}

                            {deptDomain === 'IT' && (
                              <>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('projects')}>
                                  💼 Track Ongoing IT Delivery Projects ({workspaceData?.summary?.activeProjectsCount || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('employees')}>
                                  👥 Manage IT Technical Team ({workspaceData?.employees?.length || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('admins')}>
                                  🛡️ IT Admin Panel Permissions ({workspaceData?.admins?.length || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('roles')}>
                                  🔑 Department Role Privileges Matrix
                                </button>
                              </>
                            )}

                            {deptDomain === 'BUSINESS_DEVELOPMENT' && (
                              <>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/super-admin/crm')}>
                                  🎯 Open CRM Leads & Clients →
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('employees')}>
                                  👥 Business Development Team ({workspaceData?.employees?.length || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('performance')}>
                                  📈 Sales Workload & Performance
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('reports')}>
                                  📑 Export BD Records (CSV)
                                </button>
                              </>
                            )}

                            {deptDomain === 'HR' && (
                              <>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('leaves')}>
                                  📅 Review Leave Applications ({domainData.pendingLeaves ?? workspaceData?.summary?.pendingLeavesCount ?? 0} Pending)
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('attendance')}>
                                  ⏱️ Monitor Department Attendance ({workspaceData?.summary?.attendanceToday?.present || 0} Present)
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('employees')}>
                                  👥 Staff Directory & Team Structure ({workspaceData?.employees?.length || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('structure')}>
                                  🌳 Department Hierarchy & Teams
                                </button>
                              </>
                            )}

                            {(deptDomain === 'ADMIN' || deptDomain === 'COMMON') && (
                              <>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('employees')}>
                                  👥 Manage Staff Directory ({workspaceData?.employees?.length || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('admins')}>
                                  🛡️ Control Admin Panel Access ({workspaceData?.admins?.length || 0})
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('leaves')}>
                                  📅 Review Leaves & Approvals ({workspaceData?.summary?.pendingLeavesCount || 0} Pending)
                                </button>
                                <button className="dept-btn-secondary" style={{ justifyContent: 'flex-start' }} onClick={() => setActiveTab('projects')}>
                                  💼 Track Active Projects ({workspaceData?.summary?.activeProjectsCount || 0})
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* ── TAB 2: EMPLOYEES & TEAM ── */}
                {activeTab === 'employees' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Employee Directory</h3>
                        <p>Complete lifecycle management, roles, and profiles for staff assigned to this department.</p>
                      </div>
                      <button className="dept-btn-primary" onClick={() => setShowTransferModal(true)}>
                        <IconPlus /> Transfer Employee In
                      </button>
                    </div>

                    <div className="dept-table-container">
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Name</th>
                              <th>Employee ID</th>
                              <th>Email</th>
                              <th>Designation</th>
                              <th>Team</th>
                              <th>Reporting Manager</th>
                              <th>Role</th>
                              <th>Status</th>
                              <th>Last Login</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.employees?.length === 0 ? (
                              <tr>
                                <td colSpan="9" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                                  No employees currently assigned to this department.
                                </td>
                              </tr>
                            ) : (
                              workspaceData?.employees?.map((emp) => (
                                <tr key={emp._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>
                                    {`${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email}
                                  </td>
                                  <td><span className="dept-code-badge">{emp.jobDetails?.employeeId || 'EMP'}</span></td>
                                  <td>{emp.email}</td>
                                  <td>{emp.designation || 'Staff'}</td>
                                  <td>{emp.jobDetails?.team || 'Core Team'}</td>
                                  <td>{emp.jobDetails?.reportingManager || 'Not Set'}</td>
                                  <td><span className="dept-code-badge">{emp.rbacRoleKey || emp.role}</span></td>
                                  <td>
                                    <span className={`dept-status-badge ${emp.isActive ? 'dept-status-active' : 'dept-status-inactive'}`}>
                                      {emp.isActive ? 'Active' : 'Inactive'}
                                    </span>
                                  </td>
                                  <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    {emp.lastLogin ? new Date(emp.lastLogin).toLocaleDateString() : 'Never'}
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

                {/* ── TAB 3: DEPARTMENT STRUCTURE ── */}
                {activeTab === 'structure' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Organizational Hierarchy</h3>
                        <p>Reporting hierarchy: Head → Managers → Team Leads → Teams → Employees</p>
                      </div>
                      <button className="dept-btn-secondary" onClick={() => setShowAssignHeadModal(true)}>
                        Change Department Head
                      </button>
                    </div>

                    <div className="dept-org-tree">
                      {/* Level 1: Head */}
                      <div className="dept-org-level">
                        <span className="dept-org-level-title">Department Head</span>
                        <div className="dept-org-cards-row">
                          <div className="dept-org-card head-card">
                            <span className="dept-org-card-name">
                              {workspaceData?.department?.manager
                                ? `${workspaceData.department.manager.firstName || ''} ${workspaceData.department.manager.lastName || ''}`.trim()
                                : 'No Head Assigned'}
                            </span>
                            <span className="dept-org-card-role">Department Head / Manager</span>
                            <span className="dept-org-card-email">
                              {workspaceData?.department?.manager?.email || 'Assign an employee as department head'}
                            </span>
                          </div>
                        </div>
                        <div className="dept-org-connector" />
                      </div>

                      {/* Level 2: Managers */}
                      <div className="dept-org-level">
                        <span className="dept-org-level-title">Department Managers ({workspaceData?.structure?.managers?.length || 0})</span>
                        <div className="dept-org-cards-row">
                          {workspaceData?.structure?.managers?.length === 0 ? (
                            <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>No designated managers</span>
                          ) : (
                            workspaceData?.structure?.managers?.map((m) => (
                              <div key={m._id} className="dept-org-card">
                                <span className="dept-org-card-name">{`${m.firstName || ''} ${m.lastName || ''}`.trim()}</span>
                                <span className="dept-org-card-role">{m.designation || 'Manager'}</span>
                                <span className="dept-org-card-email">{m.email}</span>
                              </div>
                            ))
                          )}
                        </div>
                        <div className="dept-org-connector" />
                      </div>

                      {/* Level 3: Teams */}
                      <div className="dept-org-level">
                        <span className="dept-org-level-title">Teams & Groups ({workspaceData?.structure?.teams?.length || 0})</span>
                        <div className="dept-org-cards-row">
                          {workspaceData?.structure?.teams?.map((team, idx) => (
                            <div key={idx} className="dept-org-card" style={{ borderTop: '3px solid #2563eb' }}>
                              <span className="dept-org-card-name">{team.name}</span>
                              <span className="dept-org-card-role">{team.memberCount} Staff Member(s)</span>
                              <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.25rem' }}>
                                {team.members?.slice(0, 3).map(m => m.firstName).join(', ')}
                                {team.members?.length > 3 ? ` +${team.members.length - 3} more` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 4: ADMIN MANAGEMENT ── */}
                {activeTab === 'admins' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Admin Panel & Access Governance</h3>
                        <p>Super Admin controls which Admin accounts can access this department and what modules they can operate in the Admin panel.</p>
                      </div>
                      <button className="dept-btn-primary" onClick={() => setShowAssignAdminModal(true)}>
                        <IconShield /> Assign Admin Account
                      </button>
                    </div>

                    <div className="dept-table-container">
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Admin Account</th>
                              <th>Email</th>
                              <th>Assigned Departments</th>
                              <th>Allowed Modules</th>
                              <th>Status</th>
                              <th>Last Login</th>
                              <th style={{ textAlign: 'right' }}>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.admins?.length === 0 ? (
                              <tr>
                                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                                  No Admin accounts currently assigned to this department.
                                </td>
                              </tr>
                            ) : (
                              workspaceData?.admins?.map((adm) => (
                                <tr key={adm._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>
                                    {`${adm.firstName || ''} ${adm.lastName || ''}`.trim() || adm.email}
                                  </td>
                                  <td>{adm.email}</td>
                                  <td>
                                    <span className="dept-code-badge">
                                      {Array.isArray(adm.assignedDepartments) && adm.assignedDepartments.length
                                        ? adm.assignedDepartments.join(', ')
                                        : adm.department || 'All'}
                                    </span>
                                  </td>
                                  <td>
                                    <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                                      {Array.isArray(adm.allowedModules) && adm.allowedModules.length
                                        ? `${adm.allowedModules.length} Modules Authorized`
                                        : 'Full Admin Access'}
                                    </span>
                                  </td>
                                  <td>
                                    <span className={`dept-status-badge ${adm.isActive ? 'dept-status-active' : 'dept-status-inactive'}`}>
                                      {adm.isActive ? 'Active' : 'Inactive'}
                                    </span>
                                  </td>
                                  <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    {adm.lastLogin ? new Date(adm.lastLogin).toLocaleDateString() : 'Never'}
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    <button
                                      className="dept-btn-secondary"
                                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.76rem' }}
                                      onClick={() => handleOpenAdminAccessModal(adm)}
                                    >
                                      Configure Access Matrix
                                    </button>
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

                {/* ── TAB 5: ROLES & ACCESS ── */}
                {activeTab === 'roles' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Roles & Access Governance</h3>
                        <p>Distribution of roles and assigned privileges among department employees.</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                      {workspaceData?.rolesAndAccess?.roles?.map((r, idx) => (
                        <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                          <span className="dept-code-badge" style={{ fontSize: '0.82rem' }}>{r.roleKey}</span>
                          <div style={{ marginTop: '0.5rem', fontSize: '1.4rem', fontWeight: 700, color: '#0f172a' }}>
                            {r.userCount} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#64748b' }}>Staff assigned</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── TAB 6: PROJECTS & TASKS ── */}
                {activeTab === 'projects' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Projects & Tasks</h3>
                        <p>Delivery tracking and work assignments associated with {workspaceData?.department?.name}.</p>
                      </div>
                    </div>

                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Projects ({workspaceData?.projects?.length || 0})
                    </h4>
                    <div className="dept-table-container" style={{ marginBottom: '1.5rem' }}>
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Project Name</th>
                              <th>Status</th>
                              <th>Priority</th>
                              <th>Progress</th>
                              <th>Start Date</th>
                              <th>End Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.projects?.length === 0 ? (
                              <tr>
                                <td colSpan="6" style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                                  No projects currently assigned to this department.
                                </td>
                              </tr>
                            ) : (
                              workspaceData?.projects?.map((proj) => (
                                <tr key={proj._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>{proj.name}</td>
                                  <td>
                                    <span className="dept-code-badge">{proj.status}</span>
                                  </td>
                                  <td>{proj.priority || 'Medium'}</td>
                                  <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                      <div style={{ flex: 1, height: 6, background: '#e2e8f0', borderRadius: 3, overflow: 'hidden' }}>
                                        <div style={{ width: `${proj.progress || 0}%`, height: '100%', background: '#2563eb' }} />
                                      </div>
                                      <span style={{ fontSize: '0.74rem', fontWeight: 600 }}>{proj.progress || 0}%</span>
                                    </div>
                                  </td>
                                  <td>{proj.startDate ? new Date(proj.startDate).toLocaleDateString() : 'N/A'}</td>
                                  <td>{proj.endDate ? new Date(proj.endDate).toLocaleDateString() : 'N/A'}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Active Tasks ({workspaceData?.tasks?.length || 0})
                    </h4>
                    <div className="dept-table-container">
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Task Title</th>
                              <th>Assigned Staff</th>
                              <th>Status</th>
                              <th>Priority</th>
                              <th>Due Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.tasks?.length === 0 ? (
                              <tr>
                                <td colSpan="5" style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                                  No tasks currently logged for this department.
                                </td>
                              </tr>
                            ) : (
                              workspaceData?.tasks?.slice(0, 15).map((t) => (
                                <tr key={t._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>{t.title || t.name}</td>
                                  <td>
                                    {t.assignedTo
                                      ? `${t.assignedTo.firstName || ''} ${t.assignedTo.lastName || ''}`.trim() || t.assignedTo.email
                                      : 'Unassigned'}
                                  </td>
                                  <td><span className="dept-code-badge">{t.status || 'Pending'}</span></td>
                                  <td>{t.priority || 'Normal'}</td>
                                  <td>{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : 'N/A'}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 7: ATTENDANCE ── */}
                {activeTab === 'attendance' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Daily Attendance Monitoring</h3>
                        <p>Real-time attendance tracking, check-in records, and punctuality rate for {workspaceData?.department?.name}.</p>
                      </div>
                      <button className="dept-btn-secondary" onClick={() => fetchWorkspace(workspaceData?.department?._id)}>
                        Refresh Today's Records
                      </button>
                    </div>

                    {/* Attendance KPI Cards */}
                    <div className="dept-kpi-grid" style={{ marginBottom: '1.5rem' }}>
                      <div className="dept-kpi-card">
                        <div className="dept-kpi-info">
                          <span className="dept-kpi-label">Attendance Rate</span>
                          <span className="dept-kpi-value">{workspaceData?.summary?.attendanceToday?.attendanceRate || 0}%</span>
                          <span className="dept-kpi-sub">Overall department punctuality</span>
                        </div>
                        <div className="dept-kpi-icon-wrap dept-kpi-icon-green"><IconCheck /></div>
                      </div>
                      <div className="dept-kpi-card">
                        <div className="dept-kpi-info">
                          <span className="dept-kpi-label">Present</span>
                          <span className="dept-kpi-value" style={{ color: '#059669' }}>
                            {workspaceData?.attendance?.stats?.present || workspaceData?.summary?.attendanceToday?.present || 0}
                          </span>
                          <span className="dept-kpi-sub">Checked in today</span>
                        </div>
                        <div className="dept-kpi-icon-wrap dept-kpi-icon-blue"><IconUsers /></div>
                      </div>
                      <div className="dept-kpi-card">
                        <div className="dept-kpi-info">
                          <span className="dept-kpi-label">Late Arrival</span>
                          <span className="dept-kpi-value" style={{ color: '#d97706' }}>
                            {workspaceData?.attendance?.stats?.late || workspaceData?.summary?.attendanceToday?.late || 0}
                          </span>
                          <span className="dept-kpi-sub">Logged after grace time</span>
                        </div>
                        <div className="dept-kpi-icon-wrap dept-kpi-icon-amber"><IconSettings /></div>
                      </div>
                      <div className="dept-kpi-card">
                        <div className="dept-kpi-info">
                          <span className="dept-kpi-label">Half Day</span>
                          <span className="dept-kpi-value" style={{ color: '#7c3aed' }}>
                            {workspaceData?.attendance?.stats?.halfDay || workspaceData?.summary?.attendanceToday?.halfDay || 0}
                          </span>
                          <span className="dept-kpi-sub">Partial shift marked</span>
                        </div>
                        <div className="dept-kpi-icon-wrap dept-kpi-icon-purple"><IconBuilding /></div>
                      </div>
                      <div className="dept-kpi-card">
                        <div className="dept-kpi-info">
                          <span className="dept-kpi-label">Absent / Unrecorded</span>
                          <span className="dept-kpi-value" style={{ color: '#dc2626' }}>
                            {workspaceData?.attendance?.stats?.absent || workspaceData?.summary?.attendanceToday?.absent || 0}
                          </span>
                          <span className="dept-kpi-sub">Not checked in today</span>
                        </div>
                        <div className="dept-kpi-icon-wrap dept-kpi-icon-rose"><IconUsers /></div>
                      </div>
                    </div>

                    {/* Attendance Records Table */}
                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Today's Staff Check-In Records ({workspaceData?.attendance?.todayRecords?.length || 0})
                    </h4>
                    <div className="dept-table-container">
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Employee Name</th>
                              <th>Email</th>
                              <th>Status</th>
                              <th>Clock In</th>
                              <th>Clock Out</th>
                              <th>Work Hours</th>
                              <th>Work Mode</th>
                            </tr>
                          </thead>
                          <tbody>
                            {!workspaceData?.attendance?.todayRecords || workspaceData.attendance.todayRecords.length === 0 ? (
                              <tr>
                                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                                  No attendance entries logged yet for this department today.
                                </td>
                              </tr>
                            ) : (
                              workspaceData.attendance.todayRecords.map((rec) => (
                                <tr key={rec._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>
                                    {rec.user ? `${rec.user.firstName || ''} ${rec.user.lastName || ''}`.trim() || rec.user.email : 'Employee'}
                                  </td>
                                  <td>{rec.user?.email || 'N/A'}</td>
                                  <td>
                                    <span className={`dept-status-badge ${rec.status === 'Present' ? 'dept-status-active' : rec.status === 'Late' ? 'dept-status-inactive' : 'dept-kpi-icon-amber'}`}>
                                      {rec.status}
                                    </span>
                                  </td>
                                  <td>{rec.clockIn ? new Date(rec.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (rec.checkInTime || 'N/A')}</td>
                                  <td>{rec.clockOut ? new Date(rec.clockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (rec.checkOutTime || '—')}</td>
                                  <td>{rec.workHours ? `${rec.workHours} hrs` : (rec.status === 'Present' ? 'In Progress' : '—')}</td>
                                  <td><span className="dept-code-badge">{rec.workMode || rec.mode || 'Office'}</span></td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 8: LEAVE MANAGEMENT ── */}
                {activeTab === 'leaves' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Leave Requests & Approvals</h3>
                        <p>Review leave applications, manage employee absence allowances, and take direct administrative action.</p>
                      </div>
                    </div>

                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Pending Leave Requests ({workspaceData?.leaves?.filter(l => l.status === 'Pending').length || 0})
                    </h4>
                    <div className="dept-table-container" style={{ marginBottom: '1.5rem' }}>
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Staff Member</th>
                              <th>Type</th>
                              <th>Dates</th>
                              <th>Reason</th>
                              <th>Status</th>
                              <th style={{ textAlign: 'right' }}>Super Admin Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.leaves?.filter(l => l.status === 'Pending').length === 0 ? (
                              <tr>
                                <td colSpan="6" style={{ textAlign: 'center', padding: '1.5rem', color: '#059669', fontWeight: 500 }}>
                                  ✓ No pending leave requests requiring review.
                                </td>
                              </tr>
                            ) : (
                              workspaceData.leaves.filter(l => l.status === 'Pending').map((leave) => (
                                <tr key={leave._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>
                                    {leave.user ? `${leave.user.firstName || ''} ${leave.user.lastName || ''}`.trim() || leave.user.email : 'Staff'}
                                  </td>
                                  <td><span className="dept-code-badge">{leave.type}</span></td>
                                  <td>
                                    {new Date(leave.startDate).toLocaleDateString()} - {new Date(leave.endDate).toLocaleDateString()}
                                  </td>
                                  <td>{leave.reason}</td>
                                  <td>
                                    <span className="dept-status-badge dept-status-inactive">
                                      Pending Review
                                    </span>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                                      <button
                                        className="dept-btn-primary"
                                        style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem' }}
                                        onClick={() => handleLeaveAction(leave._id, 'Approved')}
                                      >
                                        ✓ Approve
                                      </button>
                                      <button
                                        className="dept-btn-secondary"
                                        style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem', color: '#dc2626' }}
                                        onClick={() => handleLeaveAction(leave._id, 'Rejected')}
                                      >
                                        ✕ Reject
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Leave History & Decided Applications ({workspaceData?.leaves?.filter(l => l.status !== 'Pending').length || 0})
                    </h4>
                    <div className="dept-table-container">
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Staff Member</th>
                              <th>Type</th>
                              <th>Dates</th>
                              <th>Reason</th>
                              <th>Status</th>
                              <th>Review Note</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.leaves?.filter(l => l.status !== 'Pending').length === 0 ? (
                              <tr>
                                <td colSpan="6" style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                                  No historical leave records available.
                                </td>
                              </tr>
                            ) : (
                              workspaceData.leaves.filter(l => l.status !== 'Pending').slice(0, 20).map((leave) => (
                                <tr key={leave._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>
                                    {leave.user ? `${leave.user.firstName || ''} ${leave.user.lastName || ''}`.trim() || leave.user.email : 'Staff'}
                                  </td>
                                  <td><span className="dept-code-badge">{leave.type}</span></td>
                                  <td>
                                    {new Date(leave.startDate).toLocaleDateString()} - {new Date(leave.endDate).toLocaleDateString()}
                                  </td>
                                  <td>{leave.reason}</td>
                                  <td>
                                    <span className={`dept-status-badge ${leave.status === 'Approved' ? 'dept-status-active' : 'dept-status-inactive'}`}>
                                      {leave.status}
                                    </span>
                                  </td>
                                  <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    {leave.reviewNote || `Decided by Admin`}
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

                {/* ── TAB 8: PERFORMANCE & WORKLOAD ── */}
                {activeTab === 'performance' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Workload & Operational Capacity</h3>
                        <p>Calculated task workload distribution across department staff.</p>
                      </div>
                    </div>

                    <div className="dept-table-container">
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Staff Member</th>
                              <th>Designation</th>
                              <th style={{ textAlign: 'center' }}>Total Tasks</th>
                              <th style={{ textAlign: 'center' }}>Completed</th>
                              <th style={{ textAlign: 'center' }}>Pending</th>
                              <th>Workload Balance</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.workload?.map((w) => (
                              <tr key={w._id}>
                                <td style={{ fontWeight: 600, color: '#0f172a' }}>{w.name}</td>
                                <td>{w.designation || 'Staff'}</td>
                                <td style={{ textAlign: 'center', fontWeight: 600 }}>{w.totalTasks}</td>
                                <td style={{ textAlign: 'center', color: '#059669', fontWeight: 600 }}>{w.completedTasks}</td>
                                <td style={{ textAlign: 'center', color: w.pendingTasks > 3 ? '#e11d48' : '#334155', fontWeight: 600 }}>{w.pendingTasks}</td>
                                <td>
                                  <span className={`dept-status-badge ${w.workloadScore === 'Optimal' ? 'dept-status-active' : w.workloadScore === 'Medium' ? 'dept-status-inactive' : 'dept-kpi-icon-amber'}`}>
                                    {w.workloadScore} Load
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 9: REPORTS & ANALYTICS ── */}
                {activeTab === 'reports' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Reports & Data Export</h3>
                        <p>Generate and export department operational reports in CSV format.</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>Staff Directory Export</h4>
                        <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 1rem' }}>Export complete list of department employees with contact info and roles.</p>
                        <button
                          className="dept-btn-primary"
                          onClick={() => handleExportCSV(`${workspaceData?.department?.name}_Staff_Directory`, workspaceData?.employees?.map(e => ({
                            Name: `${e.firstName || ''} ${e.lastName || ''}`.trim(),
                            Email: e.email,
                            Designation: e.designation,
                            Role: e.rbacRoleKey || e.role,
                            Status: e.isActive ? 'Active' : 'Inactive'
                          })))}
                        >
                          📥 Export Staff Directory (CSV)
                        </button>
                      </div>

                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>Projects & Tasks Export</h4>
                        <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 1rem' }}>Export ongoing deliveries and assigned tasks.</p>
                        <button
                          className="dept-btn-primary"
                          onClick={() => handleExportCSV(`${workspaceData?.department?.name}_Projects`, workspaceData?.projects?.map(p => ({
                            Project: p.name,
                            Status: p.status,
                            Priority: p.priority,
                            Progress: `${p.progress || 0}%`
                          })))}
                        >
                          📥 Export Projects List (CSV)
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 10: SETTINGS & LIFECYCLE ── */}
                {activeTab === 'settings' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Settings & Lifecycle</h3>
                        <p>Configure department metadata, code, status, and view deactivation impact.</p>
                      </div>
                    </div>

                    <div style={{ maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div className="dept-form-group">
                        <label>Department Name</label>
                        <input
                          type="text"
                          className="dept-form-input"
                          value={workspaceData?.department?.name || ''}
                          readOnly
                        />
                      </div>

                      <div className="dept-form-group">
                        <label>Department Code</label>
                        <input
                          type="text"
                          className="dept-form-input"
                          value={workspaceData?.department?.code || ''}
                          readOnly
                        />
                      </div>

                      <div className="dept-form-group">
                        <label>Status</label>
                        <input
                          type="text"
                          className="dept-form-input"
                          value={workspaceData?.department?.status || 'Active'}
                          readOnly
                        />
                      </div>

                      <div style={{ marginTop: '1rem', padding: '1rem', background: '#fff1f2', border: '1px solid #fecaca', borderRadius: '8px' }}>
                        <h4 style={{ margin: '0 0 0.5rem', color: '#991b1b', fontSize: '0.92rem' }}>Deactivation Impact Assessment</h4>
                        <p style={{ margin: '0 0 0.75rem', fontSize: '0.82rem', color: '#7f1d1d' }}>
                          Before deactivating this department, verify its impact on active employees, admins, and projects.
                        </p>
                        <button className="dept-btn-secondary" style={{ color: '#dc2626' }} onClick={() => handleCheckImpact(workspaceData?.department?._id)}>
                          Run Impact Check
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 11: ACTIVITY HISTORY ── */}
                {activeTab === 'activity' && (
                  <div className="dept-ws-pane">
                    <div className="dept-pane-title-row">
                      <div>
                        <h3>Department Administrative Audit Trail</h3>
                        <p>Complete historical logs of administrative and access events.</p>
                      </div>
                    </div>

                    <div className="dept-table-container">
                      <div className="dept-table-scroll">
                        <table className="dept-table">
                          <thead>
                            <tr>
                              <th>Timestamp</th>
                              <th>Actor</th>
                              <th>Action</th>
                              <th>Module</th>
                              <th>Reason / Summary</th>
                              <th>Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.auditHistory?.length === 0 ? (
                              <tr>
                                <td colSpan="6" style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                                  No audit events recorded for this department yet.
                                </td>
                              </tr>
                            ) : (
                              workspaceData?.auditHistory?.map((log) => (
                                <tr key={log._id}>
                                  <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    {new Date(log.date || log.createdAt).toLocaleString()}
                                  </td>
                                  <td style={{ fontWeight: 600 }}>{log.performedByName || 'Admin'}</td>
                                  <td><span className="dept-code-badge">{log.action}</span></td>
                                  <td>{log.moduleName || log.moduleKey}</td>
                                  <td>{log.reason || 'Administrative update'}</td>
                                  <td>
                                    <span className="dept-status-badge dept-status-active">
                                      {log.result || 'SUCCESS'}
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
              </>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            MODALS
            ═══════════════════════════════════════════════════════════════ */}

        {/* 1. Add Department Modal */}
        {showAddModal && (
          <div className="dept-modal-backdrop">
            <div className="dept-modal-box">
              <div className="dept-modal-header">
                <h3>Add New Department</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowAddModal(false)}>✕</button>
              </div>
              <form onSubmit={handleCreateDepartment}>
                <div className="dept-modal-body">
                  <div className="dept-form-group">
                    <label>Department Name *</label>
                    <input
                      type="text"
                      className="dept-form-input"
                      placeholder="e.g. Information Technology, Quality Assurance..."
                      value={newDeptForm.name}
                      onChange={(e) => setNewDeptForm({ ...newDeptForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="dept-form-group">
                    <label>Department Code</label>
                    <input
                      type="text"
                      className="dept-form-input"
                      placeholder="e.g. IT, QA, FIN..."
                      value={newDeptForm.code}
                      onChange={(e) => setNewDeptForm({ ...newDeptForm, code: e.target.value.toUpperCase() })}
                    />
                  </div>
                  <div className="dept-form-group">
                    <label>Description</label>
                    <textarea
                      className="dept-form-textarea"
                      rows="3"
                      placeholder="Enter department scope and responsibilities..."
                      value={newDeptForm.description}
                      onChange={(e) => setNewDeptForm({ ...newDeptForm, description: e.target.value })}
                    />
                  </div>
                  <div className="dept-form-group">
                    <label>Status</label>
                    <select
                      className="dept-form-select"
                      value={newDeptForm.status}
                      onChange={(e) => setNewDeptForm({ ...newDeptForm, status: e.target.value })}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>
                <div className="dept-modal-footer">
                  <button type="button" className="dept-btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                  <button type="submit" className="dept-btn-primary">Create Department</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 2. Assign Head Modal */}
        {showAssignHeadModal && (
          <div className="dept-modal-backdrop">
            <div className="dept-modal-box">
              <div className="dept-modal-header">
                <h3>Assign Department Head</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowAssignHeadModal(false)}>✕</button>
              </div>
              <div className="dept-modal-body">
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  Select an employee to lead <strong>{workspaceData?.department?.name}</strong>.
                </p>
                <div className="dept-form-group">
                  <label>Select Head / Manager</label>
                  <select
                    className="dept-form-select"
                    value={selectedHeadId}
                    onChange={(e) => setSelectedHeadId(e.target.value)}
                  >
                    <option value="">-- Remove Current Head --</option>
                    {workspaceData?.employees?.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {`${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email} ({emp.designation || 'Staff'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="dept-modal-footer">
                <button className="dept-btn-secondary" onClick={() => setShowAssignHeadModal(false)}>Cancel</button>
                <button className="dept-btn-primary" onClick={handleSaveHead}>Save Department Head</button>
              </div>
            </div>
          </div>
        )}

        {/* 3. Assign Admin Modal */}
        {showAssignAdminModal && (
          <div className="dept-modal-backdrop">
            <div className="dept-modal-box">
              <div className="dept-modal-header">
                <h3>Assign Admin to Department</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowAssignAdminModal(false)}>✕</button>
              </div>
              <div className="dept-modal-body">
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  Assign an existing Admin account to manage <strong>{workspaceData?.department?.name}</strong> in the Admin panel.
                </p>
                <div className="dept-form-group">
                  <label>Select Admin Account</label>
                  <select
                    className="dept-form-select"
                    value={selectedAdminId}
                    onChange={(e) => setSelectedAdminId(e.target.value)}
                  >
                    <option value="">-- Choose Admin --</option>
                    {workspaceData?.allSystemAdmins?.map((adm) => (
                      <option key={adm._id} value={adm._id}>
                        {`${adm.firstName || ''} ${adm.lastName || ''}`.trim() || adm.email} ({adm.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="dept-modal-footer">
                <button className="dept-btn-secondary" onClick={() => setShowAssignAdminModal(false)}>Cancel</button>
                <button className="dept-btn-primary" onClick={() => handleSaveAdmin('assign')} disabled={!selectedAdminId}>
                  Assign Admin
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4. Transfer Employee Modal */}
        {showTransferModal && (
          <div className="dept-modal-backdrop">
            <div className="dept-modal-box">
              <div className="dept-modal-header">
                <h3>Transfer Staff Member In</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowTransferModal(false)}>✕</button>
              </div>
              <div className="dept-modal-body">
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  Select an employee from another department or unassigned pool to transfer into <strong>{workspaceData?.department?.name}</strong>.
                </p>
                <div className="dept-form-group">
                  <label>Select Employee</label>
                  <select
                    className="dept-form-select"
                    value={transferEmployeeId}
                    onChange={(e) => setTransferEmployeeId(e.target.value)}
                  >
                    <option value="">-- Select Employee --</option>
                    {departments
                      .filter(d => d.name !== workspaceData?.department?.name)
                      .flatMap(d => d.members || [])
                      .map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name || m.email} ({m.designation || 'Staff'})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="dept-modal-footer">
                <button className="dept-btn-secondary" onClick={() => setShowTransferModal(false)}>Cancel</button>
                <button className="dept-btn-primary" onClick={handleTransferEmployee} disabled={!transferEmployeeId}>
                  Transfer Employee
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 5. Admin Panel Module Access Matrix Modal */}
        {showAdminAccessModal && (
          <div className="dept-modal-backdrop">
            <div className="dept-modal-box" style={{ maxWidth: '800px' }}>
              <div className="dept-modal-header">
                <h3>Admin Panel Module Access Matrix · {editingAdmin?.email}</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowAdminAccessModal(false)}>✕</button>
              </div>
              <div className="dept-modal-body">
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  Configure what modules and operational areas this Admin can access inside the Admin Panel.
                </p>

                <div className="dept-form-group">
                  <label>Designation / Title</label>
                  <input
                    type="text"
                    className="dept-form-input"
                    value={adminAccessForm.designation}
                    onChange={(e) => setAdminAccessForm({ ...adminAccessForm, designation: e.target.value })}
                  />
                </div>

                <div className="dept-form-group">
                  <label>Allowed Modules in Admin Panel</label>
                  <div className="dept-modules-grid">
                    {AVAILABLE_MODULES.map((mod) => {
                      const isChecked = adminAccessForm.allowedModules.includes(mod.key);
                      return (
                        <label key={mod.key} className="dept-module-checkbox-label">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...adminAccessForm.allowedModules, mod.key]
                                : adminAccessForm.allowedModules.filter(k => k !== mod.key);
                              setAdminAccessForm({ ...adminAccessForm, allowedModules: next });
                            }}
                          />
                          <span>{mod.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="dept-form-group">
                  <label>Assigned Department Scope</label>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {departments.map((d) => {
                      const isAssigned = adminAccessForm.assignedDepartments.includes(d.name);
                      return (
                        <button
                          key={d._id}
                          type="button"
                          className={`dept-btn-secondary ${isAssigned ? 'dept-btn-primary' : ''}`}
                          style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                          onClick={() => {
                            const next = isAssigned
                              ? adminAccessForm.assignedDepartments.filter(n => n !== d.name)
                              : [...adminAccessForm.assignedDepartments, d.name];
                            setAdminAccessForm({ ...adminAccessForm, assignedDepartments: next });
                          }}
                        >
                          {d.name} {isAssigned ? '✓' : '+'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="dept-form-group">
                  <label>Account Status</label>
                  <select
                    className="dept-form-select"
                    value={adminAccessForm.isActive ? 'Active' : 'Inactive'}
                    onChange={(e) => setAdminAccessForm({ ...adminAccessForm, isActive: e.target.value === 'Active' })}
                  >
                    <option value="Active">Active Account</option>
                    <option value="Inactive">Deactivated / Suspended</option>
                  </select>
                </div>
              </div>
              <div className="dept-modal-footer">
                <button className="dept-btn-secondary" onClick={() => setShowAdminAccessModal(false)}>Cancel</button>
                <button className="dept-btn-primary" onClick={handleSaveAdminAccess}>Save Access Permissions</button>
              </div>
            </div>
          </div>
        )}

        {/* 6. Deactivation Impact Assessment Modal */}
        {showImpactModal && (
          <div className="dept-modal-backdrop">
            <div className="dept-modal-box">
              <div className="dept-modal-header">
                <h3>Department Impact Assessment</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowImpactModal(false)}>✕</button>
              </div>
              <div className="dept-modal-body">
                <div className={`dept-alert ${impactData?.impactLevel === 'HIGH' ? 'dept-alert-error' : impactData?.impactLevel === 'MEDIUM' ? 'dept-alert-warning' : 'dept-alert-success'}`}>
                  {impactData?.warningMessage}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Assigned Employees</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{impactData?.employeesCount || 0}</div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Active Projects</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{impactData?.activeProjectsCount || 0}</div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Pending Tasks</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{impactData?.pendingTasksCount || 0}</div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Assigned Admins</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{impactData?.adminsCount || 0}</div>
                  </div>
                </div>
              </div>
              <div className="dept-modal-footer">
                <button className="dept-btn-primary" onClick={() => setShowImpactModal(false)}>Close Assessment</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  );
}
