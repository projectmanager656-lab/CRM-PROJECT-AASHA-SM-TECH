import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { BDController } from '../controllers/BDController.js';
import { authenticateToken, authorizeDepartment, isBDDepartment, requireBdPermission } from '../middleware/auth.middleware.js';

const leadAttachmentsDir = path.resolve('uploads/documents/leads');
const clientAttachmentsDir = path.resolve('uploads/documents/clients');
fs.mkdirSync(leadAttachmentsDir, { recursive: true });
fs.mkdirSync(clientAttachmentsDir, { recursive: true });

const leadUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, leadAttachmentsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const clientUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, clientAttachmentsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = Router();

// All BD endpoints require valid authentication & Business Development (or Admin) access
router.use(authenticateToken);
router.use(
  authorizeDepartment(
    (dept, user) =>
      isBDDepartment(dept) ||
      String(user?.rbacRoleKey || '').toLowerCase().includes('bd') ||
      String(user?.rbacRoleKey || '').toLowerCase().includes('sales'),
    'Access denied: Business Development department or Admin role required'
  )
);

// ── DASHBOARD ──────────────────────────────────────────────────────────────
router.get('/dashboard/metrics', requireBdPermission('leads', 'view'), BDController.getDashboardMetrics);

// ── LEAD MANAGEMENT (full CRUD + Duplicate + Bulk + Tasks + Attachments) ──
router.get('/leads', requireBdPermission('leads', 'view'), BDController.listLeads);
router.post('/leads', requireBdPermission('leads', 'create'), BDController.createLead);
router.post('/leads/check-duplicate', requireBdPermission('leads', 'view'), BDController.checkLeadDuplicate);
router.patch('/leads/bulk', requireBdPermission('leads', 'edit'), BDController.bulkUpdateLeads);
router.get('/leads/recommendations/overview', requireBdPermission('leads', 'view'), BDController.getLeadsRecommendationsOverview);
router.post('/leads/ai/chat', requireBdPermission('leads', 'view'), BDController.handleLeadsAIChat);
router.get('/leads/:id', requireBdPermission('leads', 'read'), BDController.getLeadDetails);
router.put('/leads/:id', requireBdPermission('leads', 'edit'), BDController.updateLead);
router.delete('/leads/:id', requireBdPermission('leads', 'delete'), BDController.deleteLead);
router.post('/leads/:id/recommendations', requireBdPermission('leads', 'read'), BDController.getLeadRecommendation);
router.get('/leads/:id/recommendations', requireBdPermission('leads', 'read'), BDController.getLeadRecommendation);
router.patch('/leads/:id/assign', requireBdPermission('leads', 'assign'), BDController.assignLead);
router.post('/leads/:id/assign', requireBdPermission('leads', 'assign'), BDController.assignLead);
router.patch('/leads/:id/qualify', requireBdPermission('leads', 'edit'), BDController.qualifyLead);
router.patch('/leads/:id/negotiate', requireBdPermission('leads', 'edit'), BDController.recordNegotiation);
router.patch('/leads/:id/won', requireBdPermission('leads', 'edit'), BDController.markWon);
router.patch('/leads/:id/lost', requireBdPermission('leads', 'edit'), BDController.markLost);
router.get('/leads/:id/tasks', requireBdPermission('leads', 'read'), BDController.listLeadTasks);
router.post('/leads/:id/tasks', requireBdPermission('leads', 'edit'), BDController.createLeadTask);
router.patch('/leads/:id/tasks/:taskId', requireBdPermission('leads', 'edit'), BDController.updateLeadTaskStatus);
router.post('/leads/:id/attachments', requireBdPermission('leads', 'edit'), leadUpload.single('file'), BDController.addLeadAttachment);
router.get('/leads/:id/attachments/:attachmentId', requireBdPermission('leads', 'read'), BDController.downloadLeadAttachment);
router.delete('/leads/:id/attachments/:attachmentId', requireBdPermission('leads', 'edit'), BDController.deleteLeadAttachment);

// ── ACTIVITIES (full CRUD) ─────────────────────────────────────────────────
router.get('/activities/kpis', BDController.getActivitiesKPIs);
router.get('/activities/summary', BDController.getActivitiesSummary);
router.get('/activities', BDController.listActivities);
router.post('/activities', BDController.logActivity);
router.get('/activities/:id', BDController.getActivityDetails);
router.put('/activities/:id', BDController.updateActivity);
router.patch('/activities/:id', BDController.updateActivity);
router.patch('/activities/:id/reschedule', BDController.rescheduleActivity);
router.patch('/activities/:id/complete', BDController.completeActivity);
router.patch('/activities/:id/cancel', BDController.cancelActivity);
router.patch('/activities/:id/assign', BDController.assignFollowUp);
router.delete('/activities/:id', BDController.deleteActivity);

