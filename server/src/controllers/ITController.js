import { ITService } from '../services/ITService.js';
import { successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export class ITController {
  // ── DASHBOARD ──
  static getDashboardMetrics = asyncHandler(async (req, res) => {
    const data = await ITService.getDashboardMetrics(req.query, req.user);
    res.json(successResponse(data, 'IT Dashboard metrics retrieved successfully'));
  });

  // ── TECHNICAL REQUESTS ──
  static getRequestMeta = asyncHandler(async (req, res) => {
    const data = await ITService.getRequestMeta(req.user);
    res.json(successResponse(data, 'Technical Request metadata retrieved'));
  });

  static getRequestAnalytics = asyncHandler(async (req, res) => {
    const data = await ITService.getRequestAnalytics(req.query, req.user);
    res.json(successResponse(data, 'Technical Request analytics retrieved'));
  });

  static listRequests = asyncHandler(async (req, res) => {
    const data = await ITService.listRequests(req.query, req.user);
    res.json(successResponse(data, 'Technical Requests retrieved'));
  });

  static createRequest = asyncHandler(async (req, res) => {
    const data = await ITService.createRequest(req.body, req.user);
    res.status(201).json(successResponse(data, 'Technical Request submitted successfully'));
  });

  static getRequestDetails = asyncHandler(async (req, res) => {
    const data = await ITService.getRequest(req.params.id, req.user);
    res.json(successResponse(data, 'Technical Request details retrieved'));
  });

  static updateRequest = asyncHandler(async (req, res) => {
    const data = await ITService.updateRequest(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Technical Request updated'));
  });

  static assignRequest = asyncHandler(async (req, res) => {
    const data = await ITService.assignRequest(req.params.id, req.body.ownerId, req.user);
    res.json(successResponse(data, 'Technical Request assigned'));
  });

  static approveRequest = asyncHandler(async (req, res) => {
    const data = await ITService.approveRequest(req.params.id, req.body.notes, req.user);
    res.json(successResponse(data, 'Technical Request approved'));
  });

  static rejectRequest = asyncHandler(async (req, res) => {
    const data = await ITService.rejectRequest(req.params.id, req.body.reason, req.user);
    res.json(successResponse(data, 'Technical Request rejected'));
  });

  static requestMoreInfo = asyncHandler(async (req, res) => {
    const data = await ITService.requestMoreInfo(req.params.id, req.body.question, req.user);
    res.json(successResponse(data, 'Information requested'));
  });

  static respondToInfoRequest = asyncHandler(async (req, res) => {
    const data = await ITService.respondToInfoRequest(
      req.params.id,
      req.body.infoId,
      req.body.response,
      req.user
    );
    res.json(successResponse(data, 'Response submitted'));
  });

  static addComment = asyncHandler(async (req, res) => {
    const data = await ITService.addComment(req.params.id, req.body, req.user);
    res.status(201).json(successResponse(data, 'Comment added to Technical Request'));
  });

  static addAttachment = asyncHandler(async (req, res) => {
    const data = await ITService.addAttachment(req.params.id, req.file, req.body, req.user);
    res.status(201).json(successResponse(data, 'Attachment added to Technical Request'));
  });

  static downloadAttachment = asyncHandler(async (req, res) => {
    const { filePath, fileName } = await ITService.getAttachmentDownload(
      req.params.id,
      req.params.attachmentId,
      req.user
    );
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    res.sendFile(filePath);
  });

  static deleteAttachment = asyncHandler(async (req, res) => {
    const data = await ITService.deleteAttachment(req.params.id, req.params.attachmentId, req.user);
    res.json(successResponse(data, 'Attachment removed from Technical Request'));
  });

  static escalateRequest = asyncHandler(async (req, res) => {
    const data = await ITService.escalateRequest(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Technical Request escalated'));
  });

  static convertToProject = asyncHandler(async (req, res) => {
    const data = await ITService.convertToProject(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Successfully converted Technical Request to IT Project'));
  });

  static convertToTask = asyncHandler(async (req, res) => {
    const data = await ITService.convertToTask(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Successfully converted Technical Request to Task'));
  });

  static convertToBug = asyncHandler(async (req, res) => {
    const data = await ITService.convertToBug(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Successfully converted Technical Request to Bug'));
  });

  static convertToTicket = asyncHandler(async (req, res) => {
    const data = await ITService.convertToTicket(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Successfully converted Technical Request to Ticket'));
  });

  // ── IT PROJECTS ──
  static listProjects = asyncHandler(async (req, res) => {
    const data = await ITService.listProjects(req.query, req.user);
    res.json(successResponse(data, 'IT Projects retrieved'));
  });

  static createProject = asyncHandler(async (req, res) => {
    const data = await ITService.createProject(req.body, req.user);
    res.status(201).json(successResponse(data, 'IT Project created successfully'));
  });

  static getProjectDetails = asyncHandler(async (req, res) => {
    const data = await ITService.getProject(req.params.id);
    res.json(successResponse(data, 'IT Project details retrieved'));
  });

  static updateProjectStatus = asyncHandler(async (req, res) => {
    const data = await ITService.updateProjectStatus(req.params.id, req.body.status, req.body.reason, req.user);
    res.json(successResponse(data, 'Project status updated'));
  });

  static addProjectMilestone = asyncHandler(async (req, res) => {
    const data = await ITService.addProjectMilestone(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Milestone added to project'));
  });

  // ── IT TASKS ──
  static listTasks = asyncHandler(async (req, res) => {
    const data = await ITService.listTasks(req.query, req.user);
    res.json(successResponse(data, 'IT Tasks retrieved'));
  });

  static createTask = asyncHandler(async (req, res) => {
    const data = await ITService.createTask(req.body, req.user);
    res.status(201).json(successResponse(data, 'IT Task created successfully'));
  });

  static updateTask = asyncHandler(async (req, res) => {
    const data = await ITService.updateTask(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'IT Task updated'));
  });

  static addTimeLog = asyncHandler(async (req, res) => {
    const data = await ITService.addTimeLog(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Time entry logged'));
  });

  // ── BUG TRACKING ──
  static listBugs = asyncHandler(async (req, res) => {
    const data = await ITService.listBugs(req.query, req.user);
    res.json(successResponse(data, 'Bugs retrieved'));
  });

  static createBug = asyncHandler(async (req, res) => {
    const data = await ITService.createBug(req.body, req.user);
    res.status(201).json(successResponse(data, 'Bug reported successfully'));
  });

  static updateBug = asyncHandler(async (req, res) => {
    const data = await ITService.updateBug(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Bug updated'));
  });

  static submitBugForQA = asyncHandler(async (req, res) => {
    const data = await ITService.submitBugForQA(req.params.id, req.body.notes, req.user);
    res.json(successResponse(data, 'Bug submitted for QA'));
  });

  static recordQAResult = asyncHandler(async (req, res) => {
    const data = await ITService.recordQAResult(req.params.id, req.body.passed, req.body.notes, req.user);
    res.json(successResponse(data, 'QA testing result recorded'));
  });

  // ── SUPPORT TICKETS ──
  static listTickets = asyncHandler(async (req, res) => {
    const data = await ITService.listTickets(req.query, req.user);
    res.json(successResponse(data, 'Support tickets retrieved'));
  });

  static createTicket = asyncHandler(async (req, res) => {
    const data = await ITService.createTicket(req.body, req.user);
    res.status(201).json(successResponse(data, 'Support ticket created'));
  });

  static addTicketMessage = asyncHandler(async (req, res) => {
    const data = await ITService.addTicketMessage(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Communication logged'));
  });

  static resolveTicket = asyncHandler(async (req, res) => {
    const data = await ITService.resolveTicket(req.params.id, req.body.resolutionNotes, req.user);
    res.json(successResponse(data, 'Ticket resolved'));
  });

  // ── INFRASTRUCTURE ──
  static listAssets = asyncHandler(async (req, res) => {
    const data = await ITService.listAssets(req.query, req.user);
    res.json(successResponse(data, 'Assets retrieved'));
  });

  static registerAsset = asyncHandler(async (req, res) => {
    const data = await ITService.registerAsset(req.body, req.user);
    res.status(201).json(successResponse(data, 'Asset registered'));
  });

  static recordAssetRenewal = asyncHandler(async (req, res) => {
    const data = await ITService.recordAssetRenewal(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Renewal recorded'));
  });

  // ── GMB ──
  static listGmbLocations = asyncHandler(async (req, res) => {
    const data = await ITService.listGmbLocations(req.query, req.user);
    res.json(successResponse(data, 'GMB locations retrieved'));
  });

  static createGmbLocation = asyncHandler(async (req, res) => {
    const data = await ITService.createGmbLocation(req.body, req.user);
    res.status(201).json(successResponse(data, 'Location created'));
  });

  static addGmbPost = asyncHandler(async (req, res) => {
    const data = await ITService.addGmbPost(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Post draft saved'));
  });

  // ── SECURE CREDENTIALS ──
  static listCredentials = asyncHandler(async (req, res) => {
    const data = await ITService.listCredentials(req.query, req.user);
    res.json(successResponse(data, 'Credentials retrieved (masked by default)'));
  });

  static createCredential = asyncHandler(async (req, res) => {
    const data = await ITService.createCredential(req.body, req.user, req);
    res.status(201).json(successResponse(data, 'Credential securely registered'));
  });

  static revealSecret = asyncHandler(async (req, res) => {
    const data = await ITService.revealSecret(req.params.id, req.user, req);
    res.json(successResponse(data, 'Secret authorized and revealed'));
  });

  static copySecret = asyncHandler(async (req, res) => {
    const data = await ITService.copySecret(req.params.id, req.user, req);
    res.json(successResponse(data, 'Secret copied with security audit'));
  });

  static rotateSecret = asyncHandler(async (req, res) => {
    const data = await ITService.rotateSecret(req.params.id, req.body.newSecret, req.user, req);
    res.json(successResponse(data, 'Secret rotated successfully'));
  });

  static grantAccess = asyncHandler(async (req, res) => {
    const data = await ITService.grantAccess(
      req.params.id,
      req.body.targetUserId,
      req.body.durationHours,
      req.user
    );
    res.json(successResponse(data, 'Time-bounded access granted'));
  });

  static revokeAccess = asyncHandler(async (req, res) => {
    const data = await ITService.revokeAccess(req.params.id, req.body.targetUserId, req.user);
    res.json(successResponse(data, 'Access revoked'));
  });

  static listCredentialAudits = asyncHandler(async (req, res) => {
    const data = await ITService.listCredentialAudits(req.params.id, req.user);
    res.json(successResponse(data, 'Credential audit logs retrieved'));
  });

  // ── REPORTS ──
  static generateReport = asyncHandler(async (req, res) => {
    const data = await ITService.generateReport(req.body.reportType, req.body, req.user);
    res.json(successResponse(data, 'Report generated'));
  });

  // ── MY PERSONAL DESK ──
  static getPersonalDesk = asyncHandler(async (req, res) => {
    const data = await ITService.getPersonalDesk(req.user);
    res.json(successResponse(data, 'Personal desk data retrieved'));
  });
}

export default ITController;
