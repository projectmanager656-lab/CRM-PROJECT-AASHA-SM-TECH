import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, createdResponse } from '../utils/apiResponse.js';
import { AIAssistantService } from '../services/AIAssistantService.js';

export const AIAssistantController = {
  getStatus: asyncHandler(async (req, res) => {
    const status = AIAssistantService.getProviderStatus();
    res.json(successResponse(status, 'AI provider status checked.'));
  }),

  chat: asyncHandler(async (req, res) => {
    const result = await AIAssistantService.handleChat(req.user, req.body);
    res.json(successResponse(result, 'AI Assistant response generated.'));
  }),

  search: asyncHandler(async (req, res) => {
    const matches = await AIAssistantService.searchCRMRecords(req.user, req.query.q);
    res.json(successResponse(matches, 'CRM operational records searched.'));
  }),

  confirmCreate: asyncHandler(async (req, res) => {
    const created = await AIAssistantService.confirmCreateRecord(req.user, req.body);
    res.status(201).json(createdResponse(created, created.message));
  }),

  analyzeTasks: asyncHandler(async (req, res) => {
    const analysis = await AIAssistantService.analyzeTaskWorkload(req.user);
    res.json(successResponse(analysis, 'Task workload AI analysis generated.'));
  }),

  analyzeProject: asyncHandler(async (req, res) => {
    const analysis = await AIAssistantService.analyzeProjectHealth(req.user, req.params.id);
    res.json(successResponse(analysis, 'Project health AI analysis generated.'));
  }),
};