// ── FOLLOW-UPS (Complete Follow-up Management System) ──────────────────────
router.get('/follow-ups/dashboard-metrics', BDController.getFollowUpDashboardMetrics);
router.get('/follow-ups/calendar', BDController.getFollowUpCalendar);
router.get('/follow-ups/analytics', BDController.getFollowUpAnalytics);
router.get('/follow-ups/export', BDController.exportFollowUps);
router.post('/follow-ups/bulk-assign', BDController.bulkAssignFollowUps);
router.post('/follow-ups/bulk-reschedule', BDController.bulkRescheduleFollowUps);

router.get('/follow-ups', BDController.listFollowUps);
router.post('/follow-ups', BDController.createFollowUp);
router.get('/follow-ups/:id', BDController.getFollowUpDetails);
router.patch('/follow-ups/:id', BDController.updateFollowUp);
router.put('/follow-ups/:id', BDController.updateFollowUp);
router.patch('/follow-ups/:id/assign', BDController.assignFollowUp);
router.patch('/follow-ups/:id/start', BDController.startFollowUp);
router.post('/follow-ups/:id/attempts', BDController.logFollowUpAttempt);
router.patch('/follow-ups/:id/complete', BDController.completeFollowUp);
router.patch('/follow-ups/:id/reschedule', BDController.rescheduleFollowUp);
router.patch('/follow-ups/:id/cancel', BDController.cancelFollowUp);
router.patch('/follow-ups/:id/reopen', BDController.reopenFollowUp);
router.delete('/follow-ups/:id', BDController.deleteFollowUp);

// ── MEETINGS (full CRUD & Enterprise Meeting Desk) ──────────────────────────
router.get('/meetings/metrics', BDController.getMeetingsMetrics);
router.get('/meetings', BDController.listMeetings);
router.post('/meetings', BDController.scheduleMeeting);
router.get('/meetings/:id', BDController.getMeetingDetails);
router.put('/meetings/:id', BDController.updateMeeting);
router.patch('/meetings/:id', BDController.updateMeeting);
router.patch('/meetings/:id/status', BDController.updateMeetingStatus);
router.patch('/meetings/:id/reschedule', BDController.rescheduleMeeting);
router.patch('/meetings/:id/complete', BDController.completeMeeting);
router.patch('/meetings/:id/outcome', BDController.recordMeetingOutcome);
router.patch('/meetings/:id/cancel', BDController.cancelMeeting);
router.patch('/meetings/:id/no-show', BDController.markMeetingNoShow);
router.patch('/meetings/:id/assign', BDController.assignMeeting);
router.post('/meetings/:id/follow-up', BDController.addMeetingFollowUp);
router.delete('/meetings/:id', BDController.deleteMeeting);

// ── COMMERCIAL DOCUMENTS (PROPOSALS & QUOTATIONS) ──────────────────────────
router.get('/commercial-documents/metrics', BDController.getCommercialDocumentsMetrics);
router.get('/commercial-documents', BDController.listProposals);
router.post('/commercial-documents', BDController.createProposalOrQuotation);
router.get('/commercial-documents/:id', BDController.getProposalDetails);
router.put('/commercial-documents/:id', BDController.updateProposal);
router.delete('/commercial-documents/:id', BDController.deleteProposal);
router.post('/commercial-documents/:id/revise', BDController.reviseProposal);
router.post('/commercial-documents/:id/status', BDController.updateProposalStatus);
router.post('/commercial-documents/:id/client-response', BDController.recordProposalClientResponse);
router.post('/commercial-documents/:id/duplicate', BDController.duplicateProposal);
router.post('/commercial-documents/:id/convert-to-invoice', BDController.convertProposalToInvoice);

// Backwards-compatible /proposals routes
router.get('/proposals/metrics', BDController.getCommercialDocumentsMetrics);
router.get('/proposals', BDController.listProposals);
router.post('/proposals', BDController.createProposalOrQuotation);
router.get('/proposals/:id', BDController.getProposalDetails);
router.put('/proposals/:id', BDController.updateProposal);
router.delete('/proposals/:id', BDController.deleteProposal);
router.post('/proposals/:id/revise', BDController.reviseProposal);
router.post('/proposals/:id/status', BDController.updateProposalStatus);
router.post('/proposals/:id/client-response', BDController.recordProposalClientResponse);
router.post('/proposals/:id/duplicate', BDController.duplicateProposal);
router.post('/proposals/:id/convert-to-invoice', BDController.convertProposalToInvoice);

