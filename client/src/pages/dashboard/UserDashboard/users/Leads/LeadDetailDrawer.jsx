import React, { useState, useEffect } from 'react';
import apiClient from '../../../../../services/apiClient';
import './LeadDetailDrawer.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatDate = (val) =>
  val
    ? new Date(val).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const formatDateTime = (val) =>
  val
    ? new Date(val).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const PIPELINE_STAGES = [
  'New',
  'Contacted',
  'Qualified',
  'Meeting',
  'Proposal',
  'Negotiation',
  'Won',
  'Lost',
];

export default function LeadDetailDrawer({
  leadId,
  onClose,
  onUpdated,
  currentUser,
  initialTab = 'overview',
  onEdit,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(initialTab || 'overview');
  const [employees, setEmployees] = useState([]);
  const [services, setServices] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Follow-up tab filter: 'all' | 'today' | 'upcoming' | 'overdue' | 'completed'
  const [followUpFilter, setFollowUpFilter] = useState('all');

  // AI Playbook State
  const [drawerAiRec, setDrawerAiRec] = useState(null);
  const [drawerAiLoading, setDrawerAiLoading] = useState(false);
  const [drawerAiError, setDrawerAiError] = useState('');
  const [drawerAiAction, setDrawerAiAction] = useState('conversion');
  const [drawerAiCopied, setDrawerAiCopied] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, leadId]);

  useEffect(() => {
    if (activeTab === 'ai-recommendations' && leadId) {
      loadDrawerAiRec(drawerAiAction);
    }
  }, [activeTab, leadId, drawerAiAction]);

  const loadDrawerAiRec = async (actionType = drawerAiAction) => {
    setDrawerAiLoading(true);
    setDrawerAiError('');
    try {
      const res = await apiClient.post(`/bd/leads/${leadId}/recommendations`, {
        actionType,
        action: actionType,
      });
      if (res.data?.success && res.data.data) {
        setDrawerAiRec(res.data.data);
      } else {
        setDrawerAiError('Could not generate recommendation.');
      }
    } catch (err) {
      setDrawerAiError(err.response?.data?.message || 'AI service unavailable.');
    } finally {
      setDrawerAiLoading(false);
    }
  };

  // Form states
  const [assignForm, setAssignForm] = useState({ assigneeId: '', reason: '' });
  const [qualifyForm, setQualifyForm] = useState({
    isQualified: true,
    budget: '',
    hasBudget: false,
    decisionMaker: '',
    timeline: 'Immediate (Within 30 days)',
    serviceSuitability: 'High Fit',
    qualificationNotes: '',
    disqualificationReason: '',
  });
  const [taskForm, setTaskForm] = useState({
    title: '',
    priority: 'Medium',
    dueDate: '',
    assignedTo: '',
    description: '',
  });
  const [docCategory, setDocCategory] = useState('Requirement Brief');
  const [docFile, setDocFile] = useState(null);
  const [activityForm, setActivityForm] = useState({
    type: 'Call',
    title: '',
    outcome: 'Connected',
    notes: '',
    nextAction: '',
    nextFollowUpDate: '',
    nextFollowUpTime: '10:00 AM',
  });
  const [newFollowUpForm, setNewFollowUpForm] = useState({
    followUpDate: '',
    followUpTime: '11:00 AM',
    title: '',
    notes: '',
    priority: 'Medium',
  });
  const [meetingForm, setMeetingForm] = useState({
    title: '',
    meetingType: 'Video Call',
    startAt: '',
    durationMinutes: 45,
    location: 'Google Meet',
    meetingLink: '',
    participants: '',
    agenda: '',
  });
  const [proposalForm, setProposalForm] = useState({
    documentType: 'Proposal',
    title: '',
    items: [{ name: '', description: '', qty: 1, rate: 0, discount: 0, taxRate: 18 }],
    discount: 0,
    paymentTerms: '50% Advance, 50% on Final Delivery & Acceptance',
    scopeOfWork: '',
    deliverables: '',
  });
  const [negotiateForm, setNegotiateForm] = useState({
    revisedAmount: '',
    discount: '',
    terms: '40% Advance, 30% Milestone 1, 30% Delivery',
    clientResponse: '',
    notes: '',
  });
  const [wonForm, setWonForm] = useState({
    finalValue: '',
    paymentTerms: '50% Advance, 50% on Final Delivery & Acceptance',
    expectedStartDate: '',
    scopeOfWork: '',
    specialCommitments: '',
  });
  const [lostForm, setLostForm] = useState({
    lostReason: 'Budget too high',
    lostNotes: '',
  });
  const [handoverForm, setHandoverForm] = useState({
    projectName: '',
    finalAmount: '',
    scopeOfWork: '',
    deliverables: '',
    timeline: '6-8 weeks',
    paymentTerms: '',
    specialCommitments: '',
    bdNotes: '',
  });

  const loadLead = async () => {
    setLoading(true);
    try {
      const [resLead, resEmp, resSrv] = await Promise.all([
        apiClient.get(`/bd/leads/${leadId}`),
        apiClient.get('/bd/employees').catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/services').catch(() => ({ data: { data: [] } })),
      ]);
      const l = resLead.data?.data;
      setData(l);
      setEmployees(resEmp.data?.data || []);
      setServices(resSrv.data?.data || []);

      if (l?.lead) {
        setWonForm((prev) => ({
          ...prev,
          finalValue: l.lead.dealValue || l.lead.estimatedValue || '',
          scopeOfWork: l.lead.requirement || '',
        }));
        setQualifyForm({
          isQualified: l.lead.qualification?.isQualified !== false,
          budget: l.lead.qualification?.budget || l.lead.estimatedValue || '',
          hasBudget: Boolean(l.lead.qualification?.hasBudget),
          decisionMaker: l.lead.qualification?.decisionMaker || l.lead.decisionMaker || l.lead.contactPerson || '',
          timeline: l.lead.qualification?.timeline || 'Immediate (Within 30 days)',
          serviceSuitability: l.lead.qualification?.serviceSuitability || 'High Fit',
          qualificationNotes: l.lead.qualification?.qualificationNotes || '',
          disqualificationReason: l.lead.qualification?.disqualificationReason || '',
        });
        setHandoverForm((prev) => ({
          ...prev,
          projectName: `Project: ${l.lead.company || l.lead.name}`,
          finalAmount: l.lead.dealValue || l.lead.estimatedValue || '',
          scopeOfWork: l.lead.requirement || '',
        }));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load lead details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (leadId) loadLead();
  }, [leadId]);

  if (!leadId) return null;

  const lead = data?.lead || {};
  const activities = data?.activities || [];
  const proposals = data?.proposals || [];
  const meetings = data?.meetings || [];
  const tasks = data?.tasks || [];
  const attachments = data?.attachments || lead.attachments || [];
  const isManagerOrAdmin = ['admin', 'super_admin'].includes(String(currentUser?.role || '').toLowerCase()) ||
    ['head', 'lead', 'manager', 'director', 'vp'].some((k) =>
      String(currentUser?.designation || '').toLowerCase().includes(k) || String(currentUser?.rbacRoleKey || '').toLowerCase().includes(k)
    );

  // Filter activities that are follow-ups
  const allFollowUps = activities.filter(
    (a) => a.isFollowUp || a.type === 'Follow-up' || a.followUpDate || a.nextFollowUpDate
  );

  const filteredFollowUps = allFollowUps.filter((item) => {
    if (followUpFilter === 'completed') return item.followUpStatus === 'Completed';
    if (followUpFilter === 'overdue') {
      const d = new Date(item.followUpDate || item.nextFollowUpDate);
      return item.followUpStatus === 'Pending' && d < new Date();
    }
    if (followUpFilter === 'today') {
      const d = new Date(item.followUpDate || item.nextFollowUpDate);
      const today = new Date();
      return (
        item.followUpStatus === 'Pending' &&
        d.toDateString() === today.toDateString()
      );
    }
    if (followUpFilter === 'upcoming') {
      const d = new Date(item.followUpDate || item.nextFollowUpDate);
      const today = new Date();
      return item.followUpStatus === 'Pending' && d > today;
    }
    return true; // 'all'
  });

  // Stage transition
  const handleStageClick = async (newStage) => {
    try {
      await apiClient.put(`/bd/leads/${lead._id}`, { status: newStage });
      loadLead();
      if (onUpdated) onUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update stage');
    }
  };

  // Reassign / Unassign
  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignForm.assigneeId) return alert('Select an employee');
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/leads/${lead._id}/assign`, assignForm);
      setAssignForm({ assigneeId: '', reason: '' });
      loadLead();
      if (onUpdated) onUpdated();
      alert('Lead successfully assigned!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign lead');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnassign = async () => {
    const reason = window.prompt('Enter reason to move this lead to the Unassigned Admin Queue:', 'Returned to Admin Queue for reassignment');
    if (reason === null) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/leads/${lead._id}/assign`, { unassign: true, reason });
      loadLead();
      if (onUpdated) onUpdated();
      alert('Lead moved to Unassigned Admin Queue.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to unassign lead');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQualifyLead = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/leads/${lead._id}/qualify`, qualifyForm);
      loadLead();
      if (onUpdated) onUpdated();
      alert(qualifyForm.isQualified ? 'Lead qualified and saved!' : 'Lead marked unqualified.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save qualification');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateLeadTask = async (e) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return alert('Task title is required');
    setSubmitting(true);
    try {
      await apiClient.post(`/bd/leads/${lead._id}/tasks`, taskForm);
      setTaskForm({ title: '', priority: 'Medium', dueDate: '', assignedTo: '', description: '' });
      loadLead();
      if (onUpdated) onUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create lead task');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLeadTaskStatus = async (taskId, status) => {
    try {
      await apiClient.patch(`/bd/leads/${lead._id}/tasks/${taskId}`, { status });
      loadLead();
      if (onUpdated) onUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update task status');
    }
  };

  const handleUploadAttachment = async (e) => {
    e.preventDefault();
    if (!docFile) return alert('Select a file to upload');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('category', docCategory);
      fd.append('name', docFile.name);
      await apiClient.post(`/bd/leads/${lead._id}/attachments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocFile(null);
      loadLead();
      if (onUpdated) onUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload document');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadAttachment = async (att) => {
    try {
      const res = await apiClient.get(`/bd/leads/${lead._id}/attachments/${att._id}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', att.name || 'attachment');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download attachment');
    }
  };

  const handleDeleteAttachment = async (attId) => {
    if (!window.confirm('Delete this lead attachment?')) return;
    try {
      await apiClient.delete(`/bd/leads/${lead._id}/attachments/${attId}`);
      loadLead();
      if (onUpdated) onUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete attachment');
    }
  };

  // Activity Log
  const handleActivity = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/activities', { ...activityForm, lead: lead._id });
      setActivityForm({
        type: 'Call',
        title: '',
        outcome: 'Connected',
        notes: '',
        nextAction: '',
        nextFollowUpDate: '',
        nextFollowUpTime: '10:00 AM',
      });
      loadLead();
      if (onUpdated) onUpdated();
      alert('Activity successfully logged!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log activity');
    } finally {
      setSubmitting(false);
    }
  };

  // Follow-up create
  const handleCreateFollowUp = async (e) => {
    e.preventDefault();
    if (!newFollowUpForm.followUpDate) return alert('Please choose follow-up date');
    setSubmitting(true);
    try {
      await apiClient.post('/bd/activities', {
        type: 'Follow-up',
        isFollowUp: true,
        title: newFollowUpForm.title || `Follow-up with ${lead.contactPerson || lead.name}`,
        followUpDate: newFollowUpForm.followUpDate,
        followUpTime: newFollowUpForm.followUpTime,
        priority: newFollowUpForm.priority,
        notes: newFollowUpForm.notes,
        lead: lead._id,
      });
      setNewFollowUpForm({
        followUpDate: '',
        followUpTime: '11:00 AM',
        title: '',
        notes: '',
        priority: 'Medium',
      });
      loadLead();
      if (onUpdated) onUpdated();
      alert('Follow-up scheduled and saved to Atlas!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create follow-up');
    } finally {
      setSubmitting(false);
    }
  };

  // Follow-up status actions
  const handleFollowUpAction = async (actId, actionType) => {
    try {
      if (actionType === 'complete') {
        await apiClient.patch(`/bd/follow-ups/${actId}`, {
          status: 'Completed',
          notes: 'Completed by BD user',
        });
        alert('✓ Follow-up marked as completed!');
      } else if (actionType === 'cancel') {
        if (!window.confirm('Cancel this follow-up?')) return;
        await apiClient.patch(`/bd/follow-ups/${actId}`, {
          status: 'Cancelled',
          notes: 'Cancelled by BD user',
        });
        alert('Follow-up cancelled.');
      } else if (actionType === 'reschedule') {
        const newDate = window.prompt('Enter new follow-up date (YYYY-MM-DD):');
        if (!newDate) return;
        await apiClient.patch(`/bd/follow-ups/${actId}`, {
          status: 'Rescheduled',
          rescheduledTo: newDate,
          notes: `Rescheduled to ${newDate}`,
        });
        alert(`Follow-up rescheduled to ${newDate}!`);
      }
      loadLead();
      if (onUpdated) onUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update follow-up');
    }
  };

  // Meeting Schedule
  const handleMeeting = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/meetings', {
        ...meetingForm,
        lead: lead._id,
        client: lead.convertedClient?._id || null,
      });
      setMeetingForm({
        title: '',
        meetingType: 'Video Call',
        startAt: '',
        durationMinutes: 45,
        location: 'Google Meet',
        meetingLink: '',
        participants: '',
        agenda: '',
      });
      loadLead();
      if (onUpdated) onUpdated();
      alert('Meeting scheduled and synced with Calendar!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to schedule meeting');
    } finally {
      setSubmitting(false);
    }
  };

  // Proposals & Quotations
  const handleAddProposalItem = (srv) => {
    if (srv) {
      setProposalForm((prev) => ({
        ...prev,
        items: [
          ...prev.items,
          {
            name: srv.name,
            description: srv.description || srv.name,
            qty: 1,
            rate: srv.basePrice || 0,
            discount: 0,
            taxRate: 18,
          },
        ],
      }));
    } else {
      setProposalForm((prev) => ({
        ...prev,
        items: [
          ...prev.items,
          { name: '', description: '', qty: 1, rate: 0, discount: 0, taxRate: 18 },
        ],
      }));
    }
  };

  const handleCreateProposal = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/proposals', {
        ...proposalForm,
        lead: lead._id,
        client: lead.convertedClient?._id || null,
        clientName: lead.contactPerson || lead.name,
        clientCompany: lead.company,
      });
      loadLead();
      if (onUpdated) onUpdated();
      alert(`${proposalForm.documentType} generated successfully!`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate proposal');
    } finally {
      setSubmitting(false);
    }
  };

  // Revise proposal version (V1 -> V2 -> V3)
  const handleReviseProposal = async (propId) => {
    const reason = window.prompt('Enter reason for revision (e.g. Scope adjustment or discount):');
    if (!reason) return;
    try {
      await apiClient.post(`/bd/proposals/${propId}/revise`, { reason });
      loadLead();
      alert('New proposal version created successfully!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to revise proposal');
    }
  };

  // Negotiation
  const handleNegotiate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/leads/${lead._id}/negotiate`, negotiateForm);
      loadLead();
      if (onUpdated) onUpdated();
      alert('Negotiation round recorded in Atlas!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record negotiation');
    } finally {
      setSubmitting(false);
    }
  };

  // Mark Won
  const handleMarkWon = async (e) => {
    e.preventDefault();
    if (!wonForm.finalValue) return alert('Enter final contract deal value');
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/leads/${lead._id}/won`, wonForm);
      loadLead();
      if (onUpdated) onUpdated();
      alert('🎉 Opportunity marked as Won! Converted to official Client & Commercial Deal created.');
      setActiveTab('handover');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to mark won');
    } finally {
      setSubmitting(false);
    }
  };

  // Mark Lost
  const handleMarkLost = async (e) => {
    e.preventDefault();
    if (!lostForm.lostReason) return alert('Select a lost reason');
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/leads/${lead._id}/lost`, lostForm);
      loadLead();
      if (onUpdated) onUpdated();
      alert('Opportunity marked as Lost.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to mark lost');
    } finally {
      setSubmitting(false);
    }
  };

  // Commercial Handover submission
  const handleCreateHandover = async (e) => {
    e.preventDefault();
    if (!lead.convertedDeal) return alert('Opportunity must be marked Won first');
    setSubmitting(true);
    try {
      await apiClient.post('/bd/handovers', {
        ...handoverForm,
        dealId: lead.convertedDeal._id || lead.convertedDeal,
        isSubmit: true,
        status: 'Submitted',
      });
      loadLead();
      if (onUpdated) onUpdated();
      alert('Commercial Handover submitted for PM and Finance review!');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit handover');
    } finally {
      setSubmitting(false);
    }
  };

  // PM / Finance Accept Handover
  const handleAcceptHandover = async (handoverId) => {
    if (
      !window.confirm(
        'Accept this handover? This will automatically create a Project in Project Management and an initial commercial invoice in Finance.'
      )
    )
      return;
    try {
      await apiClient.patch(`/bd/handovers/${handoverId}/review`, {
        status: 'Accepted',
        reviewNotes: 'Commercial handover verified and accepted by Management.',
      });
      loadLead();
      if (onUpdated) onUpdated();
      alert('✅ Handover Accepted! Project & Commercial Invoice created in MongoDB Atlas.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to accept handover');
    }
  };

  const currentStageIndex = PIPELINE_STAGES.indexOf(lead.status);

  // Clean numbers for links
  const phoneClean = (lead.phone || '').replace(/[^0-9+]/g, '');
  const waClean = (lead.whatsApp || lead.phone || '').replace(/[^0-9]/g, '');

  return (
    <div className="lead-drawer-overlay" onClick={onClose}>
      <div className="lead-drawer-box" onClick={(e) => e.stopPropagation()}>
        {/* ── 1. Drawer Header ── */}
        <div className="lead-drawer-header">
          <div style={{ flex: 1 }}>
            <div className="lead-drawer-title-row">
              <span className="bd-lead-code">{lead.leadCode || 'LD'}</span>
              <h2 className="lead-drawer-title">{lead.company || lead.name}</h2>
              <span className={`lead-status-badge lead-status-${lead.status}`}>
                {lead.status}
              </span>
              <span className={`lead-priority-badge lead-priority-${lead.priority}`}>
                {lead.priority}
              </span>
              {lead.leadScore !== undefined && (
                <span className="lead-score-pill">
                  ★ Score: {lead.leadScore}/100
                </span>
              )}
            </div>
            <div className="lead-drawer-sub">
              <span>
                Contact: <strong>{lead.contactPerson || lead.name}</strong>
                {lead.designation && ` (${lead.designation})`}
              </span>
              <span>• Phone: <strong>{lead.phone || '—'}</strong></span>
              <span>• Owner: <strong>{lead.owner ? `${lead.owner.firstName || ''} ${lead.owner.lastName || ''}`.trim() : 'Unassigned'}</strong></span>
            </div>
          </div>

          <div className="lead-drawer-header-right">
            <div className="lead-val-box">
              <span className="lead-val-label">Pipeline Value</span>
              <div className="lead-val-num">
                {lead.dealValue ? formatINR(lead.dealValue) : lead.estimatedValue ? formatINR(lead.estimatedValue) : '—'}
              </div>
            </div>
            <button
              type="button"
              className="bd-modal-close"
              style={{ fontSize: '1.75rem', lineHeight: 1 }}
              onClick={onClose}
              title="Close drawer"
            >
              &times;
            </button>
          </div>
        </div>

        {/* ── 2. Quick Actions Bar ── */}
        <div className="lead-quick-actions-bar">
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Quick Actions:
          </span>
          {lead.phone && (
            <a href={`tel:${phoneClean}`} className="lead-quick-btn" title="Initiate phone call">
              <span>📞</span> Call
            </a>
          )}
          {waClean && (
            <a
              href={`https://wa.me/${waClean}`}
              target="_blank"
              rel="noopener noreferrer"
              className="lead-quick-btn whatsapp"
              title="Chat on WhatsApp"
            >
              <span>💬</span> WhatsApp
            </a>
          )}
          {lead.email && (
            <a href={`mailto:${lead.email}`} className="lead-quick-btn" title="Send email">
              <span>✉️</span> Email
            </a>
          )}
          <button
            type="button"
            className="lead-quick-btn"
            onClick={() => setActiveTab('meetings')}
          >
            <span>📅</span> Schedule Meeting
          </button>
          <button
            type="button"
            className="lead-quick-btn"
            onClick={() => setActiveTab('activities')}
          >
            <span>📝</span> Add Activity
          </button>
          <button
            type="button"
            className="lead-quick-btn"
            onClick={() => setActiveTab('follow-ups')}
          >
            <span>⏰</span> Add Follow-up
          </button>
          {onEdit && (
            <button
              type="button"
              className="lead-quick-btn primary"
              onClick={() => onEdit(lead)}
            >
              <span>✏️</span> Edit Lead
            </button>
          )}
          {lead.status !== 'Won' && (
            <button
              type="button"
              className="lead-quick-btn won"
              onClick={() => setActiveTab('won-lost')}
            >
              <span>🏆</span> Close Won
            </button>
          )}
        </div>

        {/* ── 3. Pipeline Stepper ── */}
        <div className="lead-stepper-wrap">
          <div className="bd-stepper">
            {PIPELINE_STAGES.map((stg, i) => {
              const isPast = currentStageIndex > i || lead.status === 'Won';
              const isCurrent = lead.status === stg;
              return (
                <div
                  key={stg}
                  className={`bd-step-item ${isPast ? 'bd-step-completed' : ''} ${isCurrent ? 'bd-step-current' : ''}`}
                  onClick={() => handleStageClick(stg)}
                  title={`Move stage to ${stg}`}
                >
                  <div className="bd-step-circle">{isPast ? '✓' : i + 1}</div>
                  <span className="bd-step-label">{stg}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── 4. Subtabs ── */}
        <div className="lead-drawer-tabs">
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            📋 Overview
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'qualification' ? 'active' : ''}`}
            onClick={() => setActiveTab('qualification')}
          >
            ✅ Qualification
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'activities' ? 'active' : ''}`}
            onClick={() => setActiveTab('activities')}
          >
            📝 Activities <span className="lead-tab-badge">{activities.length}</span>
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
            onClick={() => setActiveTab('tasks')}
          >
            ☑️ Tasks <span className="lead-tab-badge">{tasks.length}</span>
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
            onClick={() => setActiveTab('documents')}
          >
            📎 Documents <span className="lead-tab-badge">{attachments.length}</span>
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'follow-ups' ? 'active' : ''}`}
            onClick={() => setActiveTab('follow-ups')}
          >
            ⏰ Follow-ups <span className="lead-tab-badge">{allFollowUps.length}</span>
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'meetings' ? 'active' : ''}`}
            onClick={() => setActiveTab('meetings')}
          >
            📅 Meetings <span className="lead-tab-badge">{meetings.length}</span>
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'proposals' ? 'active' : ''}`}
            onClick={() => setActiveTab('proposals')}
          >
            📄 Proposals &amp; Quotes <span className="lead-tab-badge">{proposals.length}</span>
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'negotiation' ? 'active' : ''}`}
            onClick={() => setActiveTab('negotiation')}
          >
            🤝 Negotiation
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'won-lost' ? 'active' : ''}`}
            onClick={() => setActiveTab('won-lost')}
          >
            🏆 Won / Lost
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'handover' ? 'active' : ''}`}
            onClick={() => setActiveTab('handover')}
          >
            🚀 Handover
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'assignment' ? 'active' : ''}`}
            onClick={() => setActiveTab('assignment')}
          >
            👤 Assignment <span className="lead-tab-badge">{lead.assignmentHistory?.length || 0}</span>
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            🛡️ History
          </button>
          <button
            type="button"
            className={`lead-drawer-tab-btn ${activeTab === 'ai-recommendations' ? 'active' : ''}`}
            onClick={() => setActiveTab('ai-recommendations')}
            style={{
              background: activeTab === 'ai-recommendations' ? '#e0e7ff' : '#f8fafc',
              color: activeTab === 'ai-recommendations' ? '#4338ca' : '#4f46e5',
              fontWeight: 600,
              border: activeTab === 'ai-recommendations' ? '1px solid #c7d2fe' : '1px dashed #cbd5e1',
            }}
          >
            ✨ AI Playbook
          </button>
        </div>

        {/* ── 5. Tab Content Area ── */}
        <div className="lead-drawer-content">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
              Loading lead details from Atlas…
            </div>
          ) : (
            <>
              {/* ────────────────────────────────────────────────────────
                  TAB 1: OVERVIEW
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Company Information Card */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>🏢 Company Information</span>
                    </h4>
                    <div className="lead-info-grid">
                      <div>
                        <span className="lead-info-item-label">Company Name</span>
                        <span className="lead-info-item-val">{lead.company || lead.name}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Industry</span>
                        <span className="lead-info-item-val">{lead.industry || 'Not specified'}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Website</span>
                        <span className="lead-info-item-val">
                          {lead.website ? (
                            <a href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`} target="_blank" rel="noreferrer">
                              {lead.website} ↗
                            </a>
                          ) : (
                            '—'
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Location / City</span>
                        <span className="lead-info-item-val">{lead.location || 'Not specified'}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Company Size</span>
                        <span className="lead-info-item-val">{lead.companySize || 'Not specified'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Contact Information Card */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>👤 Contact Person Details</span>
                    </h4>
                    <div className="lead-info-grid">
                      <div>
                        <span className="lead-info-item-label">Contact Person</span>
                        <span className="lead-info-item-val">{lead.contactPerson || lead.name}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Designation</span>
                        <span className="lead-info-item-val">{lead.designation || 'Decision Maker'}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Direct Phone</span>
                        <span className="lead-info-item-val">
                          {lead.phone ? <a href={`tel:${phoneClean}`}>{lead.phone}</a> : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">WhatsApp</span>
                        <span className="lead-info-item-val">
                          {lead.whatsApp ? (
                            <a href={`https://wa.me/${waClean}`} target="_blank" rel="noreferrer">
                              {lead.whatsApp} 💬
                            </a>
                          ) : (
                            '—'
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Email Address</span>
                        <span className="lead-info-item-val">
                          {lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">LinkedIn Profile</span>
                        <span className="lead-info-item-val">
                          {lead.linkedIn ? (
                            <a href={lead.linkedIn.startsWith('http') ? lead.linkedIn : `https://${lead.linkedIn}`} target="_blank" rel="noreferrer">
                              LinkedIn Profile ↗
                            </a>
                          ) : (
                            '—'
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Lead & Opportunity Information Card */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>🎯 Lead &amp; Commercial Information</span>
                    </h4>
                    <div className="lead-info-grid">
                      <div>
                        <span className="lead-info-item-label">Lead Code</span>
                        <strong style={{ color: '#0284c7' }}>{lead.leadCode}</strong>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Lead Source</span>
                        <span className="lead-info-item-val">{lead.source || 'Direct'}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Interested Service</span>
                        <span className="lead-info-item-val">{lead.interestedService || 'Custom IT Solution'}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Priority Level</span>
                        <span className={`lead-priority-badge lead-priority-${lead.priority}`}>
                          {lead.priority}
                        </span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Estimated Deal Value</span>
                        <strong style={{ color: '#059669', fontSize: '0.95rem' }}>
                          {lead.dealValue ? formatINR(lead.dealValue) : lead.estimatedValue ? formatINR(lead.estimatedValue) : '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Expected Closing Date</span>
                        <span className="lead-info-item-val">{formatDate(lead.expectedClosingDate)}</span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Assigned Owner</span>
                        <span className="lead-info-item-val">
                          {lead.owner ? `${lead.owner.firstName || ''} ${lead.owner.lastName || ''}`.trim() : 'Unassigned'}
                        </span>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Created Date</span>
                        <span className="lead-info-item-val">{formatDate(lead.createdAt)}</span>
                      </div>
                    </div>

                    <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                      <span className="lead-info-item-label">Technical Scope &amp; Requirement</span>
                      <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.85rem', color: '#334155', background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', lineHeight: 1.45 }}>
                        {lead.requirement || 'No detailed requirement logged yet.'}
                      </p>
                    </div>
                  </div>

                  {/* Next Follow-Up Planning Card */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>⏰ Scheduled Follow-Up</span>
                    </h4>
                    <div className="lead-info-grid">
                      <div>
                        <span className="lead-info-item-label">Next Follow-Up Date</span>
                        <strong style={{ color: '#d97706' }}>
                          {lead.nextFollowUpDate || lead.nextFollowUp ? formatDate(lead.nextFollowUpDate || lead.nextFollowUp) : 'None scheduled'}
                        </strong>
                      </div>
                      <div>
                        <span className="lead-info-item-label">Follow-Up Time</span>
                        <span className="lead-info-item-val">{lead.nextFollowUpTime || '—'}</span>
                      </div>
                    </div>
                    {lead.followUpNotes && (
                      <div style={{ marginTop: '0.75rem' }}>
                        <span className="lead-info-item-label">Follow-Up Objective Notes</span>
                        <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#475569' }}>
                          {lead.followUpNotes}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Converted Client & Deal Card (if Won) */}
                  {lead.convertedClient && (
                    <div className="lead-card-section" style={{ background: '#ecfdf5', borderColor: '#a7f3d0' }}>
                      <h4 className="lead-card-section-title" style={{ color: '#065f46' }}>
                        <span>🏆 Official Client Account Record</span>
                      </h4>
                      <div className="lead-info-grid">
                        <div>
                          <span className="lead-info-item-label" style={{ color: '#047857' }}>Client Code</span>
                          <strong style={{ color: '#065f46' }}>{lead.convertedClient.clientCode}</strong>
                        </div>
                        <div>
                          <span className="lead-info-item-label" style={{ color: '#047857' }}>Company Name</span>
                          <span className="lead-info-item-val">{lead.convertedClient.company || lead.convertedClient.name}</span>
                        </div>
                        <div>
                          <span className="lead-info-item-label" style={{ color: '#047857' }}>Primary Contact</span>
                          <span className="lead-info-item-val">{lead.convertedClient.name} ({lead.convertedClient.email})</span>
                        </div>
                        <div>
                          <span className="lead-info-item-label" style={{ color: '#047857' }}>Deal Contract Status</span>
                          <span className="lead-info-item-val">
                            {lead.convertedDeal ? `Deal ${lead.convertedDeal.dealId || ''} (${lead.convertedDeal.status || 'Active'})` : 'Active Client'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 1B: QUALIFICATION
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'qualification' && (
                <form onSubmit={handleQualifyLead} className="lead-card-section">
                  <h4 className="lead-card-section-title">
                    <span>✅ Lead Qualification &amp; Readiness Assessment</span>
                  </h4>
                  <div className="bd-form-grid">
                    <div className="bd-form-group">
                      <label>Qualification Outcome</label>
                      <select
                        value={qualifyForm.isQualified ? 'true' : 'false'}
                        onChange={(e) => setQualifyForm({ ...qualifyForm, isQualified: e.target.value === 'true' })}
                      >
                        <option value="true">Qualified (Move to Qualified)</option>
                        <option value="false">Unqualified / Disqualified</option>
                      </select>
                    </div>
                    <div className="bd-form-group">
                      <label>Approved / Estimated Budget (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={qualifyForm.budget}
                        onChange={(e) => setQualifyForm({ ...qualifyForm, budget: e.target.value, hasBudget: Number(e.target.value) > 0 })}
                      />
                    </div>
                    <div className="bd-form-group">
                      <label>Decision Maker Identified</label>
                      <input
                        type="text"
                        value={qualifyForm.decisionMaker}
                        onChange={(e) => setQualifyForm({ ...qualifyForm, decisionMaker: e.target.value })}
                        placeholder="e.g. CTO / Managing Director"
                      />
                    </div>
                    <div className="bd-form-group">
                      <label>Target Timeline</label>
                      <input
                        type="text"
                        value={qualifyForm.timeline}
                        onChange={(e) => setQualifyForm({ ...qualifyForm, timeline: e.target.value })}
                      />
                    </div>
                    <div className="bd-form-group">
                      <label>Service Suitability</label>
                      <select
                        value={qualifyForm.serviceSuitability}
                        onChange={(e) => setQualifyForm({ ...qualifyForm, serviceSuitability: e.target.value })}
                      >
                        <option value="High Fit">High Fit</option>
                        <option value="Moderate Fit">Moderate Fit</option>
                        <option value="Custom Scope Needed">Custom Scope Needed</option>
                        <option value="Low Fit">Low Fit</option>
                      </select>
                    </div>
                    {!qualifyForm.isQualified && (
                      <div className="bd-form-group">
                        <label>Disqualification Reason</label>
                        <input
                          type="text"
                          value={qualifyForm.disqualificationReason}
                          onChange={(e) => setQualifyForm({ ...qualifyForm, disqualificationReason: e.target.value })}
                          placeholder="Budget / Timeline mismatch"
                        />
                      </div>
                    )}
                    <div className="bd-form-group bd-form-full">
                      <label>Qualification Notes</label>
                      <textarea
                        rows="3"
                        value={qualifyForm.qualificationNotes}
                        onChange={(e) => setQualifyForm({ ...qualifyForm, qualificationNotes: e.target.value })}
                        placeholder="Record BANT notes, stakeholder sign-off, technical fit..."
                      />
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                    <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                      {submitting ? 'Saving...' : 'Save Qualification'}
                    </button>
                  </div>
                </form>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 2B: LEAD TASKS
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'tasks' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <form onSubmit={handleCreateLeadTask} className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>☑️ Create Lead Action Task</span>
                    </h4>
                    <div className="bd-form-grid">
                      <div className="bd-form-group bd-form-full">
                        <label>Task Title *</label>
                        <input
                          type="text"
                          required
                          value={taskForm.title}
                          onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                          placeholder="e.g. Prepare technical architecture deck & pricing breakdown"
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Assign To</label>
                        <select
                          value={taskForm.assignedTo}
                          onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}
                        >
                          <option value="">Lead Owner / Me</option>
                          {employees.map((emp) => (
                            <option key={emp._id} value={emp._id}>
                              {emp.firstName} {emp.lastName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="bd-form-group">
                        <label>Priority</label>
                        <select
                          value={taskForm.priority}
                          onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      </div>
                      <div className="bd-form-group">
                        <label>Due Date</label>
                        <input
                          type="date"
                          value={taskForm.dueDate}
                          onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                        />
                      </div>
                      <div className="bd-form-group bd-form-full">
                        <label>Description</label>
                        <textarea
                          rows="2"
                          value={taskForm.description}
                          onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                          placeholder="Deliverables, dependencies, or instructions..."
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                        {submitting ? 'Creating...' : '+ Add Lead Task'}
                      </button>
                    </div>
                  </form>

                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>Linked Tasks ({tasks.length})</span>
                    </h4>
                    {tasks.length === 0 ? (
                      <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No tasks created for this lead yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {tasks.map((t) => (
                          <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                            <div>
                              <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>{t.title}</strong>
                              <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.2rem' }}>
                                {t.taskId} • Priority: {t.priority} • Assignee: {t.assignedToName || 'Unassigned'} {t.dueDate ? `• Due: ${formatDate(t.dueDate)}` : ''}
                              </div>
                            </div>
                            <select
                              value={t.status}
                              onChange={(e) => handleToggleLeadTaskStatus(t._id, e.target.value)}
                              style={{ padding: '0.35rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 600 }}
                            >
                              <option value="To Do">To Do</option>
                              <option value="In Progress">In Progress</option>
                              <option value="In Review">In Review</option>
                              <option value="Completed">Completed</option>
                              <option value="Blocked">Blocked</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 2C: DOCUMENTS & ATTACHMENTS
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'documents' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <form onSubmit={handleUploadAttachment} className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>📎 Upload Lead Document / Attachment</span>
                    </h4>
                    <div className="bd-form-grid">
                      <div className="bd-form-group">
                        <label>Document Category</label>
                        <select value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                          <option value="Requirement Brief">Requirement Brief / RFP</option>
                          <option value="NDA / Agreement">NDA / Agreement</option>
                          <option value="Proposal Deck">Proposal / Pitch Deck</option>
                          <option value="Quotation Sheet">Quotation / Costing Sheet</option>
                          <option value="Other">Other Document</option>
                        </select>
                      </div>
                      <div className="bd-form-group">
                        <label>Choose File *</label>
                        <input
                          type="file"
                          onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting || !docFile}>
                        {submitting ? 'Uploading...' : 'Upload Attachment'}
                      </button>
                    </div>
                  </form>

                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>Lead Documents ({attachments.length})</span>
                    </h4>
                    {attachments.length === 0 ? (
                      <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No attachments uploaded for this lead yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                        {attachments.map((att) => (
                          <div key={att._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                            <div>
                              <strong style={{ fontSize: '0.86rem', color: '#0f172a' }}>{att.name}</strong>
                              <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.15rem' }}>
                                {att.category || 'Document'} • {Math.max(1, Math.round((att.size || 0) / 1024))} KB • Uploaded by {att.uploadedByName || 'User'} on {formatDateTime(att.uploadedAt)}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              <button type="button" className="lead-quick-btn" onClick={() => handleDownloadAttachment(att)}>
                                Download
                              </button>
                              <button type="button" className="lead-quick-btn" style={{ color: '#dc2626', borderColor: '#fecaca' }} onClick={() => handleDeleteAttachment(att._id)}>
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 2: ACTIVITIES
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'activities' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Log Activity Form */}
                  <form onSubmit={handleActivity} className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>+ Log Activity or BD Interaction</span>
                    </h4>
                    <div className="bd-form-grid">
                      <div className="bd-form-group">
                        <label>Activity Type *</label>
                        <select
                          value={activityForm.type}
                          onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value })}
                        >
                          <option value="Call">📞 Phone Call</option>
                          <option value="WhatsApp">💬 WhatsApp Interaction</option>
                          <option value="Email">✉️ Email Sent / Received</option>
                          <option value="Meeting">🤝 Meeting Note</option>
                          <option value="Follow-up">⏰ Follow-up Task</option>
                          <option value="Note">📝 Internal Note</option>
                          <option value="Proposal">📄 Proposal Shared</option>
                          <option value="Other">📌 Other Interaction</option>
                        </select>
                      </div>

                      <div className="bd-form-group">
                        <label>Subject / Summary *</label>
                        <input
                          type="text"
                          required
                          value={activityForm.title}
                          onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })}
                          placeholder="e.g. Discussed cloud migration architecture"
                        />
                      </div>

                      <div className="bd-form-group">
                        <label>Interaction Outcome</label>
                        <select
                          value={activityForm.outcome}
                          onChange={(e) => setActivityForm({ ...activityForm, outcome: e.target.value })}
                        >
                          <option value="Connected">Connected &amp; Discussed</option>
                          <option value="Proposal Required">Proposal Required</option>
                          <option value="Quotation Required">Quotation Required</option>
                          <option value="Follow-up Required">Follow-up Required</option>
                          <option value="Interested">High Interest Shown</option>
                          <option value="Not Interested">Not Interested</option>
                          <option value="No Answer">No Answer / Left Message</option>
                        </select>
                      </div>

                      <div className="bd-form-group">
                        <label>Next Action Required</label>
                        <input
                          type="text"
                          value={activityForm.nextAction}
                          onChange={(e) => setActivityForm({ ...activityForm, nextAction: e.target.value })}
                          placeholder="e.g. Send revised architecture estimate"
                        />
                      </div>

                      <div className="bd-form-group">
                        <label>Next Follow-Up Date</label>
                        <input
                          type="date"
                          value={activityForm.nextFollowUpDate}
                          onChange={(e) => setActivityForm({ ...activityForm, nextFollowUpDate: e.target.value })}
                        />
                      </div>

                      <div className="bd-form-group">
                        <label>Next Follow-Up Time</label>
                        <input
                          type="text"
                          value={activityForm.nextFollowUpTime}
                          onChange={(e) => setActivityForm({ ...activityForm, nextFollowUpTime: e.target.value })}
                          placeholder="e.g. 03:30 PM"
                        />
                      </div>

                      <div className="bd-form-group bd-form-full">
                        <label>Detailed Interaction Notes</label>
                        <textarea
                          rows="2"
                          value={activityForm.notes}
                          onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                          placeholder="Key talking points, client feedback, tech specifications..."
                        />
                      </div>
                    </div>

                    <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                        {submitting ? 'Saving...' : 'Save Activity Record'}
                      </button>
                    </div>
                  </form>

                  {/* Activity Timeline Stream */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>Timeline of Interactions ({activities.length})</span>
                    </h4>
                    {activities.length === 0 ? (
                      <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No interaction logs recorded yet.</p>
                    ) : (
                      <div className="lead-timeline">
                        {activities.map((act) => (
                          <div key={act._id} className="lead-timeline-item">
                            <div
                              className="lead-timeline-icon"
                              style={{
                                background:
                                  act.type === 'Call'
                                    ? '#eff6ff'
                                    : act.type === 'WhatsApp'
                                    ? '#ecfdf5'
                                    : act.type === 'Email'
                                    ? '#f3e8ff'
                                    : act.type === 'Meeting'
                                    ? '#fffbeb'
                                    : '#f8fafc',
                                color:
                                  act.type === 'Call'
                                    ? '#2563eb'
                                    : act.type === 'WhatsApp'
                                    ? '#059669'
                                    : act.type === 'Email'
                                    ? '#7c3aed'
                                    : act.type === 'Meeting'
                                    ? '#d97706'
                                    : '#475569',
                              }}
                            >
                              {act.type === 'Call' ? '📞' : act.type === 'WhatsApp' ? '💬' : act.type === 'Email' ? '✉️' : act.type === 'Meeting' ? '🤝' : '📝'}
                            </div>
                            <div className="lead-timeline-body">
                              <div className="lead-timeline-head">
                                <span className="lead-timeline-title">{act.title}</span>
                                <span className="lead-timeline-time">{formatDateTime(act.createdAt)}</span>
                              </div>
                              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                Type: <strong>{act.type}</strong> • Logged by: {act.userName || act.user?.firstName || 'BD Staff'}
                              </div>
                              {act.notes && <p className="lead-timeline-desc">{act.notes}</p>}
                              {act.outcome && (
                                <span className="lead-timeline-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                                  Outcome: {act.outcome}
                                </span>
                              )}
                              {act.nextAction && (
                                <div style={{ fontSize: '0.78rem', color: '#2563eb', fontWeight: 600, marginTop: '0.3rem' }}>
                                  👉 Next: {act.nextAction}
                                </div>
                              )}
                              {act.nextFollowUpDate && (
                                <div style={{ fontSize: '0.75rem', color: '#d97706', fontWeight: 600, marginTop: '0.2rem' }}>
                                  ⏰ Scheduled Follow-up: {formatDate(act.nextFollowUpDate)}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 3: FOLLOW-UPS MANAGEMENT
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'follow-ups' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Schedule Follow-up Form */}
                  <form onSubmit={handleCreateFollowUp} className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>+ Schedule New Follow-up</span>
                    </h4>
                    <div className="bd-form-grid">
                      <div className="bd-form-group">
                        <label>Follow-up Date *</label>
                        <input
                          type="date"
                          required
                          value={newFollowUpForm.followUpDate}
                          onChange={(e) => setNewFollowUpForm({ ...newFollowUpForm, followUpDate: e.target.value })}
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Follow-up Time</label>
                        <input
                          type="text"
                          value={newFollowUpForm.followUpTime}
                          onChange={(e) => setNewFollowUpForm({ ...newFollowUpForm, followUpTime: e.target.value })}
                          placeholder="e.g. 11:30 AM"
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Objective / Title</label>
                        <input
                          type="text"
                          value={newFollowUpForm.title}
                          onChange={(e) => setNewFollowUpForm({ ...newFollowUpForm, title: e.target.value })}
                          placeholder="e.g. Call client for feedback on proposal"
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Priority</label>
                        <select
                          value={newFollowUpForm.priority}
                          onChange={(e) => setNewFollowUpForm({ ...newFollowUpForm, priority: e.target.value })}
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      </div>
                      <div className="bd-form-group bd-form-full">
                        <label>Follow-up Preparation Notes</label>
                        <textarea
                          rows="2"
                          value={newFollowUpForm.notes}
                          onChange={(e) => setNewFollowUpForm({ ...newFollowUpForm, notes: e.target.value })}
                          placeholder="Key topics to discuss, documents to share..."
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                        {submitting ? 'Scheduling...' : 'Save Follow-up'}
                      </button>
                    </div>
                  </form>

                  {/* Follow-up Filter Tabs */}
                  <div className="lead-card-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <h4 className="lead-card-section-title" style={{ margin: 0 }}>
                        <span>Follow-up Management Desk</span>
                      </h4>
                      <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: '8px', padding: '2px', gap: '2px' }}>
                        {['all', 'today', 'upcoming', 'overdue', 'completed'].map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setFollowUpFilter(f)}
                            style={{
                              border: 'none',
                              background: followUpFilter === f ? '#fff' : 'transparent',
                              color: followUpFilter === f ? '#0284c7' : '#64748b',
                              fontWeight: 600,
                              fontSize: '0.76rem',
                              padding: '0.3rem 0.65rem',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              textTransform: 'capitalize',
                              boxShadow: followUpFilter === f ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                            }}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredFollowUps.length === 0 ? (
                      <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>
                        No follow-ups matching this filter.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {filteredFollowUps.map((item) => {
                          const isDone = item.followUpStatus === 'Completed';
                          const isOverdue =
                            !isDone &&
                            new Date(item.followUpDate || item.nextFollowUpDate) < new Date();
                          const cardClass = isDone
                            ? 'completed'
                            : isOverdue
                            ? 'overdue'
                            : 'upcoming';

                          return (
                            <div key={item._id} className={`fu-item-card ${cardClass}`}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                  <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>
                                    {item.title || 'Scheduled Follow-up'}
                                  </strong>
                                  <span style={{ display: 'block', fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                                    Target Date: <strong>{formatDate(item.followUpDate || item.nextFollowUpDate)}</strong> ({item.followUpTime || '10:00 AM'})
                                  </span>
                                </div>
                                <span
                                  className={`lead-priority-badge ${
                                    isDone
                                      ? 'lead-priority-Low'
                                      : isOverdue
                                      ? 'lead-priority-Urgent'
                                      : 'lead-priority-Medium'
                                  }`}
                                >
                                  {item.followUpStatus || 'Pending'}
                                </span>
                              </div>

                              {item.notes && (
                                <p style={{ margin: 0, fontSize: '0.8rem', color: '#475569', lineHeight: 1.4 }}>
                                  {item.notes}
                                </p>
                              )}

                              {!isDone && (
                                <div className="fu-actions-row">
                                  <button
                                    type="button"
                                    className="fu-action-btn fu-btn-complete"
                                    onClick={() => handleFollowUpAction(item._id, 'complete')}
                                  >
                                    ✓ Complete
                                  </button>
                                  <button
                                    type="button"
                                    className="fu-action-btn fu-btn-reschedule"
                                    onClick={() => handleFollowUpAction(item._id, 'reschedule')}
                                  >
                                    📅 Reschedule
                                  </button>
                                  <button
                                    type="button"
                                    className="fu-action-btn fu-btn-cancel"
                                    onClick={() => handleFollowUpAction(item._id, 'cancel')}
                                  >
                                    ✕ Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 4: MEETINGS
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'meetings' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Schedule Meeting Form */}
                  <form onSubmit={handleMeeting} className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>📅 Schedule Discovery / Client Demo Meeting</span>
                    </h4>
                    <div className="bd-form-grid">
                      <div className="bd-form-group bd-form-full">
                        <label>Meeting Title *</label>
                        <input
                          type="text"
                          required
                          value={meetingForm.title}
                          onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
                          placeholder="e.g. Solution Demo & Commercial Negotiation"
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Date &amp; Time *</label>
                        <input
                          type="datetime-local"
                          required
                          value={meetingForm.startAt}
                          onChange={(e) => setMeetingForm({ ...meetingForm, startAt: e.target.value })}
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Meeting Type</label>
                        <select
                          value={meetingForm.meetingType}
                          onChange={(e) => setMeetingForm({ ...meetingForm, meetingType: e.target.value })}
                        >
                          <option value="Video Call">Video Call</option>
                          <option value="In-Person">In-Person at Office</option>
                          <option value="Client Office">Client Office Visit</option>
                          <option value="Phone Call">Phone Call</option>
                        </select>
                      </div>
                      <div className="bd-form-group">
                        <label>Platform / Location</label>
                        <input
                          type="text"
                          value={meetingForm.location}
                          onChange={(e) => setMeetingForm({ ...meetingForm, location: e.target.value })}
                          placeholder="Google Meet / Zoom / Office"
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Video Call Link</label>
                        <input
                          type="text"
                          value={meetingForm.meetingLink}
                          onChange={(e) => setMeetingForm({ ...meetingForm, meetingLink: e.target.value })}
                          placeholder="https://meet.google.com/..."
                        />
                      </div>
                      <div className="bd-form-group bd-form-full">
                        <label>Agenda &amp; Discussion Topics</label>
                        <textarea
                          rows="2"
                          value={meetingForm.agenda}
                          onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
                          placeholder="Architecture review, team introduction, quotation review..."
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                        {submitting ? 'Scheduling...' : 'Schedule & Sync Calendar'}
                      </button>
                    </div>
                  </form>

                  {/* Scheduled Meetings List */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>Scheduled Meetings ({meetings.length})</span>
                    </h4>
                    {meetings.length === 0 ? (
                      <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No meetings scheduled for this lead yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {meetings.map((m) => (
                          <div
                            key={m._id}
                            style={{
                              border: '1px solid #e2e8f0',
                              borderRadius: '10px',
                              padding: '1rem',
                              background: '#ffffff',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div>
                                <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>{m.title}</strong>
                                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                                  📅 {formatDateTime(m.startAt)} • Location: {m.location || 'Online'}
                                </div>
                              </div>
                              <span
                                className={`lead-priority-badge ${
                                  m.status === 'Completed'
                                    ? 'lead-priority-Low'
                                    : m.status === 'Cancelled'
                                    ? 'lead-priority-Urgent'
                                    : 'lead-priority-Medium'
                                }`}
                              >
                                {m.status || 'Scheduled'}
                              </span>
                            </div>

                            {m.meetingLink && (
                              <div style={{ marginTop: '0.4rem', fontSize: '0.8rem' }}>
                                🔗 <a href={m.meetingLink} target="_blank" rel="noreferrer" style={{ color: '#0284c7', fontWeight: 600 }}>
                                  Join Video Call Link ↗
                                </a>
                              </div>
                            )}

                            {m.agenda && (
                              <p style={{ margin: '0.4rem 0 0 0', fontSize: '0.8rem', color: '#475569', background: '#f8fafc', padding: '0.5rem', borderRadius: '6px' }}>
                                Agenda: {m.agenda}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 5: PROPOSALS & QUOTATIONS
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'proposals' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Proposal Generator */}
                  <form onSubmit={handleCreateProposal} className="lead-card-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h4 className="lead-card-section-title" style={{ margin: 0 }}>
                        <span>Generate Proposal or Commercial Quotation</span>
                      </h4>
                      <button
                        type="button"
                        className="bd-btn-sm"
                        onClick={() => handleAddProposalItem(null)}
                      >
                        + Add Custom Item
                      </button>
                    </div>

                    <div className="bd-form-grid">
                      <div className="bd-form-group">
                        <label>Document Type *</label>
                        <select
                          value={proposalForm.documentType}
                          onChange={(e) => setProposalForm({ ...proposalForm, documentType: e.target.value })}
                        >
                          <option value="Proposal">Formal Proposal</option>
                          <option value="Quotation">Commercial Quotation</option>
                        </select>
                      </div>
                      <div className="bd-form-group">
                        <label>Document Title *</label>
                        <input
                          type="text"
                          required
                          value={proposalForm.title}
                          onChange={(e) => setProposalForm({ ...proposalForm, title: e.target.value })}
                          placeholder="e.g. Enterprise Web Solution Quotation"
                        />
                      </div>
                    </div>

                    {/* Quick Package Selector */}
                    {services.length > 0 && (
                      <div style={{ marginTop: '0.85rem' }}>
                        <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '600' }}>
                          Add Standard Service Package:
                        </span>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                          {services.map((srv) => (
                            <button
                              key={srv._id}
                              type="button"
                              className="bd-btn-sm"
                              style={{ background: '#f8fafc' }}
                              onClick={() => handleAddProposalItem(srv)}
                            >
                              + {srv.name} ({formatINR(srv.basePrice)})
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Line Items Table */}
                    <div style={{ marginTop: '1rem', border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                      <table className="leads-table">
                        <thead>
                          <tr>
                            <th>Item Name / Deliverable</th>
                            <th style={{ width: '75px' }}>Qty</th>
                            <th style={{ width: '125px' }}>Rate (₹)</th>
                            <th style={{ width: '100px' }}>Disc (₹)</th>
                            <th style={{ width: '120px' }}>Total</th>
                            <th style={{ width: '40px' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {proposalForm.items.map((item, idx) => {
                            const lineTotal = Math.max(0, (item.qty * item.rate) - (item.discount || 0));
                            return (
                              <tr key={idx}>
                                <td>
                                  <input
                                    type="text"
                                    required
                                    style={{ width: '100%', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '0.3rem' }}
                                    value={item.name}
                                    placeholder="Service / Feature"
                                    onChange={(e) => {
                                      const updated = [...proposalForm.items];
                                      updated[idx].name = e.target.value;
                                      setProposalForm({ ...proposalForm, items: updated });
                                    }}
                                  />
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    min="1"
                                    style={{ width: '100%', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '0.3rem' }}
                                    value={item.qty}
                                    onChange={(e) => {
                                      const updated = [...proposalForm.items];
                                      updated[idx].qty = Number(e.target.value) || 1;
                                      setProposalForm({ ...proposalForm, items: updated });
                                    }}
                                  />
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    min="0"
                                    style={{ width: '100%', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '0.3rem' }}
                                    value={item.rate}
                                    onChange={(e) => {
                                      const updated = [...proposalForm.items];
                                      updated[idx].rate = Number(e.target.value) || 0;
                                      setProposalForm({ ...proposalForm, items: updated });
                                    }}
                                  />
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    min="0"
                                    style={{ width: '100%', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '0.3rem' }}
                                    value={item.discount}
                                    onChange={(e) => {
                                      const updated = [...proposalForm.items];
                                      updated[idx].discount = Number(e.target.value) || 0;
                                      setProposalForm({ ...proposalForm, items: updated });
                                    }}
                                  />
                                </td>
                                <td>
                                  <strong>{formatINR(lineTotal)}</strong>
                                </td>
                                <td>
                                  {proposalForm.items.length > 1 && (
                                    <button
                                      type="button"
                                      style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1.1rem' }}
                                      onClick={() => {
                                        const updated = proposalForm.items.filter((_, i) => i !== idx);
                                        setProposalForm({ ...proposalForm, items: updated });
                                      }}
                                    >
                                      &times;
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                        {submitting ? 'Generating...' : `Save & Generate ${proposalForm.documentType}`}
                      </button>
                    </div>
                  </form>

                  {/* Existing Proposals List */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>Proposals &amp; Quotations History ({proposals.length})</span>
                    </h4>
                    {proposals.length === 0 ? (
                      <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No proposals generated yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {proposals.map((pr) => (
                          <div
                            key={pr._id}
                            style={{
                              border: '1px solid #e2e8f0',
                              borderRadius: '10px',
                              padding: '1rem',
                              background: '#f8fafc',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <span className="bd-lead-code">{pr.proposalNumber}</span>
                                <span
                                  style={{
                                    marginLeft: '0.5rem',
                                    fontSize: '0.75rem',
                                    fontWeight: '700',
                                    background: '#e0e7ff',
                                    color: '#4338ca',
                                    padding: '0.15rem 0.45rem',
                                    borderRadius: '4px',
                                  }}
                                >
                                  Version {pr.version}
                                </span>
                                <h5 style={{ margin: '0.35rem 0 0.2rem 0', fontSize: '0.95rem', color: '#0f172a' }}>
                                  {pr.title}
                                </h5>
                                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                  Date: {formatDate(pr.proposalDate)} • Valid Until: {formatDate(pr.validUntil)}
                                </span>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <strong style={{ fontSize: '1.15rem', color: '#059669', display: 'block' }}>
                                  {formatINR(pr.total)}
                                </strong>
                                <span className="bd-priority-pill bd-priority-Low">
                                  {pr.status}
                                </span>
                              </div>
                            </div>

                            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className="bd-btn-sm"
                                onClick={() => handleReviseProposal(pr._id)}
                              >
                                ⚡ Revise to V{pr.version + 1}
                              </button>
                            </div>

                            {pr.revisions?.length > 0 && (
                              <div style={{ marginTop: '0.85rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0' }}>
                                <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
                                  Revision History ({pr.revisions.length}):
                                </span>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.4rem' }}>
                                  {pr.revisions.map((rev, rIdx) => (
                                    <div
                                      key={rIdx}
                                      style={{
                                        fontSize: '0.78rem',
                                        background: '#ffffff',
                                        padding: '0.45rem 0.65rem',
                                        borderRadius: '6px',
                                        border: '1px solid #e2e8f0',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                      }}
                                    >
                                      <span>
                                        <strong>V{rev.version}</strong>: {rev.reason} (by {rev.revisedBy})
                                      </span>
                                      <strong>{formatINR(rev.total)}</strong>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 6: NEGOTIATION
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'negotiation' && (
                <form onSubmit={handleNegotiate} className="lead-card-section">
                  <h4 className="lead-card-section-title">
                    <span>🤝 Commercial Negotiation Tracking</span>
                  </h4>
                  <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.25rem' }}>
                    Record commercial counter-offers, approved client discounts, and milestone payment terms.
                  </p>

                  <div className="bd-form-grid">
                    <div className="bd-form-group">
                      <label>Revised Agreed Amount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={negotiateForm.revisedAmount}
                        onChange={(e) => setNegotiateForm({ ...negotiateForm, revisedAmount: e.target.value })}
                        placeholder={`Current Quoted: ₹${lead.dealValue || lead.estimatedValue || 0}`}
                      />
                    </div>
                    <div className="bd-form-group">
                      <label>Agreed Discount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={negotiateForm.discount}
                        onChange={(e) => setNegotiateForm({ ...negotiateForm, discount: e.target.value })}
                        placeholder="e.g. 15000"
                      />
                    </div>
                    <div className="bd-form-group bd-form-full">
                      <label>Negotiated Payment Terms</label>
                      <input
                        type="text"
                        value={negotiateForm.terms}
                        onChange={(e) => setNegotiateForm({ ...negotiateForm, terms: e.target.value })}
                        placeholder="e.g. 40% Advance, 30% Milestone 1, 30% Delivery"
                      />
                    </div>
                    <div className="bd-form-group bd-form-full">
                      <label>Client Counter-Offer / Verbal Notes</label>
                      <textarea
                        rows="2"
                        value={negotiateForm.clientResponse}
                        onChange={(e) => setNegotiateForm({ ...negotiateForm, clientResponse: e.target.value })}
                        placeholder="Client requested additional sprint or discount confirmation..."
                      />
                    </div>
                  </div>

                  <div style={{ marginTop: '1.25rem', textAlign: 'right' }}>
                    <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                      {submitting ? 'Saving...' : 'Record Negotiation Round'}
                    </button>
                  </div>
                </form>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 7: WON / LOST
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'won-lost' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
                  {/* Mark WON */}
                  <form onSubmit={handleMarkWon} className="lead-card-section" style={{ borderTop: '4px solid #10b981' }}>
                    <h4 className="lead-card-section-title" style={{ color: '#059669' }}>
                      <span>🏆 Close as WON Deal</span>
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.25rem' }}>
                      Converts lead to official Client in Atlas, generates Commercial Deal, and enables Handover workflow.
                    </p>

                    <div className="bd-form-group" style={{ marginBottom: '1rem' }}>
                      <label>Final Deal Value (₹) *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={wonForm.finalValue}
                        onChange={(e) => setWonForm({ ...wonForm, finalValue: e.target.value })}
                        placeholder="e.g. 180000"
                      />
                    </div>

                    <div className="bd-form-group" style={{ marginBottom: '1rem' }}>
                      <label>Payment Terms *</label>
                      <input
                        type="text"
                        required
                        value={wonForm.paymentTerms}
                        onChange={(e) => setWonForm({ ...wonForm, paymentTerms: e.target.value })}
                      />
                    </div>

                    <div className="bd-form-group" style={{ marginBottom: '1rem' }}>
                      <label>Expected Project Start Date</label>
                      <input
                        type="date"
                        value={wonForm.expectedStartDate}
                        onChange={(e) => setWonForm({ ...wonForm, expectedStartDate: e.target.value })}
                      />
                    </div>

                    <button
                      type="submit"
                      className="bd-btn bd-btn-primary"
                      style={{ width: '100%', background: '#059669', justifyContent: 'center' }}
                      disabled={submitting}
                    >
                      {submitting ? 'Closing Deal...' : '🎉 Confirm WON & Convert to Client'}
                    </button>
                  </form>

                  {/* Mark LOST */}
                  <form onSubmit={handleMarkLost} className="lead-card-section" style={{ borderTop: '4px solid #ef4444' }}>
                    <h4 className="lead-card-section-title" style={{ color: '#dc2626' }}>
                      <span>❌ Mark Opportunity as LOST</span>
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.25rem' }}>
                      Lost reason is mandatory for commercial intelligence and reporting.
                    </p>

                    <div className="bd-form-group" style={{ marginBottom: '1rem' }}>
                      <label>Lost Reason (Mandatory) *</label>
                      <select
                        value={lostForm.lostReason}
                        onChange={(e) => setLostForm({ ...lostForm, lostReason: e.target.value })}
                        required
                      >
                        <option value="Budget too high">Budget too high</option>
                        <option value="Competitor selected">Competitor selected</option>
                        <option value="Not interested">Not interested</option>
                        <option value="No response">No response</option>
                        <option value="Requirement cancelled">Requirement cancelled</option>
                        <option value="Timing issue">Timing issue</option>
                        <option value="Service not suitable">Service not suitable</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div className="bd-form-group" style={{ marginBottom: '1.5rem' }}>
                      <label>Lost Notes &amp; Competitive Analysis</label>
                      <textarea
                        rows="3"
                        value={lostForm.lostNotes}
                        onChange={(e) => setLostForm({ ...lostForm, lostNotes: e.target.value })}
                        placeholder="Details of competitor pricing or budget reason..."
                      />
                    </div>

                    <button
                      type="submit"
                      className="bd-btn"
                      style={{ width: '100%', background: '#dc2626', color: '#ffffff', justifyContent: 'center' }}
                      disabled={submitting}
                    >
                      {submitting ? 'Saving...' : 'Record as LOST'}
                    </button>
                  </form>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 8: HANDOVER
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'handover' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <form onSubmit={handleCreateHandover} className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>🚀 Commercial Handover to PM &amp; Finance</span>
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.25rem' }}>
                      Initiates project delivery and financial invoicing. Requires lead to be marked WON.
                    </p>

                    <div className="bd-form-grid">
                      <div className="bd-form-group bd-form-full">
                        <label>Project Title *</label>
                        <input
                          type="text"
                          required
                          value={handoverForm.projectName}
                          onChange={(e) => setHandoverForm({ ...handoverForm, projectName: e.target.value })}
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Final Contract Value (₹) *</label>
                        <input
                          type="number"
                          required
                          value={handoverForm.finalAmount}
                          onChange={(e) => setHandoverForm({ ...handoverForm, finalAmount: e.target.value })}
                        />
                      </div>
                      <div className="bd-form-group">
                        <label>Timeline / Duration</label>
                        <input
                          type="text"
                          value={handoverForm.timeline}
                          onChange={(e) => setHandoverForm({ ...handoverForm, timeline: e.target.value })}
                        />
                      </div>
                      <div className="bd-form-group bd-form-full">
                        <label>Approved Scope of Work *</label>
                        <textarea
                          rows="2"
                          required
                          value={handoverForm.scopeOfWork}
                          onChange={(e) => setHandoverForm({ ...handoverForm, scopeOfWork: e.target.value })}
                        />
                      </div>
                      <div className="bd-form-group bd-form-full">
                        <label>Key Deliverables</label>
                        <textarea
                          rows="2"
                          value={handoverForm.deliverables}
                          onChange={(e) => setHandoverForm({ ...handoverForm, deliverables: e.target.value })}
                          placeholder="Source code, deployed URL, cloud infra credentials..."
                        />
                      </div>
                      <div className="bd-form-group bd-form-full">
                        <label>Special Commitments to Client</label>
                        <input
                          type="text"
                          value={handoverForm.specialCommitments}
                          onChange={(e) => setHandoverForm({ ...handoverForm, specialCommitments: e.target.value })}
                          placeholder="e.g. Free 1 month AMC support after handover"
                        />
                      </div>
                    </div>

                    <div style={{ marginTop: '1.25rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                        {submitting ? 'Submitting...' : 'Submit Handover for PM & Finance Review'}
                      </button>
                    </div>
                  </form>

                  {/* Accept Handover Action */}
                  {lead.convertedDeal && (
                    <div className="lead-card-section" style={{ background: '#f8fafc', border: '1px dashed #cbd5e1' }}>
                      <h4 className="lead-card-section-title">
                        <span>Commercial Handover Review Workflow</span>
                      </h4>
                      <p style={{ fontSize: '0.82rem', color: '#64748b' }}>
                        Authorized Managers / Finance Officers can verify the commercial handover to initiate technical development.
                      </p>
                      {lead.convertedDeal?.handover && (
                        <div style={{ marginTop: '0.75rem' }}>
                          <button
                            type="button"
                            className="bd-btn bd-btn-primary"
                            style={{ background: '#059669' }}
                            onClick={() => handleAcceptHandover(lead.convertedDeal.handover?._id || lead.convertedDeal.handover)}
                          >
                            ✓ Accept Handover (Auto-Create Project &amp; Finance Invoice)
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 9: ASSIGNMENT
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'assignment' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <form onSubmit={handleAssign} className="lead-card-section">
                    <h4 className="lead-card-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>👤 Assign or Reassign Lead Owner</span>
                      {isManagerOrAdmin && lead.owner && (
                        <button
                          type="button"
                          className="lead-quick-btn"
                          style={{ color: '#b45309', borderColor: '#fcd34d', background: '#fffbeb' }}
                          onClick={handleUnassign}
                          disabled={submitting}
                        >
                          Unassign to Admin Queue
                        </button>
                      )}
                    </h4>
                    <div className="bd-form-grid">
                      <div className="bd-form-group">
                        <label>Select BD Employee *</label>
                        <select
                          required
                          value={assignForm.assigneeId}
                          onChange={(e) => setAssignForm({ ...assignForm, assigneeId: e.target.value })}
                        >
                          <option value="">-- Choose Employee --</option>
                          {employees.map((emp) => (
                            <option key={emp._id} value={emp._id}>
                              {emp.firstName} {emp.lastName} ({emp.department || 'BD'} • {emp.designation || 'Staff'})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="bd-form-group">
                        <label>Reason for Assignment</label>
                        <input
                          type="text"
                          value={assignForm.reason}
                          onChange={(e) => setAssignForm({ ...assignForm, reason: e.target.value })}
                          placeholder="e.g. Territory alignment, workload balancing"
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                      <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
                        {submitting ? 'Reassigning...' : 'Confirm Lead Assignment'}
                      </button>
                    </div>
                  </form>

                  {/* Assignment History Table */}
                  <div className="lead-card-section">
                    <h4 className="lead-card-section-title">
                      <span>Assignment Audit Trail</span>
                    </h4>
                    {lead.assignmentHistory?.length === 0 ? (
                      <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>
                        No reassignments recorded. Lead remains with original creator.
                      </p>
                    ) : (
                      <table className="leads-table">
                        <thead>
                          <tr>
                            <th>Assigned By</th>
                            <th>Assigned To</th>
                            <th>Date &amp; Time</th>
                            <th>Reason</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lead.assignmentHistory.map((ah, idx) => (
                            <tr key={idx}>
                              <td>{ah.assignedByName || 'Admin'}</td>
                              <td><strong>{ah.assignedToName}</strong></td>
                              <td>{formatDateTime(ah.assignedAt)}</td>
                              <td>{ah.reason || 'N/A'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 10: AUDIT HISTORY
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'history' && (
                <div className="lead-card-section">
                  <h4 className="lead-card-section-title">
                    <span>🛡️ Traceable Audit History</span>
                  </h4>
                  {lead.history?.length === 0 ? (
                    <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No history records found.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      {lead.history.map((h, i) => (
                        <div
                          key={i}
                          style={{
                            borderLeft: '3px solid #0284c7',
                            padding: '0.5rem 0.85rem',
                            background: '#f8fafc',
                            borderRadius: '0 6px 6px 0',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                            <strong style={{ color: '#0f172a' }}>{h.action}</strong>
                            <span style={{ color: '#94a3b8' }}>{formatDateTime(h.timestamp)}</span>
                          </div>
                          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                            {h.details} (by {h.performedByName})
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  TAB 11: AI RECOMMENDATIONS & PLAYBOOK
                 ──────────────────────────────────────────────────────── */}
              {activeTab === 'ai-recommendations' && (
                <div className="lead-card-section" style={{ borderLeft: '4px solid #6366f1' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h4 className="lead-card-section-title" style={{ margin: 0 }}>
                        <span>✨ Contextual AI Playbook &amp; Recommendations</span>
                      </h4>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                        Live intelligence based on lead status, activity timeline, and past deals.
                      </p>
                    </div>
                    {drawerAiRec?.scoring && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#f8fafc', padding: '0.35rem 0.75rem', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Lead Score:</span>
                        <strong style={{ fontSize: '0.95rem', color: '#1e293b' }}>{drawerAiRec.scoring.score}/100</strong>
                        <span style={{
                          padding: '0.15rem 0.5rem',
                          borderRadius: 999,
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: drawerAiRec.scoring.grade === 'A' ? '#dcfce7' : drawerAiRec.scoring.grade === 'B' ? '#e0f2fe' : '#fee2e2',
                          color: drawerAiRec.scoring.grade === 'A' ? '#15803d' : drawerAiRec.scoring.grade === 'B' ? '#0369a1' : '#b91c1c'
                        }}>
                          Grade {drawerAiRec.scoring.grade} • {drawerAiRec.scoring.urgency.toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Playbook selector */}
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                    {[
                      { key: 'conversion', label: '🎯 Conversion Play' },
                      { key: 'next_action', label: '⚡ Next Action' },
                      { key: 'follow_up', label: '📞 Follow-up Script' },
                      { key: 'meeting_prep', label: '🤝 Meeting Brief' },
                      { key: 'service_pitch', label: '💼 Service Pitch' },
                    ].map(tab => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setDrawerAiAction(tab.key);
                          loadDrawerAiRec(tab.key);
                        }}
                        style={{
                          padding: '0.35rem 0.75rem',
                          fontSize: '0.78rem',
                          borderRadius: 6,
                          border: '1px solid',
                          borderColor: drawerAiAction === tab.key ? '#6366f1' : '#e2e8f0',
                          background: drawerAiAction === tab.key ? '#e0e7ff' : '#ffffff',
                          color: drawerAiAction === tab.key ? '#4338ca' : '#475569',
                          fontWeight: drawerAiAction === tab.key ? 600 : 500,
                          cursor: 'pointer',
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {drawerAiLoading ? (
                    <div style={{ textAlign: 'center', padding: '2.5rem', color: '#6366f1', fontSize: '0.88rem' }}>
                      ⚡ Generating real-time AI playbook from Atlas records…
                    </div>
                  ) : drawerAiRec ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ background: '#f8fafc', padding: '0.9rem', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                          Strategic Guidance
                        </div>
                        <div style={{ fontSize: '0.9rem', color: '#1e293b', lineHeight: 1.5, fontWeight: 500 }}>
                          {drawerAiRec.recommendation}
                        </div>
                        {drawerAiRec.actionPlan && (
                          <div style={{ marginTop: '0.5rem', fontSize: '0.82rem', color: '#475569' }}>
                            <strong>Suggested Next Move:</strong> {drawerAiRec.actionPlan}
                          </div>
                        )}
                      </div>

                      {drawerAiRec.script && (
                        <div style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 8, padding: '0.9rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                              Recommended Script / Talking Points:
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(drawerAiRec.script);
                                setDrawerAiCopied(true);
                                setTimeout(() => setDrawerAiCopied(false), 2000);
                              }}
                              style={{
                                padding: '0.2rem 0.6rem',
                                fontSize: '0.72rem',
                                borderRadius: 4,
                                border: '1px solid #cbd5e1',
                                background: '#fff',
                                color: '#1e293b',
                                cursor: 'pointer',
                              }}
                            >
                              {drawerAiCopied ? '✓ Copied!' : '📋 Copy Script'}
                            </button>
                          </div>
                          <pre style={{ margin: 0, fontFamily: 'inherit', fontSize: '0.83rem', color: '#0f172a', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                            {drawerAiRec.script}
                          </pre>
                        </div>
                      )}

                      {drawerAiRec.recommendedService && (
                        <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                          💡 <strong>Best Pitch Match:</strong> {drawerAiRec.recommendedService}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                      No playbook generated yet. Click any button above to generate insights.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
