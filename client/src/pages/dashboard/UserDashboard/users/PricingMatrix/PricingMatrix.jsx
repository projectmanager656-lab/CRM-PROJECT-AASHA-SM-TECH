import React, { useState, useEffect, useMemo, useContext } from 'react';
import apiClient from '../../../../../services/apiClient';
import { AppContext } from '../../../../../context/AppContext';
import UserLayout from '../components/UserLayout';
import PricingReportsAnalysis from './PricingReportsAnalysis';
import './PricingMatrix.css';

// Currency Formatter
const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

export default function PricingMatrix({ isEmbedded = false }) {
  const { user } = useContext(AppContext) || {};
  const canManageCatalog =
    ['admin', 'super_admin'].includes(String(user?.role || '').toLowerCase()) ||
    /head|lead|manager|director|admin/i.test(`${user?.designation || ''} ${user?.rbacRoleKey || ''}`);

  // Navigation Tabs
  const [activeTab, setActiveTab] = useState('overview');

  // Core Data States
  const [metrics, setMetrics] = useState(null);
  const [rules, setRules] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [clients, setClients] = useState([]);
  const [deals, setDeals] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [reportsData, setReportsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters & Pagination for Pricing Rules
  const [search, setSearch] = useState('');
  const [modelFilter, setModelFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [priceListFilter, setPriceListFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRulesCount, setTotalRulesCount] = useState(0);

  // Bulk Selection
  const [selectedRuleIds, setSelectedRuleIds] = useState([]);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkAdjustmentPercent, setBulkAdjustmentPercent] = useState('');
  const [bulkNewStatus, setBulkNewStatus] = useState('');

  // Modals & Workspaces
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [activeRuleRecord, setActiveRuleRecord] = useState(null);

  // Create / Edit Form State (Comprehensive 7 Sections)
  const initialFormState = {
    name: '',
    productService: '',
    category: 'Web Development',
    pricingModel: 'Fixed Price',
    description: '',
    baseRate: '',
    currency: 'INR',
    unit: 'Project',
    billingFrequency: 'One-time',
    minQuantity: 1,
    minOrderValue: 0,
    minSellingPrice: 0,
    setupFee: 0,
    recurringFee: 0,
    priceListType: 'Standard',
    priceListName: 'Standard Global Price List',
    taxInclusive: false,
    taxRate: 18,
    paymentTerms: 'Net 30',
    renewalTerms: 'Annual auto-renewal with 30-day notice',
    status: 'Active',
    rulePriority: 1,
    effectiveStartDate: new Date().toISOString().split('T')[0],
    effectiveEndDate: '',
    notes: '',
    // Slabs
    quantitySlabs: [],
    // Discounts
    discounts: [],
    // Customer Overrides
    customerOverrides: [],
  };

  const [ruleForm, setRuleForm] = useState(initialFormState);
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Interactive Calculator State
  const [calcForm, setCalcForm] = useState({
    ruleId: '',
    productService: '',
    clientId: '',
    quantity: 1,
    customDiscountPercent: 0,
    customSetupFee: '',
    customRecurringFee: '',
    billingFrequency: 'One-time',
  });
  const [calcResult, setCalcResult] = useState(null);
  const [calcLoading, setCalcLoading] = useState(false);

  // Approval review state
  const [approvalDecision, setApprovalDecision] = useState('approve');
  const [approvalComments, setApprovalComments] = useState('');

  // Service Catalog management modal state
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [editingCatalogId, setEditingCatalogId] = useState(null);
  const [catalogSubmitting, setCatalogSubmitting] = useState(false);
  const [catalogForm, setCatalogForm] = useState({
    name: '',
    category: 'Web Development',
    tier: 'Standard',
    basePrice: '',
    billingUnit: 'Project',
    description: '',
    features: '',
  });

  const handleOpenCatalogModal = (service = null) => {
    if (service) {
      setEditingCatalogId(service._id);
      setCatalogForm({
        name: service.name || '',
        category: service.category || 'Web Development',
        tier: service.tier || 'Standard',
        basePrice: service.basePrice ?? '',
        billingUnit: service.billingUnit || 'Project',
        description: service.description || '',
        features: Array.isArray(service.features) ? service.features.join(', ') : '',
      });
    } else {
      setEditingCatalogId(null);
      setCatalogForm({
        name: '',
        category: 'Web Development',
        tier: 'Standard',
        basePrice: '',
        billingUnit: 'Project',
        description: '',
        features: '',
      });
    }
    setIsCatalogModalOpen(true);
  };

  const handleSaveCatalogService = async (e) => {
    e.preventDefault();
    setCatalogSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        ...catalogForm,
        basePrice: Number(catalogForm.basePrice) || 0,
        features: catalogForm.features
          ? String(catalogForm.features).split(',').map((f) => f.trim()).filter(Boolean)
          : [],
      };
      if (editingCatalogId) {
        await apiClient.put(`/bd/services/${editingCatalogId}`, payload);
        setSuccessMsg('Service catalog item updated in MongoDB Atlas.');
      } else {
        await apiClient.post('/bd/services', payload);
        setSuccessMsg('New catalog service created in MongoDB Atlas.');
      }
      setIsCatalogModalOpen(false);
      const resCat = await apiClient.get('/bd/services');
      setCatalog(resCat.data?.data || []);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save catalog service');
    } finally {
      setCatalogSubmitting(false);
    }
  };

  const handleDeleteCatalogService = async (service) => {
    if (!window.confirm(`Deactivate catalog item "${service.name}"?`)) return;
    try {
      await apiClient.delete(`/bd/services/${service._id}`);
      setSuccessMsg(`Catalog item "${service.name}" deactivated.`);
      const resCat = await apiClient.get('/bd/services');
      setCatalog(resCat.data?.data || []);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete catalog service');
    }
  };

  // Auto-clear notification messages
  useEffect(() => {
    if (successMsg || errorMsg) {
      const timer = setTimeout(() => {
        setSuccessMsg('');
        setErrorMsg('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [successMsg, errorMsg]);

  // Load Metrics & Reference Data
  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [resMetrics, resRules, resCatalog, resClients, resDeals] = await Promise.allSettled([
        apiClient.get('/pricing/metrics'),
        apiClient.get('/pricing', { params: { page: 1, limit: 25 } }),
        apiClient.get('/bd/services'),
        apiClient.get('/bd/clients'),
        apiClient.get('/bd/leads'),
      ]);

      if (resMetrics.status === 'fulfilled') setMetrics(resMetrics.value.data.data);
      if (resRules.status === 'fulfilled') {
        const d = resRules.value.data.data;
        setRules(d.rules || []);
        setTotalPages(d.totalPages || 1);
        setTotalRulesCount(d.total || 0);
      }
      if (resCatalog.status === 'fulfilled') setCatalog(resCatalog.value.data.data || []);
      if (resClients.status === 'fulfilled') setClients(resClients.value.data.data || []);
      if (resDeals.status === 'fulfilled') setDeals(resDeals.value.data.data || []);

      // Preload first rule in calculator if available
      if (resRules.status === 'fulfilled' && resRules.value.data.data?.rules?.length > 0) {
        const first = resRules.value.data.data.rules[0];
        setCalcForm((prev) => ({
          ...prev,
          ruleId: first._id,
          productService: first.productService,
          billingFrequency: first.billingFrequency,
        }));
      }
    } catch (err) {
      console.error('Failed to load initial pricing data:', err);
      setErrorMsg('Failed to fetch pricing information from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // Reload rules on search/filter/page change
  const fetchRules = async () => {
    try {
      const params = {
        page,
        limit: 25,
        search: search || undefined,
        pricingModel: modelFilter !== 'all' ? modelFilter : undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        priceListType: priceListFilter !== 'all' ? priceListFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      };
      const res = await apiClient.get('/pricing', { params });
      const d = res.data.data;
      setRules(d.rules || []);
      setTotalPages(d.totalPages || 1);
      setTotalRulesCount(d.total || 0);
    } catch (err) {
      console.error('Error fetching rules:', err);
    }
  };

  useEffect(() => {
    fetchRules();
  }, [search, modelFilter, categoryFilter, priceListFilter, statusFilter, page]);

  // Load Reports when reports tab is clicked
  useEffect(() => {
    if (activeTab === 'reports' || activeTab === 'integration') {
      apiClient.get('/pricing/reports').then((res) => {
        setReportsData(res.data.data);
        if (res.data.data?.recentQuotations) {
          setQuotations(res.data.data.recentQuotations);
        }
      }).catch(console.error);
    }
  }, [activeTab]);

  // ── RULE ACTIONS ─────────────────────────────────────────────────────────

  // Open Create Modal
  const handleOpenCreate = (prefill = {}) => {
    setRuleForm({
      ...initialFormState,
      ...prefill,
    });
    setIsCreateModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (rule) => {
    setActiveRuleRecord(rule);
    setRuleForm({
      ...initialFormState,
      ...rule,
      effectiveStartDate: rule.effectiveStartDate ? rule.effectiveStartDate.split('T')[0] : '',
      effectiveEndDate: rule.effectiveEndDate ? rule.effectiveEndDate.split('T')[0] : '',
      quantitySlabs: Array.isArray(rule.quantitySlabs) ? [...rule.quantitySlabs] : [],
      discounts: Array.isArray(rule.discounts) ? [...rule.discounts] : [],
      customerOverrides: Array.isArray(rule.customerOverrides) ? [...rule.customerOverrides] : [],
    });
    setIsEditModalOpen(true);
  };

  // Open Workspace Details
  const handleOpenWorkspace = (rule) => {
    setActiveRuleRecord(rule);
    setIsWorkspaceOpen(true);
  };

  // Submit Create or Edit
  const handleSaveRule = async (e) => {
    e.preventDefault();
    if (!ruleForm.name || !ruleForm.productService || ruleForm.baseRate === '') {
      setErrorMsg('Please specify Rule Name, Product/Service, and Base Rate.');
      return;
    }

    setFormSubmitting(true);
    try {
      const payload = {
        ...ruleForm,
        baseRate: Number(ruleForm.baseRate),
        minQuantity: Number(ruleForm.minQuantity) || 1,
        minOrderValue: Number(ruleForm.minOrderValue) || 0,
        minSellingPrice: Number(ruleForm.minSellingPrice) || 0,
        setupFee: Number(ruleForm.setupFee) || 0,
        recurringFee: Number(ruleForm.recurringFee) || 0,
        rulePriority: Number(ruleForm.rulePriority) || 1,
        taxRate: Number(ruleForm.taxRate) || 18,
      };

      if (isEditModalOpen && activeRuleRecord) {
        await apiClient.put(`/pricing/${activeRuleRecord._id}`, payload);
        setSuccessMsg(`Pricing rule ${activeRuleRecord.ruleId} updated successfully.`);
        setIsEditModalOpen(false);
      } else {
        const res = await apiClient.post('/pricing', payload);
        setSuccessMsg(`Pricing rule ${res.data.data.ruleId} created successfully.`);
        setIsCreateModalOpen(false);
      }

      fetchRules();
      // Refresh metrics
      apiClient.get('/pricing/metrics').then((r) => setMetrics(r.data.data)).catch(console.error);
    } catch (err) {
      console.error('Error saving pricing rule:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to save pricing rule');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Duplicate Rule
  const handleDuplicateRule = async (rule) => {
    try {
      const copyPayload = {
        ...rule,
        name: `${rule.name} (Copy)`,
        status: 'Draft',
        approvalStatus: 'Draft',
      };
      delete copyPayload._id;
      delete copyPayload.ruleId;
      delete copyPayload.createdAt;
      delete copyPayload.updatedAt;

      const res = await apiClient.post('/pricing', copyPayload);
      setSuccessMsg(`Duplicated as new rule ${res.data.data.ruleId} (Draft).`);
      fetchRules();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to duplicate rule');
    }
  };

  // Archive Rule
  const handleArchiveRule = async (id) => {
    if (!window.confirm('Are you sure you want to archive this pricing rule?')) return;
    try {
      await apiClient.post(`/pricing/${id}/archive`);
      setSuccessMsg('Pricing rule archived successfully.');
      fetchRules();
      apiClient.get('/pricing/metrics').then((r) => setMetrics(r.data.data)).catch(console.error);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to archive rule');
    }
  };

  // Restore Rule
  const handleRestoreRule = async (id) => {
    try {
      await apiClient.post(`/pricing/${id}/restore`);
      setSuccessMsg('Pricing rule restored to Draft status.');
      fetchRules();
      apiClient.get('/pricing/metrics').then((r) => setMetrics(r.data.data)).catch(console.error);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to restore rule');
    }
  };

  // Submit for Approval
  const handleSubmitApproval = async (id) => {
    const notes = window.prompt('Enter notes or commercial rationale for approval request:');
    if (notes === null) return;
    try {
      await apiClient.post(`/pricing/${id}/submit-approval`, { notes });
      setSuccessMsg('Rule submitted for approval.');
      fetchRules();
      apiClient.get('/pricing/metrics').then((r) => setMetrics(r.data.data)).catch(console.error);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit for approval');
    }
  };

  // Review Approval Modal Trigger
  const handleOpenReviewModal = (rule) => {
    setActiveRuleRecord(rule);
    setApprovalDecision('approve');
    setApprovalComments('');
    setIsApprovalModalOpen(true);
  };

  // Submit Review Decision
  const handleSubmitReviewDecision = async (e) => {
    e.preventDefault();
    if (!activeRuleRecord) return;
    try {
      await apiClient.post(`/pricing/${activeRuleRecord._id}/review-approval`, {
        decision: approvalDecision,
        comments: approvalComments,
        rejectionReason: approvalComments,
      });
      setSuccessMsg(`Rule ${activeRuleRecord.ruleId} ${approvalDecision}d.`);
      setIsApprovalModalOpen(false);
      fetchRules();
      apiClient.get('/pricing/metrics').then((r) => setMetrics(r.data.data)).catch(console.error);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to process approval');
    }
  };

  // Bulk Operations
  const handleBulkUpdate = async (e) => {
    e.preventDefault();
    if (selectedRuleIds.length === 0) return;
    try {
      const payload = {
        ruleIds: selectedRuleIds,
        percentageChange: bulkAdjustmentPercent ? Number(bulkAdjustmentPercent) : undefined,
        newStatus: bulkNewStatus || undefined,
        changeReason: `Bulk adjustment applied via Pricing Matrix`,
      };
      const res = await apiClient.post('/pricing/bulk', payload);
      setSuccessMsg(`Bulk update finished. ${res.data.data.updated} rules updated.`);
      setSelectedRuleIds([]);
      setIsBulkModalOpen(false);
      fetchRules();
      apiClient.get('/pricing/metrics').then((r) => setMetrics(r.data.data)).catch(console.error);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to apply bulk update');
    }
  };

  // ── CALCULATOR EXECUTION ─────────────────────────────────────────────────
  const runAuthoritativeCalculation = async (overrideForm = null) => {
    const f = overrideForm || calcForm;
    if (!f.ruleId && !f.productService) return;
    setCalcLoading(true);
    try {
      const res = await apiClient.post('/pricing/calculate', {
        ruleId: f.ruleId,
        productService: f.productService,
        clientId: f.clientId || undefined,
        quantity: Number(f.quantity) || 1,
        customDiscountPercent: Number(f.customDiscountPercent) || 0,
        customSetupFee: f.customSetupFee !== '' ? Number(f.customSetupFee) : undefined,
        customRecurringFee: f.customRecurringFee !== '' ? Number(f.customRecurringFee) : undefined,
        billingFrequency: f.billingFrequency,
      });
      setCalcResult(res.data.data);
    } catch (err) {
      console.error('Calculation error:', err);
      setErrorMsg(err.response?.data?.message || 'Calculation engine failed');
    } finally {
      setCalcLoading(false);
    }
  };

  // Switch to calculator tab with preselected rule
  const handleTestRuleInCalculator = (rule) => {
    const newForm = {
      ruleId: rule._id,
      productService: rule.productService,
      clientId: '',
      quantity: 1,
      customDiscountPercent: 0,
      customSetupFee: rule.setupFee,
      customRecurringFee: rule.recurringFee,
      billingFrequency: rule.billingFrequency,
    };
    setCalcForm(newForm);
    setActiveTab('calculator');
    runAuthoritativeCalculation(newForm);
  };

  // Generate Quotation Draft from Calculation
  const handleGenerateQuotationFromCalc = async () => {
    if (!calcResult) return;
    try {
      const payload = {
        ruleId: calcForm.ruleId,
        productService: calcResult.productService,
        clientId: calcForm.clientId || undefined,
        quantity: calcResult.quantity,
        customDiscount: calcResult.discountPercentage,
        notes: `Generated via Pricing Matrix Calculator (${calcResult.ruleName})`,
      };
      const res = await apiClient.post('/pricing/apply-to-quotation', payload);
      setSuccessMsg(`Quotation ${res.data.data.quotation.proposalNumber} created successfully!`);
      setActiveTab('integration');
      // Refresh quotations list
      apiClient.get('/pricing/reports').then((r) => setQuotations(r.data.data?.recentQuotations || []));
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to generate quotation draft');
    }
  };

  // Add / Remove Slabs in Modal Form
  const handleAddSlab = () => {
    const slabs = ruleForm.quantitySlabs || [];
    const lastSlab = slabs[slabs.length - 1];
    const newMin = lastSlab ? (lastSlab.maxQty ? lastSlab.maxQty + 1 : lastSlab.minQty + 10) : 1;
    const newRate = lastSlab ? Math.round(lastSlab.rate * 0.9) : Math.round(Number(ruleForm.baseRate) * 0.9) || 1000;

    setRuleForm((prev) => ({
      ...prev,
      quantitySlabs: [
        ...slabs,
        {
          minQty: newMin,
          maxQty: newMin + 9,
          rate: newRate,
          slabType: 'graduated',
          priority: slabs.length + 1,
          notes: `Tier ${slabs.length + 1}`,
        },
      ],
    }));
  };

  const handleRemoveSlab = (idx) => {
    setRuleForm((prev) => ({
      ...prev,
      quantitySlabs: prev.quantitySlabs.filter((_, i) => i !== idx),
    }));
  };

  const handleUpdateSlab = (idx, field, val) => {
    setRuleForm((prev) => {
      const updated = [...prev.quantitySlabs];
      updated[idx] = { ...updated[idx], [field]: val };
      return { ...prev, quantitySlabs: updated };
    });
  };

  // Add / Remove Customer Overrides in Modal Form
  const handleAddCustomerOverride = () => {
    setRuleForm((prev) => ({
      ...prev,
      customerOverrides: [
        ...prev.customerOverrides,
        {
          clientName: clients[0]?.name || 'Enterprise Client',
          clientId: clients[0]?._id || null,
          contractNumber: `CNT-2026-00${prev.customerOverrides.length + 1}`,
          negotiatedRate: Math.round(Number(prev.baseRate) * 0.85) || 5000,
          validFrom: new Date().toISOString().split('T')[0],
          accountOwner: 'Account Director',
          status: 'Active',
          notes: 'Contract agreed pricing',
        },
      ],
    }));
  };

  const handleRemoveCustomerOverride = (idx) => {
    setRuleForm((prev) => ({
      ...prev,
      customerOverrides: prev.customerOverrides.filter((_, i) => i !== idx),
    }));
  };

  // Export Rules to CSV
  const handleExportCSV = () => {
    if (rules.length === 0) return alert('No rules to export');
    const headers = ['Rule ID', 'Name', 'Product/Service', 'Model', 'Category', 'Base Rate', 'Currency', 'Price List', 'Status', 'Approval'];
    const rows = rules.map((r) => [
      r.ruleId,
      `"${r.name}"`,
      `"${r.productService}"`,
      r.pricingModel,
      r.category,
      r.baseRate,
      r.currency,
      r.priceListType,
      r.status,
      r.approvalStatus,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `pricing_matrix_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ── CONTENT WRAPPER ──────────────────────────────────────────────────────
  const renderContent = () => (
    <div className="prc-container">
      {/* ── ALERTS / NOTIFICATIONS ── */}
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

      {/* ── HEADER ── */}
      <div className="prc-header">
        <div className="prc-header-info">
          <h1>
            <span>💲</span> Pricing Matrix &amp; Commercial Rate Center
          </h1>
          <p>
            Enterprise Pricing Lifecycle: Service Catalog → Rule Configuration → Multi-Tier Slabs → Approval → Deal/Quotation Application → Version Audit
          </p>
        </div>
        <div className="prc-header-actions">
          <button
            type="button"
            className="prc-btn prc-btn-secondary"
            onClick={handleExportCSV}
          >
            Export Rates (CSV)
          </button>
          <button
            type="button"
            className="prc-btn prc-btn-primary"
            onClick={() => handleOpenCreate()}
          >
            + Create Pricing Rule
          </button>
        </div>
      </div>

      {/* ── 11 REAL DATABASE KPI METRICS ── */}
      {metrics && (
        <div className="prc-kpis-grid">
          <div
            className={`prc-kpi-card ${statusFilter === 'all' && activeTab === 'rules' ? 'active' : ''}`}
            onClick={() => { setActiveTab('rules'); setStatusFilter('all'); }}
          >
            <div className="prc-kpi-title">Total Rules</div>
            <div className="prc-kpi-value">{metrics.totalRules}</div>
            <div className="prc-kpi-sub">Across All Price Lists</div>
          </div>

          <div
            className={`prc-kpi-card ${statusFilter === 'Active' ? 'active' : ''}`}
            onClick={() => { setActiveTab('rules'); setStatusFilter('Active'); }}
          >
            <div className="prc-kpi-title">Active Rules</div>
            <div className="prc-kpi-value" style={{ color: 'var(--prc-success)' }}>{metrics.activeRules}</div>
            <div className="prc-kpi-sub">Live Commercial Rates</div>
          </div>

          <div
            className={`prc-kpi-card ${statusFilter === 'Draft' ? 'active' : ''}`}
            onClick={() => { setActiveTab('rules'); setStatusFilter('Draft'); }}
          >
            <div className="prc-kpi-title">Draft Rules</div>
            <div className="prc-kpi-value">{metrics.draftRules}</div>
            <div className="prc-kpi-sub">In Configuration</div>
          </div>

          <div
            className={`prc-kpi-card ${activeTab === 'approvals' ? 'active' : ''}`}
            onClick={() => setActiveTab('approvals')}
          >
            <div className="prc-kpi-title">Pending Approvals</div>
            <div className="prc-kpi-value" style={{ color: 'var(--prc-warning)' }}>{metrics.pendingApprovals}</div>
            <div className="prc-kpi-sub">Manager Review Queue</div>
          </div>

          <div
            className="prc-kpi-card"
            onClick={() => { setActiveTab('rules'); setStatusFilter('Scheduled'); }}
          >
            <div className="prc-kpi-title">Scheduled Changes</div>
            <div className="prc-kpi-value">{metrics.scheduledRules}</div>
            <div className="prc-kpi-sub">Future Effective Dates</div>
          </div>

          <div
            className="prc-kpi-card"
            onClick={() => setActiveTab('rules')}
          >
            <div className="prc-kpi-title">Expiring Rules</div>
            <div className="prc-kpi-value">{metrics.expiringRules}</div>
            <div className="prc-kpi-sub">Next 30 Days</div>
          </div>

          <div
            className={`prc-kpi-card ${activeTab === 'contracts' ? 'active' : ''}`}
            onClick={() => setActiveTab('contracts')}
          >
            <div className="prc-kpi-title">Active Contracts</div>
            <div className="prc-kpi-value" style={{ color: 'var(--prc-indigo)' }}>{metrics.activeCustomerContracts}</div>
            <div className="prc-kpi-sub">Customer-Specific Rates</div>
          </div>

          <div
            className={`prc-kpi-card ${activeTab === 'discounts' ? 'active' : ''}`}
            onClick={() => setActiveTab('discounts')}
          >
            <div className="prc-kpi-title">Pending Discounts</div>
            <div className="prc-kpi-value">{metrics.pendingDiscounts}</div>
            <div className="prc-kpi-sub">Special Price Requests</div>
          </div>

          <div
            className="prc-kpi-card"
            onClick={() => setActiveTab('rules')}
          >
            <div className="prc-kpi-title">Pricing Conflicts</div>
            <div className="prc-kpi-value" style={{ color: metrics.pricingConflicts > 0 ? 'var(--prc-danger)' : 'var(--prc-slate-800)' }}>
              {metrics.pricingConflicts}
            </div>
            <div className="prc-kpi-sub">Overlap &amp; Priority Flags</div>
          </div>

          <div
            className="prc-kpi-card"
            onClick={() => setActiveTab('rules')}
          >
            <div className="prc-kpi-title">Below MSP</div>
            <div className="prc-kpi-value" style={{ color: metrics.belowMspExceptions > 0 ? 'var(--prc-danger)' : 'var(--prc-slate-800)' }}>
              {metrics.belowMspExceptions}
            </div>
            <div className="prc-kpi-sub">Margin Floor Exceptions</div>
          </div>

          <div
            className={`prc-kpi-card ${activeTab === 'revisions' ? 'active' : ''}`}
            onClick={() => setActiveTab('revisions')}
          >
            <div className="prc-kpi-title">Price Revisions</div>
            <div className="prc-kpi-value">{metrics.recentRevisionsCount}</div>
            <div className="prc-kpi-sub">Historical Audit Trail</div>
          </div>
        </div>
      )}

      {/* ── CONFLICT DETECTION ALERT BANNER ── */}
      {metrics?.conflictsList && metrics.conflictsList.length > 0 && (
        <div className="prc-alert prc-alert-warning">
          <div>
            <strong>Rule Conflicts Detected:</strong> {metrics.conflictsList[0].reason}
          </div>
          <button
            type="button"
            className="prc-action-btn prc-action-btn-warning"
            onClick={() => setActiveTab('rules')}
          >
            Review &amp; Fix Priority
          </button>
        </div>
      )}

      {/* ── SECTION NAVIGATION TABS (11 ARCHITECTURAL SECTIONS) ── */}
      <div className="prc-tabs">
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Pricing Overview
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'catalog' ? 'active' : ''}`}
          onClick={() => setActiveTab('catalog')}
        >
          Product Catalog ({catalog.length})
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'rules' ? 'active' : ''}`}
          onClick={() => setActiveTab('rules')}
        >
          Pricing Rules ({totalRulesCount})
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'pricelists' ? 'active' : ''}`}
          onClick={() => setActiveTab('pricelists')}
        >
          Price Lists
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'contracts' ? 'active' : ''}`}
          onClick={() => setActiveTab('contracts')}
        >
          Customer &amp; Contract Rates
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'discounts' ? 'active' : ''}`}
          onClick={() => setActiveTab('discounts')}
        >
          Discounts &amp; Promos
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'approvals' ? 'active' : ''}`}
          onClick={() => setActiveTab('approvals')}
        >
          Pricing Approvals
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'calculator' ? 'active' : ''}`}
          onClick={() => { setActiveTab('calculator'); runAuthoritativeCalculation(); }}
        >
          Pricing Calculator
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'integration' ? 'active' : ''}`}
          onClick={() => setActiveTab('integration')}
        >
          Quotation Integration
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'revisions' ? 'active' : ''}`}
          onClick={() => setActiveTab('revisions')}
        >
          Revisions &amp; Audit
        </button>
        <button
          type="button"
          className={`prc-tab-btn ${activeTab === 'reports' ? 'active' : ''}`}
          onClick={() => setActiveTab('reports')}
        >
          Analytics &amp; Reports
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 1: PRICING OVERVIEW
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="prc-calc-wrapper">
            {/* Quick Actions & Price Lists Summary */}
            <div className="prc-card">
              <div className="prc-card-title">
                <span>Active Commercial Price Lists</span>
                <button type="button" className="prc-btn prc-btn-secondary" onClick={() => setActiveTab('pricelists')}>
                  Manage All
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div className="prc-calc-summary-row">
                  <span>Standard Global Price List</span>
                  <span className="prc-badge prc-badge-active">Standard</span>
                </div>
                <div className="prc-calc-summary-row">
                  <span>Enterprise Partner Price List</span>
                  <span className="prc-badge prc-badge-scheduled">Enterprise</span>
                </div>
                <div className="prc-calc-summary-row">
                  <span>SMB Growth Rate Card</span>
                  <span className="prc-badge prc-badge-draft">SMB Segment</span>
                </div>
                <div className="prc-calc-summary-row">
                  <span>Government &amp; Public Sector Tier</span>
                  <span className="prc-badge prc-badge-pending">Regulated</span>
                </div>
              </div>
              <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="prc-btn prc-btn-primary"
                  onClick={() => handleOpenCreate()}
                >
                  Configure New Pricing Rule
                </button>
                <button
                  type="button"
                  className="prc-btn prc-btn-secondary"
                  onClick={() => setActiveTab('calculator')}
                >
                  Open Pricing Simulator
                </button>
              </div>
            </div>

            {/* Recent Pricing Activity Audit Log */}
            <div className="prc-card">
              <div className="prc-card-title">
                <span>Recent Pricing Audit Feed</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--prc-slate-400)' }}>Live MongoDB Trace</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '250px', overflowY: 'auto' }}>
                {metrics?.recentActivities?.length > 0 ? (
                  metrics.recentActivities.map((act, idx) => (
                    <div key={idx} style={{ padding: '0.45rem', background: 'var(--prc-slate-50)', borderRadius: '4px', fontSize: '0.76rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                        <span>{act.action} - {act.name || act.ruleId}</span>
                        <span style={{ color: 'var(--prc-slate-400)', fontSize: '0.7rem' }}>
                          {new Date(act.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                      <div style={{ color: 'var(--prc-slate-600)', marginTop: '0.2rem' }}>
                        {act.details} <span style={{ color: 'var(--prc-slate-400)' }}>by {act.performedBy}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ color: 'var(--prc-slate-400)', fontSize: '0.8rem', padding: '1rem', textAlign: 'center' }}>
                    No recent audit events logged.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Rules Snapshot Table */}
          <div className="prc-card">
            <div className="prc-card-title">
              <span>Primary Pricing Rules</span>
              <button type="button" className="prc-btn prc-btn-secondary" onClick={() => setActiveTab('rules')}>
                View Complete Matrix ({totalRulesCount})
              </button>
            </div>
            <div className="prc-table-container">
              <table className="prc-table">
                <thead>
                  <tr>
                    <th>Rule ID</th>
                    <th>Product / Service</th>
                    <th>Model</th>
                    <th>Base Rate</th>
                    <th>Price List</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.slice(0, 5).map((rule) => (
                    <tr key={rule._id}>
                      <td style={{ fontWeight: 600 }}>{rule.ruleId}</td>
                      <td>{rule.productService}</td>
                      <td>{rule.pricingModel}</td>
                      <td style={{ fontWeight: 600 }}>{formatINR(rule.baseRate)} / {rule.unit}</td>
                      <td>{rule.priceListType}</td>
                      <td>
                        <span className={`prc-badge prc-badge-${rule.status.toLowerCase()}`}>
                          {rule.status}
                        </span>
                      </td>
                      <td>
                        <div className="prc-actions-row">
                          <button
                            type="button"
                            className="prc-action-btn prc-action-btn-primary"
                            onClick={() => handleOpenWorkspace(rule)}
                          >
                            Workspace
                          </button>
                          <button
                            type="button"
                            className="prc-action-btn"
                            onClick={() => handleTestRuleInCalculator(rule)}
                          >
                            Test Calc
                          </button>
                          <button
                            type="button"
                            className="prc-action-btn"
                            onClick={() => handleOpenEdit(rule)}
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 2: PRODUCT & SERVICE CATALOG
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'catalog' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--prc-slate-700)' }}>
              Connected Official Service Catalog ({catalog.length} Items)
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {canManageCatalog && (
                <button
                  type="button"
                  className="prc-btn prc-btn-primary"
                  onClick={() => handleOpenCatalogModal(null)}
                >
                  + Add Service Item
                </button>
              )}
              <button
                type="button"
                className="prc-btn prc-btn-secondary"
                onClick={() => handleOpenCreate()}
              >
                + Create Pricing Rule from Catalog
              </button>
            </div>
          </div>

          <div className="prc-table-container">
            <table className="prc-table">
              <thead>
                <tr>
                  <th>Service / Product</th>
                  <th>Category</th>
                  <th>Tier</th>
                  <th>Standard Base Price</th>
                  <th>Billing Unit</th>
                  <th>Key Features</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {catalog.map((item) => (
                  <tr key={item._id}>
                    <td style={{ fontWeight: 600 }}>{item.name}</td>
                    <td>{item.category}</td>
                    <td><span className="prc-badge prc-badge-scheduled">{item.tier}</span></td>
                    <td style={{ fontWeight: 700, color: 'var(--prc-slate-900)' }}>
                      {formatINR(item.basePrice)}
                    </td>
                    <td>Per {item.billingUnit || 'Project'}</td>
                    <td style={{ maxWidth: '280px', color: 'var(--prc-slate-500)' }}>
                      {Array.isArray(item.features) ? item.features.join(', ') : item.description || 'Standard specs'}
                    </td>
                    <td>
                      <div className="prc-actions-row">
                        <button
                          type="button"
                          className="prc-action-btn prc-action-btn-primary"
                          onClick={() =>
                            handleOpenCreate({
                              name: `${item.name} Custom Pricing`,
                              productService: item.name,
                              category: item.category,
                              baseRate: item.basePrice,
                              unit: item.billingUnit || 'Project',
                              minSellingPrice: Math.round(item.basePrice * 0.8),
                              description: item.description,
                            })
                          }
                        >
                          Configure Rule
                        </button>
                        <button
                          type="button"
                          className="prc-action-btn"
                          onClick={() => {
                            setCalcForm((prev) => ({
                              ...prev,
                              productService: item.name,
                              ruleId: '',
                              billingFrequency: item.billingUnit === 'Month' ? 'Monthly' : 'One-time',
                            }));
                            setActiveTab('calculator');
                            runAuthoritativeCalculation({
                              productService: item.name,
                              quantity: 1,
                              billingFrequency: item.billingUnit === 'Month' ? 'Monthly' : 'One-time',
                            });
                          }}
                        >
                          Simulate
                        </button>
                        {canManageCatalog && (
                          <>
                            <button
                              type="button"
                              className="prc-action-btn"
                              onClick={() => handleOpenCatalogModal(item)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="prc-action-btn"
                              style={{ color: '#dc2626' }}
                              onClick={() => handleDeleteCatalogService(item)}
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 3: PRICING RULES (MASTER REPOSITORY)
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'rules' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Filters Bar */}
          <div className="prc-toolbar">
            <div className="prc-filters-group">
              <input
                type="text"
                className="prc-input"
                placeholder="Search rule ID, product, name..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                style={{ width: '220px' }}
              />

              <select
                className="prc-select"
                value={modelFilter}
                onChange={(e) => { setModelFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Pricing Models</option>
                <option value="Fixed Price">Fixed Price</option>
                <option value="Monthly Subscription">Monthly Subscription</option>
                <option value="Annual Subscription">Annual Subscription</option>
                <option value="Quantity Slab Pricing">Quantity Slab Pricing</option>
                <option value="Graduated Pricing">Graduated Pricing</option>
                <option value="Volume Pricing">Volume Pricing</option>
                <option value="Per User">Per User</option>
                <option value="Per Employee">Per Employee</option>
                <option value="Usage-based Pricing">Usage-based</option>
              </select>

              <select
                className="prc-select"
                value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Categories</option>
                <option value="Web Development">Web Development</option>
                <option value="Mobile Development">Mobile Development</option>
                <option value="Digital Marketing">Digital Marketing</option>
                <option value="Cloud & DevOps">Cloud &amp; DevOps</option>
                <option value="Support & AMC">Support &amp; AMC</option>
              </select>

              <select
                className="prc-select"
                value={priceListFilter}
                onChange={(e) => { setPriceListFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Price Lists</option>
                <option value="Standard">Standard</option>
                <option value="Enterprise">Enterprise</option>
                <option value="Partner">Partner</option>
                <option value="SMB">SMB Segment</option>
              </select>

              <select
                className="prc-select"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Draft">Draft</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Archived">Archived</option>
              </select>
            </div>

            {/* Bulk Actions Button */}
            {selectedRuleIds.length > 0 && (
              <button
                type="button"
                className="prc-btn prc-btn-warning"
                onClick={() => setIsBulkModalOpen(true)}
              >
                Bulk Action ({selectedRuleIds.length} Selected)
              </button>
            )}
          </div>

          {/* Master Pricing Matrix Table */}
          <div className="prc-table-container">
            <table className="prc-table">
              <thead>
                <tr>
                  <th style={{ width: '30px' }}>
                    <input
                      type="checkbox"
                      checked={selectedRuleIds.length === rules.length && rules.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedRuleIds(rules.map((r) => r._id));
                        else setSelectedRuleIds([]);
                      }}
                    />
                  </th>
                  <th>Rule ID</th>
                  <th>Pricing Rule</th>
                  <th>Product / Service</th>
                  <th>Model</th>
                  <th>Base Rate</th>
                  <th>Billing Frequency</th>
                  <th>Price List</th>
                  <th>Status</th>
                  <th>Approval</th>
                  <th>Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="12" style={{ textAlign: 'center', padding: '2rem' }}>Loading pricing matrix records...</td>
                  </tr>
                ) : rules.length === 0 ? (
                  <tr>
                    <td colSpan="12" style={{ textAlign: 'center', padding: '2rem', color: 'var(--prc-slate-400)' }}>
                      No pricing rules found matching current criteria.
                    </td>
                  </tr>
                ) : (
                  rules.map((rule) => {
                    const isSelected = selectedRuleIds.includes(rule._id);
                    return (
                      <tr key={rule._id} style={{ background: isSelected ? 'var(--prc-primary-light)' : undefined }}>
                        <td>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedRuleIds((prev) => [...prev, rule._id]);
                              else setSelectedRuleIds((prev) => prev.filter((id) => id !== rule._id));
                            }}
                          />
                        </td>
                        <td style={{ fontWeight: 600 }}>{rule.ruleId}</td>
                        <td style={{ fontWeight: 600, color: 'var(--prc-slate-900)' }}>{rule.name}</td>
                        <td>{rule.productService}</td>
                        <td>{rule.pricingModel}</td>
                        <td style={{ fontWeight: 700 }}>{formatINR(rule.baseRate)}</td>
                        <td>{rule.billingFrequency}</td>
                        <td><span className="prc-badge prc-badge-draft">{rule.priceListType}</span></td>
                        <td>
                          <span className={`prc-badge prc-badge-${rule.status.toLowerCase()}`}>
                            {rule.status}
                          </span>
                        </td>
                        <td>
                          <span className={`prc-badge prc-badge-${rule.approvalStatus === 'Approved' ? 'approved' : rule.approvalStatus === 'Rejected' ? 'rejected' : 'pending'}`}>
                            {rule.approvalStatus}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.72rem', color: 'var(--prc-slate-400)' }}>
                          {new Date(rule.updatedAt).toLocaleDateString()}
                        </td>
                        <td>
                          {/* STRICT: Horizontal text buttons in one Actions column, no icons, no 3-dot dropdown */}
                          <div className="prc-actions-row">
                            <button
                              type="button"
                              className="prc-action-btn prc-action-btn-primary"
                              onClick={() => handleOpenWorkspace(rule)}
                            >
                              Workspace
                            </button>
                            <button
                              type="button"
                              className="prc-action-btn"
                              onClick={() => handleOpenEdit(rule)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="prc-action-btn"
                              onClick={() => handleTestRuleInCalculator(rule)}
                            >
                              Test Calc
                            </button>
                            {rule.approvalStatus === 'Pending Approval' ? (
                              <button
                                type="button"
                                className="prc-action-btn prc-action-btn-warning"
                                onClick={() => handleOpenReviewModal(rule)}
                              >
                                Review
                              </button>
                            ) : rule.approvalStatus === 'Draft' ? (
                              <button
                                type="button"
                                className="prc-action-btn prc-action-btn-success"
                                onClick={() => handleSubmitApproval(rule._id)}
                              >
                                Submit
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="prc-action-btn"
                              onClick={() => handleDuplicateRule(rule)}
                            >
                              Duplicate
                            </button>
                            {rule.isArchived ? (
                              <button
                                type="button"
                                className="prc-action-btn prc-action-btn-success"
                                onClick={() => handleRestoreRule(rule._id)}
                              >
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="prc-action-btn prc-action-btn-danger"
                                onClick={() => handleArchiveRule(rule._id)}
                              >
                                Archive
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--prc-slate-500)' }}>
                Page {page} of {totalPages} ({totalRulesCount} total records)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  className="prc-action-btn"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="prc-action-btn"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 4: PRICE LIST MANAGEMENT
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'pricelists' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Enterprise Commercial Price Lists</div>
            <button
              type="button"
              className="prc-btn prc-btn-primary"
              onClick={() => handleOpenCreate({ priceListName: 'Custom Segment Price List', priceListType: 'Enterprise' })}
            >
              + Define New Price List
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            {['Standard', 'Enterprise', 'Partner', 'SMB'].map((type) => {
              const matchedRules = rules.filter((r) => r.priceListType === type);
              return (
                <div key={type} className="prc-card">
                  <div className="prc-card-title">
                    <span>{type} Price List</span>
                    <span className="prc-badge prc-badge-active">{matchedRules.length} Products</span>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--prc-slate-500)', margin: '0 0 0.75rem 0' }}>
                    Segment-specific rates, discounting thresholds, and contractual SLA terms.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '180px', overflowY: 'auto' }}>
                    {matchedRules.map((r) => (
                      <div key={r._id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', borderBottom: '1px solid var(--prc-slate-100)', padding: '0.25rem 0' }}>
                        <span>{r.productService}</span>
                        <span style={{ fontWeight: 600 }}>{formatINR(r.baseRate)}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: '1rem', display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="prc-action-btn prc-action-btn-primary"
                      onClick={() => { setPriceListFilter(type); setActiveTab('rules'); }}
                    >
                      Filter Rules
                    </button>
                    <button
                      type="button"
                      className="prc-action-btn"
                      onClick={() => handleOpenCreate({ priceListType: type, priceListName: `${type} Price List` })}
                    >
                      Add Rate
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 5: CUSTOMER & CONTRACT PRICING
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'contracts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Customer-Specific Negotiated Contracts</div>
            <button
              type="button"
              className="prc-btn prc-btn-primary"
              onClick={() => {
                if (rules.length > 0) handleOpenEdit(rules[0]);
              }}
            >
              + Add Negotiated Customer Rate
            </button>
          </div>

          <div className="prc-table-container">
            <table className="prc-table">
              <thead>
                <tr>
                  <th>Client / Organization</th>
                  <th>Contract Reference</th>
                  <th>Applicable Product</th>
                  <th>Standard Base</th>
                  <th>Negotiated Contract Rate</th>
                  <th>Savings %</th>
                  <th>Account Owner</th>
                  <th>Validity</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.flatMap((r) =>
                  (r.customerOverrides || []).map((co, idx) => {
                    const savings = r.baseRate > 0 ? Math.round(((r.baseRate - co.negotiatedRate) / r.baseRate) * 100) : 0;
                    return (
                      <tr key={`${r._id}_${idx}`}>
                        <td style={{ fontWeight: 600 }}>{co.clientName}</td>
                        <td>{co.contractNumber || 'CNT-STANDARD'}</td>
                        <td>{r.productService}</td>
                        <td style={{ textDecoration: 'line-through', color: 'var(--prc-slate-400)' }}>
                          {formatINR(r.baseRate)}
                        </td>
                        <td style={{ fontWeight: 700, color: 'var(--prc-success)' }}>
                          {formatINR(co.negotiatedRate)}
                        </td>
                        <td>
                          <span className="prc-badge prc-badge-active">{savings}% OFF</span>
                        </td>
                        <td>{co.accountOwner || 'Senior Director'}</td>
                        <td style={{ fontSize: '0.72rem' }}>
                          {co.validTo ? new Date(co.validTo).toLocaleDateString() : 'Active Ongoing'}
                        </td>
                        <td><span className="prc-badge prc-badge-approved">{co.status}</span></td>
                        <td>
                          <div className="prc-actions-row">
                            <button
                              type="button"
                              className="prc-action-btn prc-action-btn-primary"
                              onClick={() => {
                                setCalcForm((prev) => ({
                                  ...prev,
                                  ruleId: r._id,
                                  productService: r.productService,
                                  clientId: co.clientId,
                                }));
                                setActiveTab('calculator');
                                runAuthoritativeCalculation({
                                  ruleId: r._id,
                                  clientId: co.clientId,
                                  quantity: 1,
                                });
                              }}
                            >
                              Verify In Calc
                            </button>
                            <button
                              type="button"
                              className="prc-action-btn"
                              onClick={() => handleOpenEdit(r)}
                            >
                              Revise Terms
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
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 6: DISCOUNTS & PROMOTIONS
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'discounts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Active Promotional Campaigns &amp; Discount Slabs</div>
            <button
              type="button"
              className="prc-btn prc-btn-primary"
              onClick={() => {
                if (rules.length > 0) handleOpenEdit(rules[0]);
              }}
            >
              + Configure Discount Rule
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
            {rules.flatMap((r) =>
              (r.discounts || []).map((d, idx) => (
                <div key={`${r._id}_${idx}`} className="prc-card">
                  <div className="prc-card-title">
                    <span>{d.discountName}</span>
                    <span className="prc-badge prc-badge-active">{d.status}</span>
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--prc-primary)', margin: '0.4rem 0' }}>
                    {d.discountType === 'percentage' ? `${d.discountValue}% OFF` : `${formatINR(d.discountValue)} Fixed`}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--prc-slate-600)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div><strong>Applicable Product:</strong> {r.productService}</div>
                    <div><strong>Max Cap Limit:</strong> {d.maxDiscountLimit ? formatINR(d.maxDiscountLimit) : 'No Cap'}</div>
                    <div><strong>Approval Threshold:</strong> Above {d.approvalThreshold}% Requires Director Sign-off</div>
                    <div><strong>Stackable:</strong> {d.stackable ? 'Yes' : 'No (Exclusive Offer)'}</div>
                  </div>
                  <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="prc-action-btn prc-action-btn-primary"
                      onClick={() => handleTestRuleInCalculator(r)}
                    >
                      Test in Calculator
                    </button>
                    <button
                      type="button"
                      className="prc-action-btn"
                      onClick={() => handleOpenEdit(r)}
                    >
                      Edit Promo
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 7: PRICING APPROVALS WORKFLOW
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'approvals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Managerial Governance &amp; Price Approval Queue</div>
          </div>

          <div className="prc-table-container">
            <table className="prc-table">
              <thead>
                <tr>
                  <th>Rule ID</th>
                  <th>Product / Service</th>
                  <th>Proposed Base Rate</th>
                  <th>Submitted By</th>
                  <th>Submission Notes</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.filter((r) => r.approvalStatus === 'Pending Approval').length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--prc-slate-400)' }}>
                      No pricing rules or discount requests currently pending approval.
                    </td>
                  </tr>
                ) : (
                  rules.filter((r) => r.approvalStatus === 'Pending Approval').map((rule) => (
                    <tr key={rule._id}>
                      <td style={{ fontWeight: 600 }}>{rule.ruleId}</td>
                      <td>{rule.productService}</td>
                      <td style={{ fontWeight: 700 }}>{formatINR(rule.baseRate)}</td>
                      <td>{rule.approvalWorkflow?.submittedBy || 'Admin'}</td>
                      <td>{rule.approvalWorkflow?.comments || 'Standard governance submission'}</td>
                      <td><span className="prc-badge prc-badge-pending">Pending Approval</span></td>
                      <td>
                        <div className="prc-actions-row">
                          <button
                            type="button"
                            className="prc-action-btn prc-action-btn-success"
                            onClick={() => handleOpenReviewModal(rule)}
                          >
                            Review &amp; Approve
                          </button>
                          <button
                            type="button"
                            className="prc-action-btn prc-action-btn-primary"
                            onClick={() => handleOpenWorkspace(rule)}
                          >
                            Workspace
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
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 8: PRICING CALCULATOR (AUTHORITATIVE ENGINE SIMULATOR)
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'calculator' && (
        <div className="prc-calc-wrapper">
          {/* Input Controls */}
          <div className="prc-card">
            <div className="prc-card-title">
              <span>Authoritative Pricing Engine</span>
              <button
                type="button"
                className="prc-btn prc-btn-secondary"
                onClick={() => runAuthoritativeCalculation()}
                disabled={calcLoading}
              >
                {calcLoading ? 'Calculating...' : 'Recalculate'}
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="prc-field">
                <label>Select Pricing Rule / Rate Card</label>
                <select
                  className="prc-select"
                  value={calcForm.ruleId}
                  onChange={(e) => {
                    const matched = rules.find((r) => r._id === e.target.value);
                    const updated = {
                      ...calcForm,
                      ruleId: e.target.value,
                      productService: matched ? matched.productService : calcForm.productService,
                      billingFrequency: matched ? matched.billingFrequency : calcForm.billingFrequency,
                    };
                    setCalcForm(updated);
                    runAuthoritativeCalculation(updated);
                  }}
                >
                  <option value="">-- Choose Pricing Rule --</option>
                  {rules.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.ruleId} - {r.productService} ({formatINR(r.baseRate)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="prc-field">
                <label>Select Client (For Contract-Specific Rates)</label>
                <select
                  className="prc-select"
                  value={calcForm.clientId}
                  onChange={(e) => {
                    const updated = { ...calcForm, clientId: e.target.value };
                    setCalcForm(updated);
                    runAuthoritativeCalculation(updated);
                  }}
                >
                  <option value="">-- Standard Pricing (No Contract Override) --</option>
                  {clients.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name || c.company}
                    </option>
                  ))}
                </select>
              </div>

              <div className="prc-grid-2">
                <div className="prc-field">
                  <label>Quantity / Units / Users</label>
                  <input
                    type="number"
                    min="1"
                    className="prc-input"
                    value={calcForm.quantity}
                    onChange={(e) => {
                      const updated = { ...calcForm, quantity: e.target.value };
                      setCalcForm(updated);
                      runAuthoritativeCalculation(updated);
                    }}
                  />
                </div>

                <div className="prc-field">
                  <label>Custom Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="prc-input"
                    value={calcForm.customDiscountPercent}
                    onChange={(e) => {
                      const updated = { ...calcForm, customDiscountPercent: e.target.value };
                      setCalcForm(updated);
                      runAuthoritativeCalculation(updated);
                    }}
                  />
                </div>
              </div>

              <div className="prc-grid-2">
                <div className="prc-field">
                  <label>Setup Fee Override (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="prc-input"
                    placeholder="Leave blank for rule default"
                    value={calcForm.customSetupFee}
                    onChange={(e) => {
                      const updated = { ...calcForm, customSetupFee: e.target.value };
                      setCalcForm(updated);
                      runAuthoritativeCalculation(updated);
                    }}
                  />
                </div>

                <div className="prc-field">
                  <label>Recurring Fee Override (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="prc-input"
                    placeholder="Leave blank for rule default"
                    value={calcForm.customRecurringFee}
                    onChange={(e) => {
                      const updated = { ...calcForm, customRecurringFee: e.target.value };
                      setCalcForm(updated);
                      runAuthoritativeCalculation(updated);
                    }}
                  />
                </div>
              </div>

              <div className="prc-field">
                <label>Billing Frequency</label>
                <select
                  className="prc-select"
                  value={calcForm.billingFrequency}
                  onChange={(e) => {
                    const updated = { ...calcForm, billingFrequency: e.target.value };
                    setCalcForm(updated);
                    runAuthoritativeCalculation(updated);
                  }}
                >
                  <option value="One-time">One-time / Milestone</option>
                  <option value="Monthly">Monthly Retainer</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Annual">Annual Contract</option>
                </select>
              </div>

              <div style={{ marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="prc-btn prc-btn-primary"
                  style={{ width: '100%' }}
                  onClick={handleGenerateQuotationFromCalc}
                  disabled={!calcResult}
                >
                  Create Quotation Draft from This Calculation
                </button>
              </div>
            </div>
          </div>

          {/* Real-time Calculation Breakdown Output */}
          <div className="prc-card">
            <div className="prc-card-title">
              <span>Authoritative Commercial Breakdown</span>
              {calcResult && (
                <span className={`prc-badge prc-badge-${calcResult.minimumPriceValidation?.passed ? 'approved' : 'rejected'}`}>
                  {calcResult.minimumPriceValidation?.passed ? 'MSP Compliant' : 'Below MSP Exception'}
                </span>
              )}
            </div>

            {calcResult ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div className="prc-calc-summary-row">
                  <span>Product / Solution</span>
                  <strong>{calcResult.productService}</strong>
                </div>

                <div className="prc-calc-summary-row">
                  <span>Pricing Model &amp; Slabs</span>
                  <span>{calcResult.pricingModel} ({calcResult.slabTypeApplied !== 'none' ? `${calcResult.slabTypeApplied} slabs` : 'flat'})</span>
                </div>

                {calcResult.isContractRate && (
                  <div className="prc-calc-summary-row" style={{ color: 'var(--prc-indigo)' }}>
                    <span>Contract Override</span>
                    <span>Applied ({calcResult.contractInfo?.contractNumber})</span>
                  </div>
                )}

                <div className="prc-calc-summary-row">
                  <span>Effective Unit Rate</span>
                  <strong>{formatINR(calcResult.effectiveUnitPrice)} / {calcResult.unit}</strong>
                </div>

                <div className="prc-calc-summary-row">
                  <span>Quantity Subtotal ({calcResult.quantity} Units)</span>
                  <span>{formatINR(calcResult.subtotal)}</span>
                </div>

                {calcResult.discountAmount > 0 && (
                  <div className="prc-calc-summary-row" style={{ color: 'var(--prc-success)' }}>
                    <span>Discount ({calcResult.appliedDiscountName})</span>
                    <span>-{formatINR(calcResult.discountAmount)} ({calcResult.discountPercentage}%)</span>
                  </div>
                )}

                {calcResult.setupCharges > 0 && (
                  <div className="prc-calc-summary-row">
                    <span>One-Time Setup &amp; Onboarding</span>
                    <span>{formatINR(calcResult.setupCharges)}</span>
                  </div>
                )}

                <div className="prc-calc-summary-row">
                  <span>Taxable Amount</span>
                  <span>{formatINR(calcResult.taxableAmount)}</span>
                </div>

                <div className="prc-calc-summary-row">
                  <span>GST / Tax ({calcResult.taxRate}%)</span>
                  <span>{formatINR(calcResult.taxAmount)}</span>
                </div>

                {calcResult.monthlyRecurringTotal > 0 && (
                  <div className="prc-calc-summary-row" style={{ color: 'var(--prc-purple)' }}>
                    <span>Monthly Recurring Total</span>
                    <strong>{formatINR(calcResult.monthlyRecurringTotal)} / mo</strong>
                  </div>
                )}

                <div className="prc-calc-summary-row total">
                  <span>Final Quotation Total</span>
                  <span>{formatINR(calcResult.finalTotal)}</span>
                </div>

                {/* Warnings or Exception banners */}
                {calcResult.warnings?.map((w, idx) => (
                  <div key={idx} className="prc-alert prc-alert-warning" style={{ marginTop: '0.65rem' }}>
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--prc-slate-400)' }}>
                Select a pricing rule to generate an authoritative commercial calculation.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 9: QUOTATION & DEAL INTEGRATION
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'integration' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Commercial Quotations Generated from Pricing Matrix</div>
            <button
              type="button"
              className="prc-btn prc-btn-primary"
              onClick={() => setActiveTab('calculator')}
            >
              + Generate New Quotation Draft
            </button>
          </div>

          <div className="prc-table-container">
            <table className="prc-table">
              <thead>
                <tr>
                  <th>Quotation #</th>
                  <th>Client Name</th>
                  <th>Title</th>
                  <th>Items</th>
                  <th>Total Amount</th>
                  <th>Created Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {quotations.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--prc-slate-400)' }}>
                      No quotations generated yet. Use the Pricing Calculator to generate quotation drafts.
                    </td>
                  </tr>
                ) : (
                  quotations.map((q) => (
                    <tr key={q._id}>
                      <td style={{ fontWeight: 600 }}>{q.proposalNumber}</td>
                      <td>{q.clientName}</td>
                      <td>{q.title}</td>
                      <td>{q.items?.length || 1} Item(s)</td>
                      <td style={{ fontWeight: 700, color: 'var(--prc-primary)' }}>{formatINR(q.total)}</td>
                      <td style={{ fontSize: '0.72rem' }}>{new Date(q.createdAt).toLocaleDateString()}</td>
                      <td><span className="prc-badge prc-badge-draft">{q.status}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 10: PRICE REVISIONS & AUDIT TRAIL
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'revisions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="prc-toolbar">
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Historical Version Snapshots &amp; Consequential Audit Log</div>
          </div>

          <div className="prc-table-container">
            <table className="prc-table">
              <thead>
                <tr>
                  <th>Rule ID</th>
                  <th>Rule Name</th>
                  <th>Version</th>
                  <th>Revised By</th>
                  <th>Revision Timestamp</th>
                  <th>Reason for Price Adjustment</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.flatMap((r) =>
                  (r.versionHistory || []).map((vh, idx) => (
                    <tr key={`${r._id}_${idx}`}>
                      <td style={{ fontWeight: 600 }}>{r.ruleId}</td>
                      <td>{r.name}</td>
                      <td><span className="prc-badge prc-badge-approved">v{vh.version}</span></td>
                      <td>{vh.revisedBy}</td>
                      <td style={{ fontSize: '0.72rem' }}>{new Date(vh.revisedAt).toLocaleString()}</td>
                      <td>{vh.changeReason || 'Rate update'}</td>
                      <td>
                        <button
                          type="button"
                          className="prc-action-btn prc-action-btn-primary"
                          onClick={() => handleOpenWorkspace(r)}
                        >
                          View Snapshot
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
          TAB 11: PRICING MATRIX REPORTS & ANALYSIS INTELLIGENCE MODULE
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'reports' && (
        <PricingReportsAnalysis onNavigateToRule={handleOpenWorkspace} />
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: CREATE / EDIT PRICING RULE (COMPLETE 7 SECTIONS)
      ══════════════════════════════════════════════════════════════════════ */}
      {(isCreateModalOpen || isEditModalOpen) && (
        <div className="prc-modal-overlay">
          <div className="prc-modal-container">
            <div className="prc-modal-header">
              <h2>{isEditModalOpen ? `Edit Pricing Rule — ${activeRuleRecord?.ruleId}` : 'Create New Pricing Rule'}</h2>
              <button
                type="button"
                className="prc-action-btn"
                onClick={() => { setIsCreateModalOpen(false); setIsEditModalOpen(false); }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="prc-modal-body">
              {/* Section 1: Basic Information */}
              <div className="prc-form-section">
                <div className="prc-form-section-title">Section 1: Basic Information</div>
                <div className="prc-grid-2">
                  <div className="prc-field">
                    <label>Rule Name *</label>
                    <input
                      type="text"
                      className="prc-input"
                      required
                      placeholder="e.g. Enterprise SaaS Platform Pricing"
                      value={ruleForm.name}
                      onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                    />
                  </div>

                  <div className="prc-field">
                    <label>Product / Service Reference *</label>
                    <input
                      type="text"
                      className="prc-input"
                      required
                      placeholder="e.g. Custom Website Design"
                      value={ruleForm.productService}
                      onChange={(e) => setRuleForm({ ...ruleForm, productService: e.target.value })}
                    />
                  </div>
                </div>

                <div className="prc-grid-3">
                  <div className="prc-field">
                    <label>Category</label>
                    <select
                      className="prc-select"
                      value={ruleForm.category}
                      onChange={(e) => setRuleForm({ ...ruleForm, category: e.target.value })}
                    >
                      <option value="Web Development">Web Development</option>
                      <option value="Mobile Development">Mobile Development</option>
                      <option value="Digital Marketing">Digital Marketing</option>
                      <option value="Cloud & DevOps">Cloud &amp; DevOps</option>
                      <option value="Support & AMC">Support &amp; AMC</option>
                      <option value="Custom Solutions">Custom Solutions</option>
                    </select>
                  </div>

                  <div className="prc-field">
                    <label>Pricing Model</label>
                    <select
                      className="prc-select"
                      value={ruleForm.pricingModel}
                      onChange={(e) => setRuleForm({ ...ruleForm, pricingModel: e.target.value })}
                    >
                      <option value="Fixed Price">Fixed Price</option>
                      <option value="Quantity Slab Pricing">Quantity Slab Pricing</option>
                      <option value="Graduated Pricing">Graduated Pricing</option>
                      <option value="Volume Pricing">Volume Pricing</option>
                      <option value="Monthly Subscription">Monthly Subscription</option>
                      <option value="Annual Subscription">Annual Subscription</option>
                      <option value="Per User">Per User</option>
                      <option value="Per Employee">Per Employee</option>
                      <option value="Per Branch">Per Branch</option>
                      <option value="Per Device">Per Device</option>
                      <option value="Usage-based Pricing">Usage-based</option>
                      <option value="Project-based Pricing">Project-based</option>
                    </select>
                  </div>

                  <div className="prc-field">
                    <label>Status</label>
                    <select
                      className="prc-select"
                      value={ruleForm.status}
                      onChange={(e) => setRuleForm({ ...ruleForm, status: e.target.value })}
                    >
                      <option value="Active">Active</option>
                      <option value="Draft">Draft</option>
                      <option value="Scheduled">Scheduled</option>
                      <option value="Paused">Paused</option>
                    </select>
                  </div>
                </div>

                <div className="prc-field">
                  <label>Description &amp; Commercial Scope</label>
                  <textarea
                    className="prc-input"
                    rows="2"
                    value={ruleForm.description}
                    onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })}
                  />
                </div>
              </div>

              {/* Section 2: Price Configuration */}
              <div className="prc-form-section">
                <div className="prc-form-section-title">Section 2: Price Configuration</div>
                <div className="prc-grid-3">
                  <div className="prc-field">
                    <label>Base Rate (₹) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      className="prc-input"
                      value={ruleForm.baseRate}
                      onChange={(e) => setRuleForm({ ...ruleForm, baseRate: e.target.value })}
                    />
                  </div>

                  <div className="prc-field">
                    <label>Unit of Measurement</label>
                    <select
                      className="prc-select"
                      value={ruleForm.unit}
                      onChange={(e) => setRuleForm({ ...ruleForm, unit: e.target.value })}
                    >
                      <option value="Project">Project</option>
                      <option value="Month">Month</option>
                      <option value="Year">Year</option>
                      <option value="User">User</option>
                      <option value="Employee">Employee</option>
                      <option value="Device">Device</option>
                      <option value="Hour">Hour</option>
                    </select>
                  </div>

                  <div className="prc-field">
                    <label>Billing Frequency</label>
                    <select
                      className="prc-select"
                      value={ruleForm.billingFrequency}
                      onChange={(e) => setRuleForm({ ...ruleForm, billingFrequency: e.target.value })}
                    >
                      <option value="One-time">One-time</option>
                      <option value="Monthly">Monthly</option>
                      <option value="Quarterly">Quarterly</option>
                      <option value="Annual">Annual</option>
                    </select>
                  </div>
                </div>

                <div className="prc-grid-3">
                  <div className="prc-field">
                    <label>Minimum Selling Price (MSP)</label>
                    <input
                      type="number"
                      min="0"
                      className="prc-input"
                      placeholder="Floor price limit"
                      value={ruleForm.minSellingPrice}
                      onChange={(e) => setRuleForm({ ...ruleForm, minSellingPrice: e.target.value })}
                    />
                  </div>

                  <div className="prc-field">
                    <label>One-time Setup Fee (₹)</label>
                    <input
                      type="number"
                      min="0"
                      className="prc-input"
                      value={ruleForm.setupFee}
                      onChange={(e) => setRuleForm({ ...ruleForm, setupFee: e.target.value })}
                    />
                  </div>

                  <div className="prc-field">
                    <label>Recurring Fee (₹)</label>
                    <input
                      type="number"
                      min="0"
                      className="prc-input"
                      value={ruleForm.recurringFee}
                      onChange={(e) => setRuleForm({ ...ruleForm, recurringFee: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Quantity Slabs Configuration */}
              <div className="prc-form-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="prc-form-section-title" style={{ border: 'none', padding: 0 }}>
                    Section 3: Quantity-Based Slabs (Volume &amp; Graduated)
                  </div>
                  <button
                    type="button"
                    className="prc-action-btn prc-action-btn-primary"
                    onClick={handleAddSlab}
                  >
                    + Add Slab Tier
                  </button>
                </div>

                {ruleForm.quantitySlabs?.length > 0 ? (
                  <div className="prc-table-container">
                    <table className="prc-table">
                      <thead>
                        <tr>
                          <th>Min Qty</th>
                          <th>Max Qty</th>
                          <th>Rate per Unit (₹)</th>
                          <th>Slab Type</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ruleForm.quantitySlabs.map((slab, sIdx) => (
                          <tr key={sIdx}>
                            <td>
                              <input
                                type="number"
                                className="prc-input"
                                style={{ width: '80px' }}
                                value={slab.minQty}
                                onChange={(e) => handleUpdateSlab(sIdx, 'minQty', Number(e.target.value))}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="prc-input"
                                style={{ width: '80px' }}
                                placeholder="∞"
                                value={slab.maxQty ?? ''}
                                onChange={(e) => handleUpdateSlab(sIdx, 'maxQty', e.target.value ? Number(e.target.value) : null)}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="prc-input"
                                style={{ width: '100px' }}
                                value={slab.rate}
                                onChange={(e) => handleUpdateSlab(sIdx, 'rate', Number(e.target.value))}
                              />
                            </td>
                            <td>
                              <select
                                className="prc-select"
                                value={slab.slabType}
                                onChange={(e) => handleUpdateSlab(sIdx, 'slabType', e.target.value)}
                              >
                                <option value="graduated">Graduated (Tier-by-Tier)</option>
                                <option value="volume">Volume (Flat on Qty)</option>
                              </select>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="prc-action-btn prc-action-btn-danger"
                                onClick={() => handleRemoveSlab(sIdx)}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p style={{ fontSize: '0.75rem', color: 'var(--prc-slate-400)', margin: 0 }}>
                    No volume slabs configured. Base rate applies across all order quantities.
                  </p>
                )}
              </div>

              {/* Section 4: Applicability & Commercial Terms */}
              <div className="prc-form-section">
                <div className="prc-form-section-title">Section 4: Price List &amp; Tax Terms</div>
                <div className="prc-grid-3">
                  <div className="prc-field">
                    <label>Price List Group</label>
                    <select
                      className="prc-select"
                      value={ruleForm.priceListType}
                      onChange={(e) => setRuleForm({ ...ruleForm, priceListType: e.target.value })}
                    >
                      <option value="Standard">Standard</option>
                      <option value="Enterprise">Enterprise</option>
                      <option value="Partner">Partner</option>
                      <option value="SMB">SMB Segment</option>
                    </select>
                  </div>

                  <div className="prc-field">
                    <label>GST / Tax Rate (%)</label>
                    <input
                      type="number"
                      className="prc-input"
                      value={ruleForm.taxRate}
                      onChange={(e) => setRuleForm({ ...ruleForm, taxRate: e.target.value })}
                    />
                  </div>

                  <div className="prc-field">
                    <label>Rule Priority (Conflict Resolution)</label>
                    <input
                      type="number"
                      min="1"
                      className="prc-input"
                      value={ruleForm.rulePriority}
                      onChange={(e) => setRuleForm({ ...ruleForm, rulePriority: e.target.value })}
                    />
                  </div>
                </div>

                <div className="prc-grid-2">
                  <div className="prc-field">
                    <label>Payment Terms</label>
                    <input
                      type="text"
                      className="prc-input"
                      value={ruleForm.paymentTerms}
                      onChange={(e) => setRuleForm({ ...ruleForm, paymentTerms: e.target.value })}
                    />
                  </div>

                  <div className="prc-field">
                    <label>Effective Start Date</label>
                    <input
                      type="date"
                      className="prc-input"
                      value={ruleForm.effectiveStartDate}
                      onChange={(e) => setRuleForm({ ...ruleForm, effectiveStartDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Section 5: Customer Overrides */}
              <div className="prc-form-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="prc-form-section-title" style={{ border: 'none', padding: 0 }}>
                    Section 5: Customer-Specific Contract Overrides
                  </div>
                  <button
                    type="button"
                    className="prc-action-btn prc-action-btn-primary"
                    onClick={handleAddCustomerOverride}
                  >
                    + Add Contract Override
                  </button>
                </div>

                {ruleForm.customerOverrides?.length > 0 && (
                  <div className="prc-table-container">
                    <table className="prc-table">
                      <thead>
                        <tr>
                          <th>Client Name</th>
                          <th>Contract #</th>
                          <th>Negotiated Rate (₹)</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ruleForm.customerOverrides.map((co, cIdx) => (
                          <tr key={cIdx}>
                            <td>
                              <input
                                type="text"
                                className="prc-input"
                                value={co.clientName}
                                onChange={(e) => {
                                  const updated = [...ruleForm.customerOverrides];
                                  updated[cIdx].clientName = e.target.value;
                                  setRuleForm({ ...ruleForm, customerOverrides: updated });
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="prc-input"
                                value={co.contractNumber}
                                onChange={(e) => {
                                  const updated = [...ruleForm.customerOverrides];
                                  updated[cIdx].contractNumber = e.target.value;
                                  setRuleForm({ ...ruleForm, customerOverrides: updated });
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="prc-input"
                                value={co.negotiatedRate}
                                onChange={(e) => {
                                  const updated = [...ruleForm.customerOverrides];
                                  updated[cIdx].negotiatedRate = Number(e.target.value);
                                  setRuleForm({ ...ruleForm, customerOverrides: updated });
                                }}
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                className="prc-action-btn prc-action-btn-danger"
                                onClick={() => handleRemoveCustomerOverride(cIdx)}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Section 6: Governance Reason */}
              {isEditModalOpen && (
                <div className="prc-form-section">
                  <div className="prc-form-section-title">Section 6: Version Revision Rationale</div>
                  <div className="prc-field">
                    <label>Reason for Price Change (Recorded in Audit Snapshots) *</label>
                    <input
                      type="text"
                      className="prc-input"
                      placeholder="e.g. Annual cost basis inflation adjustment (+8%)"
                      value={ruleForm.changeReason || ''}
                      onChange={(e) => setRuleForm({ ...ruleForm, changeReason: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <div className="prc-modal-footer">
                <button
                  type="button"
                  className="prc-btn prc-btn-secondary"
                  onClick={() => { setIsCreateModalOpen(false); setIsEditModalOpen(false); }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="prc-btn prc-btn-primary"
                  disabled={formSubmitting}
                >
                  {formSubmitting ? 'Saving...' : isEditModalOpen ? 'Save Price Revision' : 'Create Pricing Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: WORKSPACE DETAILS DRAWER
      ══════════════════════════════════════════════════════════════════════ */}
      {isWorkspaceOpen && activeRuleRecord && (
        <div className="prc-modal-overlay">
          <div className="prc-modal-container" style={{ maxWidth: '850px' }}>
            <div className="prc-modal-header">
              <h2>Pricing Rule Workspace — {activeRuleRecord.ruleId}</h2>
              <button type="button" className="prc-action-btn" onClick={() => setIsWorkspaceOpen(false)}>✕</button>
            </div>

            <div className="prc-modal-body">
              <div className="prc-grid-2">
                <div className="prc-card">
                  <div className="prc-card-title">Commercial Profile</div>
                  <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <div><strong>Rule Name:</strong> {activeRuleRecord.name}</div>
                    <div><strong>Product / Solution:</strong> {activeRuleRecord.productService}</div>
                    <div><strong>Pricing Model:</strong> {activeRuleRecord.pricingModel}</div>
                    <div><strong>Base Rate:</strong> {formatINR(activeRuleRecord.baseRate)} / {activeRuleRecord.unit}</div>
                    <div><strong>Price List:</strong> {activeRuleRecord.priceListType}</div>
                    <div><strong>Current Version:</strong> v{activeRuleRecord.version || 1}</div>
                    <div><strong>Status:</strong> <span className={`prc-badge prc-badge-${activeRuleRecord.status.toLowerCase()}`}>{activeRuleRecord.status}</span></div>
                    <div><strong>Approval:</strong> <span className="prc-badge prc-badge-approved">{activeRuleRecord.approvalStatus}</span></div>
                  </div>
                </div>

                <div className="prc-card">
                  <div className="prc-card-title">Governance &amp; Terms</div>
                  <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <div><strong>Minimum Selling Price:</strong> {formatINR(activeRuleRecord.minSellingPrice)}</div>
                    <div><strong>Setup Fee:</strong> {formatINR(activeRuleRecord.setupFee)}</div>
                    <div><strong>Recurring Fee:</strong> {formatINR(activeRuleRecord.recurringFee)}</div>
                    <div><strong>GST / Tax Rate:</strong> {activeRuleRecord.taxRate}%</div>
                    <div><strong>Payment Terms:</strong> {activeRuleRecord.paymentTerms}</div>
                    <div><strong>Created By:</strong> {activeRuleRecord.createdBy}</div>
                  </div>
                </div>
              </div>

              {/* Version History Table */}
              <div className="prc-card">
                <div className="prc-card-title">Version History Snapshots</div>
                <div className="prc-table-container">
                  <table className="prc-table">
                    <thead>
                      <tr>
                        <th>Version</th>
                        <th>Revised By</th>
                        <th>Timestamp</th>
                        <th>Change Rationale</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activeRuleRecord.versionHistory || []).map((v, i) => (
                        <tr key={i}>
                          <td>v{v.version}</td>
                          <td>{v.revisedBy}</td>
                          <td style={{ fontSize: '0.72rem' }}>{new Date(v.revisedAt).toLocaleString()}</td>
                          <td>{v.changeReason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="prc-modal-footer">
              <button
                type="button"
                className="prc-btn prc-btn-primary"
                onClick={() => {
                  setIsWorkspaceOpen(false);
                  handleTestRuleInCalculator(activeRuleRecord);
                }}
              >
                Test in Calculator
              </button>
              <button
                type="button"
                className="prc-btn prc-btn-secondary"
                onClick={() => setIsWorkspaceOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: BULK OPERATIONS
      ══════════════════════════════════════════════════════════════════════ */}
      {isBulkModalOpen && (
        <div className="prc-modal-overlay">
          <div className="prc-modal-container" style={{ maxWidth: '500px' }}>
            <div className="prc-modal-header">
              <h2>Bulk Update Pricing Rules ({selectedRuleIds.length} Selected)</h2>
              <button type="button" className="prc-action-btn" onClick={() => setIsBulkModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleBulkUpdate} className="prc-modal-body">
              <div className="prc-field">
                <label>Percentage Rate Adjustment (+% / -%)</label>
                <input
                  type="number"
                  className="prc-input"
                  placeholder="e.g. 10 for +10% price revision, -5 for -5%"
                  value={bulkAdjustmentPercent}
                  onChange={(e) => setBulkAdjustmentPercent(e.target.value)}
                />
              </div>

              <div className="prc-field">
                <label>Change Status to</label>
                <select
                  className="prc-select"
                  value={bulkNewStatus}
                  onChange={(e) => setBulkNewStatus(e.target.value)}
                >
                  <option value="">-- Keep Current Status --</option>
                  <option value="Active">Active</option>
                  <option value="Paused">Paused</option>
                  <option value="Draft">Draft</option>
                </select>
              </div>

              <div className="prc-modal-footer">
                <button type="button" className="prc-btn prc-btn-secondary" onClick={() => setIsBulkModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="prc-btn prc-btn-primary">
                  Apply Bulk Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: APPROVAL REVIEW DECISION
      ══════════════════════════════════════════════════════════════════════ */}
      {isApprovalModalOpen && activeRuleRecord && (
        <div className="prc-modal-overlay">
          <div className="prc-modal-container" style={{ maxWidth: '500px' }}>
            <div className="prc-modal-header">
              <h2>Review Pricing Rule Approval — {activeRuleRecord.ruleId}</h2>
              <button type="button" className="prc-action-btn" onClick={() => setIsApprovalModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSubmitReviewDecision} className="prc-modal-body">
              <div className="prc-field">
                <label>Decision</label>
                <select
                  className="prc-select"
                  value={approvalDecision}
                  onChange={(e) => setApprovalDecision(e.target.value)}
                >
                  <option value="approve">Approve &amp; Activate Rule</option>
                  <option value="reject">Reject Pricing Rule</option>
                  <option value="changes_requested">Request Changes / Resubmission</option>
                </select>
              </div>

              <div className="prc-field">
                <label>Comments / Decision Rationale</label>
                <textarea
                  className="prc-input"
                  rows="3"
                  required
                  placeholder="Specify reviewer observations and compliance notes..."
                  value={approvalComments}
                  onChange={(e) => setApprovalComments(e.target.value)}
                />
              </div>

              <div className="prc-modal-footer">
                <button type="button" className="prc-btn prc-btn-secondary" onClick={() => setIsApprovalModalOpen(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`prc-btn ${approvalDecision === 'approve' ? 'prc-btn-success' : 'prc-btn-danger'}`}
                >
                  Submit Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isCatalogModalOpen && (
        <div className="prc-modal-overlay" onClick={() => setIsCatalogModalOpen(false)}>
          <div className="prc-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
            <div className="prc-modal-header">
              <h3>{editingCatalogId ? 'Edit Service Catalog Item' : 'Add Service Catalog Item'}</h3>
              <button type="button" className="prc-modal-close" onClick={() => setIsCatalogModalOpen(false)}>&times;</button>
            </div>
            <form onSubmit={handleSaveCatalogService} className="prc-modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label>Service / Product Name *</label>
                <input
                  type="text"
                  required
                  value={catalogForm.name}
                  onChange={(e) => setCatalogForm({ ...catalogForm, name: e.target.value })}
                  placeholder="e.g. Enterprise CRM Implementation"
                />
              </div>
              <div>
                <label>Category *</label>
                <input
                  type="text"
                  required
                  value={catalogForm.category}
                  onChange={(e) => setCatalogForm({ ...catalogForm, category: e.target.value })}
                />
              </div>
              <div>
                <label>Tier</label>
                <select
                  value={catalogForm.tier}
                  onChange={(e) => setCatalogForm({ ...catalogForm, tier: e.target.value })}
                >
                  <option value="Basic">Basic</option>
                  <option value="Standard">Standard</option>
                  <option value="Premium">Premium</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
              </div>
              <div>
                <label>Base Price (₹) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={catalogForm.basePrice}
                  onChange={(e) => setCatalogForm({ ...catalogForm, basePrice: e.target.value })}
                />
              </div>
              <div>
                <label>Billing Unit</label>
                <select
                  value={catalogForm.billingUnit}
                  onChange={(e) => setCatalogForm({ ...catalogForm, billingUnit: e.target.value })}
                >
                  <option value="Project">Project</option>
                  <option value="Month">Month</option>
                  <option value="Hour">Hour</option>
                  <option value="User">User</option>
                  <option value="Year">Year</option>
                </select>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label>Description</label>
                <textarea
                  rows="2"
                  value={catalogForm.description}
                  onChange={(e) => setCatalogForm({ ...catalogForm, description: e.target.value })}
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label>Key Features (comma separated)</label>
                <input
                  type="text"
                  value={catalogForm.features}
                  onChange={(e) => setCatalogForm({ ...catalogForm, features: e.target.value })}
                  placeholder="Custom UI, API Integration, 90-Day Support"
                />
              </div>
              <div className="prc-modal-footer" style={{ gridColumn: '1 / -1' }}>
                <button type="button" className="prc-btn prc-btn-secondary" onClick={() => setIsCatalogModalOpen(false)}>Cancel</button>
                <button type="submit" className="prc-btn prc-btn-primary" disabled={catalogSubmitting}>
                  {catalogSubmitting ? 'Saving...' : editingCatalogId ? 'Update Service' : 'Save Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  // If embedded inside BD dashboard tab, return component directly
  if (isEmbedded) {
    return renderContent();
  }

  // Standalone mode: wrap in standard UserLayout
  return (
    <UserLayout activeTab="pricing" pageTitle="Pricing Matrix & Service Catalog">
      {renderContent()}
    </UserLayout>
  );
}
