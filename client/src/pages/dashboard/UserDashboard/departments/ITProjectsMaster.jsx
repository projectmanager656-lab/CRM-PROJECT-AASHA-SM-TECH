import React, { useEffect, useState, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITProjectsMaster({ isEmbedded = false, onNavigateTab }) {
  const location = useLocation();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(() => {
    return new URLSearchParams(window.location.search).get('action') === 'new';
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'new') {
      setIsCreateOpen(true);
    }
  }, [location.search]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isMilestoneOpen, setIsMilestoneOpen] = useState(false);
  const [isRiskOpen, setIsRiskOpen] = useState(false);
  const [isHoldOpen, setIsHoldOpen] = useState(false);
  const [holdReason, setHoldReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Forms
  const [form, setForm] = useState({
    name: '',
    description: '',
    scope: '',
    budget: '',
    priority: 'Medium',
    startDate: '',
    dueDate: '',
  });

  const [milestoneForm, setMilestoneForm] = useState({
    title: '',
    description: '',
    weight: 1,
    dueDate: '',
  });

  const [riskForm, setRiskForm] = useState({
    title: '',
    severity: 'Medium',
    probability: 'Medium',
    mitigationPlan: '',
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadProjects = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (healthFilter !== 'all') params.health = healthFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/it/projects', { params });
      setProjects(res.data?.data?.projects || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load IT Projects from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, [statusFilter, healthFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadProjects();
  };

  const handleResetFilters = () => {
    setStatusFilter('all');
    setHealthFilter('all');
    setSearch('');
    setTimeout(loadProjects, 10);
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => p.status === 'Active').length;
    const planning = projects.filter((p) => p.status === 'Planning').length;
    const onHold = projects.filter((p) => p.status === 'On Hold').length;
    const completed = projects.filter((p) => p.status === 'Completed').length;
    return { total, active, planning, onHold, completed };
  }, [projects]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      alert('Please enter a project name');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/it/projects', form);
      setIsCreateOpen(false);
      setForm({
        name: '',
        description: '',
        scope: '',
        budget: '',
        priority: 'Medium',
        startDate: '',
        dueDate: '',
      });
      showToast('IT Project created successfully in MongoDB Atlas');
      loadProjects();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create project');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!milestoneForm.title.trim()) {
      alert('Please enter a milestone title');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/projects/${selectedProject._id}/milestones`, milestoneForm);
      setIsMilestoneOpen(false);
      setMilestoneForm({ title: '', description: '', weight: 1, dueDate: '' });
      showToast('Milestone appended to project delivery plan');
      loadProjects();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add milestone');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddRisk = async (e) => {
    e.preventDefault();
    if (!riskForm.title.trim()) {
      alert('Please enter a risk title');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/projects/${selectedProject._id}/risks`, riskForm);
      setIsRiskOpen(false);
      setRiskForm({ title: '', severity: 'Medium', probability: 'Medium', mitigationPlan: '' });
      showToast('Risk factor and mitigation plan recorded');
      loadProjects();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add risk');
    } finally {
      setSubmitting(false);
    }
  };

  const handleHoldSubmit = async (e) => {
    e.preventDefault();
    if (!holdReason.trim()) {
      alert('Please specify the blocker or reason for holding the project');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.patch(`/it/projects/${selectedProject._id}/status`, {
        status: 'On Hold',
        notes: holdReason,
      });
      setIsHoldOpen(false);
      setHoldReason('');
      showToast('Project transitioned to On Hold');
      loadProjects();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update project status');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResumeProject = async (projId) => {
    setSubmitting(true);
    try {
      await apiClient.patch(`/it/projects/${projId}/status`, {
        status: 'Active',
        notes: 'Resumed delivery',
      });
      showToast('Project resumed to Active status');
      loadProjects();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to resume project');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusPillClass = (status) => {
    switch (status) {
      case 'Active': return 'it-pill-green';
      case 'Planning': return 'it-pill-blue';
      case 'On Hold': return 'it-pill-amber';
      case 'Completed': return 'it-pill-purple';
      default: return 'it-pill-gray';
    }
  };

  const getHealthBadge = (health) => {
    switch (health) {
      case 'Green': return <span className="it-pill it-pill-green">🟢 On Track</span>;
      case 'Yellow': return <span className="it-pill it-pill-amber">🟡 At Risk</span>;
      case 'Red': return <span className="it-pill it-pill-red">🔴 Critical Blocker</span>;
      default: return <span className="it-pill it-pill-blue">🟢 Normal</span>;
    }
  };

  return (
    <div className="it-module-container" data-testid="it-projects-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">IT Projects Management &amp; Delivery</h2>
          <p className="it-module-desc">
            Track software architectures, release milestones, developer allocations, and deliverables across enterprise CRM workflows.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={() => setIsCreateOpen(true)}
            id="btn-create-project"
            data-testid="create-project-btn"
          >
            <span>+</span> Create IT Project
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={loadProjects}
            disabled={loading}
          >
            <span>↻</span> Refresh
          </button>
        </div>
      </div>

      {/* ── KPI Strip ── */}
      <div className="it-kpi-grid">
        <div className="it-kpi-card kpi-blue">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Total Projects</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.total}</div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Active Delivery</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.active}
          </div>
        </div>

        <div className="it-kpi-card kpi-purple">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Planning / Backlog</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.planning}
          </div>
        </div>

        <div className="it-kpi-card kpi-amber">
          <div className="it-kpi-header">
            <span className="it-kpi-label">On Hold / Blockers</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.onHold}
          </div>
        </div>

        <div className="it-kpi-card kpi-blue">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Completed</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.completed}</div>
        </div>
      </div>

      {/* ── Filter Toolbar ── */}
      <div className="it-filter-toolbar">
        <div className="it-filter-group">
          <select
            className="it-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="project-status-filter"
            aria-label="Filter by Status"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Planning">Planning</option>
            <option value="On Hold">On Hold</option>
            <option value="Completed">Completed</option>
          </select>

          <select
            className="it-select"
            value={healthFilter}
            onChange={(e) => setHealthFilter(e.target.value)}
            aria-label="Filter by Health"
          >
            <option value="all">All Health Conditions</option>
            <option value="Green">Green (On Track)</option>
            <option value="Yellow">Yellow (At Risk)</option>
            <option value="Red">Red (Critical)</option>
          </select>

          {(statusFilter !== 'all' || healthFilter !== 'all' || search) && (
            <button
              type="button"
              className="it-btn it-btn-ghost it-btn-sm"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          )}
        </div>

        <form onSubmit={handleSearchSubmit} className="it-search-form">
          <input
            type="text"
            className="it-input it-search-input"
            placeholder="Search project ID or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="project-search-input"
          />
          <button type="submit" className="it-btn it-btn-sm it-btn-secondary">
            Search
          </button>
        </form>
      </div>

      {toast && (
        <div className="it-alert-banner it-alert-success">
          <span>✓ {toast}</span>
        </div>
      )}

      {error && (
        <div className="it-alert-banner it-alert-error">
          <span>⚠️ {error}</span>
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadProjects}>
            Retry
          </button>
        </div>
      )}

      {/* ── Table View ── */}
      <div className="it-table-container">
        {loading ? (
          <div className="it-state-box">
            <div className="it-skeleton-row" style={{ width: '80%' }} />
            <div className="it-skeleton-row" style={{ width: '60%' }} />
            <div className="it-skeleton-row" style={{ width: '70%' }} />
            <p className="it-state-desc" style={{ marginTop: '8px' }}>
              Loading Projects from MongoDB Atlas...
            </p>
          </div>
        ) : projects.length === 0 ? (
          <div className="it-state-box">
            <span className="it-state-icon">🚀</span>
            <h3 className="it-state-title">No IT Projects Found</h3>
            <p className="it-state-desc">
              No projects matched your criteria. Initialize a new project or reset filters.
            </p>
            <button
              type="button"
              className="it-btn it-btn-primary"
              onClick={() => setIsCreateOpen(true)}
            >
              + Create IT Project
            </button>
          </div>
        ) : (
          <table className="it-mgmt-table" data-testid="it-projects-table">
            <thead>
              <tr>
                <th>Project ID</th>
                <th>Project Name</th>
                <th>Project Head</th>
                <th>Health &amp; Progress</th>
                <th>Milestones</th>
                <th>Status</th>
                <th>Due Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((proj) => (
                <tr key={proj._id} data-testid={`project-row-${proj.projectId}`}>
                  <td>
                    <button
                      type="button"
                      className="it-id-link"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedProject(proj);
                        setIsDetailOpen(true);
                      }}
                    >
                      {proj.projectId}
                    </button>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--it-slate-900)' }}>{proj.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)' }}>
                      {proj.clientId?.name ? `Client: ${proj.clientId.name}` : 'Internal Project'}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.82rem', color: 'var(--it-slate-700)' }}>
                      {proj.projectHead?.name || 'Asha Tech Lead'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', width: '130px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem' }}>
                        {getHealthBadge(proj.health)}
                        <span style={{ fontWeight: 700, color: 'var(--it-slate-700)' }}>{proj.progress || 0}%</span>
                      </div>
                      <div style={{ width: '100%', height: '6px', background: 'var(--it-slate-200)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${proj.progress || 0}%`,
                            height: '100%',
                            background: proj.progress >= 100 ? 'var(--it-success)' : 'var(--it-brand)',
                            borderRadius: '3px',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.8rem', color: 'var(--it-slate-700)' }}>
                      {proj.milestones?.length || 0} milestones
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${getStatusPillClass(proj.status)}`}>
                      {proj.status}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>
                      {proj.dueDate ? new Date(proj.dueDate).toLocaleDateString() : 'Flexible'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-secondary"
                        onClick={() => {
                          setSelectedProject(proj);
                          setIsDetailOpen(true);
                        }}
                        data-testid={`view-project-${proj.projectId}`}
                      >
                        Details
                      </button>

                      {proj.status === 'Active' ? (
                        <button
                          type="button"
                          className="it-btn it-btn-sm it-btn-ghost"
                          onClick={() => {
                            setSelectedProject(proj);
                            setIsHoldOpen(true);
                          }}
                          title="Place On Hold"
                        >
                          Hold
                        </button>
                      ) : proj.status === 'On Hold' ? (
                        <button
                          type="button"
                          className="it-btn it-btn-sm it-btn-success-sm"
                          onClick={() => handleResumeProject(proj._id)}
                          disabled={submitting}
                          title="Resume Project"
                        >
                          Resume
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── CREATE PROJECT MODAL ── */}
      {isCreateOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <h3>Create IT Project</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsCreateOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="it-modal-body">
                <div className="it-form-grid">
                  <div className="it-form-group it-form-full">
                    <label>Project Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Next-Gen Enterprise Billing Engine"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      data-testid="project-name-input"
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Allocated Budget (₹)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 150000"
                      value={form.budget}
                      onChange={(e) => setForm({ ...form, budget: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Priority</label>
                    <select
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                  <div className="it-form-group">
                    <label>Start Date</label>
                    <input
                      type="date"
                      value={form.startDate}
                      onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Target Delivery Date</label>
                    <input
                      type="date"
                      value={form.dueDate}
                      onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group it-form-full">
                    <label>Project Scope &amp; Tech Stack</label>
                    <textarea
                      rows={3}
                      placeholder="Architecture, repository link, libraries, and acceptance criteria..."
                      value={form.scope}
                      onChange={(e) => setForm({ ...form, scope: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Creating in Atlas...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── PROJECT DETAIL DRAWER ── */}
      {isDetailOpen && selectedProject && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <div>
                <span className="it-pill it-pill-green" style={{ marginBottom: '4px' }}>
                  {selectedProject.projectId}
                </span>
                <h3>{selectedProject.name}</h3>
              </div>
              <button type="button" className="it-modal-close" onClick={() => setIsDetailOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="it-modal-body">
              <div className="it-detail-card">
                <div className="it-kv-grid">
                  <div className="it-kv-item">
                    <span className="it-kv-label">Status</span>
                    <span className={`it-pill ${getStatusPillClass(selectedProject.status)}`}>
                      {selectedProject.status}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Health</span>
                    {getHealthBadge(selectedProject.health)}
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Progress</span>
                    <span className="it-kv-val">{selectedProject.progress || 0}% Complete</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Allocated Budget</span>
                    <span className="it-kv-val">₹{Number(selectedProject.budget || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Project Head</span>
                    <span className="it-kv-val">{selectedProject.projectHead?.name || 'Asha Tech Lead'}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Delivery Date</span>
                    <span className="it-kv-val">
                      {selectedProject.dueDate ? new Date(selectedProject.dueDate).toLocaleDateString() : 'Flexible'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Milestones List */}
              <div className="it-detail-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h4 style={{ margin: 0, fontSize: '0.88rem', color: 'var(--it-slate-800)' }}>
                    Project Milestones ({selectedProject.milestones?.length || 0})
                  </h4>
                  <button
                    type="button"
                    className="it-btn it-btn-sm it-btn-primary"
                    onClick={() => setIsMilestoneOpen(true)}
                  >
                    + Add Milestone
                  </button>
                </div>
                {selectedProject.milestones?.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedProject.milestones.map((m, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#ffffff', border: '1px solid var(--it-slate-200)', borderRadius: '6px' }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--it-slate-900)' }}>
                            {m.title}
                          </div>
                          {m.description && (
                            <div style={{ fontSize: '0.74rem', color: 'var(--it-slate-500)' }}>{m.description}</div>
                          )}
                        </div>
                        <span className={`it-pill ${m.status === 'Completed' ? 'it-pill-green' : 'it-pill-blue'}`}>
                          {m.status || 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--it-slate-500)' }}>
                    No milestones defined yet. Click "+ Add Milestone" to schedule deliverables.
                  </p>
                )}
              </div>
            </div>

            <div className="it-modal-footer">
              <button
                type="button"
                className="it-btn it-btn-secondary it-btn-sm"
                onClick={() => setIsDetailOpen(false)}
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ADD MILESTONE MODAL ── */}
      {isMilestoneOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Add Milestone Deliverable</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsMilestoneOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleAddMilestone}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Milestone Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Backend API Architecture & JWT Flow"
                    value={milestoneForm.title}
                    onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })}
                  />
                </div>
                <div className="it-form-group">
                  <label>Target Delivery Date</label>
                  <input
                    type="date"
                    value={milestoneForm.dueDate}
                    onChange={(e) => setMilestoneForm({ ...milestoneForm, dueDate: e.target.value })}
                  />
                </div>
                <div className="it-form-group">
                  <label>Deliverables Description</label>
                  <textarea
                    rows={3}
                    placeholder="Components included in this milestone..."
                    value={milestoneForm.description}
                    onChange={(e) => setMilestoneForm({ ...milestoneForm, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsMilestoneOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  Save Milestone
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ON HOLD REASON MODAL ── */}
      {isHoldOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Place Project On Hold</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsHoldOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleHoldSubmit}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Blocker or Hold Justification *</label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Specify what dependency, client response, or resource block is pausing delivery..."
                    value={holdReason}
                    onChange={(e) => setHoldReason(e.target.value)}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsHoldOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-danger" disabled={submitting}>
                  Confirm Hold
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
