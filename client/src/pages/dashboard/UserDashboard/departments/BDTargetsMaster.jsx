import React, { useState, useEffect, useContext } from 'react';
import apiClient from '../../../../services/apiClient';
import { AppContext } from '../../../../context/AppContext';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

export default function BDTargetsMaster() {
  const { user } = useContext(AppContext) || {};

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedUserId, setSelectedUserId] = useState('');
  const [employees, setEmployees] = useState([]);

  const [targetData, setTargetData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Set Target Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [targetForm, setTargetForm] = useState({
    leadTarget: 20,
    meetingTarget: 12,
    proposalTarget: 8,
    wonDealTarget: 4,
    revenueTarget: 500000,
  });

  const months = [
    { num: 1, name: 'January' },
    { num: 2, name: 'February' },
    { num: 3, name: 'March' },
    { num: 4, name: 'April' },
    { num: 5, name: 'May' },
    { num: 6, name: 'June' },
    { num: 7, name: 'July' },
    { num: 8, name: 'August' },
    { num: 9, name: 'September' },
    { num: 10, name: 'October' },
    { num: 11, name: 'November' },
    { num: 12, name: 'December' },
  ];

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  const loadEmployees = async () => {
    try {
      const res = await apiClient.get('/bd/employees');
      setEmployees(res.data.data || []);
      if (!selectedUserId && user?.userId) {
        setSelectedUserId(user.userId);
      }
    } catch (e) {
      console.error('Error fetching BD employees', e);
    }
  };

  const loadTargets = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/bd/targets', {
        params: {
          userId: selectedUserId || user?.userId,
          month: selectedMonth,
          year: selectedYear,
        },
      });
      const data = res.data.data;
      setTargetData(data);
      if (data?.target) {
        setTargetForm({
          leadTarget: data.target.leadTarget || 20,
          meetingTarget: data.target.meetingTarget || 12,
          proposalTarget: data.target.proposalTarget || 8,
          wonDealTarget: data.target.wonDealTarget || 4,
          revenueTarget: data.target.revenueTarget || 500000,
        });
      }
    } catch (err) {
      console.error('Failed to load targets:', err);
      setError(err.response?.data?.message || 'Failed to fetch targets from Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, []);

  useEffect(() => {
    loadTargets();
  }, [selectedMonth, selectedYear, selectedUserId]);

  const handleSaveTargets = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/targets', {
        ...targetForm,
        userId: selectedUserId || user?.userId,
        month: selectedMonth,
        year: selectedYear,
      });
      setIsModalOpen(false);
      loadTargets();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save targets');
    } finally {
      setSubmitting(false);
    }
  };

  const target = targetData?.target || {};
  const actuals = targetData?.actuals || {};

  const calculatePct = (actual, tgt) => {
    if (!tgt || tgt <= 0) return 0;
    return Math.min(100, Math.round(((actual || 0) / tgt) * 100));
  };

  const leadPct = calculatePct(actuals.leads, target.leadTarget);
  const meetingPct = calculatePct(actuals.meetings, target.meetingTarget);
  const proposalPct = calculatePct(actuals.proposals, target.proposalTarget);
  const dealPct = calculatePct(actuals.wonDeals, target.wonDealTarget);
  const revenuePct = calculatePct(actuals.revenue, target.revenueTarget);

  return (
    <div className="bd-workspace">
      {/* Top Header */}
      <div className="bd-subhead">
        <div>
          <h2 className="bd-subhead-title">BD Sales & Revenue Targets</h2>
          <p className="bd-subhead-desc">
            Dynamic target tracking and live attainment calculated from real MongoDB Atlas records
          </p>
        </div>
        <div className="bd-subhead-actions">
          <button
            type="button"
            className="bd-btn bd-btn-primary"
            onClick={() => setIsModalOpen(true)}
          >
            🎯 Set / Adjust Targets
          </button>
        </div>
      </div>

      {error && <div className="bd-alert bd-alert-danger">{error}</div>}

      {/* Control Bar: Month, Year, Employee Selection */}
      <div className="bd-controls-bar">
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <label style={{ fontSize: '0.78rem', color: '#64748b', marginRight: '0.5rem' }}>
              Employee:
            </label>
            <select
              className="bd-select"
              style={{ width: 'auto', display: 'inline-block' }}
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
            >
              {employees.length > 0 ? (
                employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.firstName} {emp.lastName} ({emp.department || 'BD'})
                  </option>
                ))
              ) : (
                <option value={user?.userId || ''}>
                  {user?.firstName} {user?.lastName} (Current User)
                </option>
              )}
            </select>
          </div>

          <div>
            <label style={{ fontSize: '0.78rem', color: '#64748b', marginRight: '0.5rem' }}>
              Month:
            </label>
            <select
              className="bd-select"
              style={{ width: 'auto', display: 'inline-block' }}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
            >
              {months.map((m) => (
                <option key={m.num} value={m.num}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: '0.78rem', color: '#64748b', marginRight: '0.5rem' }}>
              Year:
            </label>
            <select
              className="bd-select"
              style={{ width: 'auto', display: 'inline-block' }}
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          className="bd-btn bd-btn-secondary"
          onClick={loadTargets}
          style={{ fontSize: '0.8rem' }}
        >
          🔄 Refresh Atlas Actuals
        </button>
      </div>

      {loading ? (
        <div className="bd-loading-state">Calculating real metrics from MongoDB Atlas...</div>
      ) : (
        <>
          {/* Main Revenue Target Hero Card */}
          <div
            style={{
              background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
              color: '#ffffff',
              borderRadius: '16px',
              padding: '1.75rem',
              marginBottom: '1.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
              boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
              <div>
                <span style={{ fontSize: '0.85rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {months.find((m) => m.num === selectedMonth)?.name} {selectedYear} Revenue Target
                </span>
                <h2 style={{ fontSize: '2.2rem', margin: '0.25rem 0', fontWeight: 'bold' }}>
                  {formatINR(actuals.revenue || 0)}{' '}
                  <span style={{ fontSize: '1.2rem', fontWeight: 'normal', color: '#94a3b8' }}>
                    / {formatINR(target.revenueTarget || 0)}
                  </span>
                </h2>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '2.5rem', fontWeight: 'bold', color: revenuePct >= 100 ? '#4ade80' : '#60a5fa' }}>
                  {revenuePct}%
                </span>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Revenue Realization</div>
              </div>
            </div>

            <div style={{ width: '100%', height: '12px', background: 'rgba(255,255,255,0.15)', borderRadius: '999px', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${revenuePct}%`,
                  height: '100%',
                  background: revenuePct >= 100 ? '#22c55e' : 'linear-gradient(90deg, #3b82f6, #60a5fa)',
                  borderRadius: '999px',
                  transition: 'width 0.4s ease',
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#94a3b8' }}>
              <span>₹0</span>
              <span>Atlas Closed Won Deals: {actuals.wonDeals || 0}</span>
              <span>Target: {formatINR(target.revenueTarget || 0)}</span>
            </div>
          </div>

          {/* Operational Target Progress Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
            {/* Leads Card */}
            <div className="bd-kpi-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="bd-kpi-label">Leads Acquisition</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: leadPct >= 100 ? '#16a34a' : '#2563eb' }}>
                  {leadPct}%
                </span>
              </div>
              <div className="bd-kpi-value">
                {actuals.leads || 0} <span style={{ fontSize: '1rem', color: '#64748b' }}>/ {target.leadTarget || 0}</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '999px', marginTop: '0.5rem', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${leadPct}%`,
                    height: '100%',
                    background: leadPct >= 100 ? '#16a34a' : '#2563eb',
                    borderRadius: '999px',
                  }}
                />
              </div>
              <div className="bd-kpi-foot">New Inbound/Outbound Leads</div>
            </div>

            {/* Meetings Card */}
            <div className="bd-kpi-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="bd-kpi-label">Client Meetings</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: meetingPct >= 100 ? '#16a34a' : '#2563eb' }}>
                  {meetingPct}%
                </span>
              </div>
              <div className="bd-kpi-value">
                {actuals.meetings || 0} <span style={{ fontSize: '1rem', color: '#64748b' }}>/ {target.meetingTarget || 0}</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '999px', marginTop: '0.5rem', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${meetingPct}%`,
                    height: '100%',
                    background: meetingPct >= 100 ? '#16a34a' : '#d97706',
                    borderRadius: '999px',
                  }}
                />
              </div>
              <div className="bd-kpi-foot">Scheduled & Completed Calls</div>
            </div>

            {/* Won Deals Card */}
            <div className="bd-kpi-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="bd-kpi-label">Won Contracts</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: dealPct >= 100 ? '#16a34a' : '#2563eb' }}>
                  {dealPct}%
                </span>
              </div>
              <div className="bd-kpi-value">
                {actuals.wonDeals || 0} <span style={{ fontSize: '1rem', color: '#64748b' }}>/ {target.wonDealTarget || 0}</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '999px', marginTop: '0.5rem', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${dealPct}%`,
                    height: '100%',
                    background: dealPct >= 100 ? '#16a34a' : '#7c3aed',
                    borderRadius: '999px',
                  }}
                />
              </div>
              <div className="bd-kpi-foot">Commercial Deals Finalized</div>
            </div>
          </div>
        </>
      )}

      {/* SET TARGETS MODAL */}
      {isModalOpen && (
        <div className="bd-modal-overlay">
          <div className="bd-modal-box" style={{ maxWidth: '500px' }}>
            <div className="bd-modal-header">
              <h3>
                Set Targets for {months.find((m) => m.num === selectedMonth)?.name} {selectedYear}
              </h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveTargets} className="bd-form">
              <div className="bd-form-group">
                <label className="bd-label">Lead Target (Count) *</label>
                <input
                  type="number"
                  className="bd-input"
                  value={targetForm.leadTarget}
                  onChange={(e) =>
                    setTargetForm((prev) => ({ ...prev, leadTarget: Number(e.target.value) }))
                  }
                  required
                />
              </div>

              <div className="bd-form-group">
                <label className="bd-label">Meeting Target (Count) *</label>
                <input
                  type="number"
                  className="bd-input"
                  value={targetForm.meetingTarget}
                  onChange={(e) =>
                    setTargetForm((prev) => ({ ...prev, meetingTarget: Number(e.target.value) }))
                  }
                  required
                />
              </div>

              <div className="bd-form-group">
                <label className="bd-label">Proposal Target (Count) *</label>
                <input
                  type="number"
                  className="bd-input"
                  value={targetForm.proposalTarget}
                  onChange={(e) =>
                    setTargetForm((prev) => ({ ...prev, proposalTarget: Number(e.target.value) }))
                  }
                  required
                />
              </div>

              <div className="bd-form-group">
                <label className="bd-label">Won Deals Target (Count) *</label>
                <input
                  type="number"
                  className="bd-input"
                  value={targetForm.wonDealTarget}
                  onChange={(e) =>
                    setTargetForm((prev) => ({ ...prev, wonDealTarget: Number(e.target.value) }))
                  }
                  required
                />
              </div>

              <div className="bd-form-group">
                <label className="bd-label">Revenue Target (₹ Amount) *</label>
                <input
                  type="number"
                  className="bd-input"
                  value={targetForm.revenueTarget}
                  onChange={(e) =>
                    setTargetForm((prev) => ({ ...prev, revenueTarget: Number(e.target.value) }))
                  }
                  required
                />
              </div>

              <div className="bd-modal-actions">
                <button
                  type="button"
                  className="bd-btn bd-btn-secondary"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bd-btn bd-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Save Targets to Atlas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
