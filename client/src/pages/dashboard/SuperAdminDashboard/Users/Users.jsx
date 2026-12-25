import { useEffect, useState, useMemo, useCallback } from 'react';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';
import './Users.css';

const accountName = (account) =>
  `${account?.firstName || ''} ${account?.lastName || ''}`.trim() || account?.email || 'User';

const getInitials = (name) => {
  const parts = String(name || '').trim().split(/\s+/);
  if (!parts.length || !parts[0]) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export default function Users() {
  // Main Data States
  const [accounts, setAccounts] = useState([]);
  const [roles, setRoles] = useState([]);
  const [departmentsList, setDepartmentsList] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters & Search
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortField, setSortField] = useState('createdAt');
  const [sortAsc, setSortAsc] = useState(false);

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Modals & Drawers States
  const [viewDrawerAccount, setViewDrawerAccount] = useState(null);
  const [viewDrawerDetails, setViewDrawerDetails] = useState(null);
  const [viewDrawerLoading, setViewDrawerLoading] = useState(false);

  const [editModalAccount, setEditModalAccount] = useState(null);
  const [editForm, setEditForm] = useState({});

  const [deptModalAccount, setDeptModalAccount] = useState(null);
  const [deptForm, setDeptForm] = useState({ department: '', reportingManager: '', reason: '', remarks: '' });

  const [roleModalAccount, setRoleModalAccount] = useState(null);
  const [roleForm, setRoleForm] = useState({ roleId: '' });

  const [permsModalAccount, setPermsModalAccount] = useState(null);
  const [permsData, setPermsData] = useState(null);
  const [permsLoading, setPermsLoading] = useState(false);

  const [statusModalAccount, setStatusModalAccount] = useState(null);
  const [statusForm, setStatusForm] = useState({ status: 'active', reason: '' });

  const [securityModalAccount, setSecurityModalAccount] = useState(null);
  const [securityForm, setSecurityForm] = useState({ newPassword: '', actionType: 'reset' });
  const [tempPasswordResult, setTempPasswordResult] = useState('');

  const [historyDrawerAccount, setHistoryDrawerAccount] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Bulk Modals
  const [bulkDeptModalOpen, setBulkDeptModalOpen] = useState(false);
  const [bulkDeptValue, setBulkDeptValue] = useState('');

  const [bulkRoleModalOpen, setBulkRoleModalOpen] = useState(false);
  const [bulkRoleValue, setBulkRoleValue] = useState('');

  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Load Data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [accountsRes, rolesRes, deptsRes, statsRes] = await Promise.all([
        apiClient.get('/rbac/accounts'),
        apiClient.get('/rbac/roles'),
        apiClient.get('/departments').catch(() => ({ data: { data: [] } })),
        apiClient.get('/rbac/statistics').catch(() => ({ data: { data: null } })),
      ]);

      const accountsData = accountsRes.data.data || [];
      const rolesData = rolesRes.data.data || [];
      const deptsData = deptsRes.data.data || [];
      const statsData = statsRes.data.data || null;

      setAccounts(accountsData);
      setRoles(rolesData);
      setStats(statsData);

      // Collect distinct departments
      const set = new Set();
      deptsData.forEach((d) => d.name && set.add(d.name));
      accountsData.forEach((a) => {
        if (a.department && a.department !== 'Department not assigned' && a.department !== 'Administration' && a.department !== 'Executive Administration') {
          set.add(a.department);
        }
      });
      set.add('IT');
      set.add('Tech');
      set.add('HR');
      set.add('Finance');
      set.add('Business Development');
      setDepartmentsList(Array.from(set).sort());

      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load user accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filtering Logic
  const filteredAccounts = useMemo(() => {
    return accounts.filter((account) => {
      const fullName = accountName(account).toLowerCase();
      const email = (account.email || '').toLowerCase();
      const phone = (account.phone || '').toLowerCase();
      const empId = (account.jobDetails?.employeeId || '').toLowerCase();
      const s = search.toLowerCase().trim();

      const matchesSearch = !s || fullName.includes(s) || email.includes(s) || phone.includes(s) || empId.includes(s);

      const dept = account.department || 'Department not assigned';
      const matchesDept =
        deptFilter === 'All' ||
        (deptFilter === 'Unassigned'
          ? !account.department || account.department === 'Department not assigned'
          : dept.toLowerCase() === deptFilter.toLowerCase());

      const roleKey = account.rbacRoleKey || account.role || '';
      const matchesRole =
        roleFilter === 'All' ||
        roleKey.toLowerCase() === roleFilter.toLowerCase() ||
        (account.rbacRoleId && account.rbacRoleId === roleFilter);

      const matchesType = typeFilter === 'All' || account.accountType === typeFilter;

      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Active' && account.isActive !== false) ||
        (statusFilter === 'Inactive' && account.isActive === false);

      return matchesSearch && matchesDept && matchesRole && matchesType && matchesStatus;
    });
  }, [accounts, search, deptFilter, roleFilter, typeFilter, statusFilter]);

  // Sorting Logic
  const sortedAccounts = useMemo(() => {
    const list = [...filteredAccounts];
    list.sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];

      if (sortField === 'name') {
        valA = accountName(a).toLowerCase();
        valB = accountName(b).toLowerCase();
      } else if (sortField === 'createdAt') {
        valA = new Date(a.createdAt || 0);
        valB = new Date(b.createdAt || 0);
      }

      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });
    return list;
  }, [filteredAccounts, sortField, sortAsc]);

  // Pagination Logic
  const totalPages = Math.max(1, Math.ceil(sortedAccounts.length / pageSize));
  const paginatedAccounts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedAccounts.slice(start, start + pageSize);
  }, [sortedAccounts, currentPage, pageSize]);

  // Selection Logic
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(new Set(paginatedAccounts.map((a) => `${a.accountType}:${a._id}`)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectRow = (key) => {
    const next = new Set(selectedIds);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelectedIds(next);
  };

  // ── Open View Profile Drawer ──
  const handleOpenViewProfile = async (account) => {
    setViewDrawerAccount(account);
    setViewDrawerLoading(true);
    setViewDrawerDetails(null);
    try {
      const res = await apiClient.get(`/rbac/accounts/${account.accountType}/${account._id}`);
      setViewDrawerDetails(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load profile details.');
    } finally {
      setViewDrawerLoading(false);
    }
  };

  // ── Open Edit User Modal ──
  const handleOpenEdit = (account) => {
    setEditModalAccount(account);
    setEditForm({
      firstName: account.firstName || '',
      lastName: account.lastName || '',
      email: account.email || '',
      phone: account.phone || account.personalInfo?.phoneNumber || '',
      designation: account.designation || account.jobDetails?.designation || '',
      department: account.department || account.jobDetails?.department || '',
      reportingManager: account.jobDetails?.reportingManager || '',
      workLocation: account.location || account.jobDetails?.workLocation || '',
      emergencyContact: account.emergencyContact || '',
      employmentStatus: account.employmentStatus || 'Active',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editModalAccount) return;
    setActionSubmitting(true);
    setError('');
    try {
      await apiClient.put(`/rbac/accounts/${editModalAccount.accountType}/${editModalAccount._id}`, editForm);
      setSuccess(`User details updated for ${editForm.firstName} ${editForm.lastName}.`);
      setEditModalAccount(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update user details.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // ── Open Assign Department Modal ──
  const handleOpenDeptModal = (account) => {
    setDeptModalAccount(account);
    setDeptForm({
      department: account.department && account.department !== 'Department not assigned' ? account.department : '',
      reportingManager: account.jobDetails?.reportingManager || '',
      reason: '',
      remarks: '',
    });
  };

  const handleSaveDept = async (e) => {
    e.preventDefault();
    if (!deptModalAccount) return;
    setActionSubmitting(true);
    setError('');
    try {
      await apiClient.patch(`/rbac/accounts/${deptModalAccount.accountType}/${deptModalAccount._id}/department`, deptForm);
      setSuccess(`Department successfully assigned to ${deptForm.department}.`);
      setDeptModalAccount(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign department.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // ── Open Assign Role Modal ──
  const handleOpenRoleModal = (account) => {
    setRoleModalAccount(account);
    setRoleForm({ roleId: account.rbacRoleId || '' });
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!roleModalAccount || !roleForm.roleId) return;
    setActionSubmitting(true);
    setError('');
    try {
      await apiClient.patch(`/rbac/accounts/${roleModalAccount.accountType}/${roleModalAccount._id}/role`, {
        roleId: roleForm.roleId,
      });
      setSuccess(`RBAC role successfully updated for ${accountName(roleModalAccount)}.`);
      setRoleModalAccount(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update role.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // ── Open Permissions Modal ──
  const handleOpenPermsModal = async (account) => {
    setPermsModalAccount(account);
    setPermsLoading(true);
    setPermsData(null);
    try {
      const res = await apiClient.get(`/rbac/accounts/${account.accountType}/${account._id}/permissions`);
      setPermsData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load account permissions.');
    } finally {
      setPermsLoading(false);
    }
  };

  const handleToggleModuleRestriction = (modKey) => {
    if (!permsData) return;
    const current = new Set(permsData.account.restrictedModules || []);
    if (current.has(modKey)) current.delete(modKey);
    else current.add(modKey);
    setPermsData({
      ...permsData,
      account: { ...permsData.account, restrictedModules: Array.from(current) },
    });
  };

  const handleSavePermissions = async () => {
    if (!permsModalAccount || !permsData) return;
    setActionSubmitting(true);
    setError('');
    try {
      await apiClient.put(`/rbac/accounts/${permsModalAccount.accountType}/${permsModalAccount._id}/permissions`, {
        restrictedModules: permsData.account.restrictedModules,
        accessStatus: permsData.account.accessStatus,
        customPermissions: permsData.account.customPermissions,
        reason: 'Super Admin tailored permissions',
      });
      setSuccess(`Permissions updated for ${accountName(permsModalAccount)}.`);
      setPermsModalAccount(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update permissions.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // ── Open Account Status Modal ──
  const handleOpenStatusModal = (account) => {
    setStatusModalAccount(account);
    setStatusForm({
      status: account.isActive ? 'deactivate' : 'active',
      reason: '',
    });
  };

  const handleSaveStatus = async (e) => {
    e.preventDefault();
    if (!statusModalAccount) return;
    setActionSubmitting(true);
    setError('');
    try {
      await apiClient.patch(`/rbac/accounts/${statusModalAccount.accountType}/${statusModalAccount._id}/status`, statusForm);
      setSuccess(`Account status updated for ${accountName(statusModalAccount)}.`);
      setStatusModalAccount(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update account status.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // ── Open Security Modal (Password Reset & Force Logout) ──
  const handleOpenSecurityModal = (account) => {
    setSecurityModalAccount(account);
    setSecurityForm({ newPassword: '', actionType: 'reset' });
    setTempPasswordResult('');
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!securityModalAccount) return;
    setActionSubmitting(true);
    setError('');
    setTempPasswordResult('');
    try {
      const res = await apiClient.post(`/rbac/accounts/${securityModalAccount.accountType}/${securityModalAccount._id}/reset-password`, {
        newPassword: securityForm.newPassword || undefined,
      });
      if (res.data.data?.temporaryPassword) {
        setTempPasswordResult(res.data.data.temporaryPassword);
      }
      setSuccess(res.data.data?.message || 'Password reset completed.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleForceLogout = async () => {
    if (!securityModalAccount) return;
    setActionSubmitting(true);
    setError('');
    try {
      await apiClient.post(`/rbac/accounts/${securityModalAccount.accountType}/${securityModalAccount._id}/force-logout`);
      setSuccess(`Active sessions revoked for ${accountName(securityModalAccount)}.`);
      setSecurityModalAccount(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to force logout.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // ── Open History Drawer ──
  const handleOpenHistory = async (account) => {
    setHistoryDrawerAccount(account);
    setHistoryLoading(true);
    setHistoryList([]);
    try {
      const res = await apiClient.get(`/rbac/accounts/${account.accountType}/${account._id}/activity`);
      setHistoryList(res.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load user history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  // ── Bulk Actions Execution ──
  const handleBulkAssignDept = async () => {
    if (!bulkDeptValue || selectedIds.size === 0) return;
    setActionSubmitting(true);
    setError('');
    const employeeIds = Array.from(selectedIds)
      .filter((k) => k.startsWith('employee:'))
      .map((k) => k.split(':')[1]);

    if (!employeeIds.length) {
      setError('Selected accounts must be Employees to assign a department.');
      setActionSubmitting(false);
      return;
    }

    try {
      const res = await apiClient.post('/rbac/accounts/bulk-department', {
        accountIds: employeeIds,
        department: bulkDeptValue,
      });
      setSuccess(res.data.message || 'Bulk department assignment completed.');
      setBulkDeptModalOpen(false);
      setSelectedIds(new Set());
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to perform bulk department assignment.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleBulkAssignRole = async () => {
    if (!bulkRoleValue || selectedIds.size === 0) return;
    setActionSubmitting(true);
    setError('');
    const accountsPayload = Array.from(selectedIds).map((k) => {
      const [type, id] = k.split(':');
      return { accountType: type, accountId: id };
    });

    try {
      const res = await apiClient.post('/rbac/accounts/bulk-role', {
        accounts: accountsPayload,
        roleId: bulkRoleValue,
      });
      setSuccess(res.data.message || 'Bulk role assignment completed.');
      setBulkRoleModalOpen(false);
      setSelectedIds(new Set());
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to perform bulk role assignment.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleBulkStatusChange = async (targetStatus) => {
    if (selectedIds.size === 0) return;
    setActionSubmitting(true);
    setError('');
    const accountsPayload = Array.from(selectedIds).map((k) => {
      const [type, id] = k.split(':');
      return { accountType: type, accountId: id };
    });

    try {
      const res = await apiClient.post('/rbac/accounts/bulk-status', {
        accounts: accountsPayload,
        status: targetStatus,
      });
      setSuccess(res.data.message || 'Bulk status update completed.');
      setSelectedIds(new Set());
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update accounts status.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // ── Export CSV ──
  const handleExportCSV = () => {
    const recordsToExport = selectedIds.size > 0
      ? accounts.filter((a) => selectedIds.has(`${a.accountType}:${a._id}`))
      : filteredAccounts;

    const headers = ['Name', 'Email', 'Account Type', 'Department', 'Designation', 'Current Role', 'Status', 'Last Login', 'Created At'];
    const rows = recordsToExport.map((a) => [
      `"${accountName(a)}"`,
      `"${a.email || ''}"`,
      `"${a.accountType || ''}"`,
      `"${a.department || 'Unassigned'}"`,
      `"${a.designation || 'Staff'}"`,
      `"${a.currentRoleLabel || ''}"`,
      `"${a.isActive !== false ? 'Active' : 'Inactive'}"`,
      `"${a.lastLogin ? new Date(a.lastLogin).toLocaleDateString() : 'Never'}"`,
      `"${a.createdAt ? new Date(a.createdAt).toLocaleDateString() : ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `user_directory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <SuperAdminLayout pageTitle="Users & Complete User Management">
      <div className="sa-users-container">
        {/* Header */}
        <div className="sa-users-header">
          <div className="sa-users-title-area">
            <h1>User Management Center</h1>
            <p>Enterprise directory, department assignments, RBAC role mapping, and 360° security controls.</p>
          </div>
          <div className="sa-users-header-actions">
            <button type="button" className="sa-btn-secondary" onClick={handleExportCSV}>
              📥 Export CSV
            </button>
            <button type="button" className="sa-btn-primary" onClick={loadData}>
              🔄 Refresh Directory
            </button>
          </div>
        </div>

        {/* Dynamic KPI Cards */}
        <div className="sa-users-kpi-grid">
          <div
            className={`sa-kpi-card ${typeFilter === 'All' && statusFilter === 'All' && deptFilter === 'All' ? 'active-filter' : ''}`}
            onClick={() => { setTypeFilter('All'); setStatusFilter('All'); setDeptFilter('All'); }}
          >
            <div className="sa-kpi-icon orange">👥</div>
            <div className="sa-kpi-info">
              <span className="sa-kpi-label">Total Users</span>
              <span className="sa-kpi-val">{stats?.totalUsers || accounts.length}</span>
            </div>
          </div>

          <div
            className={`sa-kpi-card ${statusFilter === 'Active' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter(statusFilter === 'Active' ? 'All' : 'Active')}
          >
            <div className="sa-kpi-icon green">✅</div>
            <div className="sa-kpi-info">
              <span className="sa-kpi-label">Active Users</span>
              <span className="sa-kpi-val">{stats?.activeUsers || accounts.filter((a) => a.isActive !== false).length}</span>
            </div>
          </div>

          <div
            className={`sa-kpi-card ${statusFilter === 'Inactive' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter(statusFilter === 'Inactive' ? 'All' : 'Inactive')}
          >
            <div className="sa-kpi-icon gray">⏸️</div>
            <div className="sa-kpi-info">
              <span className="sa-kpi-label">Inactive / Suspended</span>
              <span className="sa-kpi-val">{stats?.inactiveUsers || accounts.filter((a) => a.isActive === false).length}</span>
            </div>
          </div>

          <div
            className={`sa-kpi-card ${typeFilter === 'employee' ? 'active-filter' : ''}`}
            onClick={() => setTypeFilter(typeFilter === 'employee' ? 'All' : 'employee')}
          >
            <div className="sa-kpi-icon blue">💼</div>
            <div className="sa-kpi-info">
              <span className="sa-kpi-label">Employees</span>
              <span className="sa-kpi-val">{stats?.employeeAccounts || accounts.filter((a) => a.accountType === 'employee').length}</span>
            </div>
          </div>

          <div
            className={`sa-kpi-card ${typeFilter === 'admin' ? 'active-filter' : ''}`}
            onClick={() => setTypeFilter(typeFilter === 'admin' ? 'All' : 'admin')}
          >
            <div className="sa-kpi-icon purple">🛡️</div>
            <div className="sa-kpi-info">
              <span className="sa-kpi-label">Admins</span>
              <span className="sa-kpi-val">{stats?.adminAccounts || accounts.filter((a) => a.accountType === 'admin').length}</span>
            </div>
          </div>

          <div
            className={`sa-kpi-card ${deptFilter === 'Unassigned' ? 'active-filter' : ''}`}
            onClick={() => setDeptFilter(deptFilter === 'Unassigned' ? 'All' : 'Unassigned')}
          >
            <div className="sa-kpi-icon amber">⚠️</div>
            <div className="sa-kpi-info">
              <span className="sa-kpi-label">Unassigned Dept</span>
              <span className="sa-kpi-val">{stats?.unassignedDepartmentCount || accounts.filter((a) => !a.department || a.department === 'Department not assigned').length}</span>
            </div>
          </div>
        </div>

        {/* Global Notifications */}
        {error && (
          <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between' }}>
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>&times;</button>
          </div>
        )}
        {success && (
          <div style={{ background: '#dcfce7', color: '#15803d', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between' }}>
            <span>{success}</span>
            <button type="button" onClick={() => setSuccess('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>&times;</button>
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="sa-users-toolbar">
          <div className="sa-search-wrap">
            <svg className="sa-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              className="sa-search-input"
              placeholder="Search by name, email, phone, employee ID..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
            />
          </div>

          <select
            className="sa-filter-select"
            value={deptFilter}
            onChange={(e) => { setDeptFilter(e.target.value); setCurrentPage(1); }}
          >
            <option value="All">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value="Unassigned">Unassigned Department</option>
          </select>

          <select
            className="sa-filter-select"
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setCurrentPage(1); }}
          >
            <option value="All">All Roles</option>
            {roles.map((r) => (
              <option key={r._id} value={r.key}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            className="sa-filter-select"
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setCurrentPage(1); }}
          >
            <option value="All">All Account Types</option>
            <option value="employee">Employees</option>
            <option value="admin">Admins</option>
            <option value="super_admin">Super Admins</option>
          </select>

          <select
            className="sa-filter-select"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>

          {(search || deptFilter !== 'All' || roleFilter !== 'All' || typeFilter !== 'All' || statusFilter !== 'All') && (
            <button
              type="button"
              className="sa-reset-btn"
              onClick={() => {
                setSearch('');
                setDeptFilter('All');
                setRoleFilter('All');
                setTypeFilter('All');
                setStatusFilter('All');
                setCurrentPage(1);
              }}
            >
              Reset Filters
            </button>
          )}

          <div style={{ marginLeft: 'auto', fontSize: '0.8rem', color: '#64748b' }}>
            Showing <strong>{sortedAccounts.length}</strong> accounts
          </div>
        </div>

        {/* Bulk Actions Bar (Appears when items are checked) */}
        {selectedIds.size > 0 && (
          <div className="sa-bulk-bar">
            <span className="sa-bulk-count">
              ✓ {selectedIds.size} {selectedIds.size === 1 ? 'account' : 'accounts'} selected
            </span>
            <div className="sa-bulk-actions">
              <button
                type="button"
                className="sa-bulk-btn dept"
                onClick={() => setBulkDeptModalOpen(true)}
              >
                🏢 Assign Department
              </button>
              <button
                type="button"
                className="sa-bulk-btn role"
                onClick={() => setBulkRoleModalOpen(true)}
              >
                🛡️ Assign Role
              </button>
              <button
                type="button"
                className="sa-bulk-btn activate"
                onClick={() => handleBulkStatusChange('active')}
              >
                ✓ Activate
              </button>
              <button
                type="button"
                className="sa-bulk-btn deactivate"
                onClick={() => handleBulkStatusChange('inactive')}
              >
                ⏸️ Deactivate
              </button>
              <button
                type="button"
                className="sa-bulk-btn clear"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* Main Users Table */}
        <div className="sa-users-table-card">
          {loading ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
              <div style={{ display: 'inline-block', width: '28px', height: '28px', border: '3px solid #cbd5e1', borderTopColor: '#ea580c', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
              <p style={{ marginTop: '0.75rem' }}>Loading verified user directory...</p>
            </div>
          ) : paginatedAccounts.length === 0 ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
              <p style={{ fontSize: '1.1rem', fontWeight: 600, color: '#334155' }}>No accounts match the selected criteria.</p>
              <p style={{ fontSize: '0.85rem' }}>Try clearing your search or adjusting the department/role filters.</p>
            </div>
          ) : (
            <div className="sa-users-table-wrap">
              <table className="sa-users-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={paginatedAccounts.length > 0 && paginatedAccounts.every((a) => selectedIds.has(`${a.accountType}:${a._id}`))}
                        onChange={handleSelectAll}
                      />
                    </th>
                    <th className="sortable" onClick={() => { setSortField('name'); setSortAsc(!sortAsc); }}>
                      User {sortField === 'name' ? (sortAsc ? '▲' : '▼') : ''}
                    </th>
                    <th>Email</th>
                    <th>Account Type</th>
                    <th>Department</th>
                    <th>Designation</th>
                    <th>Current Role</th>
                    <th>Status</th>
                    <th className="sortable" onClick={() => { setSortField('createdAt'); setSortAsc(!sortAsc); }}>
                      Joined {sortField === 'createdAt' ? (sortAsc ? '▲' : '▼') : ''}
                    </th>
                    <th style={{ textAlign: 'right', minWidth: '320px', width: '320px', whiteSpace: 'nowrap' }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedAccounts.map((account) => {
                    const rowKey = `${account.accountType}:${account._id}`;
                    const isSelected = selectedIds.has(rowKey);
                    const name = accountName(account);
                    const dept = account.department || 'Department not assigned';
                    const deptLower = dept.toLowerCase();
                    const isIT = deptLower === 'it' || deptLower.includes('tech');
                    const isHR = deptLower === 'hr';
                    const isFinance = deptLower === 'finance';
                    const isBD = deptLower.includes('business') || deptLower.includes('bd');
                    const isUnassigned = dept === 'Department not assigned';

                    return (
                      <tr key={rowKey} className={isSelected ? 'selected' : ''}>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleSelectRow(rowKey)}
                          />
                        </td>
                        <td>
                          <div className="sa-user-cell">
                            <div className="sa-user-avatar">{getInitials(name)}</div>
                            <div>
                              <span className="sa-user-name">{name}</span>
                              {account.jobDetails?.employeeId && (
                                <span className="sa-user-emp-id">ID: {account.jobDetails.employeeId}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="sa-user-email">{account.email}</span>
                        </td>
                        <td>
                          <span className={`sa-badge type-${account.accountType}`}>
                            {account.accountType === 'super_admin' ? 'Super Admin' : account.accountType === 'admin' ? 'Admin' : 'Employee'}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`sa-badge ${
                              isIT ? 'dept-it' : isHR ? 'dept-hr' : isFinance ? 'dept-finance' : isBD ? 'dept-bd' : isUnassigned ? 'dept-unassigned' : 'dept-tech'
                            }`}
                          >
                            {dept}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.825rem', color: '#475569' }}>
                            {account.designation || account.jobDetails?.designation || 'Staff'}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>
                            {account.currentRoleLabel || 'Employee'}
                          </span>
                        </td>
                        <td>
                          <span className={`sa-badge ${account.isActive !== false ? 'status-active' : 'status-inactive'}`}>
                            <span className={`sa-status-dot ${account.isActive !== false ? 'active' : 'inactive'}`} />
                            {account.isActive !== false ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.8rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                            {account.createdAt ? new Date(account.createdAt).toLocaleDateString() : '—'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap', minWidth: '320px', width: '320px' }}>
                          <div className="sa-row-actions">
                            <button
                              type="button"
                              className="sa-action-btn view"
                              onClick={() => handleOpenViewProfile(account)}
                              title="360° Profile Details"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="sa-action-btn edit"
                              onClick={() => handleOpenEdit(account)}
                              title="Edit User Information"
                            >
                              Edit
                            </button>
                            {account.accountType === 'employee' && (
                              <button
                                type="button"
                                className="sa-action-btn dept"
                                onClick={() => handleOpenDeptModal(account)}
                                title="Assign or Transfer Department"
                              >
                                Dept
                              </button>
                            )}
                            <button
                              type="button"
                              className="sa-action-btn role"
                              onClick={() => handleOpenRoleModal(account)}
                              title="Assign RBAC Role"
                            >
                              Role
                            </button>
                            {account.accountType === 'employee' && (
                              <button
                                type="button"
                                className="sa-action-btn perms"
                                onClick={() => handleOpenPermsModal(account)}
                                title="Manage Permissions & Boundaries"
                              >
                                Perms
                              </button>
                            )}
                            <button
                              type="button"
                              className="sa-action-btn sec"
                              onClick={() => handleOpenSecurityModal(account)}
                              title="Security Controls (Password & Sessions)"
                            >
                              Security
                            </button>
                            <button
                              type="button"
                              className="sa-action-btn history"
                              onClick={() => handleOpenHistory(account)}
                              title="Activity History & Audit"
                            >
                              Audit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Controls */}
          <div className="sa-pagination-bar">
            <div className="sa-pagination-left">
              <span>Show:</span>
              <select
                value={pageSize}
                onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                style={{ padding: '0.25rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
              >
                <option value={10}>10 per page</option>
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
              </select>
              <span>
                Page {currentPage} of {totalPages}
              </span>
            </div>

            <div className="sa-pagination-controls">
              <button
                type="button"
                className="sa-page-btn"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(1)}
              >
                « First
              </button>
              <button
                type="button"
                className="sa-page-btn"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                ‹ Prev
              </button>
              <button
                type="button"
                className="sa-page-btn"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next ›
              </button>
              <button
                type="button"
                className="sa-page-btn"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(totalPages)}
              >
                Last »
              </button>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════
            MODAL 1: EDIT USER INFORMATION
        ══════════════════════════════════════════════════════════ */}
        {editModalAccount && (
          <div className="sa-modal-backdrop" onClick={() => setEditModalAccount(null)}>
            <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-modal-header">
                <h3>Edit User: {accountName(editModalAccount)}</h3>
                <button type="button" className="sa-modal-close" onClick={() => setEditModalAccount(null)}>&times;</button>
              </div>
              <form onSubmit={handleSaveEdit}>
                <div className="sa-modal-body">
                  <div className="sa-form-row">
                    <div className="sa-form-group">
                      <label>First Name *</label>
                      <input
                        type="text"
                        required
                        value={editForm.firstName || ''}
                        onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
                      />
                    </div>
                    <div className="sa-form-group">
                      <label>Last Name *</label>
                      <input
                        type="text"
                        required
                        value={editForm.lastName || ''}
                        onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="sa-form-group">
                    <label>Email Address *</label>
                    <input
                      type="email"
                      required
                      value={editForm.email || ''}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                  </div>

                  <div className="sa-form-row">
                    <div className="sa-form-group">
                      <label>Phone Number</label>
                      <input
                        type="text"
                        value={editForm.phone || ''}
                        onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      />
                    </div>
                    <div className="sa-form-group">
                      <label>Designation</label>
                      <input
                        type="text"
                        value={editForm.designation || ''}
                        onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                      />
                    </div>
                  </div>

                  {editModalAccount.accountType === 'employee' && (
                    <>
                      <div className="sa-form-row">
                        <div className="sa-form-group">
                          <label>Department</label>
                          <select
                            value={editForm.department || ''}
                            onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                          >
                            <option value="">Select Department</option>
                            {departmentsList.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                        <div className="sa-form-group">
                          <label>Reporting Manager</label>
                          <input
                            type="text"
                            placeholder="Manager name or email"
                            value={editForm.reportingManager || ''}
                            onChange={(e) => setEditForm({ ...editForm, reportingManager: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="sa-form-row">
                        <div className="sa-form-group">
                          <label>Work Location</label>
                          <input
                            type="text"
                            value={editForm.workLocation || ''}
                            onChange={(e) => setEditForm({ ...editForm, workLocation: e.target.value })}
                          />
                        </div>
                        <div className="sa-form-group">
                          <label>Employment Status</label>
                          <select
                            value={editForm.employmentStatus || 'Active'}
                            onChange={(e) => setEditForm({ ...editForm, employmentStatus: e.target.value })}
                          >
                            <option value="Active">Active</option>
                            <option value="Probation">Probation</option>
                            <option value="On Leave">On Leave</option>
                            <option value="Notice Period">Notice Period</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Terminated">Terminated</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="sa-modal-footer">
                  <button type="button" className="sa-btn-secondary" onClick={() => setEditModalAccount(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="sa-btn-primary" disabled={actionSubmitting}>
                    {actionSubmitting ? 'Saving Changes...' : 'Save User Details'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL 2: ASSIGN OR TRANSFER DEPARTMENT
        ══════════════════════════════════════════════════════════ */}
        {deptModalAccount && (
          <div className="sa-modal-backdrop" onClick={() => setDeptModalAccount(null)}>
            <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-modal-header">
                <h3>Assign / Transfer Department</h3>
                <button type="button" className="sa-modal-close" onClick={() => setDeptModalAccount(null)}>&times;</button>
              </div>
              <form onSubmit={handleSaveDept}>
                <div className="sa-modal-body">
                  <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#64748b' }}>
                    Current Department for <strong>{accountName(deptModalAccount)}</strong>:{' '}
                    <span style={{ color: '#0f172a', fontWeight: 600 }}>{deptModalAccount.department || 'Unassigned'}</span>
                  </p>

                  <div className="sa-form-group">
                    <label>Target Department *</label>
                    <select
                      required
                      value={deptForm.department}
                      onChange={(e) => setDeptForm({ ...deptForm, department: e.target.value })}
                    >
                      <option value="">Select Target Department</option>
                      {departmentsList.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="sa-form-group">
                    <label>Reporting Manager (Optional)</label>
                    <input
                      type="text"
                      placeholder="Manager name or email"
                      value={deptForm.reportingManager}
                      onChange={(e) => setDeptForm({ ...deptForm, reportingManager: e.target.value })}
                    />
                  </div>

                  <div className="sa-form-group">
                    <label>Reason for Assignment / Transfer</label>
                    <input
                      type="text"
                      placeholder="e.g. Internal reorganization, Project allocation"
                      value={deptForm.reason}
                      onChange={(e) => setDeptForm({ ...deptForm, reason: e.target.value })}
                    />
                  </div>

                  <div className="sa-form-group">
                    <label>Remarks</label>
                    <textarea
                      rows={2}
                      placeholder="Additional notes for employee history audit"
                      value={deptForm.remarks}
                      onChange={(e) => setDeptForm({ ...deptForm, remarks: e.target.value })}
                    />
                  </div>
                </div>

                <div className="sa-modal-footer">
                  <button type="button" className="sa-btn-secondary" onClick={() => setDeptModalAccount(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="sa-btn-primary" disabled={actionSubmitting}>
                    {actionSubmitting ? 'Transferring...' : 'Confirm Department Transfer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL 3: ASSIGN RBAC ROLE
        ══════════════════════════════════════════════════════════ */}
        {roleModalAccount && (
          <div className="sa-modal-backdrop" onClick={() => setRoleModalAccount(null)}>
            <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-modal-header">
                <h3>Assign RBAC Role</h3>
                <button type="button" className="sa-modal-close" onClick={() => setRoleModalAccount(null)}>&times;</button>
              </div>
              <form onSubmit={handleSaveRole}>
                <div className="sa-modal-body">
                  <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#64748b' }}>
                    Select an official RBAC role for <strong>{accountName(roleModalAccount)}</strong> ({roleModalAccount.email}).
                  </p>

                  <div className="sa-form-group">
                    <label>Available RBAC Roles *</label>
                    <select
                      required
                      value={roleForm.roleId}
                      onChange={(e) => setRoleForm({ roleId: e.target.value })}
                    >
                      <option value="">Select RBAC Role</option>
                      {roles.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.name} ({r.key}) — {r.type}
                        </option>
                      ))}
                    </select>
                  </div>

                  {roleForm.roleId && (
                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '0.825rem' }}>
                      <p style={{ margin: '0 0 4px', fontWeight: 600, color: '#0f172a' }}>
                        Selected: {roles.find((r) => r._id === roleForm.roleId)?.name}
                      </p>
                      <p style={{ margin: 0, color: '#64748b' }}>
                        {roles.find((r) => r._id === roleForm.roleId)?.description || 'Standard access role.'}
                      </p>
                    </div>
                  )}
                </div>

                <div className="sa-modal-footer">
                  <button type="button" className="sa-btn-secondary" onClick={() => setRoleModalAccount(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="sa-btn-primary" disabled={actionSubmitting}>
                    {actionSubmitting ? 'Assigning...' : 'Save Role Assignment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL 4: MANAGE PERMISSIONS & RESTRICTIONS
        ══════════════════════════════════════════════════════════ */}
        {permsModalAccount && (
          <div className="sa-modal-backdrop" onClick={() => setPermsModalAccount(null)}>
            <div className="sa-modal-card wide" onClick={(e) => e.stopPropagation()}>
              <div className="sa-modal-header">
                <h3>Manage Permissions: {accountName(permsModalAccount)}</h3>
                <button type="button" className="sa-modal-close" onClick={() => setPermsModalAccount(null)}>&times;</button>
              </div>
              <div className="sa-modal-body">
                {permsLoading ? (
                  <p style={{ textAlign: 'center', color: '#64748b' }}>Loading permissions matrix...</p>
                ) : permsData ? (
                  <>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1rem', padding: '0.75rem', background: '#f8fafc', borderRadius: '8px' }}>
                      <div>
                        <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 600 }}>Account Status</span>
                        <select
                          value={permsData.account.accessStatus || 'Active'}
                          onChange={(e) => setPermsData({ ...permsData, account: { ...permsData.account, accessStatus: e.target.value } })}
                          style={{ display: 'block', marginTop: '4px', padding: '0.35rem 0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                        >
                          <option value="Active">Active (Full Role Access)</option>
                          <option value="Restricted">Restricted (Block Selected Modules)</option>
                          <option value="Revoked">Revoked (Zero Access)</option>
                        </select>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b', marginLeft: 'auto' }}>
                        Restricted Modules: <strong>{(permsData.account.restrictedModules || []).length}</strong>
                      </div>
                    </div>

                    <h4 style={{ margin: '1rem 0 0.5rem', fontSize: '0.85rem', color: '#0f172a', textTransform: 'uppercase' }}>Module Visibility & Restrictions</h4>
                    <p style={{ margin: '0 0 1rem', fontSize: '0.8rem', color: '#64748b' }}>
                      Toggle switch to restrict or grant access to individual application modules for this employee.
                    </p>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem', maxHeight: '320px', overflowY: 'auto' }}>
                      {(permsData.modules || []).map((mod) => {
                        const isRestricted = (permsData.account.restrictedModules || []).includes(mod.key);
                        return (
                          <div
                            key={mod.key}
                            style={{
                              padding: '0.75rem',
                              borderRadius: '6px',
                              border: `1px solid ${isRestricted ? '#fca5a5' : '#cbd5e1'}`,
                              background: isRestricted ? '#fef2f2' : '#ffffff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <div>
                              <strong style={{ fontSize: '0.85rem', color: isRestricted ? '#991b1b' : '#0f172a' }}>{mod.name}</strong>
                              <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>{mod.category || 'core'}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleModuleRestriction(mod.key)}
                              style={{
                                padding: '0.25rem 0.6rem',
                                borderRadius: '4px',
                                border: 'none',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                background: isRestricted ? '#dc2626' : '#10b981',
                                color: '#ffffff',
                              }}
                            >
                              {isRestricted ? 'Restricted' : 'Allowed'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : null}
              </div>

              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-secondary" onClick={() => setPermsModalAccount(null)}>
                  Cancel
                </button>
                <button type="button" className="sa-btn-primary" disabled={actionSubmitting} onClick={handleSavePermissions}>
                  {actionSubmitting ? 'Saving Permissions...' : 'Save Permissions'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL 5: SECURITY CONTROLS (RESET PASSWORD & FORCE LOGOUT)
        ══════════════════════════════════════════════════════════ */}
        {securityModalAccount && (
          <div className="sa-modal-backdrop" onClick={() => setSecurityModalAccount(null)}>
            <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-modal-header">
                <h3>Security Center: {accountName(securityModalAccount)}</h3>
                <button type="button" className="sa-modal-close" onClick={() => setSecurityModalAccount(null)}>&times;</button>
              </div>
              <div className="sa-modal-body">
                {tempPasswordResult ? (
                  <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '1rem', borderRadius: '8px', marginBottom: '1.25rem' }}>
                    <h4 style={{ margin: '0 0 0.5rem', color: '#047857' }}>✓ Temporary Password Generated</h4>
                    <p style={{ margin: '0 0 0.5rem', fontSize: '0.85rem' }}>Copy and share this securely with the user:</p>
                    <div style={{ background: '#ffffff', padding: '0.5rem 0.75rem', borderRadius: '6px', fontFamily: 'monospace', fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', border: '1px solid #cbd5e1' }}>
                      {tempPasswordResult}
                    </div>
                    <p style={{ margin: '0.5rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>Existing sessions have been revoked.</p>
                  </div>
                ) : (
                  <form onSubmit={handleResetPassword}>
                    <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', color: '#0f172a' }}>1. Reset Password</h4>
                    <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: '#64748b' }}>
                      Enter a new password, or leave blank to auto-generate a secure random temporary password.
                    </p>
                    <div className="sa-form-group">
                      <input
                        type="password"
                        placeholder="New password (leave blank to auto-generate)"
                        value={securityForm.newPassword}
                        onChange={(e) => setSecurityForm({ ...securityForm, newPassword: e.target.value })}
                      />
                    </div>
                    <button type="submit" className="sa-btn-primary" disabled={actionSubmitting}>
                      {actionSubmitting ? 'Resetting...' : 'Execute Password Reset'}
                    </button>
                  </form>
                )}

                <hr style={{ margin: '1.5rem 0', borderColor: '#f1f5f9' }} />

                <div>
                  <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', color: '#b91c1c' }}>2. Revoke Active Sessions (Force Logout)</h4>
                  <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: '#64748b' }}>
                    Immediately invalidates all existing JWT access tokens for this user account. The user will be kicked out and required to re-authenticate on their next request.
                  </p>
                  <button
                    type="button"
                    className="sa-btn-danger"
                    disabled={actionSubmitting}
                    onClick={handleForceLogout}
                  >
                    {actionSubmitting ? 'Revoking...' : 'Force Logout This User'}
                  </button>
                </div>
              </div>

              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-secondary" onClick={() => setSecurityModalAccount(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL 6: BULK ASSIGN DEPARTMENT
        ══════════════════════════════════════════════════════════ */}
        {bulkDeptModalOpen && (
          <div className="sa-modal-backdrop" onClick={() => setBulkDeptModalOpen(false)}>
            <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-modal-header">
                <h3>Bulk Assign Department</h3>
                <button type="button" className="sa-modal-close" onClick={() => setBulkDeptModalOpen(false)}>&times;</button>
              </div>
              <div className="sa-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#64748b' }}>
                  Assigning department for <strong>{selectedIds.size} selected accounts</strong>.
                </p>
                <div className="sa-form-group">
                  <label>Select Department *</label>
                  <select
                    value={bulkDeptValue}
                    onChange={(e) => setBulkDeptValue(e.target.value)}
                  >
                    <option value="">Select Target Department</option>
                    {departmentsList.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-secondary" onClick={() => setBulkDeptModalOpen(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-btn-primary"
                  disabled={!bulkDeptValue || actionSubmitting}
                  onClick={handleBulkAssignDept}
                >
                  {actionSubmitting ? 'Assigning...' : 'Assign to Department'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL 7: BULK ASSIGN ROLE
        ══════════════════════════════════════════════════════════ */}
        {bulkRoleModalOpen && (
          <div className="sa-modal-backdrop" onClick={() => setBulkRoleModalOpen(false)}>
            <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-modal-header">
                <h3>Bulk Assign RBAC Role</h3>
                <button type="button" className="sa-modal-close" onClick={() => setBulkRoleModalOpen(false)}>&times;</button>
              </div>
              <div className="sa-modal-body">
                <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#64748b' }}>
                  Assigning RBAC role to <strong>{selectedIds.size} selected accounts</strong>.
                </p>
                <div className="sa-form-group">
                  <label>Select Role *</label>
                  <select
                    value={bulkRoleValue}
                    onChange={(e) => setBulkRoleValue(e.target.value)}
                  >
                    <option value="">Select Role</option>
                    {roles.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.name} ({r.key})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-secondary" onClick={() => setBulkRoleModalOpen(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-btn-primary"
                  disabled={!bulkRoleValue || actionSubmitting}
                  onClick={handleBulkAssignRole}
                >
                  {actionSubmitting ? 'Assigning...' : 'Assign Role'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            DRAWER 1: VIEW 360° USER PROFILE
        ══════════════════════════════════════════════════════════ */}
        {viewDrawerAccount && (
          <div className="sa-drawer-backdrop" onClick={() => setViewDrawerAccount(null)}>
            <div className="sa-drawer" onClick={(e) => e.stopPropagation()}>
              <div className="sa-drawer-header">
                <h3>User Profile Details</h3>
                <button type="button" className="sa-modal-close" onClick={() => setViewDrawerAccount(null)}>&times;</button>
              </div>
              <div className="sa-drawer-body">
                {viewDrawerLoading ? (
                  <p style={{ textAlign: 'center', color: '#64748b' }}>Loading profile information...</p>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #e2e8f0' }}>
                      <div className="sa-user-avatar" style={{ width: '48px', height: '48px', fontSize: '1.2rem' }}>
                        {getInitials(accountName(viewDrawerAccount))}
                      </div>
                      <div>
                        <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a' }}>{accountName(viewDrawerAccount)}</h2>
                        <span style={{ fontSize: '0.85rem', color: '#64748b' }}>{viewDrawerAccount.email}</span>
                        <div style={{ marginTop: '4px' }}>
                          <span className={`sa-badge type-${viewDrawerAccount.accountType}`} style={{ marginRight: '6px' }}>
                            {viewDrawerAccount.accountType}
                          </span>
                          <span className={`sa-badge status-${viewDrawerAccount.isActive !== false ? 'active' : 'inactive'}`}>
                            {viewDrawerAccount.isActive !== false ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="sa-section-divider">Basic Information</div>
                    <div className="sa-detail-grid">
                      <div className="sa-detail-item">
                        <span className="label">Department</span>
                        <span className="value">{viewDrawerAccount.department || viewDrawerAccount.jobDetails?.department || 'Unassigned'}</span>
                      </div>
                      <div className="sa-detail-item">
                        <span className="label">Designation</span>
                        <span className="value">{viewDrawerAccount.designation || viewDrawerAccount.jobDetails?.designation || 'Staff'}</span>
                      </div>
                      <div className="sa-detail-item">
                        <span className="label">Phone</span>
                        <span className="value">{viewDrawerAccount.phone || viewDrawerAccount.personalInfo?.phoneNumber || '—'}</span>
                      </div>
                      <div className="sa-detail-item">
                        <span className="label">Work Location</span>
                        <span className="value">{viewDrawerAccount.location || viewDrawerAccount.jobDetails?.workLocation || 'Office'}</span>
                      </div>
                    </div>

                    {viewDrawerAccount.accountType === 'employee' && (
                      <>
                        <div className="sa-section-divider">Employment Details</div>
                        <div className="sa-detail-grid">
                          <div className="sa-detail-item">
                            <span className="label">Employee ID</span>
                            <span className="value">{viewDrawerAccount.jobDetails?.employeeId || '—'}</span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="label">Reporting Manager</span>
                            <span className="value">{viewDrawerAccount.jobDetails?.reportingManager || '—'}</span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="label">Employment Type</span>
                            <span className="value">{viewDrawerAccount.jobDetails?.employmentType || 'Full Time'}</span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="label">Joining Date</span>
                            <span className="value">{viewDrawerAccount.jobDetails?.joiningDate || '—'}</span>
                          </div>
                        </div>
                      </>
                    )}

                    <div className="sa-section-divider">Access & Security</div>
                    <div className="sa-detail-grid">
                      <div className="sa-detail-item">
                        <span className="label">Current RBAC Role</span>
                        <span className="value">{viewDrawerAccount.currentRoleLabel || 'Employee'}</span>
                      </div>
                      <div className="sa-detail-item">
                        <span className="label">Access Status</span>
                        <span className="value">{viewDrawerAccount.accessStatus || 'Active'}</span>
                      </div>
                      <div className="sa-detail-item">
                        <span className="label">Last Login</span>
                        <span className="value">{viewDrawerAccount.lastLogin ? new Date(viewDrawerAccount.lastLogin).toLocaleString() : 'Never'}</span>
                      </div>
                      <div className="sa-detail-item">
                        <span className="label">Account Created</span>
                        <span className="value">{viewDrawerAccount.createdAt ? new Date(viewDrawerAccount.createdAt).toLocaleDateString() : '—'}</span>
                      </div>
                    </div>

                    {viewDrawerDetails?.auditLogs?.length > 0 && (
                      <>
                        <div className="sa-section-divider">Recent Audit Events</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {viewDrawerDetails.auditLogs.slice(0, 5).map((log) => (
                            <div key={log._id} style={{ padding: '0.5rem', background: '#f8fafc', borderRadius: '6px', fontSize: '0.8rem', border: '1px solid #e2e8f0' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                                <span>{log.action}</span>
                                <span style={{ color: '#64748b', fontSize: '0.72rem' }}>{new Date(log.date || log.createdAt).toLocaleDateString()}</span>
                              </div>
                              <span style={{ color: '#64748b' }}>{log.reason || 'Administrative action'}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
              <div className="sa-drawer-footer">
                <button type="button" className="sa-btn-secondary" onClick={() => setViewDrawerAccount(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            DRAWER 2: AUDIT & ACTIVITY HISTORY
        ══════════════════════════════════════════════════════════ */}
        {historyDrawerAccount && (
          <div className="sa-drawer-backdrop" onClick={() => setHistoryDrawerAccount(null)}>
            <div className="sa-drawer" onClick={(e) => e.stopPropagation()}>
              <div className="sa-drawer-header">
                <h3>Activity History: {accountName(historyDrawerAccount)}</h3>
                <button type="button" className="sa-modal-close" onClick={() => setHistoryDrawerAccount(null)}>&times;</button>
              </div>
              <div className="sa-drawer-body">
                {historyLoading ? (
                  <p style={{ textAlign: 'center', color: '#64748b' }}>Loading activity logs...</p>
                ) : historyList.length === 0 ? (
                  <p style={{ textAlign: 'center', color: '#64748b' }}>No recorded activity history found for this account.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {historyList.map((item, idx) => (
                      <div key={item.id || idx} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.825rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 700, color: '#0f172a' }}>{item.action}</span>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {item.date ? new Date(item.date).toLocaleString() : '—'}
                          </span>
                        </div>
                        {item.details && <p style={{ margin: '0 0 4px', color: '#475569' }}>{item.details}</p>}
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          Performed by: <strong>{item.performedBy}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="sa-drawer-footer">
                <button type="button" className="sa-btn-secondary" onClick={() => setHistoryDrawerAccount(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  );
}
