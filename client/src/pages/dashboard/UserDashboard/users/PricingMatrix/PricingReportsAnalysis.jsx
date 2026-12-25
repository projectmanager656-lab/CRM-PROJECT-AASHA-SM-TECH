import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import apiClient from '../../../../../services/apiClient';

// Currency Formatter
const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

export default function PricingReportsAnalysis({ onNavigateToRule }) {
  // Sub-Navigation Tabs
  const [subTab, setSubTab] = useState('overview'); // overview, reports, intelligence, saved, history

  // Selected Specific Report Type
  const [selectedReportType, setSelectedReportType] = useState('product_pricing');

  // Filter States
  const [period, setPeriod] = useState('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Data States
  const [overviewData, setOverviewData] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [insights, setInsights] = useState([]);
  const [savedReports, setSavedReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modals
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [saveForm, setSaveForm] = useState({
    reportName: '',
    description: '',
    visibility: 'Team',
  });
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [activeShareReport, setActiveShareReport] = useState(null);
  const [shareEmail, setShareEmail] = useState('');

  // Auto-clear feedback messages
  useEffect(() => {
    if (successMsg || errorMsg) {
      const timer = setTimeout(() => {
        setSuccessMsg('');
        setErrorMsg('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [successMsg, errorMsg]);

  // Load Overview Intelligence
  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/pricing/reports/overview', {
        params: { period, customStart, customEnd },
      });
      setOverviewData(res.data.data);
    } catch (err) {
      console.error('Failed to load pricing overview intelligence:', err);
      setErrorMsg('Failed to load overview metrics');
    } finally {
      setLoading(false);
    }
  };

  // Load Active Report Data
  const loadReportData = async (type = selectedReportType) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const endpointMap = {
        product_pricing: '/pricing/reports/product-pricing',
        discount_analysis: '/pricing/reports/discounts',
        quotation_deal: '/pricing/reports/quotations',
        pricing_approvals: '/pricing/reports/approvals',
        pricelists_contracts: '/pricing/reports/contracts',
        price_revisions: '/pricing/reports/revisions',
        profitability_analysis: '/pricing/reports/profitability',
        trends_forecast: '/pricing/reports/trends',
      };

      const ep = endpointMap[type] || '/pricing/reports/product-pricing';
      const params = {
        period,
        customStart: customStart || undefined,
        customEnd: customEnd || undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        pricingModel: modelFilter !== 'all' ? modelFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search || undefined,
      };

      const res = await apiClient.get(ep, { params });
      setReportData(res.data.data);
    } catch (err) {
      console.error(`Failed to load ${type} report:`, err);
      setErrorMsg(err.response?.data?.message || 'Failed to generate report');
    } finally {
      setLoading(false);
    }
  };

  // Load Advanced Intelligence Insights
  const loadInsights = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/pricing/reports/insights');
      setInsights(res.data.data || []);
    } catch (err) {
      console.error('Failed to load insights:', err);
    } finally {
      setLoading(false);
    }
  };

  // Load Saved Reports
  const loadSavedReports = async () => {
    try {
      const res = await apiClient.get('/pricing/saved-reports');
      setSavedReports(res.data.data || []);
    } catch (err) {
      console.error('Failed to load saved reports:', err);
    }
  };

  // Master load dispatcher based on active subTab
  useEffect(() => {
    if (subTab === 'overview') {
      loadOverview();
    } else if (subTab === 'reports') {
      loadReportData();
    } else if (subTab === 'intelligence') {
      loadInsights();
    } else if (subTab === 'saved' || subTab === 'history') {
      loadSavedReports();
    }
  }, [subTab, period, selectedReportType, categoryFilter, modelFilter, statusFilter, search]);

  // ── EXPORT ACTIONS ───────────────────────────────────────────────────────

  const buildExportTable = () => {
    let headers = [];
    let rows = [];

    if (selectedReportType === 'product_pricing' && reportData?.rows) {
      headers = ['Rule ID', 'Product/Service', 'Category', 'Model', 'Current Price', 'Previous Price', 'Change %', 'Price List', 'Status', 'Updated At'];
      rows = reportData.rows.map((r) => [
        r.ruleId,
        r.productService,
        r.category,
        r.pricingModel,
        r.currentBasePrice,
        r.previousPrice,
        `${r.priceChangePct}%`,
        r.priceListType,
        r.status,
        new Date(r.lastUpdated).toLocaleDateString(),
      ]);
    } else if (selectedReportType === 'discount_analysis' && reportData?.configuredRules) {
      headers = ['Rule ID', 'Product', 'Discount Name', 'Type', 'Value', 'Est Amount', 'Threshold', 'Violation', 'Status'];
      rows = reportData.configuredRules.map((d) => [
        d.ruleId,
        d.productService,
        d.discountName,
        d.discountType,
        d.discountValue,
        d.estimatedDiscountAmount,
        d.approvalThreshold,
        d.isPolicyViolation ? 'YES' : 'NO',
        d.status,
      ]);
    } else if (selectedReportType === 'quotation_deal' && reportData?.rows) {
      headers = ['Quotation #', 'Client Name', 'Title', 'Subtotal', 'Discount Amount', 'Discount %', 'Tax', 'Total Amount', 'Status', 'Created'];
      rows = reportData.rows.map((q) => [
        q.proposalNumber,
        q.clientName,
        q.title,
        q.subtotal,
        q.discountAmount,
        `${q.discountPercentage}%`,
        q.taxAmount,
        q.totalAmount,
        q.status,
        new Date(q.createdAt).toLocaleDateString(),
      ]);
    } else if (selectedReportType === 'pricelists_contracts' && reportData?.contracts) {
      headers = ['Contract #', 'Client', 'Product', 'Standard Price', 'Contract Price', 'Savings %', 'Account Owner', 'Renewal Status'];
      rows = reportData.contracts.map((c) => [
        c.contractNumber,
        c.clientName,
        c.productService,
        c.standardPrice,
        c.contractPrice,
        `${c.savingsPct}%`,
        c.accountOwner,
        c.renewalStatus,
      ]);
    } else if (selectedReportType === 'profitability_analysis' && reportData?.rows) {
      headers = ['Rule ID', 'Product', 'Selling Price', 'Cost Basis', 'Cost Available', 'Gross Profit', 'Gross Margin %'];
      rows = reportData.rows.map((r) => [
        r.ruleId,
        r.productService,
        r.sellingPrice,
        r.costBasis != null ? r.costBasis : 'N/A',
        r.costDataAvailable ? 'YES' : 'NO',
        r.grossProfit != null ? r.grossProfit : 'N/A',
        r.grossMarginPct != null ? `${r.grossMarginPct}%` : 'N/A',
      ]);
    } else {
      headers = ['Report Key', 'Value'];
      rows = [['Report Type', selectedReportType], ['Generated At', new Date().toISOString()]];
    }
    return { headers, rows };
  };

  // Export CSV
  const handleExportCSV = () => {
    if (!reportData) return alert('No report data available to export');
    const { headers, rows } = buildExportTable();
    const filename = `pricing_${selectedReportType}_${new Date().toISOString().split('T')[0]}.csv`;
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((row) => row.map(escapeCsv).join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSuccessMsg(`Exported ${filename} successfully.`);
  };

  // Export Real Excel (.xlsx) Workbook
  const handleExportExcel = () => {
    if (!reportData) return alert('No report data available to export');
    const { headers, rows } = buildExportTable();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Pricing Report');
    const filename = `pricing_${selectedReportType}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, filename);
    setSuccessMsg(`Downloaded Excel workbook ${filename} successfully.`);
  };

  // Print Report
  const handlePrint = () => {
    window.print();
  };

  // ── SAVED REPORTS MANAGEMENT ─────────────────────────────────────────────

  // Save current report configuration
  const handleSaveCurrentReport = async (e) => {
    e.preventDefault();
    if (!saveForm.reportName) return alert('Please enter report name');

    try {
      const payload = {
        reportName: saveForm.reportName,
        reportType: selectedReportType,
        description: saveForm.description,
        visibility: saveForm.visibility,
        filters: {
          period,
          category: categoryFilter,
          pricingModel: modelFilter,
          status: statusFilter,
        },
      };

      await apiClient.post('/pricing/saved-reports', payload);
      setSuccessMsg(`Saved report '${saveForm.reportName}' configuration successfully.`);
      setIsSaveModalOpen(false);
      setSaveForm({ reportName: '', description: '', visibility: 'Team' });
      loadSavedReports();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save report configuration');
    }
  };

  // Run a saved report
  const handleRunSavedReport = async (report) => {
    setLoading(true);
    try {
      const res = await apiClient.post(`/pricing/saved-reports/${report._id}/run`);
      setSuccessMsg(`Executed '${report.reportName}'. Snapshot recorded.`);
      setSelectedReportType(report.reportType);
      setSubTab('reports');
      setReportData(res.data.data.data);
      loadSavedReports();
    } catch (err) {
      setErrorMsg('Failed to run saved report');
    } finally {
      setLoading(false);
    }
  };

  // Duplicate a saved report
  const handleDuplicateSavedReport = async (id) => {
    try {
      await apiClient.post(`/pricing/saved-reports/${id}/duplicate`);
      setSuccessMsg('Report configuration duplicated.');
      loadSavedReports();
    } catch (err) {
      setErrorMsg('Failed to duplicate report');
    }
  };

  // Delete saved report
  const handleDeleteSavedReport = async (id) => {
    if (!window.confirm('Delete this saved report configuration?')) return;
    try {
      await apiClient.delete(`/pricing/saved-reports/${id}`);
      setSuccessMsg('Saved report configuration deleted.');
      loadSavedReports();
    } catch (err) {
      setErrorMsg('Failed to delete report');
    }
  };

  // Copy shareable report link & summary to clipboard
  const handleShareReport = async (e) => {
    e.preventDefault();
    const shareUrl = `${window.location.origin}/dashboard/business-development?tab=pricing`;
    const summaryText = `ASHA SM Pricing Report (${selectedReportType}) • Period: ${period}${shareEmail ? ` • Prepared for: ${shareEmail}` : ''} • Link: ${shareUrl}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      }
      setSuccessMsg('Report summary & direct workspace link copied to clipboard.');
    } catch {
      setSuccessMsg(`Ready to share: ${shareUrl}`);
    }
    setIsShareModalOpen(false);
    setShareEmail('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      {/* ── ALERTS / FEEDBACK ── */}
      {errorMsg && (
        <div className="prc-alert prc-alert-danger">
          <span>{errorMsg}</span>
          <button type="button" className="prc-action-btn" onClick={() => setErrorMsg('')}>Dismiss</button>
        </div>
      )}
      {successMsg && (
        <div className="prc-alert prc-alert-info">
          <span>{successMsg}</span>
          <button type="button" className="prc-action-btn" onClick={() => setSuccessMsg('')}>Dismiss</button>
        </div>
      )}

      {/* ── SUB-NAVIGATION BAR (5 CORE MODULE VIEWS) ── */}
      <div className="prc-subnav">
        <button
          type="button"
          className={`prc-subnav-btn ${subTab === 'overview' ? 'active' : ''}`}
          onClick={() => setSubTab('overview')}
        >
          1. Pricing Intelligence Overview
        </button>
        <button
          type="button"
          className={`prc-subnav-btn ${subTab === 'reports' ? 'active' : ''}`}
          onClick={() => setSubTab('reports')}
        >
          2. Master Pricing Reports (8)
        </button>
        <button
          type="button"
          className={`prc-subnav-btn ${subTab === 'intelligence' ? 'active' : ''}`}
          onClick={() => setSubTab('intelligence')}
        >
          3. Advanced Intelligence &amp; Alerts ({insights.length})
        </button>
        <button
          type="button"
          className={`prc-subnav-btn ${subTab === 'saved' ? 'active' : ''}`}
          onClick={() => setSubTab('saved')}
        >
          4. Saved Reports ({savedReports.length})
        </button>
        <button
          type="button"
          className={`prc-subnav-btn ${subTab === 'history' ? 'active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          5. Report Run History &amp; Snapshots
        </button>
      </div>

      {/* ── GLOBAL FILTERS & ACTION TOOLBAR ── */}
      <div className="prc-toolbar">
        <div className="prc-filters-group">
          {/* Date Period Filter */}
          <select
            className="prc-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days (Quarter)</option>
            <option value="1y">Last 1 Year</option>
            <option value="all">All Time Records</option>
            <option value="custom">Custom Date Range</option>
          </select>

          {period === 'custom' && (
            <>
              <input
                type="date"
                className="prc-input"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <input
                type="date"
                className="prc-input"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </>
          )}

          {/* Search */}
          <input
            type="text"
            className="prc-input"
            placeholder="Search report records..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '180px' }}
          />

          {/* Category Filter */}
          <select
            className="prc-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All Categories</option>
            <option value="Web Development">Web Development</option>
            <option value="Mobile Development">Mobile Development</option>
            <option value="Digital Marketing">Digital Marketing</option>
            <option value="Cloud & DevOps">Cloud &amp; DevOps</option>
            <option value="Support & AMC">Support &amp; AMC</option>
          </select>
        </div>

        {/* Global Export & Save Actions */}
        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
          <button
            type="button"
            className="prc-btn prc-btn-secondary"
            onClick={handleExportCSV}
            title="Download active report as CSV"
          >
            Export CSV
          </button>
          <button
            type="button"
            className="prc-btn prc-btn-secondary"
            onClick={handleExportExcel}
            title="Download active report as Excel spreadsheet"
          >
            Export Excel
          </button>
          <button
            type="button"
            className="prc-btn prc-btn-secondary"
            onClick={handlePrint}
            title="Print report format"
          >
            Print
          </button>
          <button
            type="button"
            className="prc-btn prc-btn-secondary"
            onClick={() => setIsShareModalOpen(true)}
          >
            Share
          </button>
          <button
            type="button"
            className="prc-btn prc-btn-primary"
            onClick={() => setIsSaveModalOpen(true)}
          >
            Save Report
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          SUB-TAB 1: PRICING OVERVIEW INTELLIGENCE
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'overview' && overviewData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Overview Key Metrics Grid */}
          <div className="prc-kpis-grid">
            {Object.entries(overviewData.metrics).map(([key, item]) => (
              <div
                key={key}
                className="prc-kpi-card"
                onClick={() => {
                  if (key === 'activeContracts') {
                    setSelectedReportType('pricelists_contracts');
                    setSubTab('reports');
                  } else if (key === 'discountExceptions') {
                    setSelectedReportType('discount_analysis');
                    setSubTab('reports');
                  } else if (key === 'pendingApprovals') {
                    setSelectedReportType('pricing_approvals');
                    setSubTab('reports');
                  } else if (key === 'quotationsGenerated') {
                    setSelectedReportType('quotation_deal');
                    setSubTab('reports');
                  } else if (key === 'recentRevisions') {
                    setSelectedReportType('price_revisions');
                    setSubTab('reports');
                  } else {
                    setSelectedReportType('product_pricing');
                    setSubTab('reports');
                  }
                }}
              >
                <div className="prc-kpi-title">{item.label}</div>
                <div
                  className="prc-kpi-value"
                  style={{
                    color: item.severe || item.urgent ? 'var(--prc-danger)' : item.alert ? 'var(--prc-warning)' : undefined,
                  }}
                >
                  {item.value}
                </div>
                <div className="prc-kpi-sub">
                  {item.trend ? <span style={{ color: 'var(--prc-success)', fontWeight: 600 }}>{item.trend} vs Prev Period</span> : 'Atlas Live Query'}
                </div>
              </div>
            ))}
          </div>

          {/* Essential Business Questions Cards */}
          <div className="prc-calc-wrapper">
            <div className="prc-card">
              <div className="prc-card-title">
                <span>1. What Happened? (Commercial Results)</span>
                <span className="prc-badge prc-badge-active">{period.toUpperCase()}</span>
              </div>
              <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', color: 'var(--prc-slate-700)' }}>
                <div className="prc-calc-summary-row">
                  <span>Active Commercial Rules Maintained</span>
                  <strong>{overviewData.metrics.activeRules?.value}</strong>
                </div>
                <div className="prc-calc-summary-row">
                  <span>Client-Specific Contracts In Effect</span>
                  <strong>{overviewData.metrics.activeContracts?.value}</strong>
                </div>
                <div className="prc-calc-summary-row">
                  <span>Quotations Processed Through Rules</span>
                  <strong>{overviewData.metrics.quotationsGenerated?.value}</strong>
                </div>
                <div className="prc-calc-summary-row">
                  <span>Price Revisions Executed</span>
                  <strong>{overviewData.metrics.recentRevisions?.value}</strong>
                </div>
              </div>
            </div>

            <div className="prc-card">
              <div className="prc-card-title">
                <span>2. Why Did It Happen &amp; What Next?</span>
                <span className="prc-badge prc-badge-approved">Evidence Action</span>
              </div>
              <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', color: 'var(--prc-slate-700)' }}>
                <div className="prc-calc-summary-row">
                  <span>Below Minimum Selling Price Violations</span>
                  <span style={{ color: overviewData.metrics.belowMspExceptions?.value > 0 ? 'var(--prc-danger)' : 'var(--prc-success)', fontWeight: 700 }}>
                    {overviewData.metrics.belowMspExceptions?.value} Flag(s)
                  </span>
                </div>
                <div className="prc-calc-summary-row">
                  <span>Discount Policy Exceptions</span>
                  <strong>{overviewData.metrics.discountExceptions?.value}</strong>
                </div>
                <div className="prc-calc-summary-row">
                  <span>Pending Approvals Awaiting Sign-off</span>
                  <strong>{overviewData.metrics.pendingApprovals?.value}</strong>
                </div>
                <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="prc-action-btn prc-action-btn-primary"
                    onClick={() => setSubTab('intelligence')}
                  >
                    View 8 Actionable Insights
                  </button>
                  <button
                    type="button"
                    className="prc-action-btn"
                    onClick={() => { setSelectedReportType('profitability_analysis'); setSubTab('reports'); }}
                  >
                    Profitability Health
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SUB-TAB 2: THE 8 MASTER PRICING REPORTS
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Report Selector Pill Bar */}
          <div className="prc-report-types-pillbar">
            {[
              { id: 'product_pricing', label: 'A. Product & Service Pricing' },
              { id: 'discount_analysis', label: 'B. Discount Analysis' },
              { id: 'quotation_deal', label: 'C. Quotation & Deal Pricing' },
              { id: 'pricing_approvals', label: 'D. Pricing Approvals' },
              { id: 'pricelists_contracts', label: 'E. Price Lists & Contracts' },
              { id: 'price_revisions', label: 'F. Price Revision Impact' },
              { id: 'profitability_analysis', label: 'G. Pricing Profitability' },
              { id: 'trends_forecast', label: 'H. Trends & Forecast' },
            ].map((rep) => (
              <button
                key={rep.id}
                type="button"
                className={`prc-report-pill ${selectedReportType === rep.id ? 'active' : ''}`}
                onClick={() => { setSelectedReportType(rep.id); loadReportData(rep.id); }}
              >
                {rep.label}
              </button>
            ))}
          </div>

          {/* Loading Indicator */}
          {loading && (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--prc-slate-500)', fontSize: '0.82rem' }}>
              Executing authoritative pricing aggregations against MongoDB Atlas...
            </div>
          )}

          {/* REPORT A: PRODUCT & SERVICE PRICING */}
          {!loading && selectedReportType === 'product_pricing' && reportData && (
            <div className="prc-table-container">
              <table className="prc-table">
                <thead>
                  <tr>
                    <th>Rule ID</th>
                    <th>Product / Service</th>
                    <th>Category</th>
                    <th>Pricing Model</th>
                    <th>Current Rate</th>
                    <th>Previous Rate</th>
                    <th>Change %</th>
                    <th>Price List</th>
                    <th>Status</th>
                    <th>Approval</th>
                    <th>Last Updated</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.rows?.map((row) => (
                    <tr key={row.id}>
                      <td style={{ fontWeight: 600 }}>{row.ruleId}</td>
                      <td style={{ fontWeight: 600, color: 'var(--prc-slate-900)' }}>{row.productService}</td>
                      <td>{row.category}</td>
                      <td>{row.pricingModel}</td>
                      <td style={{ fontWeight: 700 }}>{formatINR(row.currentBasePrice)}</td>
                      <td style={{ color: 'var(--prc-slate-500)' }}>{formatINR(row.previousPrice)}</td>
                      <td>
                        <span className={`prc-badge ${row.priceChangeAbs > 0 ? 'prc-badge-scheduled' : row.priceChangeAbs < 0 ? 'prc-badge-active' : 'prc-badge-draft'}`}>
                          {row.priceChangePct > 0 ? `+${row.priceChangePct}%` : `${row.priceChangePct}%`}
                        </span>
                      </td>
                      <td><span className="prc-badge prc-badge-draft">{row.priceListType}</span></td>
                      <td><span className={`prc-badge prc-badge-${row.status.toLowerCase()}`}>{row.status}</span></td>
                      <td><span className="prc-badge prc-badge-approved">{row.approvalStatus}</span></td>
                      <td style={{ fontSize: '0.72rem' }}>{new Date(row.lastUpdated).toLocaleDateString()}</td>
                      <td>
                        <div className="prc-actions-row">
                          <button
                            type="button"
                            className="prc-action-btn prc-action-btn-primary"
                            onClick={() => {
                              setSelectedReportType('price_revisions');
                              loadReportData('price_revisions');
                            }}
                          >
                            Version History
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* REPORT B: DISCOUNT ANALYSIS */}
          {!loading && selectedReportType === 'discount_analysis' && reportData && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Discount Summary Tiles */}
              <div className="prc-kpis-grid">
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Configured Campaigns</div>
                  <div className="prc-kpi-value">{reportData.summary?.totalConfiguredPromotions}</div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Avg Discount %</div>
                  <div className="prc-kpi-value">{reportData.summary?.avgConfiguredDiscountPct}%</div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Policy Violations</div>
                  <div className="prc-kpi-value" style={{ color: reportData.summary?.policyViolationsCount > 0 ? 'var(--prc-danger)' : 'var(--prc-success)' }}>
                    {reportData.summary?.policyViolationsCount}
                  </div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Quotation Discounts Granted</div>
                  <div className="prc-kpi-value">{formatINR(reportData.summary?.actualQuotationDiscountsSum)}</div>
                </div>
              </div>

              {/* Configured Discount Table */}
              <div className="prc-table-container">
                <table className="prc-table">
                  <thead>
                    <tr>
                      <th>Rule ID</th>
                      <th>Product</th>
                      <th>Promotion / Discount</th>
                      <th>Type</th>
                      <th>Offered Value</th>
                      <th>Est. Amount</th>
                      <th>Policy Threshold</th>
                      <th>Violation Flag</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.configuredRules?.map((d, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600 }}>{d.ruleId}</td>
                        <td>{d.productService}</td>
                        <td style={{ fontWeight: 600 }}>{d.discountName}</td>
                        <td>{d.discountType}</td>
                        <td style={{ fontWeight: 700 }}>
                          {d.discountType === 'percentage' ? `${d.discountValue}%` : formatINR(d.discountValue)}
                        </td>
                        <td>{formatINR(d.estimatedDiscountAmount)}</td>
                        <td>Above {d.approvalThreshold}% Requires Approval</td>
                        <td>
                          {d.isPolicyViolation ? (
                            <span className="prc-badge prc-badge-rejected">Exceeds Cap</span>
                          ) : (
                            <span className="prc-badge prc-badge-approved">Compliant</span>
                          )}
                        </td>
                        <td><span className="prc-badge prc-badge-active">{d.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORT C: QUOTATION & DEAL PRICING */}
          {!loading && selectedReportType === 'quotation_deal' && reportData && (
            <div className="prc-table-container">
              <table className="prc-table">
                <thead>
                  <tr>
                    <th>Quotation #</th>
                    <th>Client Organization</th>
                    <th>Opportunity / Deal</th>
                    <th>Primary Package</th>
                    <th>Subtotal</th>
                    <th>Discount</th>
                    <th>Tax</th>
                    <th>Total Quoted</th>
                    <th>Stage / Status</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.rows?.map((q) => (
                    <tr key={q.id}>
                      <td style={{ fontWeight: 600 }}>{q.proposalNumber}</td>
                      <td style={{ fontWeight: 600, color: 'var(--prc-slate-900)' }}>{q.clientName}</td>
                      <td>{q.dealTitle}</td>
                      <td>{q.primaryItem}</td>
                      <td>{formatINR(q.subtotal)}</td>
                      <td style={{ color: q.discountAmount > 0 ? 'var(--prc-success)' : undefined }}>
                        {formatINR(q.discountAmount)} ({q.discountPercentage}%)
                      </td>
                      <td>{formatINR(q.taxAmount)}</td>
                      <td style={{ fontWeight: 700, color: 'var(--prc-primary)' }}>{formatINR(q.totalAmount)}</td>
                      <td><span className="prc-badge prc-badge-draft">{q.status}</span></td>
                      <td style={{ fontSize: '0.72rem' }}>{new Date(q.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* REPORT D: PRICING APPROVALS */}
          {!loading && selectedReportType === 'pricing_approvals' && reportData && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="prc-kpis-grid">
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Pending Approvals</div>
                  <div className="prc-kpi-value" style={{ color: reportData.summary?.pendingCount > 0 ? 'var(--prc-warning)' : undefined }}>
                    {reportData.summary?.pendingCount}
                  </div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Approved Decisions</div>
                  <div className="prc-kpi-value" style={{ color: 'var(--prc-success)' }}>{reportData.summary?.approvedCount}</div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Rejected Requests</div>
                  <div className="prc-kpi-value">{reportData.summary?.rejectedCount}</div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Overdue SLA (&gt;48h)</div>
                  <div className="prc-kpi-value" style={{ color: reportData.summary?.slaOverdueCount > 0 ? 'var(--prc-danger)' : undefined }}>
                    {reportData.summary?.slaOverdueCount}
                  </div>
                </div>
              </div>

              {/* Pending Approvals Table */}
              <div className="prc-card">
                <div className="prc-card-title">Governance Review Queue</div>
                <div className="prc-table-container">
                  <table className="prc-table">
                    <thead>
                      <tr>
                        <th>Rule ID</th>
                        <th>Product / Service</th>
                        <th>Base Rate</th>
                        <th>Submitted By</th>
                        <th>Hours Pending</th>
                        <th>SLA Status</th>
                        <th>Submission Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportData.pendingQueue?.length === 0 ? (
                        <tr>
                          <td colSpan="7" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--prc-slate-400)' }}>
                            No pending approval requests in the governance queue.
                          </td>
                        </tr>
                      ) : (
                        reportData.pendingQueue?.map((p, i) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{p.ruleId}</td>
                            <td>{p.productService}</td>
                            <td style={{ fontWeight: 700 }}>{formatINR(p.baseRate)}</td>
                            <td>{p.submittedBy}</td>
                            <td>{p.hoursPending} hrs</td>
                            <td>
                              {p.isOverdue ? (
                                <span className="prc-badge prc-badge-rejected">Overdue SLA</span>
                              ) : (
                                <span className="prc-badge prc-badge-approved">Within SLA</span>
                              )}
                            </td>
                            <td>{p.comments || 'Standard governance submission'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* REPORT E: PRICE LISTS & CONTRACTS */}
          {!loading && selectedReportType === 'pricelists_contracts' && reportData && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="prc-card">
                <div className="prc-card-title">Customer-Specific Negotiated Contracts</div>
                <div className="prc-table-container">
                  <table className="prc-table">
                    <thead>
                      <tr>
                        <th>Contract #</th>
                        <th>Client / Organization</th>
                        <th>Covered Product</th>
                        <th>Standard List Price</th>
                        <th>Contract Rate</th>
                        <th>Savings %</th>
                        <th>Account Owner</th>
                        <th>Renewal Status</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportData.contracts?.map((c, i) => (
                        <tr key={i}>
                          <td style={{ fontWeight: 600 }}>{c.contractNumber}</td>
                          <td style={{ fontWeight: 600, color: 'var(--prc-slate-900)' }}>{c.clientName}</td>
                          <td>{c.productService}</td>
                          <td style={{ textDecoration: 'line-through', color: 'var(--prc-slate-400)' }}>{formatINR(c.standardPrice)}</td>
                          <td style={{ fontWeight: 700, color: 'var(--prc-success)' }}>{formatINR(c.contractPrice)}</td>
                          <td><span className="prc-badge prc-badge-active">{c.savingsPct}% OFF</span></td>
                          <td>{c.accountOwner}</td>
                          <td>{c.renewalStatus}</td>
                          <td><span className="prc-badge prc-badge-approved">{c.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* REPORT F: PRICE REVISION & IMPACT */}
          {!loading && selectedReportType === 'price_revisions' && reportData && (
            <div className="prc-table-container">
              <table className="prc-table">
                <thead>
                  <tr>
                    <th>Rule ID</th>
                    <th>Product / Service</th>
                    <th>Version</th>
                    <th>Rate at Version</th>
                    <th>Current Active Rate</th>
                    <th>Change Rationale</th>
                    <th>Revised By</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.revisions?.map((rev, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 600 }}>{rev.ruleId}</td>
                      <td>{rev.productService}</td>
                      <td><span className="prc-badge prc-badge-approved">v{rev.version}</span></td>
                      <td>{formatINR(rev.rateAtVersion)}</td>
                      <td style={{ fontWeight: 700 }}>{formatINR(rev.currentRate)}</td>
                      <td>{rev.changeReason}</td>
                      <td>{rev.revisedBy}</td>
                      <td style={{ fontSize: '0.72rem' }}>{new Date(rev.revisedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* REPORT G: PRICING PROFITABILITY ANALYSIS */}
          {!loading && selectedReportType === 'profitability_analysis' && reportData && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="prc-alert prc-alert-info">
                <span>
                  <strong>Strict Financial Accounting Rule:</strong> Gross Margin % is calculated strictly as <code>(Selling Price - Applicable Cost) / Selling Price * 100</code>. When cost basis data is missing, it is explicitly flagged without fabricating false margins.
                </span>
              </div>

              <div className="prc-kpis-grid">
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Rules Analyzed</div>
                  <div className="prc-kpi-value">{reportData.summary?.totalRules}</div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Cost Basis Verified</div>
                  <div className="prc-kpi-value" style={{ color: 'var(--prc-success)' }}>{reportData.summary?.rulesWithCostBasis}</div>
                </div>
                <div className="prc-kpi-card">
                  <div className="prc-kpi-title">Avg Gross Margin %</div>
                  <div className="prc-kpi-value" style={{ color: 'var(--prc-primary)' }}>
                    {reportData.summary?.averageMarginOnAvailableData}%
                  </div>
                </div>
              </div>

              <div className="prc-table-container">
                <table className="prc-table">
                  <thead>
                    <tr>
                      <th>Rule ID</th>
                      <th>Product / Service</th>
                      <th>Selling Price</th>
                      <th>Cost Basis</th>
                      <th>Gross Profit</th>
                      <th>Gross Margin %</th>
                      <th>Min Selling Price</th>
                      <th>Data Integrity Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.rows?.map((row, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600 }}>{row.ruleId}</td>
                        <td style={{ fontWeight: 600 }}>{row.productService}</td>
                        <td style={{ fontWeight: 700 }}>{formatINR(row.sellingPrice)}</td>
                        <td>{row.costDataAvailable ? formatINR(row.costBasis) : <span style={{ color: 'var(--prc-slate-400)' }}>Unrecorded</span>}</td>
                        <td style={{ fontWeight: 600, color: row.grossProfit > 0 ? 'var(--prc-success)' : undefined }}>
                          {row.costDataAvailable ? formatINR(row.grossProfit) : 'N/A'}
                        </td>
                        <td>
                          {row.costDataAvailable ? (
                            <span className="prc-badge prc-badge-active">{row.grossMarginPct}%</span>
                          ) : (
                            <span className="prc-badge prc-badge-draft">Cost Unavailable</span>
                          )}
                        </td>
                        <td>{formatINR(row.minSellingPrice)}</td>
                        <td style={{ fontSize: '0.72rem', color: 'var(--prc-slate-500)' }}>{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORT H: PRICING TRENDS & FORECAST */}
          {!loading && selectedReportType === 'trends_forecast' && reportData && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="prc-alert prc-alert-info">
                <span>{reportData.methodologyNote}</span>
              </div>

              <div className="prc-calc-wrapper">
                {/* Historical Actuals */}
                <div className="prc-card">
                  <div className="prc-card-title">Historical Quoted Volumes (Atlas Actuals)</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {reportData.historicalTrends?.map((ht, i) => (
                      <div key={i} className="prc-calc-summary-row">
                        <span>{ht.month}</span>
                        <strong>{formatINR(ht.quotedRevenue)}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Forecast Projections */}
                <div className="prc-card">
                  <div className="prc-card-title">Statistical Forecast Run-Rate</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {reportData.forecastProjection?.map((fp, i) => (
                      <div key={i} style={{ padding: '0.6rem', background: 'var(--prc-slate-50)', borderRadius: '4px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                          <span>{fp.month}</span>
                          <span style={{ color: 'var(--prc-primary)' }}>{formatINR(fp.projectedRevenue)}</span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--prc-slate-500)', marginTop: '0.2rem' }}>
                          <strong>Method:</strong> {fp.methodology}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--prc-slate-500)' }}>
                          <strong>Assumption:</strong> {fp.assumptions}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SUB-TAB 3: ADVANCED PRICING ANALYSIS & INTELLIGENCE
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'intelligence' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
              Evidence-Based Intelligence &amp; Autonomous Audit Insights ({insights.length} Detected)
            </div>
            <button type="button" className="prc-btn prc-btn-secondary" onClick={loadInsights}>
              Re-Scan Database
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {insights.map((ins) => (
              <div key={ins.id} className={`prc-insight-card severity-${ins.severity.toLowerCase()}`}>
                <div className="prc-insight-header">
                  <div>
                    <span className={`prc-badge ${ins.severity === 'High' ? 'prc-badge-rejected' : ins.severity === 'Medium' ? 'prc-badge-pending' : 'prc-badge-approved'}`} style={{ marginRight: '0.5rem' }}>
                      {ins.severity} Severity
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--prc-slate-500)' }}>{ins.type}</span>
                    <h3 className="prc-insight-title" style={{ marginTop: '0.25rem' }}>{ins.title}</h3>
                  </div>
                  <span className="prc-badge prc-badge-draft">{ins.status}</span>
                </div>

                <p className="prc-insight-desc">{ins.explanation}</p>

                <div className="prc-insight-meta">
                  <span><strong>Source Audit:</strong> {ins.sourceReference}</span>
                  <span><strong>Detected:</strong> {new Date(ins.detectedAt).toLocaleDateString()}</span>
                  <span><strong>Supporting Figures:</strong> {JSON.stringify(ins.supportingFigures)}</span>
                </div>

                <div className="prc-insight-action">
                  <span><strong>Recommended Next Action:</strong> {ins.recommendationAction}</span>
                  <button
                    type="button"
                    className="prc-action-btn prc-action-btn-primary"
                    onClick={() => {
                      if (ins.type.includes('Approval')) {
                        setSelectedReportType('pricing_approvals');
                        setSubTab('reports');
                      } else if (ins.type.includes('Discount')) {
                        setSelectedReportType('discount_analysis');
                        setSubTab('reports');
                      } else {
                        setSelectedReportType('product_pricing');
                        setSubTab('reports');
                      }
                    }}
                  >
                    Investigate Records
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SUB-TAB 4: SAVED REPORTS
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'saved' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Configured &amp; Saved Report Models ({savedReports.length})</div>
            <button type="button" className="prc-btn prc-btn-primary" onClick={() => setIsSaveModalOpen(true)}>
              + Create Saved Report
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
            {savedReports.map((rep) => (
              <div key={rep._id} className="prc-saved-card">
                <div>
                  <div className="prc-saved-card-title">
                    <span>{rep.reportName}</span>
                    <span className="prc-badge prc-badge-active">{rep.visibility}</span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--prc-slate-400)', marginTop: '0.2rem' }}>
                    Type: {rep.reportType} • Owner: {rep.owner}
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--prc-slate-600)', margin: '0.5rem 0' }}>
                    {rep.description || 'Saved commercial report configuration.'}
                  </p>
                </div>

                <div style={{ borderTop: '1px solid var(--prc-slate-100)', paddingTop: '0.5rem' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--prc-slate-400)', marginBottom: '0.5rem' }}>
                    Runs: {rep.generationCount || 1} • Last: {new Date(rep.lastGeneratedAt).toLocaleString()}
                  </div>
                  <div className="prc-actions-row">
                    <button
                      type="button"
                      className="prc-action-btn prc-action-btn-primary"
                      onClick={() => handleRunSavedReport(rep)}
                    >
                      Run Now
                    </button>
                    <button
                      type="button"
                      className="prc-action-btn"
                      onClick={() => handleDuplicateSavedReport(rep._id)}
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="prc-action-btn prc-action-btn-danger"
                      onClick={() => handleDeleteSavedReport(rep._id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SUB-TAB 5: REPORT DETAILS & HISTORY
      ══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'history' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Historical Report Generation Audit Log &amp; Snapshots</div>
          </div>

          <div className="prc-table-container">
            <table className="prc-table">
              <thead>
                <tr>
                  <th>Report Name</th>
                  <th>Report Type</th>
                  <th>Execution Timestamp</th>
                  <th>Executed By</th>
                  <th>Snapshot Records</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedReports.flatMap((rep) =>
                  (rep.snapshots || []).map((sn, sIdx) => (
                    <tr key={`${rep._id}_${sIdx}`}>
                      <td style={{ fontWeight: 600 }}>{rep.reportName}</td>
                      <td>{rep.reportType}</td>
                      <td style={{ fontSize: '0.74rem' }}>{new Date(sn.generatedAt).toLocaleString()}</td>
                      <td>{sn.generatedBy || rep.owner}</td>
                      <td>{sn.recordCount} Records</td>
                      <td><span className="prc-badge prc-badge-approved">Success</span></td>
                      <td>
                        <button
                          type="button"
                          className="prc-action-btn prc-action-btn-primary"
                          onClick={() => handleRunSavedReport(rep)}
                        >
                          Re-Run
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: SAVE REPORT CONFIGURATION
      ══════════════════════════════════════════════════════════════════════ */}
      {isSaveModalOpen && (
        <div className="prc-modal-overlay">
          <div className="prc-modal-container" style={{ maxWidth: '500px' }}>
            <div className="prc-modal-header">
              <h2>Save Pricing Report Configuration</h2>
              <button type="button" className="prc-action-btn" onClick={() => setIsSaveModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveCurrentReport} className="prc-modal-body">
              <div className="prc-field">
                <label>Report Title *</label>
                <input
                  type="text"
                  required
                  className="prc-input"
                  placeholder="e.g. Q4 Executive Pricing & Margin Review"
                  value={saveForm.reportName}
                  onChange={(e) => setSaveForm({ ...saveForm, reportName: e.target.value })}
                />
              </div>

              <div className="prc-field">
                <label>Report Type</label>
                <input
                  type="text"
                  disabled
                  className="prc-input"
                  value={selectedReportType}
                />
              </div>

              <div className="prc-field">
                <label>Description &amp; Objective</label>
                <textarea
                  className="prc-input"
                  rows="2"
                  placeholder="Purpose of this report model..."
                  value={saveForm.description}
                  onChange={(e) => setSaveForm({ ...saveForm, description: e.target.value })}
                />
              </div>

              <div className="prc-field">
                <label>Sharing &amp; Visibility</label>
                <select
                  className="prc-select"
                  value={saveForm.visibility}
                  onChange={(e) => setSaveForm({ ...saveForm, visibility: e.target.value })}
                >
                  <option value="Team">Team Visible</option>
                  <option value="Private">Private to Me</option>
                  <option value="Public">Public Commercial Report</option>
                </select>
              </div>

              <div className="prc-modal-footer">
                <button type="button" className="prc-btn prc-btn-secondary" onClick={() => setIsSaveModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="prc-btn prc-btn-primary">
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: SHARE REPORT
      ══════════════════════════════════════════════════════════════════════ */}
      {isShareModalOpen && (
        <div className="prc-modal-overlay">
          <div className="prc-modal-container" style={{ maxWidth: '480px' }}>
            <div className="prc-modal-header">
              <h2>Share Pricing Report</h2>
              <button type="button" className="prc-action-btn" onClick={() => setIsShareModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleShareReport} className="prc-modal-body">
              <div className="prc-field">
                <label>Share Link</label>
                <input
                  type="text"
                  readOnly
                  className="prc-input"
                  value={`${window.location.origin}/user/pricing?report=${selectedReportType}&period=${period}`}
                />
              </div>

              <div className="prc-field">
                <label>Recipient Email or Team Channel</label>
                <input
                  type="email"
                  className="prc-input"
                  placeholder="director@ashasm.com"
                  value={shareEmail}
                  onChange={(e) => setShareEmail(e.target.value)}
                />
              </div>

              <div className="prc-modal-footer">
                <button type="button" className="prc-btn prc-btn-secondary" onClick={() => setIsShareModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="prc-btn prc-btn-primary">
                  Share Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
