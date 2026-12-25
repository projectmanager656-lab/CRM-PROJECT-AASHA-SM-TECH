import React, { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import apiClient from '../../../../services/apiClient';
import './BDReportsAnalyticsMaster.css';

// ── Formatters ───────────────────────────────────────────────────────────────
const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatShortINR = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '₹ 0';
  const num = Number(val);
  if (num >= 10000000) return `₹ ${(num / 10000000).toFixed(1)}Cr`;
  if (num >= 100000) return `₹ ${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹ ${(num / 1000).toFixed(1)}K`;
  return `₹ ${num}`;
};

const formatDate = (val) =>
  val
    ? new Date(val).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'N/A';

// Formula injection protection for CSV / Excel
const sanitizeSpreadsheetCell = (value) => {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
};

export default function BDReportsAnalyticsMaster() {
  // ── Filter State ───────────────────────────────────────────────────────────
  const [period, setPeriod] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedOwner, setSelectedOwner] = useState('all');
  const [selectedSource, setSelectedSource] = useState('all');
  const [selectedStage, setSelectedStage] = useState('all');
  const [comparePeriod, setComparePeriod] = useState(false);

  // ── Core Data State ────────────────────────────────────────────────────────
  const [reportsData, setReportsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncNotice, setSyncNotice] = useState('');
  const [employees, setEmployees] = useState([]);

  // ── Table State ────────────────────────────────────────────────────────────
  const [tableTab, setTableTab] = useState('deals'); // 'deals' | 'leads' | 'employees' | 'activities' | 'won_lost'
  const [tableRecords, setTableRecords] = useState([]);
  const [tableLoading, setTableLoading] = useState(false);
  const [tablePage, setTablePage] = useState(1);
  const [tableLimit, setTableLimit] = useState(10);
  const [tableSearch, setTableSearch] = useState('');
  const [tableSortBy, setTableSortBy] = useState('createdAt');
  const [tableSortOrder, setTableSortOrder] = useState('desc');
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // ── Export Menu State ──────────────────────────────────────────────────────
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // ── Saved Reports Drawer & Management ──────────────────────────────────────
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  const [savedReports, setSavedReports] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedSearch, setSavedSearch] = useState('');
  const [savedTypeFilter, setSavedTypeFilter] = useState('all');
  const [showArchivedReports, setShowArchivedReports] = useState(false);

  // ── Customize / Save Report Modal ──────────────────────────────────────────
  const [customizeModalOpen, setCustomizeModalOpen] = useState(false);
  const [editingSavedReport, setEditingSavedReport] = useState(null);
  const [customReportForm, setCustomReportForm] = useState({
    reportName: '',
    description: '',
    reportType: 'executive_summary',
    chartType: 'bar',
    comparisonPeriod: 'previous_period',
    selectedMetrics: ['totalLeads', 'openPipelineValue', 'wonRevenue', 'conversionRate', 'overdueFollowUps', 'targetAchievement'],
    selectedColumns: ['code', 'title', 'client', 'owner', 'source', 'stage', 'value', 'date', 'actions'],
    period: 'this_month',
    source: 'all',
    stage: 'all',
  });
  const [savingReport, setSavingReport] = useState(false);

  // ── Record Drill-Down Modal ────────────────────────────────────────────────
  const [drilldownRecord, setDrilldownRecord] = useState(null);

  // ── Metric Definitions Modal ───────────────────────────────────────────────
  const [definitionsModalOpen, setDefinitionsModalOpen] = useState(false);

  // ── Interactive Chart Tooltip State ────────────────────────────────────────
  const [hoveredChartPoint, setHoveredChartPoint] = useState(null);

  // Close dropdowns on outside click
  const exportDropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target)) {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ── 1. Fetch Main Reports Data ─────────────────────────────────────────────
  const fetchReportsData = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        owner: selectedOwner,
        source: selectedSource,
        stage: selectedStage,
        comparePeriod,
      };
      const res = await apiClient.get('/bd/reports', { params });
      setReportsData(res.data.data);
      setSyncNotice('Live data synced with MongoDB Atlas');
      setTimeout(() => setSyncNotice(''), 3000);
    } catch (err) {
      console.error('Failed to load BD reports data:', err);
      setError(err.response?.data?.message || 'Failed to fetch reporting analytics from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  // ── 2. Fetch Detailed Table Records ────────────────────────────────────────
  const fetchTableRecords = async () => {
    if (tableTab === 'employees') return; // Handled directly via reportsData.charts.employeePerformance
    setTableLoading(true);
    try {
      const params = {
        reportType: tableTab,
        page: tablePage,
        limit: tableLimit,
        search: tableSearch,
        sortBy: tableSortBy,
        sortOrder: tableSortOrder,
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        owner: selectedOwner,
        source: selectedSource,
        stage: selectedStage,
      };
      const res = await apiClient.get('/bd/reports/records', { params });
      const d = res.data.data;
      setTableRecords(d.records || []);
      setTotalRecords(d.total || 0);
      setTotalPages(d.totalPages || 1);
    } catch (err) {
      console.error('Failed to load table records:', err);
    } finally {
      setTableLoading(false);
    }
  };

  // ── 3. Fetch Employees for Filters ─────────────────────────────────────────
  const fetchEmployees = async () => {
    try {
      const res = await apiClient.get('/bd/employees');
      setEmployees(res.data.data || []);
    } catch (err) {
      console.error('Failed to load employees for filters:', err);
    }
  };

  // ── 4. Fetch Saved Reports ─────────────────────────────────────────────────
  const fetchSavedReports = async () => {
    setSavedLoading(true);
    try {
      const res = await apiClient.get('/bd/reports/saved', {
        params: {
          archived: showArchivedReports ? 'true' : 'false',
          search: savedSearch,
          reportType: savedTypeFilter,
        },
      });
      setSavedReports(res.data.data || []);
    } catch (err) {
      console.error('Failed to fetch saved reports:', err);
    } finally {
      setSavedLoading(false);
    }
  };

  // Effects
  useEffect(() => {
    fetchReportsData();
    fetchEmployees();
  }, [period, startDate, endDate, selectedOwner, selectedSource, selectedStage, comparePeriod]);

  useEffect(() => {
    fetchTableRecords();
  }, [tableTab, tablePage, tableLimit, tableSearch, tableSortBy, tableSortOrder, period, selectedOwner, selectedSource, selectedStage]);

  useEffect(() => {
    if (savedDrawerOpen) {
      fetchSavedReports();
    }
  }, [savedDrawerOpen, showArchivedReports, savedSearch, savedTypeFilter]);

  // Extract core structures
  const kpis = reportsData?.kpis || {};
  const charts = reportsData?.charts || {};
  const attentionRequired = reportsData?.attentionRequired || [];
  const periodMeta = reportsData?.period || {};

  // ── Operational Health Derived Metrics ──────────────────────────────────────
  const overdueFollowUpsCount = kpis.overdueFollowUps?.value || 0;
  const stalledDealsCount = useMemo(() => {
    return (attentionRequired || []).filter(
      (item) => item.recordType === 'Deal' || item.type?.includes('Close') || item.type?.includes('Stale')
    ).length;
  }, [attentionRequired]);
  const pendingHandoversCount = useMemo(() => {
    return (attentionRequired || []).filter(
      (item) => item.type?.includes('Action') || item.type?.includes('Handover') || item.actionType === 'set_next_action'
    ).length;
  }, [attentionRequired]);
  const totalExceptionsCount = overdueFollowUpsCount + stalledDealsCount + pendingHandoversCount;

  // Available Sources & Stages for Filter Dropdowns
  const availableSources = useMemo(() => {
    if (!charts.sourceEffectiveness) return ['Direct', 'Referral', 'LinkedIn', 'Website', 'Cold Call'];
    return charts.sourceEffectiveness.map((s) => s.source);
  }, [charts.sourceEffectiveness]);

  const availableStages = ['Identified', 'Discussion', 'Proposal', 'Quotation', 'Negotiation', 'Won', 'Lost'];

  // ── Table Sorting Handler ──────────────────────────────────────────────────
  const handleSort = (field) => {
    if (tableSortBy === field) {
      setTableSortOrder(tableSortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setTableSortBy(field);
      setTableSortOrder('desc');
    }
  };

  // ── Filter Reset ───────────────────────────────────────────────────────────
  const handleResetFilters = () => {
    setPeriod('this_month');
    setStartDate('');
    setEndDate('');
    setSelectedOwner('all');
    setSelectedSource('all');
    setSelectedStage('all');
    setComparePeriod(false);
    setTableSearch('');
    setTablePage(1);
    setSyncNotice('All filters reset to defaults');
    setTimeout(() => setSyncNotice(''), 3000);
  };

  // ── Saved Reports Operations ───────────────────────────────────────────────
  const handleOpenCustomizeModal = (existing = null) => {
    if (existing) {
      setEditingSavedReport(existing);
      setCustomReportForm({
        reportName: existing.reportName || '',
        description: existing.description || '',
        reportType: existing.reportType || 'executive_summary',
        chartType: existing.chartType || 'bar',
        comparisonPeriod: existing.comparisonPeriod || 'previous_period',
        selectedMetrics: existing.selectedMetrics || ['totalLeads', 'openPipelineValue', 'wonRevenue', 'conversionRate', 'overdueFollowUps', 'targetAchievement'],
        selectedColumns: existing.selectedColumns || ['code', 'title', 'client', 'owner', 'source', 'stage', 'value', 'date', 'actions'],
        period: existing.filters?.period || 'this_month',
        source: existing.filters?.source || 'all',
        stage: existing.filters?.stage || 'all',
      });
    } else {
      setEditingSavedReport(null);
      setCustomReportForm({
        reportName: `Report — ${periodMeta.periodLabel || 'Current Period'}`,
        description: `Configured BD analytics snapshot for ${periodMeta.periodLabel || 'current period'}`,
        reportType: 'executive_summary',
        chartType: 'bar',
        comparisonPeriod: 'previous_period',
        selectedMetrics: ['totalLeads', 'openPipelineValue', 'wonRevenue', 'conversionRate', 'overdueFollowUps', 'targetAchievement'],
        selectedColumns: ['code', 'title', 'client', 'owner', 'source', 'stage', 'value', 'date', 'actions'],
        period,
        source: selectedSource,
        stage: selectedStage,
      });
    }
    setCustomizeModalOpen(true);
  };

  const handleSaveReportSubmit = async (e) => {
    e.preventDefault();
    if (!customReportForm.reportName.trim()) {
      alert('Please enter a valid report name.');
      return;
    }
    setSavingReport(true);
    try {
      const payload = {
        reportName: customReportForm.reportName,
        description: customReportForm.description,
        reportType: customReportForm.reportType,
        chartType: customReportForm.chartType,
        comparisonPeriod: customReportForm.comparisonPeriod,
        selectedMetrics: customReportForm.selectedMetrics,
        selectedColumns: customReportForm.selectedColumns,
        filters: {
          period: customReportForm.period,
          source: customReportForm.source,
          stage: customReportForm.stage,
          ownerId: selectedOwner !== 'all' ? selectedOwner : null,
          comparePeriod,
        },
      };

      if (editingSavedReport) {
        await apiClient.put(`/bd/reports/saved/${editingSavedReport._id}`, payload);
        setSyncNotice(`Report "${customReportForm.reportName}" updated successfully`);
      } else {
        await apiClient.post('/bd/reports/saved', payload);
        setSyncNotice(`Report "${customReportForm.reportName}" saved successfully`);
      }
      setCustomizeModalOpen(false);
      fetchSavedReports();
      setTimeout(() => setSyncNotice(''), 3000);
    } catch (err) {
      console.error('Failed to save report:', err);
      alert(err.response?.data?.message || 'Failed to save report configuration');
    } finally {
      setSavingReport(false);
    }
  };

  const handleApplySavedReport = (saved) => {
    if (saved.filters?.period) setPeriod(saved.filters.period);
    if (saved.filters?.source) setSelectedSource(saved.filters.source);
    if (saved.filters?.stage) setSelectedStage(saved.filters.stage);
    if (saved.filters?.ownerId) setSelectedOwner(saved.filters.ownerId);
    if (saved.filters?.comparePeriod !== undefined) setComparePeriod(saved.filters.comparePeriod);
    setSavedDrawerOpen(false);
    setSyncNotice(`Applied saved report: "${saved.reportName}"`);
    setTimeout(() => setSyncNotice(''), 3500);
  };

  const handleDuplicateSavedReport = async (id) => {
    try {
      await apiClient.post(`/bd/reports/saved/${id}/duplicate`);
      fetchSavedReports();
      setSyncNotice('Report duplicated successfully');
      setTimeout(() => setSyncNotice(''), 3000);
    } catch (err) {
      console.error('Failed to duplicate report:', err);
      alert(err.response?.data?.message || 'Failed to duplicate report');
    }
  };

  const handleArchiveSavedReport = async (id) => {
    try {
      await apiClient.patch(`/bd/reports/saved/${id}/archive`);
      fetchSavedReports();
      setSyncNotice('Report archived');
      setTimeout(() => setSyncNotice(''), 3000);
    } catch (err) {
      console.error('Failed to archive report:', err);
    }
  };

  const handleRestoreSavedReport = async (id) => {
    try {
      await apiClient.patch(`/bd/reports/saved/${id}/restore`);
      fetchSavedReports();
      setSyncNotice('Report restored to active list');
      setTimeout(() => setSyncNotice(''), 3000);
    } catch (err) {
      console.error('Failed to restore report:', err);
    }
  };

  const handleDeleteSavedReport = async (id) => {
    if (!window.confirm('Are you sure you want to permanently delete this saved report?')) return;
    try {
      await apiClient.delete(`/bd/reports/saved/${id}`);
      fetchSavedReports();
      setSyncNotice('Report deleted permanently');
      setTimeout(() => setSyncNotice(''), 3000);
    } catch (err) {
      console.error('Failed to delete report:', err);
      alert(err.response?.data?.message || 'Failed to delete report');
    }
  };

  // ── 5. Export Handlers (CSV, Excel, PDF) ───────────────────────────────────
  const getExportRows = () => {
    if (tableTab === 'employees') {
      return (charts.employeePerformance || []).map((emp) => ({
        'Employee Name': sanitizeSpreadsheetCell(emp.name),
        Email: sanitizeSpreadsheetCell(emp.email),
        Designation: sanitizeSpreadsheetCell(emp.designation),
        'Leads Managed': emp.leadsManaged,
        'Deals Won': emp.dealsWon,
        'Won Revenue (INR)': emp.wonRevenue,
        'Target Quota (INR)': emp.targetRevenue || 'Not Set',
        'Achievement %': emp.achievementPct !== null ? `${emp.achievementPct}%` : 'N/A',
        'Overdue Follow-ups': emp.overdueFollowUps,
        Status: emp.status,
      }));
    }
    if (tableTab === 'leads') {
      return tableRecords.map((r) => ({
        'Lead Code': sanitizeSpreadsheetCell(r.code),
        'Lead Name': sanitizeSpreadsheetCell(r.title),
        Company: sanitizeSpreadsheetCell(r.client),
        Owner: sanitizeSpreadsheetCell(r.owner),
        Source: sanitizeSpreadsheetCell(r.source),
        Status: sanitizeSpreadsheetCell(r.stage),
        'Created Date': formatDate(r.date),
      }));
    }
    if (tableTab === 'activities') {
      return tableRecords.map((r) => ({
        'Activity Type': sanitizeSpreadsheetCell(r.code),
        Subject: sanitizeSpreadsheetCell(r.title),
        'Client / Lead': sanitizeSpreadsheetCell(r.client),
        'Assigned To': sanitizeSpreadsheetCell(r.owner),
        Status: sanitizeSpreadsheetCell(r.stage),
        'Due Date': formatDate(r.date),
      }));
    }
    if (tableTab === 'won_lost') {
      return tableRecords.map((r) => ({
        'Deal ID': sanitizeSpreadsheetCell(r.code),
        Title: sanitizeSpreadsheetCell(r.title),
        Client: sanitizeSpreadsheetCell(r.client),
        Owner: sanitizeSpreadsheetCell(r.owner),
        Outcome: sanitizeSpreadsheetCell(r.stage),
        'Contract Value (INR)': r.value,
        'Closed Date': formatDate(r.date),
      }));
    }
    return tableRecords.map((r) => ({
      'Deal ID': sanitizeSpreadsheetCell(r.code),
      Title: sanitizeSpreadsheetCell(r.title),
      Client: sanitizeSpreadsheetCell(r.client),
      Owner: sanitizeSpreadsheetCell(r.owner),
      Stage: sanitizeSpreadsheetCell(r.stage),
      'Value (INR)': r.value,
      'Expected Close': formatDate(r.expectedCloseDate || r.date),
    }));
  };

  const handleExportCSV = () => {
    const rows = getExportRows();
    if (!rows.length) {
      alert('No records available to export.');
      return;
    }
    const headers = Object.keys(rows[0]);
    const csvContent = [
      headers.join(','),
      ...rows.map((row) =>
        headers
          .map((h) => {
            const cell = row[h] === undefined || row[h] === null ? '' : String(row[h]);
            return `"${cell.replace(/"/g, '""')}"`;
          })
          .join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `BD_Report_${tableTab}_${period}_${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setExportMenuOpen(false);
  };

  const handleExportExcel = () => {
    const rows = getExportRows();
    if (!rows.length) {
      alert('No records available to export.');
      return;
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    const wb = XLSX.utils.book_new();

    // Summary Sheet
    const summaryRows = [
      { Metric: 'Reporting Period', Value: periodMeta.periodLabel || period },
      { Metric: 'Selected Owner', Value: selectedOwner },
      { Metric: 'Selected Source', Value: selectedSource },
      { Metric: 'Selected Stage', Value: selectedStage },
      { Metric: 'Total Leads', Value: kpis.totalLeads?.value || 0 },
      { Metric: 'Open Pipeline Value (INR)', Value: kpis.openPipelineValue?.value || 0 },
      { Metric: 'Won Revenue (INR)', Value: kpis.wonRevenue?.value || 0 },
      { Metric: 'Lead-to-Won Conversion', Value: `${kpis.conversionRate?.value || 0}%` },
      { Metric: 'Overdue Follow-ups', Value: kpis.overdueFollowUps?.value || 0 },
      { Metric: 'Target Achievement', Value: kpis.targetAchievement?.achievementPct ? `${kpis.targetAchievement.achievementPct}%` : 'No Target Set' },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

    // Detailed Data Sheet
    const wsData = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, wsData, `${tableTab.toUpperCase()} Data`);

    XLSX.writeFile(wb, `BD_Report_${tableTab}_${period}_${dateStamp}.xlsx`);
    setExportMenuOpen(false);
  };

  const handleExportPDF = () => {
    const rows = getExportRows();
    if (!rows.length) {
      alert('No records available to export.');
      return;
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    // Header Branding
    doc.setFillColor(15, 23, 42); // Navy
    doc.rect(0, 0, 210, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('ASHA SM TECHNOLOGIES — BUSINESS DEVELOPMENT', 14, 11);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Reports & Commercial Analytics — Generated on ${dateStamp}`, 14, 18);

    // Meta Box
    doc.setTextColor(51, 65, 85);
    doc.setFontSize(8.5);
    doc.text(`Period: ${periodMeta.periodLabel || period}`, 14, 32);
    doc.text(`Owner: ${selectedOwner === 'all' ? 'All Team Members' : selectedOwner}`, 70, 32);
    doc.text(`Source: ${selectedSource} | Stage: ${selectedStage}`, 140, 32);

    // KPIs Table Box
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.rect(14, 36, 182, 22, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('TOTAL LEADS', 18, 42);
    doc.text('OPEN PIPELINE', 52, 42);
    doc.text('WON REVENUE', 90, 42);
    doc.text('CONVERSION', 130, 42);
    doc.text('OVERDUE ACT.', 165, 42);

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(String(kpis.totalLeads?.value || 0), 18, 51);
    doc.text(formatShortINR(kpis.openPipelineValue?.value || 0), 52, 51);
    doc.setTextColor(22, 163, 74);
    doc.text(formatShortINR(kpis.wonRevenue?.value || 0), 90, 51);
    doc.setTextColor(124, 58, 237);
    doc.text(`${kpis.conversionRate?.value || 0}%`, 130, 51);
    doc.setTextColor(220, 38, 38);
    doc.text(String(kpis.overdueFollowUps?.value || 0), 165, 51);

    // Records Section
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(`${tableTab.toUpperCase()} RECORDS (${rows.length} exported)`, 14, 68);

    let y = 74;
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('CODE', 14, y);
    doc.text('TITLE / NAME', 40, y);
    doc.text('CLIENT', 90, y);
    doc.text('STAGE / STATUS', 135, y);
    doc.text('VALUE', 180, y);
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.line(14, y, 196, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);

    rows.slice(0, 35).forEach((item) => {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
      const code = item['Deal ID'] || item['Lead Code'] || item['Activity Type'] || item['Employee Name'] || item.ID || '';
      const title = String(item.Title || item['Lead Name'] || item.Subject || item.Email || '').substring(0, 24);
      const client = String(item.Client || item.Company || item['Client / Lead'] || item.Designation || '').substring(0, 22);
      const stage = item.Stage || item.Status || item.Outcome || '';
      const val = item['Value (INR)'] !== undefined ? formatShortINR(item['Value (INR)']) :
                  item['Contract Value (INR)'] !== undefined ? formatShortINR(item['Contract Value (INR)']) :
                  item['Won Revenue (INR)'] !== undefined ? formatShortINR(item['Won Revenue (INR)']) :
                  String(item['Achievement %'] || item['Due Date'] || item['Created Date'] || '');

      doc.text(String(code).substring(0, 12), 14, y);
      doc.text(title, 40, y);
      doc.text(client, 90, y);
      doc.text(String(stage).substring(0, 18), 135, y);
      doc.text(val, 180, y);
      y += 5.5;
    });

    if (rows.length > 35) {
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`... and ${rows.length - 35} more records (use Excel or CSV for complete table archive).`, 14, y + 2);
    }

    doc.save(`BD_Report_${tableTab}_${period}_${dateStamp}.pdf`);
    setExportMenuOpen(false);
  };

  // ── Render Helpers ─────────────────────────────────────────────────────────
  const maxTimelineRevenue = useMemo(() => {
    const list = charts.salesPerformanceTimeline || [];
    return Math.max(...list.map((m) => Math.max(m.wonRevenue || 0, m.pipelineValue || 0)), 100000);
  }, [charts.salesPerformanceTimeline]);

  return (
    <div className="bdr-workspace">
      {/* ── 1. Page Header & Reporting Toolbar ────────────────────────────── */}
      <div className="bdr-header-card">
        <div className="bdr-header-top">
          <div className="bdr-title-group">
            <h1 className="bdr-title">
              <span>📊</span> Reports & Analytics
              <span className="bdr-title-badge">Atlas Live BI</span>
            </h1>
            <p className="bdr-subtitle">
              Business performance, sales pipeline, conversion, and team effectiveness
            </p>
          </div>

          <div className="bdr-header-quick-actions">
            {syncNotice && (
              <span className="bdr-badge bdr-badge-green" style={{ animation: 'bdrFadeIn 0.2s' }}>
                ✓ {syncNotice}
              </span>
            )}
            <button
              type="button"
              className="bdr-btn bdr-btn-primary"
              onClick={fetchReportsData}
              disabled={loading}
              title="Re-aggregate current data from Atlas"
            >
              {loading ? '🔄 Syncing...' : '🔄 Refresh Data'}
            </button>
          </div>
        </div>

        {/* Action Toolbar with Direct Working Controls */}
        <div className="bdr-toolbar">
          <div className="bdr-toolbar-left">
            {/* Reporting Period */}
            <div className="bdr-filter-control">
              <label>Period:</label>
              <select value={period} onChange={(e) => setPeriod(e.target.value)}>
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="this_quarter">This Quarter</option>
                <option value="this_year">This Year</option>
                <option value="all">All Time</option>
                <option value="custom">Custom Range...</option>
              </select>
            </div>

            {/* Custom Date Pickers */}
            {period === 'custom' && (
              <div className="bdr-filter-control">
                <label>From:</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <label style={{ marginLeft: '4px' }}>To:</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            )}

            {/* Owner / Employee */}
            <div className="bdr-filter-control">
              <label>Owner:</label>
              <select value={selectedOwner} onChange={(e) => setSelectedOwner(e.target.value)}>
                <option value="all">All Team Members</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name || emp.email}
                  </option>
                ))}
              </select>
            </div>

            {/* Lead Source */}
            <div className="bdr-filter-control">
              <label>Source:</label>
              <select value={selectedSource} onChange={(e) => setSelectedSource(e.target.value)}>
                <option value="all">All Sources</option>
                {availableSources.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Opportunity Stage */}
            <div className="bdr-filter-control">
              <label>Stage:</label>
              <select value={selectedStage} onChange={(e) => setSelectedStage(e.target.value)}>
                <option value="all">All Stages</option>
                {availableStages.map((stg) => (
                  <option key={stg} value={stg}>
                    {stg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bdr-toolbar-right">
            <button
              type="button"
              className="bdr-btn bdr-btn-secondary"
              onClick={() => setSavedDrawerOpen(true)}
              title="Open Saved Report Configurations"
            >
              📂 Saved Reports ({savedReports.length})
            </button>

            <button
              type="button"
              className="bdr-btn bdr-btn-secondary"
              onClick={() => handleOpenCustomizeModal(null)}
              title="Customize & Save Current Report View"
            >
              💾 Save / Customize
            </button>

            <button
              type="button"
              className="bdr-btn bdr-btn-secondary"
              onClick={() => setDefinitionsModalOpen(true)}
              title="View KPI Metric Formulas & Definitions"
            >
              ℹ️ Metric Guide
            </button>

            {/* Compare Periods Toggle */}
            <button
              type="button"
              className={`bdr-btn bdr-btn-secondary ${comparePeriod ? 'active' : ''}`}
              onClick={() => setComparePeriod(!comparePeriod)}
              title="Compare performance against equivalent prior period"
            >
              ⚖️ {comparePeriod ? 'Prior Period' : 'Compare Period'}
            </button>

            {/* Export Dropdown */}
            <div className="bdr-dropdown-wrapper" ref={exportDropdownRef}>
              <button
                type="button"
                className="bdr-btn bdr-btn-secondary"
                onClick={() => setExportMenuOpen(!exportMenuOpen)}
                title="Export report in various formats"
              >
                📥 Export ▾
              </button>
              {exportMenuOpen && (
                <div className="bdr-dropdown-menu">
                  <button type="button" className="bdr-dropdown-item" onClick={handleExportCSV}>
                    📄 Export as CSV
                  </button>
                  <button type="button" className="bdr-dropdown-item" onClick={handleExportExcel}>
                    📊 Export as Excel (.xlsx)
                  </button>
                  <button type="button" className="bdr-dropdown-item" onClick={handleExportPDF}>
                    📑 Export as PDF (.pdf)
                  </button>
                </div>
              )}
            </div>

            {/* Reset All Filters */}
            <button
              type="button"
              className="bdr-btn bdr-btn-secondary"
              onClick={handleResetFilters}
              title="Reset all filters, dates, and search back to defaults"
            >
              🔄 Reset
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="bdr-alert-banner error">
          <span>⚠️ {error}</span>
          <button type="button" className="bdr-btn bdr-btn-sm bdr-btn-secondary" onClick={fetchReportsData}>
            Retry Request
          </button>
        </div>
      )}

      {/* ── 2. Six Dynamic KPI Indicators ─────────────────────────────────── */}
      <div className="bdr-kpis-grid">
        {/* KPI 1 — Total Leads */}
        <div
          className="bdr-kpi-card"
          onClick={() => {
            setTableTab('leads');
            const el = document.getElementById('bdr-records-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <div className="bdr-kpi-head">
            <span className="bdr-kpi-label">Total Leads</span>
            {comparePeriod && (
              <span className={`bdr-kpi-trend ${kpis.totalLeads?.trendPct >= 0 ? 'positive' : 'negative'}`}>
                {kpis.totalLeads?.trendPct >= 0 ? '▲ +' : '▼ '}
                {kpis.totalLeads?.trendPct || 0}%
              </span>
            )}
          </div>
          <div className="bdr-kpi-body">
            <div className="bdr-kpi-value">{kpis.totalLeads?.value || 0}</div>
            <div className="bdr-kpi-sub">
              {comparePeriod ? `vs ${kpis.totalLeads?.prevValue || 0} in prior period` : 'Prospective opportunities created'}
            </div>
          </div>
          <div className="bdr-kpi-footer">
            <button type="button" className="bdr-kpi-btn-details">
              View Leads ➔
            </button>
          </div>
        </div>

        {/* KPI 2 — Open Pipeline Value */}
        <div
          className="bdr-kpi-card bdr-kpi-highlight"
          onClick={() => {
            setTableTab('deals');
            const el = document.getElementById('bdr-records-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <div className="bdr-kpi-head">
            <span className="bdr-kpi-label">Open Pipeline Value</span>
            {comparePeriod && (
              <span className={`bdr-kpi-trend ${kpis.openPipelineValue?.trendPct >= 0 ? 'positive' : 'negative'}`}>
                {kpis.openPipelineValue?.trendPct >= 0 ? '▲ +' : '▼ '}
                {kpis.openPipelineValue?.trendPct || 0}%
              </span>
            )}
          </div>
          <div className="bdr-kpi-body">
            <div className="bdr-kpi-value" style={{ color: '#2563eb' }}>
              {formatShortINR(kpis.openPipelineValue?.value || 0)}
            </div>
            <div className="bdr-kpi-sub">
              {kpis.openPipelineValue?.dealCount || 0} open active opportunities
            </div>
          </div>
          <div className="bdr-kpi-footer">
            <button type="button" className="bdr-kpi-btn-details">
              View Pipeline ➔
            </button>
          </div>
        </div>

        {/* KPI 3 — Won Revenue */}
        <div
          className="bdr-kpi-card"
          onClick={() => {
            setTableTab('won_lost');
            const el = document.getElementById('bdr-records-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <div className="bdr-kpi-head">
            <span className="bdr-kpi-label">Won Revenue</span>
            {comparePeriod && (
              <span className={`bdr-kpi-trend ${kpis.wonRevenue?.trendPct >= 0 ? 'positive' : 'negative'}`}>
                {kpis.wonRevenue?.trendPct >= 0 ? '▲ +' : '▼ '}
                {kpis.wonRevenue?.trendPct || 0}%
              </span>
            )}
          </div>
          <div className="bdr-kpi-body">
            <div className="bdr-kpi-value" style={{ color: '#16a34a' }}>
              {formatShortINR(kpis.wonRevenue?.value || 0)}
            </div>
            <div className="bdr-kpi-sub">{kpis.wonRevenue?.wonCount || 0} contracts marked as Won</div>
          </div>
          <div className="bdr-kpi-footer">
            <button type="button" className="bdr-kpi-btn-details">
              View Won Deals ➔
            </button>
          </div>
        </div>

        {/* KPI 4 — Lead-to-Won Conversion */}
        <div
          className="bdr-kpi-card"
          onClick={() => {
            setTableTab('won_lost');
            const el = document.getElementById('bdr-records-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <div className="bdr-kpi-head">
            <span className="bdr-kpi-label">Conversion Rate</span>
            {comparePeriod && (
              <span className={`bdr-kpi-trend ${kpis.conversionRate?.trendDelta >= 0 ? 'positive' : 'negative'}`}>
                {kpis.conversionRate?.trendDelta >= 0 ? '▲ +' : '▼ '}
                {kpis.conversionRate?.trendDelta || 0}%
              </span>
            )}
          </div>
          <div className="bdr-kpi-body">
            <div className="bdr-kpi-value" style={{ color: '#7c3aed' }}>
              {kpis.conversionRate?.value || 0}%
            </div>
            <div className="bdr-kpi-sub">
              {kpis.wonRevenue?.wonCount || 0} won / {kpis.totalLeads?.value || 0} leads cohort
            </div>
          </div>
          <div className="bdr-kpi-footer">
            <button type="button" className="bdr-kpi-btn-details">
              Conversion Cohort ➔
            </button>
          </div>
        </div>

        {/* KPI 5 — Overdue Follow-ups */}
        <div
          className="bdr-kpi-card"
          onClick={() => {
            setTableTab('activities');
            const el = document.getElementById('bdr-records-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <div className="bdr-kpi-head">
            <span className="bdr-kpi-label">Overdue Follow-ups</span>
            <span className="bdr-kpi-trend negative">
              {kpis.overdueFollowUps?.value || 0} Overdue
            </span>
          </div>
          <div className="bdr-kpi-body">
            <div className="bdr-kpi-value" style={{ color: '#dc2626' }}>
              {kpis.overdueFollowUps?.value || 0}
            </div>
            <div className="bdr-kpi-sub">
              {kpis.overdueFollowUps?.completedCount || 0} completed / {kpis.overdueFollowUps?.totalScheduled || 0} scheduled
            </div>
          </div>
          <div className="bdr-kpi-footer">
            <button type="button" className="bdr-kpi-btn-details">
              Resolve Follow-ups ➔
            </button>
          </div>
        </div>

        {/* KPI 6 — Target Achievement */}
        <div
          className="bdr-kpi-card"
          onClick={() => {
            setTableTab('employees');
            const el = document.getElementById('bdr-records-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <div className="bdr-kpi-head">
            <span className="bdr-kpi-label">Target Achievement</span>
            {kpis.targetAchievement?.hasTarget ? (
              <span className={`bdr-kpi-trend ${kpis.targetAchievement?.achievementPct >= 100 ? 'positive' : 'neutral'}`}>
                {kpis.targetAchievement?.achievementPct}% Attained
              </span>
            ) : (
              <span className="bdr-kpi-trend neutral">No Quota Set</span>
            )}
          </div>
          <div className="bdr-kpi-body">
            <div className="bdr-kpi-value" style={{ color: kpis.targetAchievement?.achievementPct >= 100 ? '#16a34a' : '#0f172a' }}>
              {kpis.targetAchievement?.hasTarget ? `${kpis.targetAchievement.achievementPct}%` : 'Unassigned'}
            </div>
            <div className="bdr-kpi-sub">
              {kpis.targetAchievement?.hasTarget
                ? `${formatShortINR(kpis.targetAchievement.actualRevenue)} of ${formatShortINR(kpis.targetAchievement.targetRevenue)} quota`
                : 'Configure in BD Targets master'}
            </div>
          </div>
          <div className="bdr-kpi-footer">
            <button type="button" className="bdr-kpi-btn-details">
              Team Targets ➔
            </button>
          </div>
        </div>
      </div>

      {/* ── 3. Interactive Analytics & Visualizations ──────────────────────── */}
      <div className="bdr-charts-grid">
        {/* Chart A: Sales Performance Over Time */}
        <div className="bdr-card">
          <div className="bdr-card-header">
            <div>
              <h3 className="bdr-card-title">📈 Sales Performance & Revenue Trend</h3>
              <span className="bdr-card-meta">Closed won contract revenue and open pipeline added over time</span>
            </div>
            <div className="bdr-card-actions">
              <span className="bdr-badge bdr-badge-blue">Monthly Timeline</span>
            </div>
          </div>

          <div className="bdr-chart-container" style={{ height: '260px' }}>
            {(!charts.salesPerformanceTimeline || charts.salesPerformanceTimeline.length === 0) ? (
              <div className="bdr-empty-state">No sales trend records available for this period.</div>
            ) : (
              <svg width="100%" height="220" viewBox="0 0 600 220" style={{ overflow: 'visible' }}>
                {/* Horizontal Grid lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
                  const y = 180 - pct * 150;
                  return (
                    <g key={idx}>
                      <line x1="30" y1={y} x2="580" y2={y} stroke="#f1f5f9" strokeWidth="1" />
                      <text x="25" y={y + 3} fill="#94a3b8" fontSize="9" textAnchor="end">
                        {formatShortINR(maxTimelineRevenue * pct)}
                      </text>
                    </g>
                  );
                })}

                {/* Bars & Points */}
                {charts.salesPerformanceTimeline.map((item, idx) => {
                  const x = 50 + idx * 44;
                  const barH = (item.wonRevenue / maxTimelineRevenue) * 150;
                  const pipeH = (item.pipelineValue / maxTimelineRevenue) * 150;
                  const barY = 180 - barH;
                  const pipeY = 180 - pipeH;

                  return (
                    <g
                      key={idx}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() =>
                        setHoveredChartPoint({
                          x,
                          y: barY,
                          title: item.label,
                          text: `Won: ${formatINR(item.wonRevenue)} (${item.wonDeals} deals) | Pipeline: ${formatINR(item.pipelineValue)}`,
                        })
                      }
                      onMouseLeave={() => setHoveredChartPoint(null)}
                      onClick={() => {
                        setTableTab('deals');
                        setTableSearch(item.label);
                      }}
                    >
                      {/* Won Revenue Bar */}
                      <rect
                        x={x - 10}
                        y={barY}
                        width="9"
                        height={Math.max(barH, 3)}
                        rx="3"
                        fill="#10b981"
                        opacity={hoveredChartPoint?.title === item.label ? '1' : '0.85'}
                      />
                      {/* Open Pipeline Bar */}
                      <rect
                        x={x + 1}
                        y={pipeY}
                        width="9"
                        height={Math.max(pipeH, 3)}
                        rx="3"
                        fill="#3b82f6"
                        opacity={hoveredChartPoint?.title === item.label ? '1' : '0.85'}
                      />
                      {/* X Label */}
                      <text x={x} y="198" fill="#64748b" fontSize="8" textAnchor="middle">
                        {item.label.split(' ')[0]}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}

            {/* Hover Tooltip */}
            {hoveredChartPoint && (
              <div
                className="bdr-chart-tooltip"
                style={{
                  left: `${(hoveredChartPoint.x / 600) * 100}%`,
                  top: `${Math.max(hoveredChartPoint.y, 20)}px`,
                }}
              >
                <strong>{hoveredChartPoint.title}</strong>
                <div>{hoveredChartPoint.text}</div>
              </div>
            )}
          </div>

          <div className="bdr-chart-legend">
            <div className="bdr-legend-item">
              <span className="bdr-legend-color" style={{ background: '#10b981' }} />
              <span>Won Contract Revenue</span>
            </div>
            <div className="bdr-legend-item">
              <span className="bdr-legend-color" style={{ background: '#3b82f6' }} />
              <span>Open Pipeline Added</span>
            </div>
          </div>
        </div>

        {/* Chart B: Opportunity Pipeline Stage Distribution */}
        <div className="bdr-card">
          <div className="bdr-card-header">
            <div>
              <h3 className="bdr-card-title">🎯 Opportunity Pipeline Velocity</h3>
              <span className="bdr-card-meta">Deal concentration and commercial volume across sales stages</span>
            </div>
            <div className="bdr-card-actions">
              <span className="bdr-badge bdr-badge-blue">
                {charts.pipelineDistribution ? charts.pipelineDistribution.reduce((acc, s) => acc + s.count, 0) : 0} Opportunities
              </span>
            </div>
          </div>

          <div className="bdr-funnel-list">
            {(!charts.pipelineDistribution || charts.pipelineDistribution.length === 0) ? (
              <div className="bdr-empty-state">No pipeline stage data found.</div>
            ) : (
              charts.pipelineDistribution.map((stg) => {
                const stageColors = {
                  Identified: '#64748b',
                  Discussion: '#0284c7',
                  Proposal: '#8b5cf6',
                  Quotation: '#ec4899',
                  Negotiation: '#f59e0b',
                  Won: '#16a34a',
                  Lost: '#ef4444',
                };
                const color = stageColors[stg.stage] || '#3b82f6';

                return (
                  <div
                    key={stg.stage}
                    className="bdr-funnel-row"
                    onClick={() => {
                      setSelectedStage(stg.stage);
                      setTableTab('deals');
                    }}
                    title={`Click to filter table by stage "${stg.stage}"`}
                  >
                    <div className="bdr-funnel-labels">
                      <span className="bdr-funnel-stage">
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color }} />
                        {stg.stage}
                      </span>
                      <span className="bdr-funnel-count">
                        {stg.count} deals • {formatINR(stg.totalValue)} ({stg.percentage}%)
                      </span>
                    </div>
                    <div className="bdr-funnel-bar-track">
                      <div
                        className="bdr-funnel-bar-fill"
                        style={{
                          width: `${Math.max(stg.percentage, stg.count > 0 ? 4 : 0)}%`,
                          background: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Chart C: Lead Source Effectiveness */}
        <div className="bdr-card">
          <div className="bdr-card-header">
            <div>
              <h3 className="bdr-card-title">🌐 Lead Source Effectiveness & Conversion</h3>
              <span className="bdr-card-meta">Leads, qualified accounts, and conversion yield per channel</span>
            </div>
          </div>

          <div className="bdr-source-grid">
            {(!charts.sourceEffectiveness || charts.sourceEffectiveness.length === 0) ? (
              <div className="bdr-empty-state">No source records available.</div>
            ) : (
              charts.sourceEffectiveness.map((item) => (
                <div
                  key={item.source}
                  className="bdr-source-item"
                  onClick={() => {
                    setSelectedSource(item.source);
                    setTableTab('leads');
                  }}
                  title={`Click to filter leads by source: ${item.source}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.2rem' }}>
                    <span style={{ fontWeight: '600', color: '#1e293b' }}>{item.source}</span>
                    <span style={{ color: '#475569' }}>
                      <strong>{item.totalLeads}</strong> leads • <strong>{item.qualifiedLeads}</strong> qualified • <strong>{item.wonLeads}</strong> won ({item.conversionRate}%)
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(item.percentageOfTotal, 3))}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #2563eb, #38bdf8)',
                        borderRadius: '999px',
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chart D: Won vs Lost Analysis & Lost Reasons */}
        <div className="bdr-card">
          <div className="bdr-card-header">
            <div>
              <h3 className="bdr-card-title">⚖️ Win / Loss Ratio & Lost Reasons</h3>
              <span className="bdr-card-meta">Outcome distribution and commercial objection analysis</span>
            </div>
            <div className="bdr-card-actions">
              <span className="bdr-badge bdr-badge-green">
                Win Rate: {charts.winLossAnalysis?.winRate || 0}%
              </span>
            </div>
          </div>

          {/* Three Summary Boxes */}
          <div className="bdr-winloss-stats">
            <div className="bdr-winloss-box won">
              <div className="bdr-winloss-title">Won Contracts</div>
              <div className="bdr-winloss-val" style={{ color: '#16a34a' }}>
                {charts.winLossAnalysis?.wonCount || 0}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#15803d' }}>
                {formatShortINR(charts.winLossAnalysis?.wonValue || 0)}
              </div>
            </div>

            <div className="bdr-winloss-box lost">
              <div className="bdr-winloss-title">Lost Deals</div>
              <div className="bdr-winloss-val" style={{ color: '#dc2626' }}>
                {charts.winLossAnalysis?.lostCount || 0}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#b91c1c' }}>
                {formatShortINR(charts.winLossAnalysis?.lostValue || 0)}
              </div>
            </div>

            <div className="bdr-winloss-box rate">
              <div className="bdr-winloss-title">Documented Win Rate</div>
              <div className="bdr-winloss-val" style={{ color: '#2563eb' }}>
                {charts.winLossAnalysis?.winRate || 0}%
              </div>
              <div style={{ fontSize: '0.72rem', color: '#1d4ed8' }}>
                Won / Total Decided
              </div>
            </div>
          </div>

          {/* Lost Reasons Breakdown */}
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: '650', color: '#475569', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
              Documented Lost Reasons & Objections:
            </div>
            {(!charts.winLossAnalysis?.lostReasons || charts.winLossAnalysis.lostReasons.length === 0) ? (
              <div style={{ color: '#16a34a', fontSize: '0.825rem', background: '#f0fdf4', padding: '0.6rem 0.8rem', borderRadius: '6px' }}>
                🎉 No lost reasons registered in this reporting window.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {charts.winLossAnalysis.lostReasons.map((lr) => (
                  <div key={lr.reason}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.15rem' }}>
                      <span style={{ fontWeight: '500', color: '#334155' }}>{lr.reason}</span>
                      <span style={{ fontWeight: '600', color: '#ef4444' }}>
                        {lr.count} lost ({lr.pct}%) • {formatINR(lr.lostValue)}
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: '#fee2e2', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(lr.pct, 4)}%`, height: '100%', background: '#ef4444', borderRadius: '999px' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── 4. Actionable Insights & Exceptions ("Attention Required") ─────── */}
      {/* ── 4. Operational Health Status Strip ───────────────────────────── */}
      <div className="bdr-health-strip">
        <div className="bdr-health-info">
          <span className="bdr-health-badge">
            <span
              className="bdr-health-dot"
              style={{ background: totalExceptionsCount > 0 ? '#f59e0b' : '#10b981' }}
            />
            Operational Health
          </span>
          <span className="bdr-health-summary">
            {totalExceptionsCount === 0 ? (
              <span className="bdr-health-ok">✓ All operations healthy — 0 overdue items</span>
            ) : (
              <span>{totalExceptionsCount} operational items requiring attention</span>
            )}
          </span>
        </div>

        <div className="bdr-health-chips">
          <button
            type="button"
            className={`bdr-health-chip ${overdueFollowUpsCount > 0 ? 'urgent' : 'good'}`}
            onClick={() => {
              setTableTab('activities');
              const el = document.getElementById('bdr-records-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            title="View overdue follow-ups"
          >
            <span className="bdr-chip-count">{overdueFollowUpsCount}</span>
            <span className="bdr-chip-label">Overdue Follow-ups</span>
          </button>

          <button
            type="button"
            className={`bdr-health-chip ${stalledDealsCount > 0 ? 'warning' : 'good'}`}
            onClick={() => {
              setTableTab('deals');
              const el = document.getElementById('bdr-records-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            title="View stalled opportunities"
          >
            <span className="bdr-chip-count">{stalledDealsCount}</span>
            <span className="bdr-chip-label">Stalled Deals</span>
          </button>

          <button
            type="button"
            className={`bdr-health-chip ${pendingHandoversCount > 0 ? 'info' : 'good'}`}
            onClick={() => {
              setTableTab('deals');
              const el = document.getElementById('bdr-records-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            title="View pending handovers & actions"
          >
            <span className="bdr-chip-count">{pendingHandoversCount}</span>
            <span className="bdr-chip-label">Pending Handovers</span>
          </button>
        </div>
      </div>

      {/* ── 5. Detailed Report Table ───────────────────────────────────────── */}
      <div className="bdr-table-card" id="bdr-records-section">
        {/* Table View Tab Switcher */}
        <div className="bdr-table-nav">
          <div className="bdr-table-tabs">
            <button
              type="button"
              className={`bdr-tab-btn ${tableTab === 'deals' ? 'active' : ''}`}
              onClick={() => {
                setTableTab('deals');
                setTablePage(1);
              }}
            >
              💼 Deals & Opportunities ({tableTab === 'deals' ? totalRecords : '...'})
            </button>
            <button
              type="button"
              className={`bdr-tab-btn ${tableTab === 'leads' ? 'active' : ''}`}
              onClick={() => {
                setTableTab('leads');
                setTablePage(1);
              }}
            >
              👥 Leads Pipeline ({tableTab === 'leads' ? totalRecords : '...'})
            </button>
            <button
              type="button"
              className={`bdr-tab-btn ${tableTab === 'employees' ? 'active' : ''}`}
              onClick={() => setTableTab('employees')}
            >
              🏆 Team Performance ({charts.employeePerformance?.length || 0})
            </button>
            <button
              type="button"
              className={`bdr-tab-btn ${tableTab === 'activities' ? 'active' : ''}`}
              onClick={() => {
                setTableTab('activities');
                setTablePage(1);
              }}
            >
              📞 Activities & Follow-ups ({tableTab === 'activities' ? totalRecords : '...'})
            </button>
            <button
              type="button"
              className={`bdr-tab-btn ${tableTab === 'won_lost' ? 'active' : ''}`}
              onClick={() => {
                setTableTab('won_lost');
                setTablePage(1);
              }}
            >
              🏁 Won vs Lost Deals ({tableTab === 'won_lost' ? totalRecords : '...'})
            </button>
          </div>

          {/* Search Control */}
          <div className="bdr-table-search-bar">
            {tableTab !== 'employees' && (
              <div className="bdr-search-input">
                <span>🔍</span>
                <input
                  type="text"
                  placeholder="Search records..."
                  value={tableSearch}
                  onChange={(e) => {
                    setTableSearch(e.target.value);
                    setTablePage(1);
                  }}
                />
                {tableSearch && (
                  <button
                    type="button"
                    className="bdr-search-clear-btn"
                    onClick={() => setTableSearch('')}
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Table Content ── */}
        <div className="bdr-table-wrap">
          {tableLoading ? (
            <div className="bdr-loading-state">
              <div className="bdr-spinner" />
              <span>Fetching report records from MongoDB Atlas...</span>
            </div>
          ) : tableTab === 'employees' ? (
            /* 1. Employee Performance Table */
            <table className="bdr-table">
              <thead>
                <tr>
                  <th className="bdr-col-emp-name">Employee / Owner</th>
                  <th className="bdr-col-emp-desig">Designation</th>
                  <th className="bdr-col-emp-num">Leads</th>
                  <th className="bdr-col-emp-num">Won Deals</th>
                  <th className="bdr-col-emp-rev">Won Revenue</th>
                  <th className="bdr-col-emp-quota">Assigned Quota</th>
                  <th className="bdr-col-emp-achieve">Achievement %</th>
                  <th className="bdr-col-emp-status">Status</th>
                  <th className="bdr-col-emp-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {(!charts.employeePerformance || charts.employeePerformance.length === 0) ? (
                  <tr>
                    <td colSpan="9" className="bdr-empty-cell">
                      <div className="bdr-empty-compact">
                        <span className="bdr-empty-dot" />
                        <span>No team performance records found for this period.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  charts.employeePerformance.map((emp) => (
                    <tr key={emp.id} className="bdr-row-hover">
                      <td className="bdr-col-emp-name">
                        <strong className="bdr-cell-truncate">{emp.name}</strong>
                        <div className="bdr-cell-truncate" style={{ fontSize: '0.72rem', color: '#64748b' }}>{emp.email}</div>
                      </td>
                      <td className="bdr-col-emp-desig">
                        <span className="bdr-cell-truncate">{emp.designation}</span>
                      </td>
                      <td className="bdr-col-emp-num"><strong>{emp.leadsManaged}</strong></td>
                      <td className="bdr-col-emp-num"><strong>{emp.dealsWon}</strong></td>
                      <td className="bdr-col-emp-rev"><strong style={{ color: '#16a34a' }}>{formatINR(emp.wonRevenue)}</strong></td>
                      <td className="bdr-col-emp-quota">{emp.hasTarget ? formatINR(emp.targetRevenue) : <span style={{ color: '#94a3b8' }}>No Quota</span>}</td>
                      <td className="bdr-col-emp-achieve">
                        {emp.achievementPct !== null ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                            <strong style={{ color: emp.achievementPct >= 100 ? '#16a34a' : '#2563eb' }}>
                              {emp.achievementPct}%
                            </strong>
                            <div style={{ width: '40px', height: '6px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                              <div
                                style={{
                                  width: `${Math.min(emp.achievementPct, 100)}%`,
                                  height: '100%',
                                  background: emp.achievementPct >= 100 ? '#16a34a' : '#2563eb',
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>N/A</span>
                        )}
                      </td>
                      <td className="bdr-col-emp-status">
                        <span
                          className={`bdr-badge ${
                            emp.status === 'Achieved'
                              ? 'bdr-badge-green'
                              : emp.status === 'On Track'
                              ? 'bdr-badge-blue'
                              : emp.status === 'Behind'
                              ? 'bdr-badge-yellow'
                              : 'bdr-badge-gray'
                          }`}
                        >
                          {emp.status}
                        </span>
                      </td>
                      <td className="bdr-col-emp-action">
                        <div className="bdr-actions-row">
                          <button
                            type="button"
                            className="bdr-btn bdr-btn-xs bdr-btn-outline"
                            onClick={() => {
                              setSelectedOwner(emp.id);
                              setTableTab('deals');
                              setTablePage(1);
                            }}
                            title={`Filter Deals by ${emp.name}`}
                          >
                            💼 Deals
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : tableTab === 'leads' ? (
            /* 2. Leads Pipeline Table */
            <table className="bdr-table">
              <thead>
                <tr>
                  <th className="bdr-col-lead-code sortable" onClick={() => handleSort('code')}>
                    Lead Code {tableSortBy === 'code' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-lead-name sortable" onClick={() => handleSort('title')}>
                    Lead Name / Contact {tableSortBy === 'title' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-lead-company sortable" onClick={() => handleSort('client')}>
                    Company {tableSortBy === 'client' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-lead-source sortable" onClick={() => handleSort('source')}>
                    Source {tableSortBy === 'source' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-lead-owner sortable" onClick={() => handleSort('owner')}>
                    Owner {tableSortBy === 'owner' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-lead-status sortable" onClick={() => handleSort('stage')}>
                    Status {tableSortBy === 'stage' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-lead-date sortable" onClick={() => handleSort('date')}>
                    Created Date {tableSortBy === 'date' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-lead-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {tableRecords.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="bdr-empty-cell">
                      <div className="bdr-empty-compact">
                        <span className="bdr-empty-dot" />
                        <span>No lead records found for the selected period or filters.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  tableRecords.map((rec) => (
                    <tr key={rec._id} className="bdr-row-hover">
                      <td className="bdr-col-lead-code">
                        <span className="bdr-code-tag" onClick={() => setDrilldownRecord(rec)} title="Click for details">
                          {rec.code}
                        </span>
                      </td>
                      <td className="bdr-col-lead-name">
                        <strong className="bdr-cell-truncate">{rec.title}</strong>
                        {rec.contactEmail && (
                          <div className="bdr-cell-truncate" style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {rec.contactEmail}
                          </div>
                        )}
                      </td>
                      <td className="bdr-col-lead-company">
                        <span className="bdr-cell-truncate">{rec.client}</span>
                      </td>
                      <td className="bdr-col-lead-source">
                        <span className="bdr-badge bdr-badge-gray bdr-cell-truncate">{rec.source}</span>
                      </td>
                      <td className="bdr-col-lead-owner">
                        <span className="bdr-cell-truncate">👤 {rec.owner}</span>
                      </td>
                      <td className="bdr-col-lead-status">
                        <span
                          className={`bdr-badge ${
                            rec.stage === 'Qualified' || rec.stage === 'Converted'
                              ? 'bdr-badge-green'
                              : rec.stage === 'Contacted'
                              ? 'bdr-badge-blue'
                              : rec.stage === 'Lost' || rec.stage === 'Disqualified'
                              ? 'bdr-badge-red'
                              : 'bdr-badge-gray'
                          }`}
                        >
                          {rec.stage}
                        </span>
                      </td>
                      <td className="bdr-col-lead-date">
                        {formatDate(rec.date)}
                      </td>
                      <td className="bdr-col-lead-action">
                        <button
                          type="button"
                          className="bdr-btn bdr-btn-xs bdr-btn-outline"
                          onClick={() => setDrilldownRecord(rec)}
                          title="View lead details"
                        >
                          👁️ View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : tableTab === 'activities' ? (
            /* 3. Activities & Follow-ups Table */
            <table className="bdr-table">
              <thead>
                <tr>
                  <th className="bdr-col-act-code sortable" onClick={() => handleSort('code')}>
                    Activity Type {tableSortBy === 'code' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-act-title sortable" onClick={() => handleSort('title')}>
                    Subject / Activity {tableSortBy === 'title' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-act-client sortable" onClick={() => handleSort('client')}>
                    Client / Lead {tableSortBy === 'client' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-act-owner sortable" onClick={() => handleSort('owner')}>
                    Assigned To {tableSortBy === 'owner' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-act-status sortable" onClick={() => handleSort('stage')}>
                    Status {tableSortBy === 'stage' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-act-date sortable" onClick={() => handleSort('date')}>
                    Due / Follow-up Date {tableSortBy === 'date' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-act-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {tableRecords.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="bdr-empty-cell">
                      <div className="bdr-empty-compact">
                        <span className="bdr-empty-dot" />
                        <span>No activity or follow-up records found for this period.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  tableRecords.map((rec) => (
                    <tr key={rec._id} className="bdr-row-hover">
                      <td className="bdr-col-act-code">
                        <span className="bdr-badge bdr-badge-blue">{rec.code}</span>
                      </td>
                      <td className="bdr-col-act-title">
                        <strong className="bdr-cell-truncate">{rec.title}</strong>
                        {rec.notes && (
                          <div className="bdr-cell-truncate" style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {rec.notes}
                          </div>
                        )}
                      </td>
                      <td className="bdr-col-act-client">
                        <span className="bdr-cell-truncate">{rec.client}</span>
                      </td>
                      <td className="bdr-col-act-owner">
                        <span className="bdr-cell-truncate">👤 {rec.owner}</span>
                      </td>
                      <td className="bdr-col-act-status">
                        <span
                          className={`bdr-badge ${
                            rec.stage === 'Completed'
                              ? 'bdr-badge-green'
                              : rec.stage === 'Overdue'
                              ? 'bdr-badge-red'
                              : 'bdr-badge-yellow'
                          }`}
                        >
                          {rec.stage}
                        </span>
                      </td>
                      <td className="bdr-col-act-date">
                        <span style={{ color: rec.isFollowUp && new Date(rec.date) < new Date() && rec.stage !== 'Completed' ? '#dc2626' : 'inherit', fontWeight: rec.isFollowUp && new Date(rec.date) < new Date() && rec.stage !== 'Completed' ? '700' : 'normal' }}>
                          {formatDate(rec.date)}
                        </span>
                      </td>
                      <td className="bdr-col-act-action">
                        <button
                          type="button"
                          className="bdr-btn bdr-btn-xs bdr-btn-outline"
                          onClick={() => setDrilldownRecord(rec)}
                          title="View activity details"
                        >
                          👁️ View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : tableTab === 'won_lost' ? (
            /* 4. Won vs Lost Deals Table */
            <table className="bdr-table">
              <thead>
                <tr>
                  <th className="bdr-col-wl-code sortable" onClick={() => handleSort('code')}>
                    Deal ID {tableSortBy === 'code' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-wl-title sortable" onClick={() => handleSort('title')}>
                    Deal Title {tableSortBy === 'title' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-wl-client sortable" onClick={() => handleSort('client')}>
                    Client / Company {tableSortBy === 'client' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-wl-owner sortable" onClick={() => handleSort('owner')}>
                    Owner {tableSortBy === 'owner' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-wl-status sortable" onClick={() => handleSort('stage')}>
                    Outcome {tableSortBy === 'stage' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-wl-value sortable" onClick={() => handleSort('value')}>
                    Contract Value {tableSortBy === 'value' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-wl-date sortable" onClick={() => handleSort('date')}>
                    Closed Date {tableSortBy === 'date' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-wl-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {tableRecords.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="bdr-empty-cell">
                      <div className="bdr-empty-compact">
                        <span className="bdr-empty-dot" />
                        <span>No won or lost deal records found for this period.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  tableRecords.map((rec) => (
                    <tr key={rec._id} className="bdr-row-hover">
                      <td className="bdr-col-wl-code">
                        <span className="bdr-code-tag" onClick={() => setDrilldownRecord(rec)} title="Click for details">
                          {rec.code}
                        </span>
                      </td>
                      <td className="bdr-col-wl-title">
                        <strong className="bdr-cell-truncate">{rec.title}</strong>
                        {rec.lostReason && (
                          <div className="bdr-cell-truncate" style={{ fontSize: '0.72rem', color: '#dc2626' }}>
                            Objection: {rec.lostReason}
                          </div>
                        )}
                      </td>
                      <td className="bdr-col-wl-client">
                        <span className="bdr-cell-truncate">{rec.client}</span>
                      </td>
                      <td className="bdr-col-wl-owner">
                        <span className="bdr-cell-truncate">👤 {rec.owner}</span>
                      </td>
                      <td className="bdr-col-wl-status">
                        <span className={`bdr-badge ${rec.stage === 'Won' ? 'bdr-badge-green' : 'bdr-badge-red'}`}>
                          {rec.stage}
                        </span>
                      </td>
                      <td className="bdr-col-wl-value">
                        <strong style={{ color: rec.stage === 'Won' ? '#16a34a' : '#dc2626' }}>
                          {formatINR(rec.value)}
                        </strong>
                      </td>
                      <td className="bdr-col-wl-date">
                        {formatDate(rec.date)}
                      </td>
                      <td className="bdr-col-wl-action">
                        <button
                          type="button"
                          className="bdr-btn bdr-btn-xs bdr-btn-outline"
                          onClick={() => setDrilldownRecord(rec)}
                          title="View deal details"
                        >
                          👁️ View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            /* 5. Default Deals & Opportunities Table */
            <table className="bdr-table">
              <thead>
                <tr>
                  <th className="bdr-col-deal-code sortable" onClick={() => handleSort('code')}>
                    Deal ID {tableSortBy === 'code' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-deal-title sortable" onClick={() => handleSort('title')}>
                    Deal Title {tableSortBy === 'title' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-deal-client sortable" onClick={() => handleSort('client')}>
                    Client / Company {tableSortBy === 'client' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-deal-owner sortable" onClick={() => handleSort('owner')}>
                    Owner {tableSortBy === 'owner' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-deal-stage sortable" onClick={() => handleSort('stage')}>
                    Stage {tableSortBy === 'stage' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-deal-value sortable" onClick={() => handleSort('value')}>
                    Value {tableSortBy === 'value' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-deal-date sortable" onClick={() => handleSort('date')}>
                    Expected Close {tableSortBy === 'date' ? (tableSortOrder === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                  <th className="bdr-col-deal-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {tableRecords.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="bdr-empty-cell">
                      <div className="bdr-empty-compact">
                        <span className="bdr-empty-dot" />
                        <span>No deal records found for the selected period or filters.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  tableRecords.map((rec) => (
                    <tr key={rec._id} className="bdr-row-hover">
                      <td className="bdr-col-deal-code">
                        <span className="bdr-code-tag" onClick={() => setDrilldownRecord(rec)} title="Click for details">
                          {rec.code}
                        </span>
                      </td>
                      <td className="bdr-col-deal-title">
                        <strong className="bdr-cell-truncate">{rec.title}</strong>
                        {rec.notes && (
                          <div className="bdr-cell-truncate" style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {rec.notes}
                          </div>
                        )}
                      </td>
                      <td className="bdr-col-deal-client">
                        <span className="bdr-cell-truncate">{rec.client}</span>
                      </td>
                      <td className="bdr-col-deal-owner">
                        <span className="bdr-cell-truncate">👤 {rec.owner}</span>
                      </td>
                      <td className="bdr-col-deal-stage">
                        <span
                          className={`bdr-badge ${
                            rec.stage === 'Won'
                              ? 'bdr-badge-green'
                              : rec.stage === 'Lost'
                              ? 'bdr-badge-red'
                              : rec.stage === 'Negotiation' || rec.stage === 'Proposal'
                              ? 'bdr-badge-purple'
                              : 'bdr-badge-blue'
                          }`}
                        >
                          {rec.stage}
                        </span>
                      </td>
                      <td className="bdr-col-deal-value">
                        {rec.value > 0 ? (
                          <strong style={{ color: rec.stage === 'Won' ? '#16a34a' : '#0f172a' }}>
                            {formatINR(rec.value)}
                          </strong>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td className="bdr-col-deal-date">
                        {formatDate(rec.expectedCloseDate || rec.date)}
                      </td>
                      <td className="bdr-col-deal-action">
                        <button
                          type="button"
                          className="bdr-btn bdr-btn-xs bdr-btn-outline"
                          onClick={() => setDrilldownRecord(rec)}
                          title="View deal details"
                        >
                          👁️ View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Table Pagination & Page Size ── */}
        {tableTab !== 'employees' && (
          <div className="bdr-table-footer">
            <div className="bdr-footer-count">
              Showing {totalRecords === 0 ? 0 : (tablePage - 1) * tableLimit + 1} to{' '}
              {Math.min(tablePage * tableLimit, totalRecords)} of {totalRecords} records
            </div>

            <div className="bdr-footer-controls">
              <div className="bdr-page-size-selector">
                <span>Per Page:</span>
                <select
                  value={tableLimit}
                  onChange={(e) => {
                    setTableLimit(Number(e.target.value));
                    setTablePage(1);
                  }}
                  className="bdr-page-size-select"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="bdr-pagination">
                <button
                  type="button"
                  className="bdr-page-btn"
                  disabled={tablePage <= 1}
                  onClick={() => setTablePage(tablePage - 1)}
                  title="Previous page"
                >
                  ◀
                </button>
                {Array.from({ length: Math.min(totalPages, 5) }).map((_, idx) => {
                  const pNum = idx + 1;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      className={`bdr-page-btn ${tablePage === pNum ? 'active' : ''}`}
                      onClick={() => setTablePage(pNum)}
                    >
                      {pNum}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="bdr-page-btn"
                  disabled={tablePage >= totalPages}
                  onClick={() => setTablePage(tablePage + 1)}
                  title="Next page"
                >
                  ▶
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 6. Saved Reports Drawer ───────────────────────────────────────── */}
      {savedDrawerOpen && (
        <div className="bdr-drawer-overlay" onClick={() => setSavedDrawerOpen(false)}>
          <div className="bdr-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="bdr-drawer-header">
              <h2 className="bdr-drawer-title">📁 Saved Report Configurations</h2>
              <button
                type="button"
                className="bdr-btn bdr-btn-sm bdr-btn-secondary"
                onClick={() => setSavedDrawerOpen(false)}
              >
                ✕ Close
              </button>
            </div>

            <div className="bdr-drawer-body">
              {/* Search & Actions Bar inside drawer */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="Search saved reports..."
                  value={savedSearch}
                  onChange={(e) => setSavedSearch(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '0.45rem 0.65rem',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                  }}
                />
                <button
                  type="button"
                  className="bdr-btn bdr-btn-primary bdr-btn-sm"
                  onClick={() => handleOpenCustomizeModal(null)}
                >
                  + New Report
                </button>
              </div>

              {/* Status Toggle */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {savedReports.length} {showArchivedReports ? 'archived' : 'active'} configurations
                </span>
                <button
                  type="button"
                  className="bdr-btn bdr-btn-ghost bdr-btn-sm"
                  onClick={() => setShowArchivedReports(!showArchivedReports)}
                >
                  {showArchivedReports ? 'View Active' : 'View Archived'}
                </button>
              </div>

              {savedLoading ? (
                <div className="bdr-loading-state">
                  <div className="bdr-spinner" />
                  <span>Loading saved configurations...</span>
                </div>
              ) : savedReports.length === 0 ? (
                <div className="bdr-empty-state">
                  <div className="bdr-empty-icon">📁</div>
                  <strong>No saved reports found</strong>
                  <p style={{ fontSize: '0.78rem', margin: '0.2rem 0 0.8rem' }}>
                    Save your current filter setup to access it anytime.
                  </p>
                  <button
                    type="button"
                    className="bdr-btn bdr-btn-primary bdr-btn-sm"
                    onClick={() => handleOpenCustomizeModal(null)}
                  >
                    Create First Saved Report
                  </button>
                </div>
              ) : (
                savedReports.map((saved) => (
                  <div key={saved._id} className="bdr-saved-card">
                    <div className="bdr-saved-head">
                      <div>
                        <div className="bdr-saved-name">{saved.reportName}</div>
                        {saved.description && <div className="bdr-saved-desc">{saved.description}</div>}
                      </div>
                      <span className="bdr-badge bdr-badge-blue" style={{ textTransform: 'capitalize' }}>
                        {saved.reportType.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="bdr-saved-tags">
                      <span className="bdr-badge bdr-badge-gray">Period: {saved.filters?.period}</span>
                      {saved.filters?.source && saved.filters.source !== 'all' && (
                        <span className="bdr-badge bdr-badge-gray">Source: {saved.filters.source}</span>
                      )}
                      <span className="bdr-badge bdr-badge-gray">Chart: {saved.chartType}</span>
                    </div>

                    <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                      Created by {saved.createdByName || 'Staff'} • Updated {formatDate(saved.updatedAt)}
                    </div>

                    <div className="bdr-saved-actions">
                      <button
                        type="button"
                        className="bdr-btn bdr-btn-primary bdr-btn-sm"
                        onClick={() => handleApplySavedReport(saved)}
                        title="Load this report into the workspace"
                      >
                        ✓ Load Report
                      </button>
                      <button
                        type="button"
                        className="bdr-btn bdr-btn-secondary bdr-btn-sm"
                        onClick={() => handleOpenCustomizeModal(saved)}
                        title="Edit configuration"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        type="button"
                        className="bdr-btn bdr-btn-secondary bdr-btn-sm"
                        onClick={() => handleDuplicateSavedReport(saved._id)}
                        title="Duplicate configuration"
                      >
                        📋 Clone
                      </button>
                      {saved.isArchived ? (
                        <button
                          type="button"
                          className="bdr-btn bdr-btn-secondary bdr-btn-sm"
                          onClick={() => handleRestoreSavedReport(saved._id)}
                        >
                          Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="bdr-btn bdr-btn-secondary bdr-btn-sm"
                          onClick={() => handleArchiveSavedReport(saved._id)}
                        >
                          Archive
                        </button>
                      )}
                      <button
                        type="button"
                        className="bdr-btn bdr-btn-sm"
                        style={{ color: '#dc2626', background: '#fee2e2' }}
                        onClick={() => handleDeleteSavedReport(saved._id)}
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 7. Customize / Save Report Modal ──────────────────────────────── */}
      {customizeModalOpen && (
        <div className="bdr-modal-overlay" onClick={() => setCustomizeModalOpen(false)}>
          <div className="bdr-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bdr-modal-header">
              <h2 className="bdr-modal-title">
                {editingSavedReport ? '✏️ Edit Report Configuration' : '⚙️ Customize & Save Report'}
              </h2>
              <button
                type="button"
                className="bdr-btn bdr-btn-sm bdr-btn-secondary"
                onClick={() => setCustomizeModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveReportSubmit}>
              <div className="bdr-modal-body">
                <div className="bdr-form-group">
                  <label>Report Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Q4 Executive Pipeline & Revenue Audit"
                    value={customReportForm.reportName}
                    onChange={(e) => setCustomReportForm({ ...customReportForm, reportName: e.target.value })}
                  />
                </div>

                <div className="bdr-form-group">
                  <label>Description (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="Brief objective of this report..."
                    value={customReportForm.description}
                    onChange={(e) => setCustomReportForm({ ...customReportForm, description: e.target.value })}
                  />
                </div>

                <div className="bdr-form-grid-2">
                  <div className="bdr-form-group">
                    <label>Report Template / Type</label>
                    <select
                      value={customReportForm.reportType}
                      onChange={(e) => setCustomReportForm({ ...customReportForm, reportType: e.target.value })}
                    >
                      <option value="executive_summary">Executive Summary</option>
                      <option value="pipeline_funnel">Pipeline Velocity & Funnel</option>
                      <option value="source_effectiveness">Source Attribution</option>
                      <option value="won_lost_analysis">Win / Loss Analysis</option>
                      <option value="employee_performance">Team Targets & Quotas</option>
                      <option value="custom">Custom BI Report</option>
                    </select>
                  </div>

                  <div className="bdr-form-group">
                    <label>Preferred Visualization</label>
                    <select
                      value={customReportForm.chartType}
                      onChange={(e) => setCustomReportForm({ ...customReportForm, chartType: e.target.value })}
                    >
                      <option value="bar">Bar Chart</option>
                      <option value="line">Line Trend</option>
                      <option value="funnel">Funnel Stages</option>
                      <option value="pie">Distribution Doughnut</option>
                      <option value="table_only">Table Only</option>
                    </select>
                  </div>
                </div>

                <div className="bdr-form-grid-2">
                  <div className="bdr-form-group">
                    <label>Default Reporting Window</label>
                    <select
                      value={customReportForm.period}
                      onChange={(e) => setCustomReportForm({ ...customReportForm, period: e.target.value })}
                    >
                      <option value="today">Today</option>
                      <option value="this_week">This Week</option>
                      <option value="this_month">This Month</option>
                      <option value="this_quarter">This Quarter</option>
                      <option value="this_year">This Year</option>
                      <option value="all">All Time</option>
                    </select>
                  </div>

                  <div className="bdr-form-group">
                    <label>Prior Period Comparison</label>
                    <select
                      value={customReportForm.comparisonPeriod}
                      onChange={(e) => setCustomReportForm({ ...customReportForm, comparisonPeriod: e.target.value })}
                    >
                      <option value="previous_period">Equivalent Previous Period</option>
                      <option value="previous_year">Previous Year (YoY)</option>
                      <option value="none">No Comparison</option>
                    </select>
                  </div>
                </div>

                <div className="bdr-form-group">
                  <label>Included Core Metrics</label>
                  <div className="bdr-checkbox-group">
                    {[
                      { id: 'totalLeads', label: 'Total Leads' },
                      { id: 'openPipelineValue', label: 'Open Pipeline Value' },
                      { id: 'wonRevenue', label: 'Won Revenue' },
                      { id: 'conversionRate', label: 'Conversion Rate' },
                      { id: 'overdueFollowUps', label: 'Overdue Follow-ups' },
                      { id: 'targetAchievement', label: 'Target Achievement' },
                    ].map((m) => (
                      <label key={m.id} className="bdr-checkbox-label">
                        <input
                          type="checkbox"
                          checked={customReportForm.selectedMetrics.includes(m.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setCustomReportForm({
                                ...customReportForm,
                                selectedMetrics: [...customReportForm.selectedMetrics, m.id],
                              });
                            } else {
                              setCustomReportForm({
                                ...customReportForm,
                                selectedMetrics: customReportForm.selectedMetrics.filter((x) => x !== m.id),
                              });
                            }
                          }}
                        />
                        <span>{m.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bdr-modal-footer">
                <button
                  type="button"
                  className="bdr-btn bdr-btn-secondary"
                  onClick={() => setCustomizeModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="bdr-btn bdr-btn-primary" disabled={savingReport}>
                  {savingReport ? 'Saving...' : editingSavedReport ? 'Update Report' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 8. Record Drill-Down Modal ─────────────────────────────────────── */}
      {drilldownRecord && (
        <div className="bdr-modal-overlay" onClick={() => setDrilldownRecord(null)}>
          <div className="bdr-modal" style={{ width: '560px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bdr-modal-header">
              <h2 className="bdr-modal-title">📋 Record Details — {drilldownRecord.code}</h2>
              <button
                type="button"
                className="bdr-btn bdr-btn-sm bdr-btn-secondary"
                onClick={() => setDrilldownRecord(null)}
              >
                ✕
              </button>
            </div>

            <div className="bdr-modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="bdr-badge bdr-badge-blue" style={{ textTransform: 'uppercase' }}>
                  {drilldownRecord.recordType}
                </span>
                <span className="bdr-badge bdr-badge-green">{drilldownRecord.stage}</span>
              </div>

              <div style={{ fontSize: '1.15rem', fontWeight: 'bold', color: '#0f172a' }}>
                {drilldownRecord.title}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Client / Company:</span>
                  <div style={{ fontWeight: '600' }}>{drilldownRecord.client}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Assigned Owner:</span>
                  <div style={{ fontWeight: '600' }}>{drilldownRecord.owner}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Commercial Value:</span>
                  <div style={{ fontWeight: 'bold', color: '#16a34a', fontSize: '1rem' }}>
                    {formatINR(drilldownRecord.value)}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Attribution Source:</span>
                  <div>{drilldownRecord.source}</div>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Creation Date:</span>
                  <div>{formatDate(drilldownRecord.date)}</div>
                </div>
                {drilldownRecord.expectedCloseDate && (
                  <div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Expected Close:</span>
                    <div>{formatDate(drilldownRecord.expectedCloseDate)}</div>
                  </div>
                )}
              </div>

              {drilldownRecord.notes && (
                <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', fontSize: '0.8rem' }}>
                  <strong>Activity / Notes:</strong>
                  <div style={{ marginTop: '0.2rem', color: '#475569' }}>{drilldownRecord.notes}</div>
                </div>
              )}
            </div>

            <div className="bdr-modal-footer">
              <button
                type="button"
                className="bdr-btn bdr-btn-primary"
                onClick={() => setDrilldownRecord(null)}
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 9. Metric Definitions & Data Transparency Modal ───────────────── */}
      {definitionsModalOpen && (
        <div className="bdr-modal-overlay" onClick={() => setDefinitionsModalOpen(false)}>
          <div className="bdr-modal" style={{ width: '700px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bdr-modal-header">
              <h2 className="bdr-modal-title">📖 Metric Definitions, Data Sources & Formulas</h2>
              <button
                type="button"
                className="bdr-btn bdr-btn-sm bdr-btn-secondary"
                onClick={() => setDefinitionsModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="bdr-modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', borderLeft: '3px solid #2563eb' }}>
                  <strong style={{ color: '#0f172a' }}>1. Total Leads</strong>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                    <strong>Formula:</strong> Count of records created in the <code>leads</code> collection where <code>createdAt</code> falls within the reporting window.
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', borderLeft: '3px solid #2563eb' }}>
                  <strong style={{ color: '#0f172a' }}>2. Open Pipeline Value</strong>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                    <strong>Formula:</strong> <code>∑ finalValue</code> of deals where <code>stage ∉ ['Won', 'Lost']</code> and <code>status ∉ ['Closed']</code>. Strictly reflects genuine commercial opportunities in active discussion, proposal, or negotiation.
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', borderLeft: '3px solid #16a34a' }}>
                  <strong style={{ color: '#0f172a' }}>3. Won Revenue</strong>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                    <strong>Formula:</strong> <code>∑ finalValue</code> of contracts closed with <code>stage = 'Won'</code> within the period. Distinct from collected cash payments (invoices & receipts).
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', borderLeft: '3px solid #7c3aed' }}>
                  <strong style={{ color: '#0f172a' }}>4. Lead-to-Won Conversion</strong>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                    <strong>Formula:</strong> <code>(Won Deals in Period / Total Leads in Period) × 100</code>. Safely handles zero denominators without error.
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', borderLeft: '3px solid #dc2626' }}>
                  <strong style={{ color: '#0f172a' }}>5. Overdue Follow-ups</strong>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                    <strong>Formula:</strong> Count of records in <code>activities</code> where <code>isFollowUp = true</code>, <code>followUpStatus ∈ ['Pending', 'Scheduled', 'In Progress']</code>, and <code>followUpDate &lt; now()</code>.
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', borderLeft: '3px solid #f59e0b' }}>
                  <strong style={{ color: '#0f172a' }}>6. Target Achievement</strong>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                    <strong>Formula:</strong> <code>(Won Revenue / revenueTarget) × 100</code> mapped against <code>bd_targets</code> for the active month and year. Explicitly declares when targets are unassigned.
                  </div>
                </div>
              </div>
            </div>

            <div className="bdr-modal-footer">
              <button
                type="button"
                className="bdr-btn bdr-btn-primary"
                onClick={() => setDefinitionsModalOpen(false)}
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