// ── DEALS / OPPORTUNITIES (full CRUD & Sales Pipeline) ─────────────────────
router.get('/deals/kpis', BDController.getOpportunityKPIs);
router.get('/deals/dashboard-summary', BDController.getDealsDashboardSummary);
router.get('/deals/recommendations/overview', BDController.getDealsRecommendationsOverview);
router.post('/deals/ai/chat', BDController.handleDealsAIChat);
router.get('/deals', BDController.listDeals);
router.post('/deals', BDController.createDeal);
router.get('/deals/:id', BDController.getDeal);
router.put('/deals/:id', BDController.updateDeal);
router.patch('/deals/:id', BDController.updateDeal);
router.patch('/deals/:id/stage', BDController.updateOpportunityStage);
router.delete('/deals/:id', BDController.deleteDeal);
router.post('/deals/:id/recommendations', BDController.getDealRecommendation);
router.patch('/deals/follow-ups/:activityId/complete', BDController.completeClientFollowUp);
router.patch('/deals/follow-ups/:activityId/reschedule', BDController.rescheduleClientFollowUp);
router.patch('/clients/opportunities/:id/stage', BDController.updateOpportunityStage);

// ── COMMERCIAL HANDOVERS ───────────────────────────────────────────────────
router.get('/handovers/metrics', BDController.getHandoverMetrics);
router.get('/handovers/eligible-deals', BDController.getHandoverEligibleDeals);
router.get('/handovers', BDController.listHandovers);
router.post('/handovers', BDController.createHandover);
router.get('/handovers/:id', BDController.getHandover);
router.put('/handovers/:id', BDController.updateHandover);
router.patch('/handovers/:id', BDController.updateHandover);
router.patch('/handovers/:id/status', BDController.updateHandoverStatus);
router.patch('/handovers/:id/review', BDController.reviewHandover);
router.patch('/handovers/:id/checklist', BDController.updateHandoverChecklist);
router.delete('/handovers/:id', BDController.deleteHandover);

