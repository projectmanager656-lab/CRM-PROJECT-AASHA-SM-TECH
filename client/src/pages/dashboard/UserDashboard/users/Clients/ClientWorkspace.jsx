import React, { useState, useEffect } from 'react';
import apiClient from '../../../../../services/apiClient';
import ClientFormModal from './ClientFormModal';
import './Clients.css';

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
    ? new Date(val).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const isValidMongoId = (id) => typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id);

const WORKSPACE_ASSISTANT_ACTIONS = [
  { id: 'strategy', label: '🎯 Account Strategy', tag: 'EXPANSION BLUEPRINT' },
  { id: 'next_action', label: '⚡ Next Best Action', tag: 'TACTICAL RECOMMENDATION' },
  { id: 'follow_up', label: '📅 Follow-up Suggestions', tag: 'CADENCE RECOMMENDATION' },
  { id: 'meeting_prep', label: '🤝 Meeting Prep', tag: 'EXECUTIVE BRIEFING' },
  { id: 'suggest_services', label: '📦 Service Offerings', tag: 'CROSS-SELL OPPORTUNITY' },
  { id: 'upsell', label: '📈 Upsell Potential', tag: 'EXPANSION STRATEGY' },
  { id: 'lead_generation', label: '🔍 Relationship Gen', tag: 'ACCOUNT MINING' },
  { id: 'discussion_points', label: '💬 Talking Points', tag: 'ENGAGEMENT SCRIPT' },
];

