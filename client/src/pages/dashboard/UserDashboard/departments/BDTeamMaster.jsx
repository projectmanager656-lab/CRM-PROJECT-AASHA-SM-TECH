import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../../../../services/apiClient';
import './BDTeamMaster.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const getInitials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'BD';

export default function BDTeamMaster() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState('this_month');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [teamData, setTeamData] = useState({ members: [], summary: {}, canManageTeam: false });
  const [toast, setToast] = useState('');

  // Assign/update monthly target modal for selected BD member
  const [targetModalMember, setTargetModalMember] = useState(null);
  const [savingTarget, setSavingTarget] = useState(false);
  const [targetForm, setTargetForm] = useState({
    revenueTarget: 0,
    leadTarget: 0,
    meetingTarget: 0,
    proposalTarget: 0,
    wonDealTarget: 0,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadTeamOverview = async (selectedPeriod = period) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/bd/team/overview', {
        params: { period: selectedPeriod },
      });
      setTeamData(res.data?.data || { members: [], summary: {}, canManageTeam: false });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load BD Team overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeamOverview(period);
  }, [period]);

  const handleOpenTargetModal = (member) => {
    setTargetModalMember(member);
    setTargetForm({
      revenueTarget: member.metrics?.revenueTarget || 0,
      leadTarget: member.metrics?.leadTarget || 0,
      meetingTarget: 0,
      proposalTarget: 0,
      wonDealTarget: 0,
    });
  };

  const handleSaveMemberTarget = async (e) => {
    e.preventDefault();
    if (!targetModalMember) return;
    setSavingTarget(true);
    try {
      await apiClient.post('/bd/targets', {
        userId: targetModalMember._id,
        ...targetForm,
      });
      showToast(`Monthly target updated for ${targetModalMember.name}`);
      setTargetModalMember(null);
      await loadTeamOverview(period);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save member target');
    } finally {
      setSavingTarget(false);
    }
  };

  const members = teamData.members || [];
  const summary = teamData.summary || {};
  const canManageTeam = Boolean(teamData.canManageTeam);

  const filteredMembers = members.filter((m) => {
    if (roleFilter === 'managers' && !m.isManager) return false;
    if (roleFilter === 'executives' && m.isManager) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.email || '').toLowerCase().includes(q) ||
        String(m.designation || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="bdt-container">
      {toast && (
        <div
          style={{
            padding: '0.75rem 1rem',
            background: '#0f172a',
            color: '#fff',
            borderLeft: '4px solid #f97316',
            borderRadius: '10px',
            fontSize: '0.88rem',
            fontWeight: 600,
          }}
        >
          ✓ {toast}
        </div>
      )}

      <div className="bdt-header">
        <div className="bdt-header-title">
          <h2>BD Team Performance &amp; Workload</h2>
          <p>
            Live lead ownership, closed deals, revenue attainment, and follow-up discipline from MongoDB Atlas
          </p>
        </div>

        <div className="bdt-header-actions">
          <select
            className="bdt-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Reporting period"
          >
            <option value="this_month">This Month</option>
            <option value="this_quarter">This Quarter</option>
            <option value="this_year">This Year</option>
            <option value="all">All Time</option>
          </select>

          <button
            type="button"
            className="bdt-btn"
            onClick={() => navigate('/dashboard/business-development?tab=targets')}
          >
            🎯 Open Targets Engine
          </button>

          <button
            type="button"
            className="bdt-btn bdt-btn-dark"
            onClick={() => loadTeamOverview(period)}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '0.9rem 1.2rem',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '12px',
            color: '#991b1b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>⚠️ {error}</span>
          <button type="button" className="bdt-btn" onClick={() => loadTeamOverview(period)}>
            Retry
          </button>
        </div>
      )}

      <div className="bdt-kpi-grid">
        <div className="bdt-kpi-card dark">
          <div className="bdt-kpi-label">Active BD Team</div>
          <div className="bdt-kpi-value">{summary.totalMembers || 0}</div>
          <div className="bdt-kpi-sub">Employees in Business Development</div>
        </div>

        <div className="bdt-kpi-card">
          <div className="bdt-kpi-label">Active Pipeline</div>
          <div className="bdt-kpi-value">{formatINR(summary.totalPipelineValue)}</div>
          <div className="bdt-kpi-sub">{summary.totalActiveLeads || 0} active leads open</div>
        </div>

        <div className="bdt-kpi-card">
          <div className="bdt-kpi-label">Won Revenue</div>
          <div className="bdt-kpi-value">{formatINR(summary.totalWonRevenue)}</div>
          <div className="bdt-kpi-sub">{summary.totalWonDeals || 0} won deals in period</div>
        </div>

        <div className="bdt-kpi-card dark">
          <div className="bdt-kpi-label">Overdue Follow-ups</div>
          <div className="bdt-kpi-value">{summary.totalOverdueFollowUps || 0}</div>
          <div className="bdt-kpi-sub">Pending scheduled touchpoints overdue</div>
        </div>
      </div>

      <div className="bdt-toolbar">
        <input
          type="search"
          className="bdt-search-input"
          placeholder="Search team member by name, email, or designation..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="bdt-header-actions">
          <select
            className="bdt-select"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
          >
            <option value="all">All Roles ({members.length})</option>
            <option value="managers">BD Heads &amp; Managers</option>
            <option value="executives">BD Executives &amp; Associates</option>
          </select>

          <button
            type="button"
            className="bdt-btn"
            onClick={() => navigate('/dashboard/business-development?tab=leads')}
          >
            Manage Leads
          </button>
          <button
            type="button"
            className="bdt-btn"
            onClick={() => navigate('/dashboard/business-development?tab=activities')}
          >
            Follow-up Desk
          </button>
        </div>
      </div>

      <div className="bdt-table-card">
        {loading ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
            Loading team performance metrics...
          </div>
        ) : filteredMembers.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
            No Business Development team members match your filter.
          </div>
        ) : (
          <div className="bdt-table-wrap">
            <table className="bdt-table">
              <thead>
                <tr>
                  <th>Team Member</th>
                  <th>Role</th>
                  <th>Leads (Active / Total)</th>
                  <th>Deals Won</th>
                  <th>Pipeline Value</th>
                  <th>Won Revenue vs Target</th>
                  <th>Activities / Overdue</th>
                  <th>Handovers</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((member) => {
                  const m = member.metrics;
                  return (
                    <tr key={member._id}>
                      <td>
                        <div className="bdt-member-cell">
                          <div className="bdt-avatar">{getInitials(member.name)}</div>
                          <div>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              {member.name} {member.isSelf && <span style={{ color: '#ea580c', fontSize: '0.75rem' }}>(You)</span>}
                            </div>
                            <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                              {member.designation} {member.email ? `• ${member.email}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className={`bdt-badge ${member.isManager ? 'manager' : 'exec'}`}>
                          {member.isManager ? 'BD Manager / Lead' : 'BD Executive'}
                        </span>
                      </td>

                      <td>
                        {m ? (
                          <span>
                            <strong>{m.activeLeads}</strong> active / {m.totalLeads} total
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>Restricted</span>
                        )}
                      </td>

                      <td>
                        {m ? (
                          <span>
                            <strong>{m.wonDeals}</strong> / {m.totalDeals} deals
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>

                      <td>{m ? formatINR(m.pipelineValue) : '—'}</td>

                      <td>
                        {m ? (
                          <div className="bdt-progress-wrap">
                            <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                              {formatINR(m.wonRevenue)}
                              {m.revenueTarget > 0 && (
                                <span style={{ color: '#64748b', fontWeight: 500 }}>
                                  {' '}/ {formatINR(m.revenueTarget)} ({m.achievementPct}%)
                                </span>
                              )}
                            </div>
                            <div className="bdt-progress-bar">
                              <div
                                className="bdt-progress-fill"
                                style={{ width: `${Math.min(100, m.achievementPct || 0)}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>Restricted</span>
                        )}
                      </td>

                      <td>
                        {m ? (
                          <span>
                            {m.activitiesCount} logged{' '}
                            {m.overdueFollowUps > 0 && (
                              <span className="bdt-badge warn">{m.overdueFollowUps} overdue</span>
                            )}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>

                      <td>{m ? m.handoversCount : '—'}</td>

                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                          {canManageTeam && (
                            <button
                              type="button"
                              className="bdt-btn bdt-btn-primary"
                              style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
                              onClick={() => handleOpenTargetModal(member)}
                            >
                              Set Target
                            </button>
                          )}
                          <button
                            type="button"
                            className="bdt-btn"
                            style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
                            onClick={() => navigate('/dashboard/business-development?tab=deals')}
                          >
                            Pipeline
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
      </div>

      {targetModalMember && (
        <div className="bdt-modal-overlay" onClick={() => setTargetModalMember(null)}>
          <div className="bdt-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bdt-modal-header">
              <h3>Assign Monthly Target • {targetModalMember.name}</h3>
              <button
                type="button"
                className="bdt-modal-close"
                onClick={() => setTargetModalMember(null)}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveMemberTarget}>
              <div className="bdt-modal-body">
                <div className="bdt-field full">
                  <label>Revenue Target (₹)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={targetForm.revenueTarget}
                    onChange={(e) => setTargetForm({ ...targetForm, revenueTarget: Number(e.target.value) })}
                  />
                </div>
                <div className="bdt-field">
                  <label>Lead Generation Target</label>
                  <input
                    type="number"
                    min="0"
                    value={targetForm.leadTarget}
                    onChange={(e) => setTargetForm({ ...targetForm, leadTarget: Number(e.target.value) })}
                  />
                </div>
                <div className="bdt-field">
                  <label>Meetings Target</label>
                  <input
                    type="number"
                    min="0"
                    value={targetForm.meetingTarget}
                    onChange={(e) => setTargetForm({ ...targetForm, meetingTarget: Number(e.target.value) })}
                  />
                </div>
                <div className="bdt-field">
                  <label>Proposals Target</label>
                  <input
                    type="number"
                    min="0"
                    value={targetForm.proposalTarget}
                    onChange={(e) => setTargetForm({ ...targetForm, proposalTarget: Number(e.target.value) })}
                  />
                </div>
                <div className="bdt-field">
                  <label>Won Deals Target</label>
                  <input
                    type="number"
                    min="0"
                    value={targetForm.wonDealTarget}
                    onChange={(e) => setTargetForm({ ...targetForm, wonDealTarget: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="bdt-modal-footer">
                <button
                  type="button"
                  className="bdt-btn"
                  onClick={() => setTargetModalMember(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bdt-btn bdt-btn-primary"
                  disabled={savingTarget}
                >
                  {savingTarget ? 'Saving...' : 'Save Monthly Target'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
