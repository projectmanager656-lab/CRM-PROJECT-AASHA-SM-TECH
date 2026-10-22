import React, { useState, useEffect, useRef, useMemo } from 'react';
import apiClient from '../../../../services/apiClient';
import './SalesAIAssistant.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const renderSimpleMarkdown = (text) => {
  if (!text) return null;
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    if (line.startsWith('### ')) {
      return <h3 key={idx}>{line.replace('### ', '')}</h3>;
    }
    if (line.startsWith('#### ')) {
      return <h4 key={idx}>{line.replace('#### ', '')}</h4>;
    }
    if (line.startsWith('> ')) {
      return <blockquote key={idx}>{line.replace('> ', '')}</blockquote>;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      const content = line.substring(2);
      return (
        <li key={idx} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(content) }} />
      );
    }
    if (/^\d+\.\s/.test(line)) {
      const content = line.replace(/^\d+\.\s/, '');
      return (
        <li key={idx} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(content) }} />
      );
    }
    if (line.trim() === '') {
      return <div key={idx} style={{ height: '0.4rem' }} />;
    }
    return (
      <p key={idx} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(line) }} />
    );
  });
};

const formatInlineMarkdown = (str) => {
  if (!str) return '';
  return str
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.*?)`/g, '<code>$1</code>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>');
};

const DEAL_PLAYBOOKS = [
  { id: 'closing', label: '🎯 Deal-Closing Playbook', tag: 'Fast Close' },
  { id: 'negotiation', label: '💬 Terms & Negotiation Script', tag: 'Commercial' },
  { id: 'cross_sell', label: '💎 Retainer & Upsell Pitch', tag: 'LTV Maximizer' },
];

export default function SalesAIAssistant({
  deals = [],
  onSelectDeal,
  onOpenNegotiation,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('recommendations'); // 'recommendations' | 'chat'
  const [categoryFilter, setCategoryFilter] = useState('closing'); // 'closing' | 'stalled' | 'cross_sell' | 'single'

  // Overview Data from API
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Single Deal Deep-Dive State
  const [selectedDealId, setSelectedDealId] = useState('');
  const [playbookAction, setPlaybookAction] = useState('closing');
  const [dealRec, setDealRec] = useState(null);
  const [dealRecLoading, setDealRecLoading] = useState(false);
  const [dealRecError, setDealRecError] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  // Chat Panel State
  const [chatMessages, setChatMessages] = useState([
    {
      id: 'welcome',
      sender: 'assistant',
      text: "### 💼 Welcome to the **Sales & Deals AI Assistant**.\n\nI monitor commercial pipeline health, deal velocity, closing bottlenecks, and revenue forecasts.\n\nAsk me about probability-weighted revenue, stalled negotiations, or cross-sell strategies below!",
    },
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatDealContext, setChatDealContext] = useState('');
  const chatScrollRef = useRef(null);

  // Load Overview Data
  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/bd/deals/recommendations/overview');
      if (res.data?.success && res.data.data) {
        setOverview(res.data.data);
        if (!selectedDealId && res.data.data.openDeals?.length > 0) {
          setSelectedDealId(res.data.data.openDeals[0]._id);
        }
      } else {
        setError('Unable to load sales recommendations.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Sales AI service unavailable. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  // Auto-scroll chat messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatLoading]);

  // Fetch single deal recommendation when selected
  useEffect(() => {
    if (categoryFilter === 'single' && selectedDealId) {
      fetchDealRecommendation(selectedDealId, playbookAction);
    }
  }, [selectedDealId, playbookAction, categoryFilter]);

  const fetchDealRecommendation = async (dealId, action = playbookAction) => {
    if (!dealId) return;
    setDealRecLoading(true);
    setDealRecError('');
    try {
      const res = await apiClient.post(`/bd/deals/${dealId}/recommendations`, {
        actionType: action,
        action,
      });
      if (res.data?.success && res.data.data) {
        setDealRec(res.data.data);
      } else {
        setDealRecError('Could not generate deal recommendation.');
      }
    } catch (err) {
      setDealRecError(err.response?.data?.message || 'Failed to fetch recommendation.');
    } finally {
      setDealRecLoading(false);
    }
  };

  // Chat Submission Handler
  const handleSendChat = async (queryText = inputQuery) => {
    const text = String(queryText || '').trim();
    if (!text || chatLoading) return;

    const userMsg = {
      id: Date.now().toString(),
      sender: 'user',
      text,
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    setChatLoading(true);

    try {
      const res = await apiClient.post('/bd/deals/ai/chat', {
        query: text,
        dealId: chatDealContext || undefined,
      });

      if (res.data?.success && res.data.data?.reply) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: res.data.data.reply,
            dealId: res.data.data.dealId,
          },
        ]);
      } else {
        setChatMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: 'I could not process that sales inquiry right now. Please try again.',
          },
        ]);
      }
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: `⚠️ Error: ${err.response?.data?.message || 'Sales AI service temporarily unavailable.'}`,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleCopyScript = (scriptText) => {
    if (!scriptText) return;
    navigator.clipboard.writeText(scriptText);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  const summary = overview?.summary || {};
  const allAvailableDeals = overview?.openDeals?.length > 0 ? overview.openDeals : deals;

  return (
    <div className="sales-ai-panel">
      {/* ── Top Header ── */}
      <div className="sales-ai-header">
        <div className="sales-ai-title-wrap">
          <div className="sales-ai-icon-badge">💼</div>
          <div>
            <h3 className="sales-ai-title">
              Sales Pipeline Intelligence & AI Assistant
              <span style={{ fontSize: '0.72rem', background: '#dbeafe', color: '#1e40af', padding: '2px 8px', borderRadius: '12px' }}>
                Active
              </span>
            </h3>
            <p className="sales-ai-subtitle">
              Deal analysis, weighted pipeline revenue forecasting, stalled deal resolution, and cross-sell playbooks.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="sales-ai-nav-tabs">
            <button
              type="button"
              className={`sales-ai-tab-btn ${activeTab === 'recommendations' ? 'active' : ''}`}
              onClick={() => setActiveTab('recommendations')}
            >
              <span>📊 Recommendations</span>
              {summary.closingOpportunitiesCount > 0 && (
                <span className="sales-ai-tab-badge">{summary.closingOpportunitiesCount}</span>
              )}
            </button>
            <button
              type="button"
              className={`sales-ai-tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              <span>💬 Sales AI Chat</span>
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              className="sales-ai-close-btn"
              onClick={onClose}
              title="Close Sales AI Assistant"
              aria-label="Close"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="sales-ai-body">
        {/* ── Tab 1: Recommendations ── */}
        {activeTab === 'recommendations' && (
          <div>
            {/* KPI Glance Strip */}
            <div className="sales-ai-glance-strip">
              <div
                className={`sales-ai-glance-card ${categoryFilter === 'closing' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('closing')}
              >
                <span className="sales-ai-glance-label">
                  🎯 Closing Deals <span>{summary.closingOpportunitiesCount || 0}</span>
                </span>
                <span className="sales-ai-glance-value" style={{ color: '#2563eb' }}>
                  {summary.closingOpportunitiesCount || 0}
                </span>
                <span className="sales-ai-glance-hint">In Negotiation & Proposal</span>
              </div>

              <div
                className={`sales-ai-glance-card ${categoryFilter === 'stalled' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('stalled')}
              >
                <span className="sales-ai-glance-label">
                  ⏱️ Stalled Alerts <span>{summary.stalledCount || 0}</span>
                </span>
                <span className="sales-ai-glance-value" style={{ color: '#dc2626' }}>
                  {summary.stalledCount || 0}
                </span>
                <span className="sales-ai-glance-hint">No activity for 10+ days</span>
              </div>

              <div className="sales-ai-glance-card">
                <span className="sales-ai-glance-label">
                  📈 Weighted Forecast
                </span>
                <span className="sales-ai-glance-value" style={{ color: '#16a34a' }}>
                  {formatINR(summary.weightedForecast || 0)}
                </span>
                <span className="sales-ai-glance-hint">Pipeline: {formatINR(summary.totalPipelineValue || 0)}</span>
              </div>

              <div
                className={`sales-ai-glance-card ${categoryFilter === 'cross_sell' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('cross_sell')}
              >
                <span className="sales-ai-glance-label">
                  💎 Retainer Upsells <span>{overview?.crossSellingRecommendations?.length || 0}</span>
                </span>
                <span className="sales-ai-glance-value" style={{ color: '#7c3aed' }}>
                  {overview?.crossSellingRecommendations?.length || 0}
                </span>
                <span className="sales-ai-glance-hint">AMC & Cloud expansion</span>
              </div>

              <div
                className={`sales-ai-glance-card ${categoryFilter === 'single' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('single')}
              >
                <span className="sales-ai-glance-label">
                  ⚡ 1-Click Playbook
                </span>
                <span className="sales-ai-glance-value" style={{ color: '#0f172a' }}>
                  Select Deal
                </span>
                <span className="sales-ai-glance-hint">Deep closing analysis</span>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="sales-ai-filter-pills">
              <button
                type="button"
                className={`sales-ai-pill-btn ${categoryFilter === 'closing' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('closing')}
              >
                🎯 Closing Opportunities ({summary.closingOpportunitiesCount || 0})
              </button>
              <button
                type="button"
                className={`sales-ai-pill-btn ${categoryFilter === 'stalled' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('stalled')}
              >
                🚨 Stalled Deals Alert ({summary.stalledCount || 0})
              </button>
              <button
                type="button"
                className={`sales-ai-pill-btn ${categoryFilter === 'cross_sell' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('cross_sell')}
              >
                💎 Retainers & Upsell Matrix ({overview?.crossSellingRecommendations?.length || 0})
              </button>
              <button
                type="button"
                className={`sales-ai-pill-btn ${categoryFilter === 'single' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('single')}
              >
                🔍 Deal Closing Playbook
              </button>
            </div>

            {loading ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>⚡</span> Calculating pipeline velocity, weighted forecast, and deal recommendations...
              </div>
            ) : error ? (
              <div style={{ padding: '1.5rem', background: '#fee2e2', color: '#991b1b', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{error}</span>
                <button type="button" onClick={loadOverview} className="sales-ai-pill-btn" style={{ background: '#fff' }}>Retry</button>
              </div>
            ) : categoryFilter === 'cross_sell' ? (
              /* Cross-selling & Retainer Matrix */
              <div>
                <div style={{ marginBottom: '0.85rem', fontSize: '0.82rem', color: '#475569' }}>
                  Identified post-delivery recurring revenue plays for closed-won accounts across the IT matrix:
                </div>
                <div className="sales-ai-cards-grid">
                  {(overview?.crossSellingRecommendations || []).map((cs, idx) => (
                    <div key={idx} className="sales-ai-rec-card">
                      <div className="sales-ai-card-top">
                        <div>
                          <h4 className="sales-ai-deal-name">{cs.clientName}</h4>
                          <span className="sales-ai-deal-company">
                            Sector: {cs.industry} • Won Deal: {cs.dealTitle}
                          </span>
                        </div>
                        <span className="sales-ai-prob-pill" style={{ background: '#f5f3ff', color: '#6d28d9', borderColor: '#ddd6fe' }}>
                          Upsell Ready
                        </span>
                      </div>

                      <div className="sales-ai-rec-action-box" style={{ borderLeftColor: '#7c3aed' }}>
                        <div className="sales-ai-rec-action-text" style={{ color: '#4c1d95' }}>
                          📦 Suggested Expansion: {cs.suggestedUpsell}
                        </div>
                        <div className="sales-ai-rec-why-text">
                          💡 Strategy: {cs.closingRationale}
                        </div>
                      </div>

                      <div className="sales-ai-card-footer">
                        <span className="sales-ai-value-tag" style={{ color: '#7c3aed' }}>
                          Past Contract: {formatINR(cs.closedValue)}
                        </span>
                        <button
                          type="button"
                          className="sales-ai-card-btn"
                          onClick={() => {
                            setActiveTab('chat');
                            handleSendChat(`Draft an upsell proposal pitch for ${cs.clientName} for ${cs.suggestedUpsell}.`);
                          }}
                        >
                          Pitch in Chat →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : categoryFilter === 'single' ? (
              /* Single Deal Deep Dive */
              <div>
                <div className="sales-ai-single-controls">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                      Select Deal:
                    </label>
                    <select
                      className="sales-ai-single-select"
                      value={selectedDealId}
                      onChange={(e) => setSelectedDealId(e.target.value)}
                    >
                      {allAvailableDeals.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.title} ({d.company || d.client?.company || 'Account'}) — {formatINR(d.finalValue)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedDealId && onSelectDeal && (
                    <button
                      type="button"
                      className="sales-ai-card-btn"
                      onClick={() => onSelectDeal(selectedDealId)}
                    >
                      Focus Deal →
                    </button>
                  )}
                </div>

                {/* Playbook Action Tabs */}
                <div className="sales-ai-playbook-tabs">
                  {DEAL_PLAYBOOKS.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      className={`sales-ai-playbook-tab ${playbookAction === act.id ? 'active' : ''}`}
                      onClick={() => setPlaybookAction(act.id)}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>

                {dealRecLoading ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                    Analyzing commercial terms and generating closing strategy...
                  </div>
                ) : dealRecError ? (
                  <div style={{ padding: '1rem', background: '#fee2e2', color: '#b91c1c', borderRadius: '8px' }}>
                    {dealRecError}
                  </div>
                ) : dealRec ? (
                  <div className="sales-ai-detail-box">
                    <div style={{ marginBottom: '0.75rem' }}>
                      <span className="sales-ai-prob-pill" style={{ marginRight: '0.5rem' }}>
                        ID: {dealRec.dealIdTag || 'DEAL'}
                      </span>
                      <h4 className="sales-ai-detail-title" style={{ display: 'inline' }}>
                        {dealRec.title}
                      </h4>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                        {dealRec.contextSummary}
                      </div>
                    </div>

                    <div className="sales-ai-rec-action-box" style={{ marginBottom: '0.85rem' }}>
                      <div className="sales-ai-rec-action-text">
                        ⚡ Recommended Action: {dealRec.recommendedAction}
                      </div>
                      <div className="sales-ai-rec-why-text">
                        💡 Rationale: {dealRec.why}
                      </div>
                    </div>

                    {dealRec.suggestedScriptOrAgenda && (
                      <div className="sales-ai-script-box">
                        <button
                          type="button"
                          className="sales-ai-copy-btn"
                          onClick={() => handleCopyScript(dealRec.suggestedScriptOrAgenda)}
                        >
                          {copiedScript ? '✓ Copied!' : 'Copy'}
                        </button>
                        <strong>Closing Framework & Script:</strong>
                        <div style={{ marginTop: '0.35rem', whiteSpace: 'pre-line' }}>
                          {dealRec.suggestedScriptOrAgenda}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#334155', marginTop: '0.85rem', paddingTop: '0.65rem', borderTop: '1px solid #e2e8f0' }}>
                      <span>💳 <strong>Recommended Terms:</strong> {dealRec.suggestedTerms || 'Standard'}</span>
                      <span>⏱️ <strong>Follow-up:</strong> {dealRec.recommendedFollowUp || 'Within 24h'}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              /* Grid of Closing Opportunities / Stalled Deals */
              <div>
                {categoryFilter === 'stalled' ? (
                  (overview?.stalledDeals || []).length === 0 ? (
                    <div style={{ padding: '2.5rem', textAlign: 'center', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px' }}>
                      <p style={{ color: '#64748b', margin: 0 }}>
                        No stalled deals! All active opportunities have recent client touchpoints.
                      </p>
                    </div>
                  ) : (
                    <div className="sales-ai-cards-grid">
                      {(overview?.stalledDeals || []).map((deal) => (
                        <div key={deal._id} className="sales-ai-rec-card" style={{ borderColor: '#fca5a5' }}>
                          <div className="sales-ai-card-top">
                            <div>
                              <h4 className="sales-ai-deal-name">{deal.title}</h4>
                              <span className="sales-ai-deal-company">
                                {deal.company || deal.client?.company || 'Client Account'} • {deal.dealId || 'DEAL'}
                              </span>
                            </div>
                            <span className="sales-ai-prob-pill" style={{ background: '#fee2e2', color: '#dc2626', borderColor: '#fca5a5' }}>
                              Stalled (10+ days)
                            </span>
                          </div>

                          <div className="sales-ai-rec-action-box" style={{ borderLeftColor: '#ef4444' }}>
                            <div className="sales-ai-rec-action-text" style={{ color: '#991b1b' }}>
                              Revival Action: Initiate executive check-in with decision maker.
                            </div>
                            <div className="sales-ai-rec-why-text">
                              Stage: <strong>{deal.stage}</strong> • Probability: <strong>{deal.probability || 50}%</strong> • Needs immediate re-engagement before competitor pitch.
                            </div>
                          </div>

                          <div className="sales-ai-card-footer">
                            <span className="sales-ai-value-tag" style={{ color: '#dc2626' }}>
                              {formatINR(deal.finalValue)}
                            </span>
                            <button
                              type="button"
                              className="sales-ai-card-btn"
                              onClick={() => {
                                setSelectedDealId(deal._id);
                                setCategoryFilter('single');
                              }}
                            >
                              Revival Playbook →
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  (overview?.closingOpportunities || []).length === 0 ? (
                    <div style={{ padding: '2.5rem', textAlign: 'center', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px' }}>
                      <p style={{ color: '#64748b', margin: 0 }}>
                        No deals currently in Negotiation. Advance proposals to populate closing opportunities!
                      </p>
                    </div>
                  ) : (
                    <div className="sales-ai-cards-grid">
                      {(overview?.closingOpportunities || []).map((deal) => (
                        <div key={deal._id} className="sales-ai-rec-card">
                          <div className="sales-ai-card-top">
                            <div>
                              <h4 className="sales-ai-deal-name">{deal.title}</h4>
                              <span className="sales-ai-deal-company">
                                {deal.company || deal.client?.company || 'Client'} • {deal.dealId || 'DEAL'}
                              </span>
                            </div>
                            <span className="sales-ai-prob-pill">
                              Prob: {deal.probability || 60}%
                            </span>
                          </div>

                          <div className="sales-ai-rec-action-box">
                            <div className="sales-ai-rec-action-text">
                              {deal.stage === 'Negotiation'
                                ? 'Finalize Commercial Milestone Payment Terms (40/30/30)'
                                : 'Deliver Custom Executive Presentation & Lock Sign-off'}
                            </div>
                            <div className="sales-ai-rec-why-text">
                              Stage: <strong>{deal.stage}</strong> • High-impact pipeline opportunity.
                            </div>
                          </div>

                          <div className="sales-ai-card-footer">
                            <span className="sales-ai-value-tag">
                              {formatINR(deal.finalValue)}
                            </span>
                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                              <button
                                type="button"
                                className="sales-ai-card-btn"
                                onClick={() => {
                                  setSelectedDealId(deal._id);
                                  setCategoryFilter('single');
                                }}
                              >
                                Playbook
                              </button>
                              {onOpenNegotiation && (
                                <button
                                  type="button"
                                  className="sales-ai-card-btn"
                                  style={{ background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}
                                  onClick={() => onOpenNegotiation(deal)}
                                >
                                  Negotiate
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Tab 2: AI Sales Chat Panel ── */}
        {activeTab === 'chat' && (
          <div className="sales-ai-chat-container">
            {/* Header / Context */}
            <div className="sales-ai-chat-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>💼 <strong>Context:</strong></span>
                <select
                  style={{ border: '1px solid #cbd5e1', borderRadius: '5px', padding: '2px 6px', fontSize: '0.78rem', background: '#fff' }}
                  value={chatDealContext}
                  onChange={(e) => setChatDealContext(e.target.value)}
                >
                  <option value="">All Pipeline Deals ({overview?.openDeals?.length || deals.length})</option>
                  {allAvailableDeals.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.title} ({d.company || 'Client'})
                    </option>
                  ))}
                </select>
              </div>

              <span style={{ fontSize: '0.73rem', color: '#64748b' }}>
                Active Deals & Revenue Forecasting Engine
              </span>
            </div>

            {/* Quick Prompt Chips */}
            <div className="sales-ai-chat-chips">
              <button
                type="button"
                className="sales-ai-chip"
                onClick={() => handleSendChat("What is our weighted pipeline forecast and total open pipeline value?")}
              >
                📈 Revenue Forecast
              </button>
              <button
                type="button"
                className="sales-ai-chip"
                onClick={() => handleSendChat("Which deals are currently in Negotiation and what are our closing recommendations?")}
              >
                💬 Deals in Negotiation
              </button>
              <button
                type="button"
                className="sales-ai-chip"
                onClick={() => handleSendChat("What cross-sell services and maintenance retainers should we pitch to our won clients?")}
              >
                💎 Retainer Cross-Sell Matrix
              </button>
              <button
                type="button"
                className="sales-ai-chip"
                onClick={() => handleSendChat("Which deals have stalled with no touchpoint in over 10 days?")}
              >
                ⏱️ Stalled Deals Review
              </button>
            </div>

            {/* Messages Thread */}
            <div className="sales-ai-messages-scroll" ref={chatScrollRef}>
              {chatMessages.map((msg) => (
                <div key={msg.id} className={`sales-ai-msg ${msg.sender}`}>
                  <div>{renderSimpleMarkdown(msg.text)}</div>
                  {msg.dealId && onSelectDeal && (
                    <button
                      type="button"
                      className="sales-ai-card-btn"
                      style={{ alignSelf: 'flex-start', marginTop: '0.6rem' }}
                      onClick={() => onSelectDeal(msg.dealId)}
                    >
                      View Associated Deal →
                    </button>
                  )}
                </div>
              ))}

              {chatLoading && (
                <div className="sales-ai-msg assistant" style={{ fontStyle: 'italic', color: '#64748b' }}>
                  <span>⚡ Analyzing commercial metrics and computing forecast...</span>
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form
              className="sales-ai-chat-input-bar"
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
            >
              <input
                type="text"
                className="sales-ai-chat-input"
                placeholder="Ask about sales performance, deals, pipeline forecast, or closing strategies..."
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                disabled={chatLoading}
              />
              <button
                type="submit"
                className="sales-ai-send-btn"
                disabled={!inputQuery.trim() || chatLoading}
              >
                <span>Send</span>
                <span>→</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