// ── CLIENTS (full CRM CRUD, Bulk, Tasks, Documents & Operations) ───────────
router.get('/clients', requireBdPermission('clients', 'view'), BDController.listClients);
router.post('/clients', requireBdPermission('clients', 'create'), BDController.createClient);
router.patch('/clients/bulk', requireBdPermission('clients', 'edit'), BDController.bulkUpdateClients);
router.get('/clients/dashboard-summary', requireBdPermission('clients', 'view'), BDController.getClientDashboardSummary);
router.get('/clients/won-leads', requireBdPermission('clients', 'view'), BDController.listWonLeadsForConversion);
router.post('/clients/convert-lead/:id', requireBdPermission('clients', 'create'), BDController.convertLeadToClient);
router.post('/clients/check-duplicate', requireBdPermission('clients', 'view'), BDController.checkClientDuplicate);
router.get('/clients/follow-ups', requireBdPermission('clients', 'view'), BDController.listAllClientFollowUps);
router.patch('/clients/follow-ups/:activityId/complete', requireBdPermission('clients', 'edit'), BDController.completeClientFollowUp);
router.patch('/clients/follow-ups/:activityId/reschedule', requireBdPermission('clients', 'edit'), BDController.rescheduleClientFollowUp);
router.patch('/clients/opportunities/:dealId/stage', requireBdPermission('clients', 'edit'), BDController.updateOpportunityStage);
router.get('/clients/recommendations/overview', requireBdPermission('clients', 'view'), BDController.getClientRecommendationsOverview);
router.post('/clients/import', requireBdPermission('clients', 'create'), BDController.importClients);
router.get('/clients/export', requireBdPermission('clients', 'export'), BDController.exportClients);
router.get('/clients/:id', requireBdPermission('clients', 'read'), BDController.getClientDetails);
router.put('/clients/:id', requireBdPermission('clients', 'edit'), BDController.updateClient);
router.delete('/clients/:id', requireBdPermission('clients', 'delete'), BDController.deleteClient);
router.patch('/clients/:id/status', requireBdPermission('clients', 'edit'), BDController.updateClientStatus);
router.patch('/clients/:id/owner', requireBdPermission('clients', 'assign'), BDController.updateClientOwner);
router.patch('/clients/:id/health', requireBdPermission('clients', 'edit'), BDController.updateClientHealth);
router.get('/clients/:id/tasks', requireBdPermission('clients', 'read'), BDController.listClientTasks);
router.post('/clients/:id/tasks', requireBdPermission('clients', 'edit'), BDController.createClientTask);
router.patch('/clients/:id/tasks/:taskId', requireBdPermission('clients', 'edit'), BDController.updateClientTaskStatus);
router.post('/clients/:id/attachments', requireBdPermission('clients', 'edit'), clientUpload.single('file'), BDController.addClientAttachment);
router.get('/clients/:id/attachments/:attachmentId', requireBdPermission('clients', 'read'), BDController.downloadClientAttachment);
router.delete('/clients/:id/attachments/:attachmentId', requireBdPermission('clients', 'edit'), BDController.deleteClientAttachment);
router.get('/clients/:id/activities', BDController.getClientActivities);
router.get('/clients/:id/deals', BDController.getClientDeals);
router.get('/clients/:id/opportunities', BDController.getClientOpportunities);
router.post('/clients/:id/opportunities', BDController.createClientOpportunity);
router.get('/clients/:id/follow-ups', BDController.getClientFollowUps);
router.post('/clients/:id/follow-ups', BDController.createClientFollowUp);
router.post('/clients/:id/communications', BDController.logClientCommunication);
router.get('/clients/:id/services', BDController.getClientServices);
router.post('/clients/:id/services', BDController.addClientService);
router.put('/clients/:id/services/:serviceId', BDController.updateClientService);
router.delete('/clients/:id/services/:serviceId', BDController.deleteClientService);
router.post('/clients/:id/recommendations', BDController.getClientRecommendation);
router.get('/clients/:id/recommendations', BDController.getClientRecommendation);
router.get('/clients/:id/ai/insights', BDController.getClientAIInsights);
router.post('/clients/:id/ai/chat', BDController.handleClientAIChat);
router.get('/clients/:id/projects', BDController.getClientProjects);
router.get('/clients/:id/proposals', BDController.getClientProposals);
router.get('/clients/:id/meetings', BDController.getClientMeetings);
router.get('/clients/:id/handovers', BDController.getClientHandovers);
router.get('/clients/:id/finance-summary', BDController.getClientFinanceSummary);
router.get('/clients/:id/contacts', BDController.getClientContacts);
router.post('/clients/:id/contacts', BDController.addClientContact);
router.put('/clients/:id/contacts/:contactId', BDController.updateClientContact);
router.delete('/clients/:id/contacts/:contactId', BDController.deleteClientContact);
router.get('/clients/:id/notes', BDController.getClientNotes);
router.post('/clients/:id/notes', BDController.addClientNote);
router.put('/clients/:id/notes/:noteId', BDController.updateClientNote);
router.delete('/clients/:id/notes/:noteId', BDController.deleteClientNote);
router.get('/clients/:id/timeline', BDController.getClientTimeline);

// ── BD TARGETS ─────────────────────────────────────────────────────────────
router.get('/targets', BDController.getTargets);
router.post('/targets', BDController.saveTarget);

// ── SERVICE CATALOG / PRICING MATRIX ──────────────────────────────────────
router.get('/services', BDController.listServices);
router.post('/services', BDController.createService);
router.put('/services/:id', BDController.updateService);
router.delete('/services/:id', BDController.deleteService);

// ── TEAM / EMPLOYEES FOR ASSIGNMENT ───────────────────────────────────────
router.get('/employees', BDController.listBDEmployees);
router.get('/team/overview', BDController.getBDTeamOverview);

// ── REPORTS & ANALYTICS ────────────────────────────────────────────────────
router.get('/reports', BDController.getBDReports);
router.get('/reports/records', BDController.getBDReportRecords);
router.get('/reports/saved', BDController.listSavedReports);
router.post('/reports/saved', BDController.createSavedReport);
router.get('/reports/saved/:id', BDController.getSavedReportById);
router.put('/reports/saved/:id', BDController.updateSavedReport);
router.post('/reports/saved/:id/duplicate', BDController.duplicateSavedReport);
router.patch('/reports/saved/:id/archive', BDController.archiveSavedReport);
router.patch('/reports/saved/:id/restore', BDController.restoreSavedReport);
router.delete('/reports/saved/:id', BDController.deleteSavedReport);

export default router;
