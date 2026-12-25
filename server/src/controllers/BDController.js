import BDService from '../services/BDService.js';
import User from '../models/User.js';
import { createdResponse, successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const BDController = {
  getDashboardMetrics: asyncHandler(async (req, res) => {
    const data = await BDService.getDashboardMetrics(req.user, req.query);
    res.json(successResponse(data, 'BD Dashboard metrics retrieved'));
  }),

  // ── LEADS ──────────────────────────────────────────────────────────────────
  listLeads: asyncHandler(async (req, res) => {
    const data = await BDService.listLeads(req.query, req.user);
    res.json(successResponse(data, 'Leads retrieved'));
  }),

  createLead: asyncHandler(async (req, res) => {
    const data = await BDService.createLead(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Lead created successfully'));
  }),

  getLeadDetails: asyncHandler(async (req, res) => {
    const data = await BDService.getLeadDetails(req.params.id, req.user);
    res.json(successResponse(data, 'Lead details retrieved'));
  }),

  updateLead: asyncHandler(async (req, res) => {
    const data = await BDService.updateLead(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Lead updated successfully'));
  }),

  deleteLead: asyncHandler(async (req, res) => {
    const data = await BDService.deleteLead(req.params.id, req.user);
    res.json(successResponse(data, 'Lead archived successfully'));
  }),

  assignLead: asyncHandler(async (req, res) => {
    const data = await BDService.assignLead(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Lead assignment updated successfully'));
  }),

  checkLeadDuplicate: asyncHandler(async (req, res) => {
    const data = await BDService.checkLeadDuplicate(req.body || req.query || {}, req.user);
    res.json(successResponse(data, 'Duplicate check completed'));
  }),

  bulkUpdateLeads: asyncHandler(async (req, res) => {
    const data = await BDService.bulkUpdateLeads(req.body || {}, req.user);
    res.json(successResponse(data, 'Bulk lead operation completed'));
  }),

  listLeadTasks: asyncHandler(async (req, res) => {
    const data = await BDService.listLeadTasks(req.params.id, req.user);
    res.json(successResponse(data, 'Lead tasks retrieved'));
  }),

  createLeadTask: asyncHandler(async (req, res) => {
    const data = await BDService.createLeadTask(req.params.id, req.body || {}, req.user);
    res.status(201).json(createdResponse(data, 'Lead task created'));
  }),

  updateLeadTaskStatus: asyncHandler(async (req, res) => {
    const data = await BDService.updateLeadTaskStatus(req.params.id, req.params.taskId, req.body?.status, req.user);
    res.json(successResponse(data, 'Lead task updated'));
  }),

  addLeadAttachment: asyncHandler(async (req, res) => {
    const data = await BDService.addLeadAttachment(req.params.id, req.file, req.body || {}, req.user);
    res.status(201).json(createdResponse(data, 'Lead document attached'));
  }),

  downloadLeadAttachment: asyncHandler(async (req, res) => {
    const { att, filePath } = await BDService.getLeadAttachment(req.params.id, req.params.attachmentId, req.user);
    res.download(filePath, att.name);
  }),

  deleteLeadAttachment: asyncHandler(async (req, res) => {
    const data = await BDService.deleteLeadAttachment(req.params.id, req.params.attachmentId, req.user);
    res.json(successResponse(data, 'Lead attachment removed'));
  }),

  qualifyLead: asyncHandler(async (req, res) => {
    const data = await BDService.qualifyLead(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Lead qualification updated'));
  }),

  recordNegotiation: asyncHandler(async (req, res) => {
    const data = await BDService.recordNegotiation(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Negotiation recorded successfully'));
  }),

  markWon: asyncHandler(async (req, res) => {
    const data = await BDService.markWon(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Deal marked as Won and Commercial record created'));
  }),

  markLost: asyncHandler(async (req, res) => {
    const data = await BDService.markLost(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Lead marked as Lost'));
  }),

  getLeadsRecommendationsOverview: asyncHandler(async (req, res) => {
    const data = await BDService.getLeadsRecommendationsOverview(req.user);
    res.json(successResponse(data, 'Lead AI overview retrieved'));
  }),

  getLeadRecommendation: asyncHandler(async (req, res) => {
    const action = req.body?.actionType || req.body?.action || req.query?.actionType || 'conversion';
    const data = await BDService.generateLeadRecommendation(req.params.id, action, req.user);
    res.json(successResponse(data, 'Lead AI recommendation generated'));
  }),

  handleLeadsAIChat: asyncHandler(async (req, res) => {
    const data = await BDService.handleLeadsAIChat(req.body || {}, req.user);
    res.json(successResponse(data, 'Lead AI chat response generated'));
  }),

  // ── ACTIVITIES ─────────────────────────────────────────────────────────────
  getActivitiesKPIs: asyncHandler(async (req, res) => {
    const data = await BDService.getActivitiesKPIs(req.user);
    res.json(successResponse(data, 'Activity KPIs retrieved successfully'));
  }),

  getActivitiesSummary: asyncHandler(async (req, res) => {
    const data = await BDService.getActivitiesSummary(req.query, req.user);
    res.json(successResponse(data, 'Activity summary metrics retrieved'));
  }),

  listActivities: asyncHandler(async (req, res) => {
    const data = await BDService.listActivities(req.query, req.user);
    res.json(successResponse(data, 'Activities retrieved successfully'));
  }),

  getActivityDetails: asyncHandler(async (req, res) => {
    const data = await BDService.getActivityDetails(req.params.id, req.user);
    res.json(successResponse(data, 'Activity details retrieved successfully'));
  }),

  logActivity: asyncHandler(async (req, res) => {
    const data = await BDService.logActivity(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Activity logged successfully'));
  }),

  updateActivity: asyncHandler(async (req, res) => {
    const data = await BDService.updateActivity(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Activity updated successfully'));
  }),

  rescheduleActivity: asyncHandler(async (req, res) => {
    const data = await BDService.rescheduleFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Activity rescheduled successfully'));
  }),

  completeActivity: asyncHandler(async (req, res) => {
    const data = await BDService.completeFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Activity completed successfully'));
  }),

  cancelActivity: asyncHandler(async (req, res) => {
    const data = await BDService.cancelFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Activity cancelled successfully'));
  }),

  deleteActivity: asyncHandler(async (req, res) => {
    const permanent = req.query.permanent === 'true';
    const data = await BDService.deleteActivity(req.params.id, req.user, permanent);
    res.json(successResponse(data, 'Activity deleted successfully'));
  }),

  // ── FOLLOW-UPS ─────────────────────────────────────────────────────────────
  getFollowUpDashboardMetrics: asyncHandler(async (req, res) => {
    const data = await BDService.getFollowUpDashboardMetrics(req.user, req.query);
    res.json(successResponse(data, 'Follow-up metrics retrieved'));
  }),

  listFollowUps: asyncHandler(async (req, res) => {
    if (req.query.paginated === 'true' || req.query.view || req.query.page) {
      const data = await BDService.listAllFollowUps(req.query, req.user);
      return res.json(successResponse(data, 'Follow-ups retrieved'));
    }
    const result = await BDService.listAllFollowUps({ ...req.query, limit: 1000 }, req.user);
    res.json(successResponse(result.followUps || [], 'Follow-ups retrieved'));
  }),

  getFollowUpDetails: asyncHandler(async (req, res) => {
    const data = await BDService.getFollowUpDetails(req.params.id, req.user);
    res.json(successResponse(data, 'Follow-up details retrieved'));
  }),

  createFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.createFollowUp(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Follow-up scheduled successfully'));
  }),

  updateFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.updateFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Follow-up updated successfully'));
  }),

  assignFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.assignFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Follow-up assigned successfully'));
  }),

  startFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.startFollowUp(req.params.id, req.user);
    res.json(successResponse(data, 'Follow-up started'));
  }),

  logFollowUpAttempt: asyncHandler(async (req, res) => {
    const data = await BDService.logFollowUpAttempt(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Follow-up attempt recorded'));
  }),

  completeFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.completeFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Follow-up completed successfully'));
  }),

  rescheduleFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.rescheduleFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Follow-up rescheduled successfully'));
  }),

  cancelFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.cancelFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Follow-up cancelled successfully'));
  }),

  reopenFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.reopenFollowUp(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Follow-up reopened successfully'));
  }),

  deleteFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.deleteFollowUp(req.params.id, req.user, req.query.permanent === 'true');
    res.json(successResponse(data, 'Follow-up deleted successfully'));
  }),

  bulkAssignFollowUps: asyncHandler(async (req, res) => {
    const data = await BDService.bulkAssignFollowUps(req.body, req.user);
    res.json(successResponse(data, 'Follow-ups bulk assigned successfully'));
  }),

  bulkRescheduleFollowUps: asyncHandler(async (req, res) => {
    const data = await BDService.bulkRescheduleFollowUps(req.body, req.user);
    res.json(successResponse(data, 'Follow-ups bulk rescheduled successfully'));
  }),

  exportFollowUps: asyncHandler(async (req, res) => {
    const data = await BDService.exportFollowUps(req.query, req.user);
    res.json(successResponse(data, 'Follow-ups exported successfully'));
  }),

  getFollowUpCalendar: asyncHandler(async (req, res) => {
    const data = await BDService.getFollowUpCalendar(req.query, req.user);
    res.json(successResponse(data, 'Follow-up calendar retrieved'));
  }),

  getFollowUpAnalytics: asyncHandler(async (req, res) => {
    const data = await BDService.getFollowUpAnalytics(req.query, req.user);
    res.json(successResponse(data, 'Follow-up analytics retrieved'));
  }),

  // ── MEETINGS ───────────────────────────────────────────────────────────────
  getMeetingsMetrics: asyncHandler(async (req, res) => {
    const data = await BDService.getMeetingsMetrics(req.query, req.user);
    res.json(successResponse(data, 'Meetings metrics retrieved successfully'));
  }),

  listMeetings: asyncHandler(async (req, res) => {
    const data = await BDService.listMeetings(req.query, req.user);
    res.json(successResponse(data, 'Meetings retrieved successfully'));
  }),

  getMeetingDetails: asyncHandler(async (req, res) => {
    const data = await BDService.getMeetingDetails(req.params.id, req.user);
    res.json(successResponse(data, 'Meeting details retrieved successfully'));
  }),

  scheduleMeeting: asyncHandler(async (req, res) => {
    const data = await BDService.scheduleMeeting(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Meeting scheduled successfully'));
  }),

  updateMeeting: asyncHandler(async (req, res) => {
    const data = await BDService.updateMeeting(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting updated successfully'));
  }),

  updateMeetingStatus: asyncHandler(async (req, res) => {
    const data = await BDService.updateMeetingStatus(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting status updated successfully'));
  }),

  rescheduleMeeting: asyncHandler(async (req, res) => {
    const data = await BDService.rescheduleMeeting(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting rescheduled successfully'));
  }),

  completeMeeting: asyncHandler(async (req, res) => {
    const data = await BDService.completeMeeting(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting marked as completed'));
  }),

  recordMeetingOutcome: asyncHandler(async (req, res) => {
    const data = await BDService.recordMeetingOutcome(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting outcome recorded successfully'));
  }),

  cancelMeeting: asyncHandler(async (req, res) => {
    const data = await BDService.cancelMeeting(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting cancelled successfully'));
  }),

  markMeetingNoShow: asyncHandler(async (req, res) => {
    const data = await BDService.markMeetingNoShow(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting marked as No-show'));
  }),

  assignMeeting: asyncHandler(async (req, res) => {
    const data = await BDService.assignMeeting(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Meeting reassigned successfully'));
  }),

  addMeetingFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.addMeetingFollowUp(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Meeting follow-up scheduled successfully'));
  }),

  deleteMeeting: asyncHandler(async (req, res) => {
    const data = await BDService.deleteMeeting(req.params.id, req.user, { permanent: req.query.permanent === 'true' });
    res.json(successResponse(data, 'Meeting deleted successfully'));
  }),

  // ── PROPOSALS & QUOTATIONS (COMMERCIAL DOCUMENTS) ──────────────────────────
  getCommercialDocumentsMetrics: asyncHandler(async (req, res) => {
    const data = await BDService.getCommercialDocumentsMetrics(req.query, req.user);
    res.json(successResponse(data, 'Commercial documents metrics retrieved'));
  }),

  listProposals: asyncHandler(async (req, res) => {
    const result = await BDService.listProposals(req.query, req.user);
    res.json(successResponse(result.documents, 'Commercial documents retrieved successfully', {
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
    }));
  }),

  getProposalDetails: asyncHandler(async (req, res) => {
    const data = await BDService.getProposalDetails(req.params.id, req.user);
    res.json(successResponse(data, 'Commercial document details retrieved'));
  }),

  createProposalOrQuotation: asyncHandler(async (req, res) => {
    const data = await BDService.createProposalOrQuotation(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Commercial document created successfully'));
  }),

  updateProposal: asyncHandler(async (req, res) => {
    const data = await BDService.updateProposal(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Commercial document updated successfully'));
  }),

  deleteProposal: asyncHandler(async (req, res) => {
    const permanent = req.query.permanent === 'true';
    const data = await BDService.deleteProposal(req.params.id, req.user, { permanent });
    res.json(successResponse(data, 'Commercial document deleted successfully'));
  }),

  reviseProposal: asyncHandler(async (req, res) => {
    const data = await BDService.reviseProposal(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Revision created successfully'));
  }),

  updateProposalStatus: asyncHandler(async (req, res) => {
    const data = await BDService.updateProposalStatus(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Document status updated successfully'));
  }),

  recordProposalClientResponse: asyncHandler(async (req, res) => {
    const data = await BDService.recordProposalClientResponse(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Client response recorded successfully'));
  }),

  duplicateProposal: asyncHandler(async (req, res) => {
    const data = await BDService.duplicateProposal(req.params.id, req.user);
    res.status(201).json(createdResponse(data, 'Commercial document duplicated successfully'));
  }),

  convertProposalToInvoice: asyncHandler(async (req, res) => {
    const data = await BDService.convertProposalToInvoice(req.params.id, req.user);
    res.json(successResponse(data, 'Document converted to invoice successfully'));
  }),

  // ── DEALS ──────────────────────────────────────────────────────────────────
  getOpportunityKPIs: asyncHandler(async (req, res) => {
    const data = await BDService.getOpportunityKPIs(req.query, req.user);
    res.json(successResponse(data, 'Opportunity KPIs retrieved successfully'));
  }),

  getDealsDashboardSummary: asyncHandler(async (req, res) => {
    const data = await BDService.getDealsDashboardSummary(req.query, req.user);
    res.json(successResponse(data, 'Deals dashboard summary retrieved successfully'));
  }),

  createDeal: asyncHandler(async (req, res) => {
    const data = await BDService.createDeal(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Deal created successfully'));
  }),

  listDeals: asyncHandler(async (req, res) => {
    const result = await BDService.listDeals(req.query, req.user);
    const deals = Array.isArray(result) ? result : (result.deals || []);
    res.json(successResponse(deals, 'Deals retrieved', result.pagination ? { pagination: result.pagination } : {}));
  }),

  getDeal: asyncHandler(async (req, res) => {
    const data = await BDService.getDeal(req.params.id, req.user);
    res.json(successResponse(data, 'Deal details retrieved'));
  }),

  updateDeal: asyncHandler(async (req, res) => {
    const data = await BDService.updateDeal(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Deal updated successfully'));
  }),

  deleteDeal: asyncHandler(async (req, res) => {
    const data = await BDService.deleteDeal(req.params.id, req.user);
    res.json(successResponse(data, 'Deal archived successfully'));
  }),

  getDealsRecommendationsOverview: asyncHandler(async (req, res) => {
    const data = await BDService.getDealsRecommendationsOverview(req.user);
    res.json(successResponse(data, 'Deals recommendations overview retrieved'));
  }),

  getDealRecommendation: asyncHandler(async (req, res) => {
    const action = req.body.actionType || req.body.action || req.query.actionType || 'closing';
    const data = await BDService.generateDealRecommendation(req.params.id, action, req.user);
    res.json(successResponse(data, 'Deal recommendation generated'));
  }),

  handleDealsAIChat: asyncHandler(async (req, res) => {
    const data = await BDService.handleDealsAIChat(req.body, req.user);
    res.json(successResponse(data, 'Sales AI chat response generated'));
  }),

  // ── COMMERCIAL HANDOVERS ───────────────────────────────────────────────────
  getHandoverMetrics: asyncHandler(async (req, res) => {
    const data = await BDService.getHandoverMetrics(req.query, req.user);
    res.json(successResponse(data, 'Handover summary metrics retrieved'));
  }),

  getHandoverEligibleDeals: asyncHandler(async (req, res) => {
    const data = await BDService.getHandoverEligibleDeals(req.user);
    res.json(successResponse(data, 'Eligible Won Deals retrieved'));
  }),

  listHandovers: asyncHandler(async (req, res) => {
    const data = await BDService.listHandovers(req.query, req.user);
    res.json(successResponse(data, 'Handovers retrieved'));
  }),

  getHandover: asyncHandler(async (req, res) => {
    const data = await BDService.getHandover(req.params.id, req.user);
    res.json(successResponse(data, 'Handover details retrieved'));
  }),

  createHandover: asyncHandler(async (req, res) => {
    const data = await BDService.createHandover(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Commercial Handover created successfully'));
  }),

  updateHandover: asyncHandler(async (req, res) => {
    const data = await BDService.updateHandover(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Handover updated successfully'));
  }),

  updateHandoverStatus: asyncHandler(async (req, res) => {
    const data = await BDService.updateHandoverStatus(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Handover status updated successfully'));
  }),

  reviewHandover: asyncHandler(async (req, res) => {
    const data = await BDService.reviewHandover(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Commercial Handover reviewed'));
  }),

  updateHandoverChecklist: asyncHandler(async (req, res) => {
    const data = await BDService.updateHandoverChecklist(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Readiness checklist updated'));
  }),

  deleteHandover: asyncHandler(async (req, res) => {
    const data = await BDService.deleteHandover(req.params.id, req.user);
    res.json(successResponse(data, 'Handover archived successfully'));
  }),

  // ── TARGETS ────────────────────────────────────────────────────────────────
  getTargets: asyncHandler(async (req, res) => {
    const data = await BDService.getTargets(
      req.query.userId || req.user.userId,
      req.query.month,
      req.query.year,
      req.query.periodType || 'monthly',
      req.user
    );
    res.json(successResponse(data, 'Targets retrieved'));
  }),

  saveTarget: asyncHandler(async (req, res) => {
    const data = await BDService.saveTarget(req.body, req.user);
    res.json(successResponse(data, 'Target saved successfully'));
  }),

  // ── SERVICE CATALOG / PRICING MATRIX ──────────────────────────────────────
  listServices: asyncHandler(async (req, res) => {
    await BDService.seedDefaultServicesIfEmpty();
    const data = await BDService.listServices(req.query.category);
    res.json(successResponse(data, 'Service pricing catalog retrieved'));
  }),

  createService: asyncHandler(async (req, res) => {
    const data = await BDService.createService(req.body, req.user);
    res.status(201).json(successResponse(data, 'Service created in catalog'));
  }),

  updateService: asyncHandler(async (req, res) => {
    const data = await BDService.updateService(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Service updated successfully'));
  }),

  deleteService: asyncHandler(async (req, res) => {
    const data = await BDService.deleteService(req.params.id, req.user);
    res.json(successResponse(data, 'Service deleted successfully'));
  }),

  // ── TEAM / EMPLOYEES ───────────────────────────────────────────────────────
  listBDEmployees: asyncHandler(async (req, res) => {
    const employees = await User.find({
      isActive: true,
      $or: [
        { department: { $in: ['Business Development', 'Sales', 'HR', 'Finance'] } },
        { role: { $in: ['admin', 'super_admin'] } },
      ],
    })
      .select('firstName lastName email department designation')
      .sort({ firstName: 1 });
    res.json(successResponse(employees, 'BD employees retrieved'));
  }),

  // ── CLIENTS ────────────────────────────────────────────────────────────────
  listClients: asyncHandler(async (req, res) => {
    const data = await BDService.listClients(req.query, req.user);
    res.json(successResponse(data, 'Clients retrieved successfully'));
  }),

  getClientDetails: asyncHandler(async (req, res) => {
    const data = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(data, 'Client details retrieved'));
  }),

  createClient: asyncHandler(async (req, res) => {
    const data = await BDService.createClient(req.body, req.user);
    res.status(201).json(successResponse(data, 'Client created successfully'));
  }),

  updateClient: asyncHandler(async (req, res) => {
    const data = await BDService.updateClient(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Client updated successfully'));
  }),

  deleteClient: asyncHandler(async (req, res) => {
    const permanent = req.query.permanent === 'true';
    const data = await BDService.deleteClient(req.params.id, req.user, permanent);
    res.json(successResponse(data, permanent ? 'Client permanently deleted' : 'Client archived successfully'));
  }),

  updateClientStatus: asyncHandler(async (req, res) => {
    const data = await BDService.updateClientStatus(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Client status updated'));
  }),

  updateClientOwner: asyncHandler(async (req, res) => {
    const data = await BDService.updateClientOwner(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Client ownership updated'));
  }),

  bulkUpdateClients: asyncHandler(async (req, res) => {
    const data = await BDService.bulkUpdateClients(req.body || {}, req.user);
    res.json(successResponse(data, 'Bulk client operation completed'));
  }),

  listClientTasks: asyncHandler(async (req, res) => {
    const data = await BDService.listClientTasks(req.params.id, req.user);
    res.json(successResponse(data, 'Client tasks retrieved'));
  }),

  createClientTask: asyncHandler(async (req, res) => {
    const data = await BDService.createClientTask(req.params.id, req.body || {}, req.user);
    res.status(201).json(createdResponse(data, 'Client task created'));
  }),

  updateClientTaskStatus: asyncHandler(async (req, res) => {
    const data = await BDService.updateClientTaskStatus(req.params.id, req.params.taskId, req.body?.status, req.user);
    res.json(successResponse(data, 'Client task updated'));
  }),

  addClientAttachment: asyncHandler(async (req, res) => {
    const data = await BDService.addClientAttachment(req.params.id, req.file, req.body || {}, req.user);
    res.status(201).json(createdResponse(data, 'Client document attached'));
  }),

  downloadClientAttachment: asyncHandler(async (req, res) => {
    const { att, filePath } = await BDService.getClientAttachment(req.params.id, req.params.attachmentId, req.user);
    res.download(filePath, att.name);
  }),

  deleteClientAttachment: asyncHandler(async (req, res) => {
    const data = await BDService.deleteClientAttachment(req.params.id, req.params.attachmentId, req.user);
    res.json(successResponse(data, 'Client document removed'));
  }),

  updateClientHealth: asyncHandler(async (req, res) => {
    const data = await BDService.updateClientHealth(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Client health updated'));
  }),

  importClients: asyncHandler(async (req, res) => {
    const data = await BDService.importClients(req.body.clients || req.body, req.user);
    res.json(successResponse(data, 'Clients imported successfully'));
  }),

  exportClients: asyncHandler(async (req, res) => {
    const data = await BDService.exportClients(req.query, req.user);
    res.json(successResponse(data, 'Clients exported successfully'));
  }),

  getClientActivities: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.activities, 'Client activities retrieved'));
  }),

  getClientDeals: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.deals, 'Client deals retrieved'));
  }),

  getClientProjects: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.projects, 'Client projects retrieved'));
  }),

  getClientProposals: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.proposals, 'Client proposals retrieved'));
  }),

  getClientMeetings: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.meetings, 'Client meetings retrieved'));
  }),

  getClientHandovers: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.handovers, 'Client handovers retrieved'));
  }),

  getClientFinanceSummary: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.financeSummary, 'Client finance summary retrieved'));
  }),

  getClientContacts: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.client?.contacts || [], 'Client contacts retrieved'));
  }),

  addClientContact: asyncHandler(async (req, res) => {
    const contacts = await BDService.addClientContact(req.params.id, req.body, req.user);
    res.status(201).json(successResponse(contacts, 'Client contact added successfully'));
  }),

  updateClientContact: asyncHandler(async (req, res) => {
    const contacts = await BDService.updateClientContact(req.params.id, req.params.contactId, req.body, req.user);
    res.json(successResponse(contacts, 'Client contact updated successfully'));
  }),

  deleteClientContact: asyncHandler(async (req, res) => {
    const result = await BDService.deleteClientContact(req.params.id, req.params.contactId, req.user);
    res.json(successResponse(result, 'Client contact deleted successfully'));
  }),

  getClientNotes: asyncHandler(async (req, res) => {
    const details = await BDService.getClientDetails(req.params.id, req.user);
    res.json(successResponse(details.client?.crmNotes || [], 'Client notes retrieved'));
  }),

  addClientNote: asyncHandler(async (req, res) => {
    const notes = await BDService.addClientNote(req.params.id, req.body, req.user);
    res.status(201).json(successResponse(notes, 'Client note added successfully'));
  }),

  updateClientNote: asyncHandler(async (req, res) => {
    const notes = await BDService.updateClientNote(req.params.id, req.params.noteId, req.body, req.user);
    res.json(successResponse(notes, 'Client note updated successfully'));
  }),

  deleteClientNote: asyncHandler(async (req, res) => {
    const result = await BDService.deleteClientNote(req.params.id, req.params.noteId, req.user);
    res.json(successResponse(result, 'Client note deleted successfully'));
  }),

  getClientTimeline: asyncHandler(async (req, res) => {
    const timeline = await BDService.getClientTimeline(req.params.id, req.user);
    res.json(successResponse(timeline, 'Client timeline retrieved'));
  }),

  // ── ADVANCED CLIENT RELATIONSHIP WORKSPACE HANDLERS ─────────
  getClientDashboardSummary: asyncHandler(async (req, res) => {
    const data = await BDService.getClientDashboardSummary(req.user, req.query);
    res.json(successResponse(data, 'Client dashboard summary retrieved'));
  }),

  listWonLeadsForConversion: asyncHandler(async (req, res) => {
    const data = await BDService.listWonLeadsForConversion(req.user);
    res.json(successResponse(data, 'Won leads for conversion retrieved'));
  }),

  convertLeadToClient: asyncHandler(async (req, res) => {
    const data = await BDService.convertLeadToClient(req.params.leadId || req.params.id, req.user);
    res.json(successResponse(data, 'Lead successfully converted to Client'));
  }),

  checkClientDuplicate: asyncHandler(async (req, res) => {
    const data = await BDService.checkDuplicateClient(req.body);
    res.json(successResponse(data, 'Duplicate check completed'));
  }),

  listAllClientFollowUps: asyncHandler(async (req, res) => {
    const data = await BDService.listAllClientFollowUps(req.query, req.user);
    res.json(successResponse(data, 'Client follow-ups retrieved'));
  }),

  getClientFollowUps: asyncHandler(async (req, res) => {
    const data = await BDService.getClientFollowUps(req.params.id, req.user);
    res.json(successResponse(data, 'Client follow-ups retrieved'));
  }),

  createClientFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.createClientFollowUp(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Client follow-up scheduled'));
  }),

  completeClientFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.completeClientFollowUp(req.params.activityId, req.body, req.user);
    res.json(successResponse(data, 'Follow-up marked completed'));
  }),

  rescheduleClientFollowUp: asyncHandler(async (req, res) => {
    const data = await BDService.rescheduleClientFollowUp(req.params.activityId, req.body, req.user);
    res.json(successResponse(data, 'Follow-up rescheduled'));
  }),

  logClientCommunication: asyncHandler(async (req, res) => {
    const data = await BDService.logClientCommunication(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Client communication logged'));
  }),

  getClientOpportunities: asyncHandler(async (req, res) => {
    const data = await BDService.getClientOpportunities(req.params.id, req.user);
    res.json(successResponse(data, 'Client opportunities retrieved'));
  }),

  createClientOpportunity: asyncHandler(async (req, res) => {
    const data = await BDService.createClientOpportunity(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Client opportunity created'));
  }),

  updateOpportunityStage: asyncHandler(async (req, res) => {
    const data = await BDService.updateOpportunityStage(req.params.dealId || req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Opportunity stage updated'));
  }),

  getClientServices: asyncHandler(async (req, res) => {
    const data = await BDService.getClientServices(req.params.id, req.user);
    res.json(successResponse(data, 'Client services retrieved'));
  }),

  addClientService: asyncHandler(async (req, res) => {
    const data = await BDService.addClientService(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Client service added'));
  }),

  updateClientService: asyncHandler(async (req, res) => {
    const data = await BDService.updateClientService(req.params.id, req.params.serviceId, req.body, req.user);
    res.json(successResponse(data, 'Client service updated'));
  }),

  deleteClientService: asyncHandler(async (req, res) => {
    const data = await BDService.deleteClientService(req.params.id, req.params.serviceId, req.user);
    res.json(successResponse(data, 'Client service deleted'));
  }),

  getClientRecommendation: asyncHandler(async (req, res) => {
    const action = req.body.actionType || req.body.action || req.query.actionType || req.query.action || 'strategy';
    const data = await BDService.generateClientRecommendation(req.params.id, action, req.user);
    res.json(successResponse(data, 'Client recommendation generated'));
  }),

  getClientRecommendationsOverview: asyncHandler(async (req, res) => {
    const data = await BDService.getClientRecommendationsOverview(req.user);
    res.json(successResponse(data, 'Recommendations overview retrieved'));
  }),

  getClientAIInsights: asyncHandler(async (req, res) => {
    const data = await BDService.getClientAIInsights(req.params.id, req.user);
    res.json(successResponse(data, 'Client AI insights retrieved'));
  }),

  handleClientAIChat: asyncHandler(async (req, res) => {
    const data = await BDService.handleClientAIChat(req.params.id, req.body || {}, req.user);
    res.json(successResponse(data, 'Client AI chat response generated'));
  }),

  getBDTeamOverview: asyncHandler(async (req, res) => {
    const data = await BDService.getBDTeamOverview(req.user, req.query || {});
    res.json(successResponse(data, 'BD Team overview retrieved'));
  }),

  // ── REPORTS & ANALYTICS ──────────────────────────────────────────────────
  getBDReports: asyncHandler(async (req, res) => {
    const data = await BDService.getBDReports(req.query, req.user);
    res.json(successResponse(data, 'BD Reports data retrieved'));
  }),

  getBDReportRecords: asyncHandler(async (req, res) => {
    const data = await BDService.getBDReportRecords(req.query, req.user);
    res.json(successResponse(data, 'BD Report records retrieved'));
  }),

  // ── SAVED REPORTS ──────────────────────────────────────────────────────────
  listSavedReports: asyncHandler(async (req, res) => {
    const data = await BDService.listSavedReports(req.query, req.user);
    res.json(successResponse(data, 'Saved reports retrieved'));
  }),

  getSavedReportById: asyncHandler(async (req, res) => {
    const data = await BDService.getSavedReportById(req.params.id, req.user);
    res.json(successResponse(data, 'Saved report details retrieved'));
  }),

  createSavedReport: asyncHandler(async (req, res) => {
    const data = await BDService.createSavedReport(req.body, req.user);
    res.status(201).json(successResponse(data, 'Saved report created successfully'));
  }),

  updateSavedReport: asyncHandler(async (req, res) => {
    const data = await BDService.updateSavedReport(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Saved report updated successfully'));
  }),

  duplicateSavedReport: asyncHandler(async (req, res) => {
    const data = await BDService.duplicateSavedReport(req.params.id, req.user);
    res.status(201).json(successResponse(data, 'Saved report duplicated successfully'));
  }),

  archiveSavedReport: asyncHandler(async (req, res) => {
    const data = await BDService.archiveSavedReport(req.params.id, req.user);
    res.json(successResponse(data, 'Saved report archived successfully'));
  }),

  restoreSavedReport: asyncHandler(async (req, res) => {
    const data = await BDService.restoreSavedReport(req.params.id, req.user);
    res.json(successResponse(data, 'Saved report restored successfully'));
  }),

  deleteSavedReport: asyncHandler(async (req, res) => {
    const data = await BDService.deleteSavedReport(req.params.id, req.user);
    res.json(successResponse(data, 'Saved report permanently deleted'));
  }),
};

export default BDController;