export default function ClientWorkspace({ clientId, onBack, onClientUpdated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 9 Functional Sections per Master Prompt Section 5
  // overview | contacts | timeline | meetings | documents | opportunities | projects | finance | notes
  const [activeTab, setActiveTab] = useState('overview');

  // Modals state
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCommModal, setShowCommModal] = useState(false);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [showOppModal, setShowOppModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showHealthModal, setShowHealthModal] = useState(false);
  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactToEdit, setContactToEdit] = useState(null);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);

  // Client Tasks & Documents state
  const [clientTaskForm, setClientTaskForm] = useState({ title: '', priority: 'Medium', dueDate: '', assignedTo: '', description: '' });
  const [clientDocCategory, setClientDocCategory] = useState('Contract / MSA');
  const [clientDocFile, setClientDocFile] = useState(null);

  // Business Growth Assistant (AI Recommendations for this client)
  const [workspaceAssistantAction, setWorkspaceAssistantAction] = useState('strategy');
  const [workspaceAssistantRec, setWorkspaceAssistantRec] = useState(null);
  const [workspaceAssistantLoading, setWorkspaceAssistantLoading] = useState(false);
  const [workspaceAssistantError, setWorkspaceAssistantError] = useState(null);
  const [workspaceCopyFeedback, setWorkspaceCopyFeedback] = useState(false);

  // Follow-up Actions
  const [selectedFollowUpForComplete, setSelectedFollowUpForComplete] = useState(null);
  const [completeForm, setCompleteForm] = useState({ outcome: 'Connected', notes: '', nextFollowUpDate: '' });
  const [selectedFollowUpForReschedule, setSelectedFollowUpForReschedule] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({ rescheduledToDate: '', rescheduledToTime: '10:00 AM', notes: '' });

  // Opportunity Lost Modal
  const [selectedOppForLost, setSelectedOppForLost] = useState(null);
  const [lostForm, setLostForm] = useState({ lostReason: 'Price too high', lostDate: '', competitor: '', notes: '' });

  // Form states for mutations
  const [commForm, setCommForm] = useState({
    type: 'Phone Call',
    date: new Date().toISOString().split('T')[0],
    summary: '',
    outcome: 'Connected',
    nextAction: '',
    nextFollowUpDate: '',
    notes: '',
  });

  const [followUpForm, setFollowUpForm] = useState({
    followUpDate: '',
    followUpTime: '10:00 AM',
    reason: '',
    priority: 'Medium',
    notes: '',
  });

  const [oppForm, setOppForm] = useState({
    title: '',
    service: 'Website Development',
    expectedValue: '',
    stage: 'Identified',
    expectedClosingDate: '',
    nextAction: '',
    notes: '',
  });

  const [contactForm, setContactForm] = useState({
    name: '',
    designation: '',
    department: '',
    email: '',
    phone: '',
    role: 'Primary Contact',
    isPrimary: false,
    notes: '',
  });

  const [meetingForm, setMeetingForm] = useState({
    title: '',
    date: new Date().toISOString().split('T')[0],
    time: '11:00 AM',
    durationMinutes: 45,
    meetingType: 'Online Video',
    location: 'Google Meet',
    meetingLink: '',
    agenda: '',
    assignedTo: '',
    notes: '',
  });

  const [noteForm, setNoteForm] = useState({ content: '' });
  const [statusForm, setStatusForm] = useState({ status: 'Active', reason: '' });
  const [healthForm, setHealthForm] = useState({ health: 'Healthy', reason: '' });
  const [ownerForm, setOwnerForm] = useState({ ownerId: '', reason: '' });

  // Timeline & Filters
  const [timelineEvents, setTimelineEvents] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineFilter, setTimelineFilter] = useState('all');

  // Employees for assignment
  const [employees, setEmployees] = useState([]);

  // Async Mutation feedback
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  useEffect(() => {
    let isCancelled = false;

    if (!clientId || !isValidMongoId(clientId)) {
      setError('Invalid or missing client ID. Please select a valid client from the list.');
      setLoading(false);
      setData(null);
      return;
    }

    setLoading(true);
    setError(null);

    const initLoad = async () => {
      try {
        const [clientRes, timelineRes] = await Promise.allSettled([
          apiClient.get(`/bd/clients/${clientId}`),
          apiClient.get(`/bd/clients/${clientId}/timeline`),
        ]);

        if (isCancelled) return;

        if (clientRes.status === 'fulfilled' && clientRes.value?.data?.success && clientRes.value?.data?.data?.client) {
          setData(clientRes.value.data.data);
          setError(null);
        } else {
          const errMsg =
            (clientRes.status === 'fulfilled' && clientRes.value?.data?.message) ||
            (clientRes.status === 'rejected' && clientRes.reason?.response?.data?.message) ||
            'Client record not found or could not be loaded.';
          setError(errMsg);
          setData(null);
        }

        if (timelineRes.status === 'fulfilled' && timelineRes.value?.data?.success) {
          setTimelineEvents(timelineRes.value.data.data || []);
        }
      } catch (err) {
        if (!isCancelled) {
          setError(err.response?.data?.message || err.message || 'Error fetching client details.');
          setData(null);
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    initLoad();
    fetchEmployees();

    return () => {
      isCancelled = true;
    };
  }, [clientId]);

  const fetchEmployees = async () => {
    try {
      const res = await apiClient.get('/bd/employees');
      if (res.data?.success) setEmployees(res.data.data || []);
    } catch (e) {
      // Ignore
    }
  };

  const loadClientDetails = async () => {
    if (!clientId || !isValidMongoId(clientId)) {
      setError('Invalid or missing client ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/bd/clients/${clientId}`);
      if (res.data?.success && res.data?.data?.client) {
        setData(res.data.data);
        setError(null);
      } else {
        setError(res.data?.message || 'Failed to load client details.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Error fetching client details.');
    } finally {
      setLoading(false);
    }
  };

  const loadTimeline = async () => {
    if (!clientId || !isValidMongoId(clientId)) return;
    setTimelineLoading(true);
    try {
      const res = await apiClient.get(`/bd/clients/${clientId}/timeline`);
      if (res.data?.success) {
        setTimelineEvents(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load timeline:', err);
    } finally {
      setTimelineLoading(false);
    }
  };

  // ── Log Activity / Communication ──
  const handleSaveCommunication = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.post(`/bd/clients/${clientId}/communications`, commForm);
      showToast('Activity recorded successfully.');
      setShowCommModal(false);
      setCommForm({
        type: 'Phone Call',
        date: new Date().toISOString().split('T')[0],
        summary: '',
        outcome: 'Connected',
        nextAction: '',
        nextFollowUpDate: '',
        notes: '',
      });
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to record communication.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Schedule Follow-up ──
  const handleSaveFollowUp = async (e) => {
    e.preventDefault();
    if (!followUpForm.followUpDate) {
      setActionError('Follow-up date is required.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.post(`/bd/clients/${clientId}/follow-ups`, followUpForm);
      showToast('Follow-up scheduled successfully.');
      setShowFollowUpModal(false);
      setFollowUpForm({
        followUpDate: '',
        followUpTime: '10:00 AM',
        reason: '',
        priority: 'Medium',
        notes: '',
      });
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to schedule follow-up.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Complete Follow-up ──
  const handleCompleteFollowUp = async (e) => {
    e.preventDefault();
    if (!selectedFollowUpForComplete) return;
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.patch(`/bd/clients/follow-ups/${selectedFollowUpForComplete._id}/complete`, completeForm);
      showToast('Follow-up marked completed.');
      setSelectedFollowUpForComplete(null);
      setCompleteForm({ outcome: 'Connected', notes: '', nextFollowUpDate: '' });
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to complete follow-up.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Reschedule Follow-up ──
  const handleRescheduleFollowUp = async (e) => {
    e.preventDefault();
    if (!selectedFollowUpForReschedule || !rescheduleForm.rescheduledToDate) {
      setActionError('New follow-up date is required.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.patch(`/bd/clients/follow-ups/${selectedFollowUpForReschedule._id}/reschedule`, rescheduleForm);
      showToast('Follow-up rescheduled.');
      setSelectedFollowUpForReschedule(null);
      setRescheduleForm({ rescheduledToDate: '', rescheduledToTime: '10:00 AM', notes: '' });
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to reschedule follow-up.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Create Opportunity ──
  const handleCreateOpportunity = async (e) => {
    e.preventDefault();
    if (!oppForm.title || !oppForm.expectedValue) {
      setActionError('Title and estimated value are required.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.post(`/bd/clients/${clientId}/opportunities`, oppForm);
      showToast('Opportunity created successfully.');
      setShowOppModal(false);
      setOppForm({
        title: '',
        service: 'Website Development',
        expectedValue: '',
        stage: 'Identified',
        expectedClosingDate: '',
        nextAction: '',
        notes: '',
      });
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to create opportunity.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Update Opportunity Stage ──
  const handleUpdateOppStage = async (dealId, stage) => {
    try {
      await apiClient.patch(`/bd/clients/opportunities/${dealId}/stage`, { stage });
      showToast(`Opportunity stage updated to ${stage}.`);
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update opportunity stage.');
    }
  };

  // ── Mark Opportunity Lost ──
  const handleSaveOppLost = async (e) => {
    e.preventDefault();
    if (!selectedOppForLost) return;
    setActionLoading(true);
    try {
      await apiClient.patch(`/bd/clients/opportunities/${selectedOppForLost._id}/stage`, {
        stage: 'Lost',
        lostReason: lostForm.lostReason,
        lostDate: lostForm.lostDate || new Date(),
        notes: lostForm.notes,
      });
      showToast('Opportunity marked as Lost.');
      setSelectedOppForLost(null);
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to mark opportunity lost.');
    } finally {
      setActionLoading(false);
    }
  };

  // ── Contact CRUD ──
  const openAddContactModal = () => {
    setContactToEdit(null);
    setContactForm({
      name: '',
      designation: '',
      department: '',
      email: '',
      phone: '',
      role: 'Primary Contact',
      isPrimary: false,
      notes: '',
    });
    setActionError('');
    setShowContactModal(true);
  };

  const openEditContactModal = (c) => {
    setContactToEdit(c);
    setContactForm({
      name: c.name || '',
      designation: c.designation || '',
      department: c.department || '',
      email: c.email || '',
      phone: c.phone || '',
      role: c.role || 'Primary Contact',
      isPrimary: Boolean(c.isPrimary),
      notes: c.notes || '',
    });
    setActionError('');
    setShowContactModal(true);
  };

  const handleSaveContact = async (e) => {
    e.preventDefault();
    if (!contactForm.name && !contactForm.email) {
      setActionError('Contact name or email is required.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      if (contactToEdit) {
        await apiClient.put(`/bd/clients/${clientId}/contacts/${contactToEdit._id}`, contactForm);
        showToast('Contact updated successfully.');
      } else {
        await apiClient.post(`/bd/clients/${clientId}/contacts`, contactForm);
        showToast('Contact added successfully.');
      }
      setShowContactModal(false);
      loadClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to save contact.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteContact = async (contactId) => {
    if (!window.confirm('Are you sure you want to remove this contact person?')) return;
    try {
      await apiClient.delete(`/bd/clients/${clientId}/contacts/${contactId}`);
      showToast('Contact removed.');
      loadClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete contact.');
    }
  };

  const handleMarkPrimaryContact = async (contact) => {
    try {
      await apiClient.put(`/bd/clients/${clientId}/contacts/${contact._id}`, {
        ...contact,
        isPrimary: true,
      });
      showToast(`${contact.name || 'Contact'} marked as primary contact.`);
      loadClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update primary contact.');
    }
  };

  // ── Schedule Meeting ──
  const handleScheduleMeeting = async (e) => {
    e.preventDefault();
    if (!meetingForm.title || !meetingForm.date) {
      setActionError('Title and meeting date are required.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.post('/bd/meetings', {
        ...meetingForm,
        client: clientId,
      });
      showToast('Meeting scheduled successfully.');
      setShowMeetingModal(false);
      setMeetingForm({
        title: '',
        date: new Date().toISOString().split('T')[0],
        time: '11:00 AM',
        durationMinutes: 45,
        meetingType: 'Online Video',
        location: 'Google Meet',
        meetingLink: '',
        agenda: '',
        assignedTo: '',
        notes: '',
      });
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to schedule meeting.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateMeetingStatus = async (meetingId, status) => {
    try {
      await apiClient.patch(`/bd/meetings/${meetingId}`, { status });
      showToast(`Meeting status updated to ${status}.`);
      loadClientDetails();
      loadTimeline();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update meeting status.');
    }
  };

  // ── CRM Internal Notes ──
  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteForm.content.trim()) return;
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.post(`/bd/clients/${clientId}/notes`, noteForm);
      showToast('Internal note saved.');
      setShowNoteModal(false);
      setNoteForm({ content: '' });
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to save note.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!window.confirm('Delete this internal note?')) return;
    try {
      await apiClient.delete(`/bd/clients/${clientId}/notes/${noteId}`);
      showToast('Note deleted.');
      loadClientDetails();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete note.');
    }
  };

  // ── Status, Health, Owner Patches ──
  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await apiClient.patch(`/bd/clients/${clientId}/status`, statusForm);
      showToast('Relationship status updated.');
      setShowStatusModal(false);
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateHealth = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await apiClient.patch(`/bd/clients/${clientId}/health`, healthForm);
      showToast('Client health updated.');
      setShowHealthModal(false);
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update health.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateOwner = async (e) => {
    e.preventDefault();
    if (!ownerForm.ownerId) {
      setActionError('Please select a BD representative or choose Unassigned.');
      return;
    }
    setActionLoading(true);
    try {
      const payload = ownerForm.ownerId === 'unassigned'
        ? { unassign: true, reason: ownerForm.reason || 'Moved to Unassigned Admin Queue' }
        : ownerForm;
      await apiClient.patch(`/bd/clients/${clientId}/owner`, payload);
      showToast(ownerForm.ownerId === 'unassigned' ? 'Client moved to Unassigned Admin Queue.' : 'Account owner reassigned.');
      setShowOwnerModal(false);
      loadClientDetails();
      loadTimeline();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update owner.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateClientTask = async (e) => {
    e.preventDefault();
    if (!clientTaskForm.title.trim()) return;
    setActionLoading(true);
    try {
      await apiClient.post(`/bd/clients/${clientId}/tasks`, clientTaskForm);
      setClientTaskForm({ title: '', priority: 'Medium', dueDate: '', assignedTo: '', description: '' });
      showToast('Client task created.');
      loadClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create client task.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleClientTaskStatus = async (taskId, status) => {
    try {
      await apiClient.patch(`/bd/clients/${clientId}/tasks/${taskId}`, { status });
      showToast(`Task marked as ${status}.`);
      loadClientDetails();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update task.');
    }
  };

  const handleUploadClientDocument = async (e) => {
    e.preventDefault();
    if (!clientDocFile) return;
    setActionLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', clientDocFile);
      fd.append('category', clientDocCategory);
      fd.append('name', clientDocFile.name);
      await apiClient.post(`/bd/clients/${clientId}/attachments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setClientDocFile(null);
      showToast('Client document uploaded.');
      loadClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload client document.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDownloadClientDocument = async (att) => {
    try {
      const res = await apiClient.get(`/bd/clients/${clientId}/attachments/${att._id}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', att.name || 'client-document');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download document.');
    }
  };

  const handleDeleteClientDocument = async (attId) => {
    if (!window.confirm('Delete this client document?')) return;
    try {
      await apiClient.delete(`/bd/clients/${clientId}/attachments/${attId}`);
      showToast('Document removed.');
      loadClientDetails();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete document.');
    }
  };

  const loadWorkspaceRecommendation = async (actionType = workspaceAssistantAction) => {
    if (!clientId) return;
    setWorkspaceAssistantLoading(true);
    setWorkspaceAssistantError(null);
    try {
      const res = await apiClient.post(`/bd/clients/${clientId}/recommendations`, { action: actionType, actionType });
      if (res.data?.success) {
        setWorkspaceAssistantRec(res.data.data);
      } else {
        setWorkspaceAssistantError(res.data?.message || 'Failed to generate recommendation.');
      }
    } catch (err) {
      setWorkspaceAssistantError(err.response?.data?.message || 'AI recommendation service temporarily unavailable.');
    } finally {
      setWorkspaceAssistantLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'assistant') {
      loadWorkspaceRecommendation(workspaceAssistantAction);
    }
  }, [activeTab, workspaceAssistantAction, clientId]);

  if (loading) {
    return (
      <div className="client-workspace-loading" role="status" aria-live="polite">
        <div className="client-spinner" />
        <span style={{ color: '#475569', fontSize: '0.95rem', fontWeight: 500 }}>
          Loading Client 360 Workspace...
        </span>
      </div>
    );
  }

  if (error || !data || !data.client) {
    const isNotFound = error?.toLowerCase().includes('not found') || !clientId;
    return (
      <div className="client-workspace-error-panel" role="alert" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
        <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>{isNotFound ? '🔍' : '⚠️'}</div>
        <h3 style={{ margin: 0, color: '#991b1b', fontSize: '1.25rem', fontWeight: 600 }}>
          {isNotFound ? 'Client Not Found' : 'Failed to Load Client Workspace'}
        </h3>
        <p style={{ color: '#64748b', margin: '0.5rem auto 1.5rem auto', maxWidth: '480px', lineHeight: 1.5, fontSize: '0.92rem' }}>
          {error || 'The requested client record does not exist or could not be loaded.'}
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={loadClientDetails}
            className="client-btn client-btn-primary"
            title="Retry loading this client"
          >
            ↻ Retry
          </button>
          <button
            type="button"
            onClick={onBack}
            className="client-btn client-btn-secondary"
            title="Return to client list"
          >
            ← Back to All Clients
          </button>
        </div>
      </div>
    );
  }

  const client = (data && data.client) || {};
  const deals = Array.isArray(data?.deals) ? data.deals : [];
  const projects = Array.isArray(data?.projects) ? data.projects : [];
  const invoices = Array.isArray(data?.invoices) ? data.invoices : [];
  const proposals = Array.isArray(data?.proposals) ? data.proposals : [];
  const activities = Array.isArray(data?.activities) ? data.activities : [];
  const meetings = Array.isArray(data?.meetings) ? data.meetings : [];
  const handovers = Array.isArray(data?.handovers) ? data.handovers : [];
  const clientTasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const clientAttachments = Array.isArray(data?.attachments) ? data.attachments : (Array.isArray(client.attachments) ? client.attachments : []);
  const ownershipHistory = Array.isArray(data?.ownershipHistory) ? data.ownershipHistory : (Array.isArray(client.ownershipHistory) ? client.ownershipHistory : []);
  const financeSummary = data?.financeSummary || {};

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  // Group follow-ups
  const followUps = (activities || []).filter((a) => a && (a.isFollowUp || a.type === 'Follow-up'));
  const todayFollowUps = followUps.filter(
    (f) => f && f.followUpStatus === 'Pending' && f.followUpDate && new Date(f.followUpDate) >= startOfToday && new Date(f.followUpDate) <= endOfToday
  );
  const upcomingFollowUps = followUps.filter(
    (f) => f && f.followUpStatus === 'Pending' && f.followUpDate && new Date(f.followUpDate) > endOfToday
  );
  const overdueFollowUps = followUps.filter(
    (f) => f && f.followUpStatus === 'Pending' && f.followUpDate && new Date(f.followUpDate) < startOfToday
  );

  const activeDeals = (deals || []).filter((d) => d && !['Won', 'Lost'].includes(d.stage));
  const contactsList = Array.isArray(client.contacts) ? client.contacts : [];
  const crmNotesList = Array.isArray(client.crmNotes) ? client.crmNotes : [];
  const clientHistory = Array.isArray(client.history) ? client.history : [];

  // Filtered timeline
  const filteredTimeline = timelineEvents.filter((ev) => {
    if (timelineFilter === 'all') return true;
    return ev.category === timelineFilter;
  });

  return (
    <div className="client-workspace-container">
      {/* Toast Feedback */}
      {toastMessage && <div className="client-floating-toast">✓ {toastMessage}</div>}

      {/* ── CLIENT 360 HEADER (Section 5) ── */}
      <div className="client-workspace-header">
        <div className="client-workspace-left">
          <button type="button" onClick={onBack} className="client-back-btn" title="Return to All Clients">
            ← Back to Clients
          </button>
          <div className="client-workspace-identity">
            <div className="client-workspace-title-row">
              <h1 className="client-workspace-company-name">
                {client.company || client.name}
              </h1>
              <span className="client-code-tag">{client.clientCode}</span>

              {/* Relationship Status Badge */}
              <button
                type="button"
                className={`client-status-badge status-${(client.status || 'Active').toLowerCase().replace(/\s+/g, '-')}`}
                onClick={() => {
                  setStatusForm({ status: client.status || 'Active', reason: '' });
                  setShowStatusModal(true);
                }}
                title="Click to update relationship status"
              >
                {client.status} ✎
              </button>

              {/* Health Badge with Tooltip */}
              <button
                type="button"
                className={`client-health-badge health-${(client.health || 'Healthy').toLowerCase().replace(/\s+/g, '-')}`}
                onClick={() => {
                  setHealthForm({ health: client.health || 'Healthy', reason: '' });
                  setShowHealthModal(true);
                }}
                title={`Health: ${client.health || 'Healthy'} (${client.healthReason || 'Assessed'}) - Click to adjust`}
              >
                Health: {client.health || 'Healthy'} ✎
              </button>
            </div>
            <p className="client-workspace-sub">
              <span>{client.industry || 'Technology & IT'}</span>
              <span>•</span>
              <span>Primary: <strong>{client.contactPerson || client.name}</strong></span>
              <span>•</span>
              <span>
                Account Owner: <strong>{client.owner ? `${client.owner.firstName} ${client.owner.lastName || ''}` : 'Unassigned'}</strong>
              </span>
              {client.city && (
                <>
                  <span>•</span>
                  <span>{client.city}, {client.country || 'India'}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Global Quick Action Buttons */}
        <div className="client-workspace-actions">
          <button
            type="button"
            className="client-btn client-btn-secondary"
            onClick={() => setShowCommModal(true)}
          >
            + Add Activity
          </button>
          <button
            type="button"
            className="client-btn client-btn-secondary"
            onClick={() => {
              setMeetingForm({
                title: `Client Meeting: ${client.company || client.name}`,
                date: new Date().toISOString().split('T')[0],
                time: '11:00 AM',
                durationMinutes: 45,
                meetingType: 'Online Video',
                location: 'Google Meet',
                meetingLink: '',
                agenda: 'Relationship review & ongoing delivery alignment',
                assignedTo: client.owner?._id || '',
                notes: '',
              });
              setShowMeetingModal(true);
            }}
          >
            Schedule Meeting
          </button>
          <button
            type="button"
            className="client-btn client-btn-primary"
            onClick={() => setShowEditModal(true)}
          >
            Edit Client
          </button>
        </div>
      </div>

      {/* ── 10 FUNCTIONAL SECTIONS/TABS ── */}
      <div className="client-nav-tabs-bar">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'contacts', label: `Contacts (${contactsList.length})` },
          { id: 'timeline', label: `Activities & Timeline (${activities.length})` },
          { id: 'meetings', label: `Meetings & Follow-ups (${meetings.length + followUps.length})` },
          { id: 'proposals', label: `Proposals & Contracts (${proposals.length})` },
          { id: 'opportunities', label: `Deals & Opportunities (${deals.length})` },
          { id: 'projects', label: `Projects & Handover (${projects.length + handovers.length})` },
          { id: 'finance', label: `Finance & Payments (${invoices.length})` },
          { id: 'tasks-docs', label: `Tasks & Documents (${clientTasks.length + clientAttachments.length})` },
          { id: 'notes', label: `Notes & Audit History (${crmNotesList.length + clientHistory.length})` },
          { id: 'assistant', label: '🤖 AI Growth Assistant' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`client-nav-tab-item ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── WORKSPACE BODY ── */}
      <div className="client-workspace-tab-body">
        {/* ========================================================
            TAB 1: OVERVIEW (Section 5.A)
            ======================================================== */}
        {activeTab === 'overview' && (
          <div className="client-overview-layout">
            {/* Top Metrics Row - 4 Equal Cards */}
            <div className="client-overview-kpis-row">
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Contracted Value</span>
                <span className="kpi-box-value" style={{ color: '#059669' }}>
                  {formatINR(client.dealValue || financeSummary.totalBilled || 0)}
                </span>
                <span className="kpi-box-sub">{deals.filter((d) => d.stage === 'Won').length} Won Deals</span>
              </div>
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Outstanding Balance</span>
                <span className="kpi-box-value" style={{ color: (financeSummary.pending || 0) > 0 ? '#d97706' : '#16a34a' }}>
                  {formatINR(financeSummary.pending || 0)}
                </span>
                <span className="kpi-box-sub">
                  {(financeSummary.overdue || 0) > 0 ? `₹${financeSummary.overdue.toLocaleString('en-IN')} Overdue!` : 'Finance Authoritative'}
                </span>
              </div>
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Active Projects</span>
                <span className="kpi-box-value" style={{ color: '#2563eb' }}>
                  {projects.filter((p) => p.status === 'Active' || p.status === 'Planning').length}
                </span>
                <span className="kpi-box-sub">{projects.length} Total Projects</span>
              </div>
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Pending Follow-ups</span>
                <span className="kpi-box-value" style={{ color: overdueFollowUps.length > 0 ? '#dc2626' : '#d97706' }}>
                  {todayFollowUps.length + upcomingFollowUps.length + overdueFollowUps.length}
                </span>
                <span className="kpi-box-sub">
                  {overdueFollowUps.length > 0 ? `${overdueFollowUps.length} Overdue!` : 'All on track'}
                </span>
              </div>
            </div>

            {/* Alerts section if overdue items exist */}
            {(overdueFollowUps.length > 0 || (financeSummary.overdue || 0) > 0) && (
              <div className="client-overview-alert-banner">
                <div className="client-alert-left">
                  <span className="client-alert-icon">⚠️</span>
                  <div className="client-alert-text">
                    <strong className="client-alert-title">Attention Required for this Account</strong>
                    <p className="client-alert-desc">
                      {overdueFollowUps.length > 0 && `${overdueFollowUps.length} follow-up touchpoint${overdueFollowUps.length > 1 ? 's are' : ' is'} past scheduled deadline. `}
                      {(financeSummary.overdue || 0) > 0 && `Unpaid invoices total ${formatINR(financeSummary.overdue)} in overdue balance.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="client-btn-sm client-alert-btn"
                  onClick={() => setActiveTab(overdueFollowUps.length > 0 ? 'meetings' : 'finance')}
                >
                  Review Items →
                </button>
              </div>
            )}

            {/* AI Growth Assistant - Compact & Interactive Card */}
            <div className="client-overview-ai-card">
              <div className="client-ai-card-header">
                <div className="client-ai-card-title-group">
                  <span className="client-ai-badge">🤖 AI Growth Assistant</span>
                  <span className="client-ai-subtitle">
                    Contextual recommendations & strategic growth insights for <strong>{client.company || client.name}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className="client-btn-ai-full"
                  onClick={() => setActiveTab('assistant')}
                  title="Open dedicated AI Strategic Advisory tab"
                >
                  <span>Open Full AI Advisor</span>
                  <span>→</span>
                </button>
              </div>

              {/* Quick Strategy Action Chips */}
              <div className="client-ai-chips-row">
                <span className="client-ai-chips-label">Quick Insights:</span>
                {WORKSPACE_ASSISTANT_ACTIONS.slice(0, 5).map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    className={`client-ai-quick-chip ${workspaceAssistantAction === action.id ? 'active' : ''}`}
                    onClick={() => {
                      setWorkspaceAssistantAction(action.id);
                      loadWorkspaceRecommendation(action.id);
                    }}
                    disabled={workspaceAssistantLoading}
                  >
                    {action.label}
                  </button>
                ))}
              </div>

              {/* Inline AI preview if active/loading */}
              {workspaceAssistantLoading && (
                <div className="client-ai-inline-loading">
                  <div className="client-spinner" style={{ width: '16px', height: '16px', borderWidth: '2px', margin: 0 }} />
                  <span>Synthesizing account data for {WORKSPACE_ASSISTANT_ACTIONS.find((a) => a.id === workspaceAssistantAction)?.label || 'strategy'}...</span>
                </div>
              )}

              {!workspaceAssistantLoading && workspaceAssistantRec && (
                <div className="client-ai-inline-rec">
                  <div className="client-ai-inline-badge">
                    {WORKSPACE_ASSISTANT_ACTIONS.find((a) => a.id === workspaceAssistantRec.actionType)?.tag || 'STRATEGY RECOMMENDATION'}
                  </div>
                  <strong className="client-ai-inline-title">{workspaceAssistantRec.title}</strong>
                  <p className="client-ai-inline-body">{workspaceAssistantRec.summary || workspaceAssistantRec.strategy || workspaceAssistantRec.recommendation || ''}</p>
                  <button
                    type="button"
                    className="client-ai-inline-link"
                    onClick={() => setActiveTab('assistant')}
                  >
                    View detailed execution points &amp; script in AI tab →
                  </button>
                </div>
              )}
            </div>

            {/* Profile Grid: 2 Equal Columns for Company Details & Primary Contact, plus Full-Width Commercial Terms */}
            <div className="client-overview-details-grid">
              {/* Company Info */}
              <div className="client-section-panel">
                <div className="client-section-header">
                  <h3 className="client-section-title">Company &amp; Account Details</h3>
                  <button type="button" onClick={() => setShowEditModal(true)} className="client-btn-sm">
                    Edit
                  </button>
                </div>
                <div className="client-prop-grid">
                  <div className="client-prop-row">
                    <span className="client-prop-key">Company Name</span>
                    <strong className="client-prop-val">{client.company || client.name}</strong>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Client ID</span>
                    <span className="client-prop-val font-mono">{client.clientCode}</span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Industry</span>
                    <span className="client-prop-val">{client.industry || '—'}</span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Website</span>
                    <span className="client-prop-val">
                      {client.website ? (
                        <a href={String(client.website).startsWith('http') ? client.website : `https://${client.website}`} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>
                          {client.website}
                        </a>
                      ) : (
                        '—'
                      )}
                    </span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Company Type</span>
                    <span className="client-prop-val">{client.companyType || '—'}</span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">GSTIN / Tax ID</span>
                    <span className="client-prop-val font-mono">{client.gstin || '—'}</span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Location / Address</span>
                    <span className="client-prop-val">
                      {[client.address, client.city, client.state, client.country].filter(Boolean).join(', ') || '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Primary Contact */}
              <div className="client-section-panel">
                <div className="client-section-header">
                  <h3 className="client-section-title">Primary Contact</h3>
                  <button type="button" onClick={() => setShowCommModal(true)} className="client-btn-sm">
                    Contact Now
                  </button>
                </div>
                <div className="client-prop-grid">
                  <div className="client-prop-row">
                    <span className="client-prop-key">Contact Name</span>
                    <strong className="client-prop-val">{client.contactPerson || client.name}</strong>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Designation</span>
                    <span className="client-prop-val">{client.designation || 'Primary Stakeholder'}</span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Email</span>
                    <span className="client-prop-val">
                      <a href={`mailto:${client.email}`} style={{ color: '#2563eb' }}>
                        {client.email}
                      </a>
                    </span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Phone</span>
                    <span className="client-prop-val">
                      {client.phone ? (
                        <a href={`tel:${client.phone}`} style={{ color: '#2563eb' }}>
                          {client.phone}
                        </a>
                      ) : (
                        '—'
                      )}
                    </span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">WhatsApp</span>
                    <span className="client-prop-val">{client.whatsApp || client.phone || '—'}</span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Last Interaction</span>
                    <span className="client-prop-val">{formatDate(client.lastContact)}</span>
                  </div>
                  <div className="client-prop-row">
                    <span className="client-prop-key">Next Follow-up</span>
                    <span className="client-prop-val" style={{ color: client.nextFollowUp ? '#2563eb' : '#64748b', fontWeight: client.nextFollowUp ? 600 : 400 }}>
                      {formatDate(client.nextFollowUp)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Account Management & Terms - Full Width Row with 4-Column Commercial Tiles */}
              <div className="client-section-panel client-section-panel-full">
                <div className="client-section-header">
                  <h3 className="client-section-title">Account Management &amp; Commercial Terms</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerForm({ ownerId: client.owner?._id || '', reason: '' });
                      setShowOwnerModal(true);
                    }}
                    className="client-btn-sm"
                  >
                    Reassign Owner
                  </button>
                </div>
                <div className="client-prop-grid-commercial">
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Account Owner</span>
                    <strong className="client-commercial-val">
                      {client.owner ? `${client.owner.firstName} ${client.owner.lastName || ''}` : 'Unassigned'}
                    </strong>
                  </div>
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Priority</span>
                    <span className="client-commercial-val">
                      <span className={`client-priority-tag priority-${(client.priority || 'Medium').toLowerCase()}`}>
                        {client.priority || 'Medium'}
                      </span>
                    </span>
                  </div>
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Source</span>
                    <span className="client-commercial-val">{client.source || 'Direct'}</span>
                  </div>
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Client Since</span>
                    <span className="client-commercial-val">{formatDate(client.createdAt)}</span>
                  </div>
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Payment Terms</span>
                    <span className="client-commercial-val">{client.paymentTerms ? `Net ${client.paymentTerms} Days` : 'Net 30 Days'}</span>
                  </div>
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Credit Limit</span>
                    <span className="client-commercial-val">{client.creditLimit ? formatINR(client.creditLimit) : 'Standard'}</span>
                  </div>
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Advance Balance</span>
                    <span className="client-commercial-val">{formatINR(client.advanceBalance || 0)}</span>
                  </div>
                  <div className="client-commercial-tile">
                    <span className="client-commercial-key">Health Assessment</span>
                    <span className="client-commercial-val" style={{ color: client.health === 'At Risk' ? '#dc2626' : '#16a34a', fontWeight: 600 }}>
                      {client.health || 'Healthy'} ({client.healthReason || 'Regular status'})
                    </span>
                  </div>
                </div>

                {client.initialRequirement && (
                  <div style={{ marginTop: '1rem', padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <strong style={{ fontSize: '0.8rem', color: '#475569', display: 'block', marginBottom: '0.2rem' }}>
                      Initial Requirement / Scope Summary:
                    </strong>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#1e293b' }}>{client.initialRequirement}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 2: CONTACTS (Section 5.B)
            ======================================================== */}
        {activeTab === 'contacts' && (
          <div className="client-tab-container">
            <div className="client-tab-header-action">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Stakeholder Directory</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Manage client representatives, decision-makers, and technical points of contact.
                </p>
              </div>
              <button type="button" className="client-btn client-btn-primary" onClick={openAddContactModal}>
                + Add Contact
              </button>
            </div>

            {contactsList.length === 0 ? (
              <div className="client-empty-state">
                <h4>No additional contacts recorded.</h4>
                <p>The primary contact is currently {client.contactPerson || client.name}. Add team members, billing contacts, or technical leads.</p>
                <button type="button" onClick={openAddContactModal} className="client-btn client-btn-primary">
                  + Add Contact
                </button>
              </div>
            ) : (
              <div className="client-table-responsive">
                <table className="client-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Designation / Role</th>
                      <th>Department</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Primary</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contactsList.map((c) => (
                      <tr key={c._id}>
                        <td>
                          <strong>{c.name || 'Unnamed'}</strong>
                          {c.role && <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>{c.role}</span>}
                        </td>
                        <td>{c.designation || '—'}</td>
                        <td>{c.department || '—'}</td>
                        <td>
                          {c.email ? (
                            <a href={`mailto:${c.email}`} style={{ color: '#2563eb' }}>{c.email}</a>
                          ) : '—'}
                        </td>
                        <td>
                          {c.phone ? (
                            <a href={`tel:${c.phone}`} style={{ color: '#2563eb' }}>{c.phone}</a>
                          ) : '—'}
                        </td>
                        <td>
                          {c.isPrimary ? (
                            <span className="client-primary-badge">Primary</span>
                          ) : (
                            <button
                              type="button"
                              className="client-btn-sm"
                              onClick={() => handleMarkPrimaryContact(c)}
                              title="Set as Primary Contact"
                            >
                              Set Primary
                            </button>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button
                              type="button"
                              className="client-btn-sm"
                              onClick={() => openEditContactModal(c)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="client-btn-sm"
                              style={{ color: '#dc2626', borderColor: '#fecaca' }}
                              onClick={() => handleDeleteContact(c._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 3: ACTIVITIES & COMMUNICATION TIMELINE (Section 5.C)
            ======================================================== */}
        {activeTab === 'timeline' && (
          <div className="client-tab-container">
            <div className="client-tab-header-action">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Communication &amp; Activity Log</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Complete record of phone calls, meetings, WhatsApp chats, emails, follow-ups, and notes.
                </p>
              </div>
              <button
                type="button"
                className="client-btn client-btn-primary"
                onClick={() => setShowCommModal(true)}
              >
                + Add Activity
              </button>
            </div>

            {activities.length === 0 ? (
              <div className="client-empty-state">
                <h4>No activities logged yet.</h4>
                <p>Record your first phone call, meeting, or email interaction to establish complete relationship history.</p>
                <button
                  type="button"
                  onClick={() => setShowCommModal(true)}
                  className="client-btn client-btn-primary"
                >
                  + Add Activity
                </button>
              </div>
            ) : (
              <div className="client-comm-list">
                {activities.map((act) => (
                  <div key={act._id} className="client-comm-card">
                    <div className="client-comm-card-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span className="client-comm-type-badge">{act.type}</span>
                        <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{act.title || act.type}</strong>
                        {act.outcome && (
                          <span className="client-outcome-tag">Outcome: {act.outcome}</span>
                        )}
                      </div>
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{formatDateTime(act.createdAt)}</span>
                    </div>
                    {act.notes && <p className="client-comm-notes">{act.notes}</p>}
                    <div className="client-comm-foot">
                      <span>Logged by: <strong>{act.userName || act.user?.firstName || 'BD Team'}</strong></span>
                      {act.nextAction && <span>• Next Action: <strong>{act.nextAction}</strong></span>}
                      {act.nextFollowUpDate && <span>• Next Follow-up: <strong>{formatDate(act.nextFollowUpDate)}</strong></span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 4: MEETINGS & FOLLOW-UPS (Section 5.D)
            ======================================================== */}
        {activeTab === 'meetings' && (
          <div className="client-tab-container">
            {/* 1. Scheduled Meetings */}
            <div style={{ marginBottom: '2.5rem' }}>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Scheduled Client Meetings</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Calendar meetings linked to this client account across team members.
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn client-btn-primary"
                  onClick={() => {
                    setMeetingForm({
                      title: `Meeting: ${client.company || client.name}`,
                      date: new Date().toISOString().split('T')[0],
                      time: '11:00 AM',
                      durationMinutes: 45,
                      meetingType: 'Online Video',
                      location: 'Google Meet',
                      meetingLink: '',
                      agenda: 'Client catch-up',
                      assignedTo: client.owner?._id || '',
                      notes: '',
                    });
                    setShowMeetingModal(true);
                  }}
                >
                  + Schedule Meeting
                </button>
              </div>

              {meetings.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '2rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No meetings currently scheduled for this account.</p>
                </div>
              ) : (
                <div className="client-table-responsive">
                  <table className="client-table">
                    <thead>
                      <tr>
                        <th>Meeting Title</th>
                        <th>Date &amp; Time</th>
                        <th>Type / Location</th>
                        <th>Host / Participants</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {meetings.map((m) => (
                        <tr key={m._id}>
                          <td>
                            <strong>{m.title}</strong>
                            {m.agenda && <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>{m.agenda}</span>}
                          </td>
                          <td>
                            <strong>{formatDate(m.startAt)}</strong>
                            <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                              {new Date(m.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </td>
                          <td>
                            <span>{m.location || m.meetingType || 'Online'}</span>
                            {m.meetingLink && (
                              <a href={m.meetingLink} target="_blank" rel="noreferrer" style={{ display: 'block', fontSize: '0.75rem', color: '#2563eb' }}>
                                Join Link ↗
                              </a>
                            )}
                          </td>
                          <td>
                            <span>{m.assignedTo?.firstName ? `${m.assignedTo.firstName} ${m.assignedTo.lastName || ''}` : 'Team'}</span>
                          </td>
                          <td>
                            <span className={`client-status-badge status-${(m.status || 'Scheduled').toLowerCase()}`}>
                              {m.status || 'Scheduled'}
                            </span>
                          </td>
                          <td>
                            <select
                              value={m.status || 'Scheduled'}
                              onChange={(e) => handleUpdateMeetingStatus(m._id, e.target.value)}
                              className="client-filter-select"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                            >
                              <option value="Scheduled">Scheduled</option>
                              <option value="Completed">Completed</option>
                              <option value="Rescheduled">Rescheduled</option>
                              <option value="Cancelled">Cancelled</option>
                              <option value="No Show">No Show</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 2. Follow-up Tasks */}
            <div>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Follow-up Tasks &amp; Touchpoints</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Scheduled commitments, deliverables, and relationship touchpoints.
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn client-btn-secondary"
                  onClick={() => setShowFollowUpModal(true)}
                >
                  + Add Follow-up
                </button>
              </div>

              {followUps.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '2rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No pending follow-ups for this account.</p>
                </div>
              ) : (
                <div className="client-followup-grid">
                  {followUps.map((f) => {
                    const isOverdue = f.followUpStatus === 'Pending' && f.followUpDate && new Date(f.followUpDate) < startOfToday;
                    return (
                      <div key={f._id} className={`client-followup-card ${isOverdue ? 'overdue' : ''}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                          <span className={`client-priority-tag priority-${(f.priority || 'Medium').toLowerCase()}`}>
                            {f.priority || 'Medium'}
                          </span>
                          <span className={`client-status-badge ${f.followUpStatus === 'Completed' ? 'status-active' : isOverdue ? 'status-at-risk' : 'status-onboarding'}`}>
                            {f.followUpStatus || 'Pending'}
                          </span>
                        </div>
                        <strong style={{ fontSize: '0.9rem', color: '#0f172a', display: 'block', marginBottom: '0.25rem' }}>
                          {f.reason || f.title || 'Client Touchpoint'}
                        </strong>
                        {f.notes && <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 0.6rem 0' }}>{f.notes}</p>}
                        <div style={{ fontSize: '0.8rem', color: isOverdue ? '#dc2626' : '#2563eb', fontWeight: 600, marginBottom: '0.8rem' }}>
                          Due: {formatDate(f.followUpDate)} {f.followUpTime || ''} {isOverdue ? '(OVERDUE)' : ''}
                        </div>
                        {f.followUpStatus !== 'Completed' && (
                          <div style={{ display: 'flex', gap: '0.4rem', borderTop: '1px solid #f1f5f9', paddingTop: '0.6rem' }}>
                            <button
                              type="button"
                              className="client-btn-sm"
                              style={{ background: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' }}
                              onClick={() => {
                                setSelectedFollowUpForComplete(f);
                                setCompleteForm({ outcome: 'Connected', notes: '', nextFollowUpDate: '' });
                              }}
                            >
                              Mark Complete
                            </button>
                            <button
                              type="button"
                              className="client-btn-sm"
                              onClick={() => {
                                setSelectedFollowUpForReschedule(f);
                                setRescheduleForm({ rescheduledToDate: '', rescheduledToTime: '10:00 AM', notes: '' });
                              }}
                            >
                              Reschedule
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

        {/* ========================================================
            TAB 5: PROPOSALS, QUOTATIONS & CONTRACTS (Section 5.E)
            ======================================================== */}
        {activeTab === 'proposals' && (
          <div className="client-tab-container">
            <div className="client-tab-header-action">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Linked Proposals &amp; Quotations</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Commercial documents, pricing matrices, and formal agreements linked to this client.
                </p>
              </div>
            </div>

            {proposals.length === 0 ? (
              <div className="client-empty-state">
                <h4>No proposals or quotations linked.</h4>
                <p>Commercial proposals generated in the Proposals module linked to this client ID will appear here.</p>
              </div>
            ) : (
              <div className="client-table-responsive">
                <table className="client-table">
                  <thead>
                    <tr>
                      <th>Document Number</th>
                      <th>Title</th>
                      <th>Type</th>
                      <th>Version</th>
                      <th>Status</th>
                      <th>Total Value</th>
                      <th>Valid Until</th>
                      <th>Created Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proposals.map((p) => (
                      <tr key={p._id}>
                        <td><strong className="font-mono">{p.proposalNumber}</strong></td>
                        <td>{p.title}</td>
                        <td>
                          <span className="client-service-mini-tag">{p.documentType || 'Proposal'}</span>
                        </td>
                        <td>v{p.version || 1}</td>
                        <td>
                          <span className={`client-status-badge status-${(p.status || 'Draft').toLowerCase().replace(/\s+/g, '-')}`}>
                            {p.status || 'Draft'}
                          </span>
                        </td>
                        <td><strong style={{ color: '#059669' }}>{formatINR(p.total)}</strong></td>
                        <td>{formatDate(p.validUntil)}</td>
                        <td>{formatDate(p.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 6: DEALS & OPPORTUNITIES (Section 5.F)
            ======================================================== */}
        {activeTab === 'opportunities' && (
          <div className="client-tab-container">
            <div className="client-tab-header-action">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Sales Pipeline &amp; Opportunities</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Open discussions, up-sell opportunities, and contracted deals.
                </p>
              </div>
              <button
                type="button"
                className="client-btn client-btn-primary"
                onClick={() => setShowOppModal(true)}
              >
                + Add Opportunity
              </button>
            </div>

            {deals.length === 0 ? (
              <div className="client-empty-state">
                <h4>No sales opportunities linked yet.</h4>
                <p>Track potential new business, service expansions, and renewals for this client.</p>
                <button
                  type="button"
                  onClick={() => setShowOppModal(true)}
                  className="client-btn client-btn-primary"
                >
                  + Add Opportunity
                </button>
              </div>
            ) : (
              <div className="client-table-responsive">
                <table className="client-table">
                  <thead>
                    <tr>
                      <th>Deal Title</th>
                      <th>Stage</th>
                      <th>Value</th>
                      <th>Probability</th>
                      <th>Expected Close</th>
                      <th>Owner</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deals.map((d) => (
                      <tr key={d._id}>
                        <td>
                          <strong>{d.title}</strong>
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                            {d.service || 'Service Opportunity'}
                          </span>
                        </td>
                        <td>
                          <span className={`client-status-badge status-${(d.stage || 'Identified').toLowerCase()}`}>
                            {d.stage || 'Identified'}
                          </span>
                        </td>
                        <td><strong style={{ color: '#059669' }}>{formatINR(d.finalValue)}</strong></td>
                        <td>{d.probability || 50}%</td>
                        <td>{formatDate(d.expectedCloseDate)}</td>
                        <td>{d.owner?.firstName ? `${d.owner.firstName} ${d.owner.lastName || ''}` : 'Team'}</td>
                        <td>
                          {['Won', 'Lost'].includes(d.stage) ? (
                            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: d.stage === 'Won' ? '#16a34a' : '#dc2626' }}>
                              Outcome: {d.stage}
                            </span>
                          ) : (
                            <div style={{ display: 'flex', gap: '0.35rem' }}>
                              <select
                                value={d.stage || 'Identified'}
                                onChange={(e) => handleUpdateOppStage(d._id, e.target.value)}
                                className="client-filter-select"
                                style={{ padding: '0.2rem 0.4rem', fontSize: '0.75rem' }}
                              >
                                <option value="Identified">Identified</option>
                                <option value="Discussion">Discussion</option>
                                <option value="Proposal">Proposal</option>
                                <option value="Negotiation">Negotiation</option>
                                <option value="Won">Won</option>
                              </select>
                              <button
                                type="button"
                                className="client-btn-sm"
                                style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                                onClick={() => {
                                  setSelectedOppForLost(d);
                                  setLostForm({ lostReason: 'Price too high', lostDate: new Date().toISOString().split('T')[0], competitor: '', notes: '' });
                                }}
                              >
                                Mark Lost
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 7: PROJECTS & HANDOVER (Section 5.G)
            ======================================================== */}
        {activeTab === 'projects' && (
          <div className="client-tab-container">
            {/* 1. Projects */}
            <div style={{ marginBottom: '2.5rem' }}>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Linked Client Projects</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Active execution, development projects, and deliverables from Project Management.
                  </p>
                </div>
              </div>

              {projects.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '2rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No projects currently linked to this client ID.</p>
                </div>
              ) : (
                <div className="client-table-responsive">
                  <table className="client-table">
                    <thead>
                      <tr>
                        <th>Project Name</th>
                        <th>Category</th>
                        <th>Status</th>
                        <th>Start Date</th>
                        <th>Due Date</th>
                        <th>Priority</th>
                        <th>Owner</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projects.map((pr) => (
                        <tr key={pr._id}>
                          <td><strong>{pr.name}</strong></td>
                          <td>
                            <span className="client-service-mini-tag">{pr.category || 'Tech'}</span>
                          </td>
                          <td>
                            <span className={`client-status-badge status-${(pr.status || 'Planning').toLowerCase()}`}>
                              {pr.status || 'Planning'}
                            </span>
                          </td>
                          <td>{formatDate(pr.startDate)}</td>
                          <td>{formatDate(pr.dueDate)}</td>
                          <td>
                            <span className={`client-priority-tag priority-${(pr.priority || 'Medium').toLowerCase()}`}>
                              {pr.priority || 'Medium'}
                            </span>
                          </td>
                          <td>{pr.owner?.firstName ? `${pr.owner.firstName} ${pr.owner.lastName || ''}` : 'Team'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 2. Commercial Handovers */}
            <div>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Commercial Handovers</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Handovers from Business Development into Technical / Delivery operations.
                  </p>
                </div>
              </div>

              {handovers.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '2rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No commercial handovers recorded for this client.</p>
                </div>
              ) : (
                <div className="client-table-responsive">
                  <table className="client-table">
                    <thead>
                      <tr>
                        <th>Handover ID</th>
                        <th>Project Name</th>
                        <th>Final Amount</th>
                        <th>Status</th>
                        <th>BD Owner</th>
                        <th>Target Delivery Date</th>
                        <th>Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {handovers.map((h) => (
                        <tr key={h._id}>
                          <td><strong className="font-mono">{h.handoverId}</strong></td>
                          <td>{h.projectName}</td>
                          <td><strong style={{ color: '#059669' }}>{formatINR(h.finalAmount)}</strong></td>
                          <td>
                            <span className={`client-status-badge status-${(h.status || 'Draft').toLowerCase().replace(/\s+/g, '-')}`}>
                              {h.status || 'Draft'}
                            </span>
                          </td>
                          <td>{h.bdOwner?.firstName ? `${h.bdOwner.firstName} ${h.bdOwner.lastName || ''}` : 'BD Team'}</td>
                          <td>{formatDate(h.targetDeliveryDate)}</td>
                          <td>{formatDate(h.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 8: FINANCE & PAYMENTS (Section 5.H)
            ======================================================== */}
        {activeTab === 'finance' && (
          <div className="client-tab-container">
            {/* Financial Summary Cards */}
            <div className="client-overview-kpis-row" style={{ marginBottom: '1.5rem' }}>
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Total Invoiced</span>
                <span className="kpi-box-value" style={{ color: '#0f172a' }}>
                  {formatINR(financeSummary.totalBilled || 0)}
                </span>
                <span className="kpi-box-sub">{financeSummary.invoiceCount || invoices.length} Total Invoices</span>
              </div>
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Payments Received</span>
                <span className="kpi-box-value" style={{ color: '#059669' }}>
                  {formatINR(financeSummary.paid || 0)}
                </span>
                <span className="kpi-box-sub">Authoritative collections</span>
              </div>
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Outstanding Receivables</span>
                <span className="kpi-box-value" style={{ color: (financeSummary.pending || 0) > 0 ? '#d97706' : '#16a34a' }}>
                  {formatINR(financeSummary.pending || 0)}
                </span>
                <span className="kpi-box-sub">Unpaid balance</span>
              </div>
              <div className="client-overview-kpi-box">
                <span className="kpi-box-title">Overdue Invoices</span>
                <span className="kpi-box-value" style={{ color: (financeSummary.overdue || 0) > 0 ? '#dc2626' : '#64748b' }}>
                  {formatINR(financeSummary.overdue || 0)}
                </span>
                <span className="kpi-box-sub">Past payment due date</span>
              </div>
            </div>

            <div className="client-tab-header-action">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Invoices &amp; Billing Records</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Authoritative finance records synchronized with Finance &amp; Accounting module.
                </p>
              </div>
            </div>

            {invoices.length === 0 ? (
              <div className="client-empty-state">
                <h4>No invoices found for this client.</h4>
                <p>Invoices created in the Finance module linked to this client will automatically appear here.</p>
              </div>
            ) : (
              <div className="client-table-responsive">
                <table className="client-table">
                  <thead>
                    <tr>
                      <th>Invoice Number</th>
                      <th>Issue Date</th>
                      <th>Due Date</th>
                      <th>Total Amount</th>
                      <th>Paid Amount</th>
                      <th>Outstanding Balance</th>
                      <th>Payment Terms</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => {
                      const balance = inv.balance !== undefined ? inv.balance : Math.max(0, (inv.total || 0) - (inv.paidAmount || 0));
                      return (
                        <tr key={inv._id}>
                          <td><strong className="font-mono">{inv.invoiceNumber}</strong></td>
                          <td>{formatDate(inv.issueDate || inv.createdAt)}</td>
                          <td>{formatDate(inv.dueDate)}</td>
                          <td><strong>{formatINR(inv.total)}</strong></td>
                          <td><span style={{ color: '#059669' }}>{formatINR(inv.paidAmount || 0)}</span></td>
                          <td><strong style={{ color: balance > 0 ? '#dc2626' : '#64748b' }}>{formatINR(balance)}</strong></td>
                          <td>{inv.paymentTerms || 'Net 30'}</td>
                          <td>
                            <span className={`client-status-badge status-${(inv.status || 'Sent').toLowerCase().replace(/\s+/g, '-')}`}>
                              {inv.status || 'Sent'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 8B: TASKS & DOCUMENTS
            ======================================================== */}
        {activeTab === 'tasks-docs' && (
          <div className="client-tab-container" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Client Tasks &amp; Action Items ({clientTasks.length})</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Assign follow-through deliverables and account tasks persisted in MongoDB.
                  </p>
                </div>
              </div>
              <form onSubmit={handleCreateClientTask} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.65rem', background: '#f8fafc', padding: '0.9rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                <input
                  type="text"
                  required
                  placeholder="Task title (e.g. Send Q1 renewal contract)..."
                  value={clientTaskForm.title}
                  onChange={(e) => setClientTaskForm({ ...clientTaskForm, title: e.target.value })}
                  className="client-form-input"
                  style={{ gridColumn: 'span 2' }}
                />
                <select
                  value={clientTaskForm.assignedTo}
                  onChange={(e) => setClientTaskForm({ ...clientTaskForm, assignedTo: e.target.value })}
                  className="client-form-input"
                >
                  <option value="">Account Owner / Me</option>
                  {employees.map((emp) => (
                    <option key={emp._id} value={emp._id}>{emp.firstName} {emp.lastName}</option>
                  ))}
                </select>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="date"
                    value={clientTaskForm.dueDate}
                    onChange={(e) => setClientTaskForm({ ...clientTaskForm, dueDate: e.target.value })}
                    className="client-form-input"
                  />
                  <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                    Add Task
                  </button>
                </div>
              </form>

              {clientTasks.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '1.5rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No tasks created for this client yet.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {clientTasks.map((t) => (
                    <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#ffffff' }}>
                      <div>
                        <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>{t.title}</strong>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          {t.taskId} • Priority: {t.priority} • Assignee: {t.assignedToName || 'Unassigned'} {t.dueDate ? `• Due: ${formatDate(t.dueDate)}` : ''}
                        </div>
                      </div>
                      <select
                        value={t.status}
                        onChange={(e) => handleClientTaskStatus(t._id, e.target.value)}
                        className="client-form-input"
                        style={{ width: 'auto', minWidth: '130px' }}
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

            <div>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Client Documents, Contracts &amp; Agreements ({clientAttachments.length})</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Upload signed MSAs, SLAs, SOWs, NDAs, and billing documents securely.
                  </p>
                </div>
              </div>
              <form onSubmit={handleUploadClientDocument} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', background: '#f8fafc', padding: '0.9rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                <select value={clientDocCategory} onChange={(e) => setClientDocCategory(e.target.value)} className="client-form-input" style={{ maxWidth: '220px' }}>
                  <option value="Contract / MSA">Contract / MSA</option>
                  <option value="Signed SOW">Signed SOW</option>
                  <option value="NDA / Compliance">NDA / Compliance</option>
                  <option value="Commercial Proposal">Commercial Proposal</option>
                  <option value="Tax / KYC">Tax / KYC</option>
                  <option value="Other">Other</option>
                </select>
                <input type="file" onChange={(e) => setClientDocFile(e.target.files?.[0] || null)} style={{ flex: '1 1 220px' }} />
                <button type="submit" disabled={actionLoading || !clientDocFile} className="client-btn client-btn-primary">
                  Upload Document
                </button>
              </form>

              {clientAttachments.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '1.5rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No client documents attached yet.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {clientAttachments.map((att) => (
                    <div key={att._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#ffffff' }}>
                      <div>
                        <strong style={{ fontSize: '0.86rem', color: '#0f172a' }}>{att.name}</strong>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {att.category} • {Math.max(1, Math.round((att.size || 0) / 1024))} KB • Uploaded by {att.uploadedByName || 'User'} on {formatDateTime(att.uploadedAt)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button type="button" className="client-btn-sm" onClick={() => handleDownloadClientDocument(att)}>Download</button>
                        <button type="button" className="client-btn-sm" style={{ color: '#dc2626', borderColor: '#fecaca' }} onClick={() => handleDeleteClientDocument(att._id)}>Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 9: NOTES, DOCUMENTS & AUDIT HISTORY (Section 5.I)
            ======================================================== */}
        {activeTab === 'notes' && (
          <div className="client-tab-container">
            {/* 1. Internal CRM Notes */}
            <div style={{ marginBottom: '2.5rem' }}>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Internal CRM Notes</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Confidential internal strategy notes and discussion points.
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn client-btn-primary"
                  onClick={() => setShowNoteModal(true)}
                >
                  + Add Internal Note
                </button>
              </div>

              {crmNotesList.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '2rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No internal notes added yet.</p>
                </div>
              ) : (
                <div className="client-notes-list">
                  {crmNotesList.map((n) => (
                    <div key={n._id} className="client-note-card">
                      <div className="client-note-head">
                        <div>
                          <strong>{n.createdByName || 'Team Member'}</strong>
                          <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: '0.6rem' }}>
                            {formatDateTime(n.createdAt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="client-btn-sm"
                          style={{ color: '#dc2626', borderColor: '#fecaca' }}
                          onClick={() => handleDeleteNote(n._id)}
                        >
                          Delete
                        </button>
                      </div>
                      <p className="client-note-body">{n.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Ownership History */}
            {ownershipHistory.length > 0 && (
              <div style={{ marginBottom: '2rem' }}>
                <div className="client-tab-header-action">
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Ownership &amp; Assignment History</h3>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      Complete log of account assignments, reassignments, and Admin Queue transfers.
                    </p>
                  </div>
                </div>
                <div className="client-history-list">
                  {ownershipHistory.map((oh, idx) => (
                    <div key={idx} className="client-history-item">
                      <div className="client-history-dot" />
                      <div className="client-history-content">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: '0.875rem', color: '#0f172a' }}>
                            Assigned To: {oh.assignedToName || 'Unassigned (Admin Queue)'}
                          </strong>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDateTime(oh.assignedAt)}</span>
                        </div>
                        <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#475569' }}>
                          Reason: {oh.reason || 'N/A'} • By: {oh.assignedByName || 'Admin'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. System Audit Trail */}
            <div>
              <div className="client-tab-header-action">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>System Audit History</h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Tamper-resistant audit log of account modifications and status changes.
                  </p>
                </div>
              </div>

              {clientHistory.length === 0 ? (
                <div className="client-empty-state" style={{ padding: '2rem' }}>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No history recorded yet.</p>
                </div>
              ) : (
                <div className="client-history-list">
                  {clientHistory.map((h, idx) => (
                    <div key={idx} className="client-history-item">
                      <div className="client-history-dot" />
                      <div className="client-history-content">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: '0.875rem', color: '#0f172a' }}>{h.action}</strong>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDateTime(h.timestamp)}</span>
                        </div>
                        <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#475569' }}>{h.details}</p>
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                          By: {h.performedByName || 'System Actor'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 10: AI GROWTH ASSISTANT & STRATEGY RECOMMENDATIONS
            ======================================================== */}
        {activeTab === 'assistant' && (
          <div className="client-global-assistant-layout">
            <div className="client-assistant-banner">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                    <span style={{ fontSize: '1.25rem' }}>🤖</span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: '#2563eb', letterSpacing: '0.05em' }}>
                      Contextual Account Intelligence • AI Recommendations Engine
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a' }}>
                    {client.companyName || 'Account'} Growth & Strategic Advisory
                  </h3>
                  <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.825rem', color: '#64748b' }}>
                    Real-time synthesis across {client.status || 'Active'} status, past pipeline deals, active services, and engagement timeline.
                  </p>
                </div>

                <button
                  type="button"
                  className="client-btn-manage-primary"
                  onClick={() => loadWorkspaceRecommendation(workspaceAssistantAction)}
                  disabled={workspaceAssistantLoading}
                  style={{ fontSize: '0.8rem', padding: '0.45rem 1rem' }}
                >
                  {workspaceAssistantLoading ? 'Analyzing CRM Data...' : '🔄 Re-analyze Account'}
                </button>
              </div>
            </div>

            {/* Action Chips */}
            <div className="client-assistant-actions-bar">
              {WORKSPACE_ASSISTANT_ACTIONS.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className={`assistant-action-chip ${workspaceAssistantAction === action.id ? 'active' : ''}`}
                  onClick={() => setWorkspaceAssistantAction(action.id)}
                  disabled={workspaceAssistantLoading}
                >
                  {action.label}
                </button>
              ))}
            </div>

            {/* Output Card */}
            {workspaceAssistantLoading ? (
              <div className="client-recommendation-card" style={{ padding: '3.5rem', textAlign: 'center' }}>
                <div className="client-spinner" style={{ margin: '0 auto 1rem auto' }} />
                <strong style={{ color: '#1e293b', fontSize: '1rem' }}>Generating live AI recommendations...</strong>
                <span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginTop: '0.35rem' }}>
                  Evaluating customer lifecycle stage, past proposals, contracted services, and industry benchmarks.
                </span>
              </div>
            ) : workspaceAssistantError ? (
              <div className="client-recommendation-card" style={{ border: '1px solid #fecaca', background: '#fef2f2' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <span style={{ fontSize: '1.25rem' }}>⚠️</span>
                  <strong style={{ color: '#b91c1c' }}>Failed to generate recommendation</strong>
                </div>
                <p style={{ margin: '0.35rem 0', fontSize: '0.85rem', color: '#7f1d1d' }}>{workspaceAssistantError}</p>
                <button
                  type="button"
                  className="client-btn client-btn-primary"
                  style={{ alignSelf: 'flex-start', padding: '0.35rem 0.85rem', fontSize: '0.8rem' }}
                  onClick={() => loadWorkspaceRecommendation(workspaceAssistantAction)}
                >
                  Retry Generation
                </button>
              </div>
            ) : workspaceAssistantRec ? (
              <div className="client-recommendation-card">
                <div className="client-rec-head">
                  <div>
                    <span className="client-rec-badge">
                      {WORKSPACE_ASSISTANT_ACTIONS.find((a) => a.id === workspaceAssistantRec.actionType)?.tag || 'STRATEGIC RECOMMENDATION'}
                    </span>
                    <h4 className="client-rec-title">{workspaceAssistantRec.title}</h4>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {workspaceAssistantRec.suggestedDiscussion && (
                      <button
                        type="button"
                        className="assistant-action-chip"
                        style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem' }}
                        onClick={() => {
                          navigator.clipboard.writeText(workspaceAssistantRec.suggestedDiscussion);
                          setWorkspaceCopyFeedback(true);
                          setTimeout(() => setWorkspaceCopyFeedback(false), 2500);
                        }}
                      >
                        {workspaceCopyFeedback ? '✓ Copied!' : '📋 Copy Script'}
                      </button>
                    )}
                  </div>
                </div>

                {workspaceAssistantRec.contextSummary && (
                  <div className="client-rec-context">
                    <strong>Account Context:</strong> {workspaceAssistantRec.contextSummary}
                  </div>
                )}

                {/* Strategic Action */}
                <div className="client-rec-block">
                  <span className="client-rec-block-label">Recommended Strategic Action</span>
                  <div className="client-rec-block-content highlight-blue">
                    {workspaceAssistantRec.recommendedAction}
                  </div>
                </div>

                {/* Why This Matters */}
                <div className="client-rec-block">
                  <span className="client-rec-block-label">Why This Matters (Data-Backed Rationale)</span>
                  <p className="client-rec-block-content">{workspaceAssistantRec.why}</p>
                </div>

                {/* Discussion Points / Outreach Script */}
                {workspaceAssistantRec.suggestedDiscussion && (
                  <div className="client-rec-block">
                    <span className="client-rec-block-label">Suggested Talking Points / Outreach Script</span>
                    <div className="client-rec-script-box" style={{ whiteSpace: 'pre-line' }}>
                      {workspaceAssistantRec.suggestedDiscussion}
                    </div>
                  </div>
                )}

                {/* Potential Service & Recommended Follow-Up */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
                  <div className="client-rec-metric-card">
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Potential Expansion Service
                    </span>
                    <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>
                      {workspaceAssistantRec.potentialService || 'Full-Stack Solution Framework'}
                    </strong>
                  </div>
                  <div className="client-rec-metric-card">
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Recommended Timeline
                    </span>
                    <strong style={{ fontSize: '0.95rem', color: '#2563eb' }}>
                      {workspaceAssistantRec.recommendedFollowUp || 'Within 2–3 Business Days'}
                    </strong>
                  </div>
                </div>

                {/* Milestones */}
                {Array.isArray(workspaceAssistantRec.milestones) && workspaceAssistantRec.milestones.length > 0 && (
                  <div className="client-rec-block" style={{ marginTop: '0.5rem' }}>
                    <span className="client-rec-block-label">Strategic Account Expansion Milestones</span>
                    <ul style={{ margin: '0.4rem 0 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem', color: '#334155', lineHeight: 1.6 }}>
                      {workspaceAssistantRec.milestones.map((m, idx) => (
                        <li key={idx}><strong>{m.split(':')[0]}:</strong>{m.split(':')[1] || ''}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* ── MODALS ── */}

      {/* 1. Edit Client Modal */}
      {showEditModal && (
        <ClientFormModal
          clientToEdit={client}
          onClose={() => setShowEditModal(false)}
          onUpdated={() => {
            setShowEditModal(false);
            loadClientDetails();
            if (onClientUpdated) onClientUpdated();
          }}
        />
      )}

      {/* 2. Add Activity / Communication Modal */}
      {showCommModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Log Client Communication</h3>
              <button type="button" onClick={() => setShowCommModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleSaveCommunication}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-grid">
                  <div className="client-form-group">
                    <label>Interaction Type</label>
                    <select
                      value={commForm.type}
                      onChange={(e) => setCommForm({ ...commForm, type: e.target.value })}
                      className="client-form-input"
                    >
                      <option value="Phone Call">Phone Call</option>
                      <option value="Email">Email</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Meeting">Meeting</option>
                      <option value="Follow-up">Follow-up</option>
                      <option value="Note">Note</option>
                      <option value="Status Update">Status Update</option>
                    </select>
                  </div>
                  <div className="client-form-group">
                    <label>Date</label>
                    <input
                      type="date"
                      value={commForm.date}
                      onChange={(e) => setCommForm({ ...commForm, date: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Summary / Subject</label>
                    <input
                      type="text"
                      placeholder="e.g. Discussed Q4 milestone review and quotation approval"
                      value={commForm.summary}
                      onChange={(e) => setCommForm({ ...commForm, summary: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Outcome</label>
                    <select
                      value={commForm.outcome}
                      onChange={(e) => setCommForm({ ...commForm, outcome: e.target.value })}
                      className="client-form-input"
                    >
                      <option value="Connected">Connected</option>
                      <option value="Voicemail / Missed">Voicemail / Missed</option>
                      <option value="Positive Interest">Positive Interest</option>
                      <option value="Follow-up Required">Follow-up Required</option>
                      <option value="Pending Decision">Pending Decision</option>
                      <option value="Closed / Resolved">Closed / Resolved</option>
                    </select>
                  </div>
                  <div className="client-form-group">
                    <label>Next Action</label>
                    <input
                      type="text"
                      placeholder="e.g. Send revised contract draft"
                      value={commForm.nextAction}
                      onChange={(e) => setCommForm({ ...commForm, nextAction: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Detailed Discussion Notes</label>
                    <textarea
                      rows="3"
                      placeholder="Key takeaways, client questions, or agreements reached..."
                      value={commForm.notes}
                      onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })}
                      className="client-form-textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowCommModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Saving...' : 'Save Activity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Schedule Meeting Modal */}
      {showMeetingModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Schedule Client Meeting</h3>
              <button type="button" onClick={() => setShowMeetingModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleScheduleMeeting}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-grid">
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Meeting Title</label>
                    <input
                      type="text"
                      value={meetingForm.title}
                      onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Date</label>
                    <input
                      type="date"
                      value={meetingForm.date}
                      onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Time</label>
                    <input
                      type="text"
                      placeholder="11:00 AM"
                      value={meetingForm.time}
                      onChange={(e) => setMeetingForm({ ...meetingForm, time: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Type</label>
                    <select
                      value={meetingForm.meetingType}
                      onChange={(e) => setMeetingForm({ ...meetingForm, meetingType: e.target.value })}
                      className="client-form-input"
                    >
                      <option value="Online Video">Online Video</option>
                      <option value="Phone Call">Phone Call</option>
                      <option value="In-Person">In-Person</option>
                      <option value="Client Office">Client Office</option>
                    </select>
                  </div>
                  <div className="client-form-group">
                    <label>Assigned Representative</label>
                    <select
                      value={meetingForm.assignedTo}
                      onChange={(e) => setMeetingForm({ ...meetingForm, assignedTo: e.target.value })}
                      className="client-form-input"
                    >
                      <option value="">Current User / Default</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Meeting / Video Link</label>
                    <input
                      type="text"
                      placeholder="https://meet.google.com/..."
                      value={meetingForm.meetingLink}
                      onChange={(e) => setMeetingForm({ ...meetingForm, meetingLink: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Agenda &amp; Discussion Points</label>
                    <textarea
                      rows="2"
                      placeholder="Outline topics for this meeting..."
                      value={meetingForm.agenda}
                      onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
                      className="client-form-textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowMeetingModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Scheduling...' : 'Schedule Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Add / Edit Contact Modal */}
      {showContactModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>{contactToEdit ? 'Edit Contact' : 'Add Client Contact'}</h3>
              <button type="button" onClick={() => setShowContactModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleSaveContact}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-grid">
                  <div className="client-form-group">
                    <label>Full Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Vikram Sharma"
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Designation</label>
                    <input
                      type="text"
                      placeholder="e.g. Chief Technology Officer"
                      value={contactForm.designation}
                      onChange={(e) => setContactForm({ ...contactForm, designation: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Department</label>
                    <input
                      type="text"
                      placeholder="e.g. Engineering / Procurement"
                      value={contactForm.department}
                      onChange={(e) => setContactForm({ ...contactForm, department: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Role</label>
                    <select
                      value={contactForm.role}
                      onChange={(e) => setContactForm({ ...contactForm, role: e.target.value })}
                      className="client-form-input"
                    >
                      <option value="Primary Contact">Primary Contact</option>
                      <option value="Decision Maker">Decision Maker</option>
                      <option value="Billing / Finance Contact">Billing / Finance Contact</option>
                      <option value="Technical Lead">Technical Lead</option>
                      <option value="Project Manager">Project Manager</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="client-form-group">
                    <label>Email Address</label>
                    <input
                      type="email"
                      placeholder="name@company.com"
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Phone Number</label>
                    <input
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={contactForm.phone}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={contactForm.isPrimary}
                        onChange={(e) => setContactForm({ ...contactForm, isPrimary: e.target.checked })}
                      />
                      <span>Mark as Primary Account Contact</span>
                    </label>
                  </div>
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowContactModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Saving...' : 'Save Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Schedule Follow-up Modal */}
      {showFollowUpModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Schedule Next Follow-up</h3>
              <button type="button" onClick={() => setShowFollowUpModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleSaveFollowUp}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-grid">
                  <div className="client-form-group">
                    <label>Follow-up Date</label>
                    <input
                      type="date"
                      value={followUpForm.followUpDate}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, followUpDate: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Time</label>
                    <input
                      type="text"
                      placeholder="10:00 AM"
                      value={followUpForm.followUpTime}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, followUpTime: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Priority</label>
                    <select
                      value={followUpForm.priority}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, priority: e.target.value })}
                      className="client-form-input"
                    >
                      <option value="Urgent">Urgent</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                  <div className="client-form-group">
                    <label>Reason / Purpose</label>
                    <input
                      type="text"
                      placeholder="e.g. Contract review follow-up"
                      value={followUpForm.reason}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, reason: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Notes</label>
                    <textarea
                      rows="2"
                      placeholder="Context or preparation notes..."
                      value={followUpForm.notes}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, notes: e.target.value })}
                      className="client-form-textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowFollowUpModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Scheduling...' : 'Schedule Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Complete Follow-up Modal */}
      {selectedFollowUpForComplete && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Complete Follow-up</h3>
              <button type="button" onClick={() => setSelectedFollowUpForComplete(null)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleCompleteFollowUp}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
                  Mark follow-up <strong>"{selectedFollowUpForComplete.reason || selectedFollowUpForComplete.title}"</strong> as completed.
                </p>
                <div className="client-form-group">
                  <label>Outcome</label>
                  <select
                    value={completeForm.outcome}
                    onChange={(e) => setCompleteForm({ ...completeForm, outcome: e.target.value })}
                    className="client-form-input"
                  >
                    <option value="Connected">Connected &amp; Discussed</option>
                    <option value="Resolved">Resolved / Closed</option>
                    <option value="Next Step Agreed">Next Step Agreed</option>
                    <option value="Voicemail / No Answer">Voicemail / No Answer</option>
                  </select>
                </div>
                <div className="client-form-group">
                  <label>Outcome Notes</label>
                  <textarea
                    rows="2"
                    placeholder="Summary of outcome..."
                    value={completeForm.notes}
                    onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                    className="client-form-textarea"
                  />
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setSelectedFollowUpForComplete(null)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Saving...' : 'Mark Complete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Reschedule Follow-up Modal */}
      {selectedFollowUpForReschedule && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Reschedule Follow-up</h3>
              <button type="button" onClick={() => setSelectedFollowUpForReschedule(null)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleRescheduleFollowUp}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-grid">
                  <div className="client-form-group">
                    <label>New Follow-up Date</label>
                    <input
                      type="date"
                      value={rescheduleForm.rescheduledToDate}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToDate: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Time</label>
                    <input
                      type="text"
                      placeholder="10:00 AM"
                      value={rescheduleForm.rescheduledToTime}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToTime: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Reason for Rescheduling</label>
                    <input
                      type="text"
                      placeholder="e.g. Client requested callback next Tuesday"
                      value={rescheduleForm.notes}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, notes: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setSelectedFollowUpForReschedule(null)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Rescheduling...' : 'Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. Add Opportunity Modal */}
      {showOppModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Create Opportunity</h3>
              <button type="button" onClick={() => setShowOppModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleCreateOpportunity}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-grid">
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Opportunity Title</label>
                    <input
                      type="text"
                      placeholder="e.g. Custom CRM Mobile Application"
                      value={oppForm.title}
                      onChange={(e) => setOppForm({ ...oppForm, title: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Estimated Value (₹)</label>
                    <input
                      type="number"
                      placeholder="500000"
                      value={oppForm.expectedValue}
                      onChange={(e) => setOppForm({ ...oppForm, expectedValue: e.target.value })}
                      className="client-form-input"
                      required
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Stage</label>
                    <select
                      value={oppForm.stage}
                      onChange={(e) => setOppForm({ ...oppForm, stage: e.target.value })}
                      className="client-form-input"
                    >
                      <option value="Identified">Identified</option>
                      <option value="Discussion">Discussion</option>
                      <option value="Proposal">Proposal</option>
                      <option value="Negotiation">Negotiation</option>
                    </select>
                  </div>
                  <div className="client-form-group">
                    <label>Service Area</label>
                    <input
                      type="text"
                      value={oppForm.service}
                      onChange={(e) => setOppForm({ ...oppForm, service: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group">
                    <label>Expected Close Date</label>
                    <input
                      type="date"
                      value={oppForm.expectedClosingDate}
                      onChange={(e) => setOppForm({ ...oppForm, expectedClosingDate: e.target.value })}
                      className="client-form-input"
                    />
                  </div>
                  <div className="client-form-group" style={{ gridColumn: 'span 2' }}>
                    <label>Scope / Notes</label>
                    <textarea
                      rows="2"
                      value={oppForm.notes}
                      onChange={(e) => setOppForm({ ...oppForm, notes: e.target.value })}
                      className="client-form-textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowOppModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Creating...' : 'Create Opportunity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. Add Note Modal */}
      {showNoteModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Add Internal CRM Note</h3>
              <button type="button" onClick={() => setShowNoteModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleAddNote}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-group">
                  <label>Note Content</label>
                  <textarea
                    rows="4"
                    placeholder="Enter confidential notes, internal alignment or instructions..."
                    value={noteForm.content}
                    onChange={(e) => setNoteForm({ content: e.target.value })}
                    className="client-form-textarea"
                    required
                  />
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowNoteModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Saving...' : 'Save Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 10. Update Status Modal */}
      {showStatusModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Update Relationship Status</h3>
              <button type="button" onClick={() => setShowStatusModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleUpdateStatus}>
              <div className="client-modal-body">
                <div className="client-form-group">
                  <label>Relationship Status</label>
                  <select
                    value={statusForm.status}
                    onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                    className="client-form-input"
                  >
                    <option value="New">New</option>
                    <option value="Onboarding">Onboarding</option>
                    <option value="Active">Active</option>
                    <option value="Follow-up Required">Follow-up Required</option>
                    <option value="At Risk">At Risk</option>
                    <option value="Completed">Completed</option>
                    <option value="Inactive">Inactive</option>
                    <option value="On Hold">On Hold</option>
                  </select>
                </div>
                <div className="client-form-group">
                  <label>Reason / Notes</label>
                  <input
                    type="text"
                    placeholder="Reason for status change..."
                    value={statusForm.reason}
                    onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
                    className="client-form-input"
                  />
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowStatusModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Updating...' : 'Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 11. Update Health Modal */}
      {showHealthModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Update Client Health</h3>
              <button type="button" onClick={() => setShowHealthModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleUpdateHealth}>
              <div className="client-modal-body">
                <div className="client-form-group">
                  <label>Health Rating</label>
                  <select
                    value={healthForm.health}
                    onChange={(e) => setHealthForm({ ...healthForm, health: e.target.value })}
                    className="client-form-input"
                  >
                    <option value="Healthy">Healthy (Active, engaged)</option>
                    <option value="Attention">Needs Attention (Overdue touches or issues)</option>
                    <option value="At Risk">At Risk (Escalation / churn risk)</option>
                  </select>
                </div>
                <div className="client-form-group">
                  <label>Reason / Assessment Details</label>
                  <input
                    type="text"
                    placeholder="Detailed assessment notes..."
                    value={healthForm.reason}
                    onChange={(e) => setHealthForm({ ...healthForm, reason: e.target.value })}
                    className="client-form-input"
                  />
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowHealthModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Updating...' : 'Update Health'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 12. Reassign Owner Modal */}
      {showOwnerModal && (
        <div className="client-modal-backdrop">
          <div className="client-modal-container">
            <div className="client-modal-header">
              <h3>Reassign Account Owner</h3>
              <button type="button" onClick={() => setShowOwnerModal(false)} className="client-modal-close">✕</button>
            </div>
            <form onSubmit={handleUpdateOwner}>
              <div className="client-modal-body">
                {actionError && <div className="client-form-error">{actionError}</div>}
                <div className="client-form-group">
                  <label>New Account Owner</label>
                  <select
                    value={ownerForm.ownerId}
                    onChange={(e) => setOwnerForm({ ...ownerForm, ownerId: e.target.value })}
                    className="client-form-input"
                    required
                  >
                    <option value="">Select Representative...</option>
                    <option value="unassigned">Unassigned (Move to Admin Queue)</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.firstName} {emp.lastName} ({emp.designation || 'BD'})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="client-form-group">
                  <label>Transfer Reason</label>
                  <input
                    type="text"
                    placeholder="e.g. Account portfolio balancing"
                    value={ownerForm.reason}
                    onChange={(e) => setOwnerForm({ ...ownerForm, reason: e.target.value })}
                    className="client-form-input"
                  />
                </div>
              </div>
              <div className="client-modal-footer">
                <button type="button" onClick={() => setShowOwnerModal(false)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={actionLoading} className="client-btn client-btn-primary">
                  {actionLoading ? 'Transferring...' : 'Reassign Owner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
