import TaskService from '../services/TaskService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createValidationError } from '../utils/apiError.js';
import { successResponse, createdResponse } from '../utils/apiResponse.js';

export class TaskController {
  // Metrics
  static getMetrics = asyncHandler(async (req, res) => {
    const metrics = await TaskService.getDashboardMetrics(req.query, req.user);
    res.json(successResponse(metrics, 'Dashboard metrics retrieved successfully'));
  });

  // Task list & detail
  static getTasks = asyncHandler(async (req, res) => {
    const tasks = await TaskService.getTasks(req.query || {}, req.user);
    res.json(successResponse(tasks, 'Tasks retrieved successfully'));
  });

  static getTaskById = asyncHandler(async (req, res) => {
    const task = await TaskService.getTaskById(req.params.id, req.user);
    res.json(successResponse(task, 'Task retrieved successfully'));
  });

  // Create & Update
  static createTask = asyncHandler(async (req, res) => {
    if (!req.body || !req.body.title) {
      throw createValidationError('Title is required');
    }
    const task = await TaskService.createTask(req.body, req.user);
    res.status(201).json(createdResponse(task, 'Task created successfully'));
  });

  static updateTask = asyncHandler(async (req, res) => {
    const updated = await TaskService.updateTask(req.params.id, req.body, req.user);
    res.json(successResponse(updated, 'Task updated successfully'));
  });

  static updateStatus = asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!status) throw createValidationError('Status is required');
    const task = await TaskService.updateStatus(req.params.id, req.body, req.user);
    res.json(successResponse(task, 'Task status updated successfully'));
  });

  static updateProgress = asyncHandler(async (req, res) => {
    const { progress } = req.body;
    if (progress === undefined) throw createValidationError('Progress is required');
    const task = await TaskService.updateProgress(req.params.id, progress, req.user);
    res.json(successResponse(task, 'Task progress updated successfully'));
  });

  // Subtasks
  static addSubtask = asyncHandler(async (req, res) => {
    const task = await TaskService.addSubtask(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(task, 'Subtask added successfully'));
  });

  static updateSubtask = asyncHandler(async (req, res) => {
    const task = await TaskService.updateSubtask(req.params.id, req.params.subtaskId, req.body, req.user);
    res.json(successResponse(task, 'Subtask updated successfully'));
  });

  static deleteSubtask = asyncHandler(async (req, res) => {
    const task = await TaskService.deleteSubtask(req.params.id, req.params.subtaskId, req.user);
    res.json(successResponse(task, 'Subtask deleted successfully'));
  });

  // Checklist
  static addChecklistItem = asyncHandler(async (req, res) => {
    const task = await TaskService.addChecklistItem(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(task, 'Checklist item added successfully'));
  });

  static toggleChecklistItem = asyncHandler(async (req, res) => {
    const task = await TaskService.toggleChecklistItem(req.params.id, req.params.itemId, req.user);
    res.json(successResponse(task, 'Checklist item updated successfully'));
  });

  static deleteChecklistItem = asyncHandler(async (req, res) => {
    const task = await TaskService.deleteChecklistItem(req.params.id, req.params.itemId, req.user);
    res.json(successResponse(task, 'Checklist item deleted successfully'));
  });

  // Member Responsibilities Progress
  static updateMemberProgress = asyncHandler(async (req, res) => {
    const { memberUserId, status, progress } = req.body;
    if (!memberUserId) throw createValidationError('memberUserId is required');
    const task = await TaskService.updateMemberProgress(req.params.id, memberUserId, status, progress, req.user);
    res.json(successResponse(task, 'Member progress updated successfully'));
  });

  // Time Logs
  static addTimeLog = asyncHandler(async (req, res) => {
    const task = await TaskService.addTimeLog(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(task, 'Work time logged successfully'));
  });

  static deleteTimeLog = asyncHandler(async (req, res) => {
    const task = await TaskService.deleteTimeLog(req.params.id, req.params.logId, req.user);
    res.json(successResponse(task, 'Time log deleted successfully'));
  });

  // Review Workflow
  static submitForReview = asyncHandler(async (req, res) => {
    const task = await TaskService.submitForReview(req.params.id, req.body, req.user);
    res.json(successResponse(task, 'Task submitted for review'));
  });

  static reviewTask = asyncHandler(async (req, res) => {
    const task = await TaskService.reviewTask(req.params.id, req.body, req.user);
    res.json(successResponse(task, 'Review decision recorded successfully'));
  });

  // Comments
  static addComment = asyncHandler(async (req, res) => {
    const task = await TaskService.addComment(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(task, 'Comment posted successfully'));
  });

  // Attachments
  static addAttachment = asyncHandler(async (req, res) => {
    const task = await TaskService.addAttachment(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(task, 'Attachment added successfully'));
  });

  static deleteAttachment = asyncHandler(async (req, res) => {
    const task = await TaskService.deleteAttachment(req.params.id, req.params.attachmentId, req.user);
    res.json(successResponse(task, 'Attachment removed successfully'));
  });

  // Duplicate, Archive, Restore, Delete
  static duplicateTask = asyncHandler(async (req, res) => {
    const cloned = await TaskService.duplicateTask(req.params.id, req.user);
    res.status(201).json(createdResponse(cloned, 'Task duplicated successfully'));
  });

  static archiveTask = asyncHandler(async (req, res) => {
    const result = await TaskService.archiveTask(req.params.id, req.user);
    res.json(successResponse(result, 'Task archived successfully'));
  });

  static restoreTask = asyncHandler(async (req, res) => {
    const task = await TaskService.restoreTask(req.params.id, req.user);
    res.json(successResponse(task, 'Task restored successfully'));
  });

  static deleteTask = asyncHandler(async (req, res) => {
    const isHard = req.query.hard === 'true' || req.query.hard === true;
    const result = await TaskService.deleteTask(req.params.id, isHard, req.user);
    res.json(successResponse(result, 'Task deleted successfully'));
  });

  // Bulk operations
  static bulkOperations = asyncHandler(async (req, res) => {
    const result = await TaskService.bulkOperations(req.body, req.user);
    res.json(successResponse(result, 'Bulk operation completed successfully'));
  });

  // Escalations
  static escalateTask = asyncHandler(async (req, res) => {
    const task = await TaskService.escalateTask(req.params.id, req.body, req.user);
    res.json(successResponse(task, 'Task escalated successfully'));
  });

  static resolveEscalation = asyncHandler(async (req, res) => {
    const task = await TaskService.resolveEscalation(req.params.id, req.body, req.user);
    res.json(successResponse(task, 'Escalation resolved successfully'));
  });

  // Dependencies
  static addDependency = asyncHandler(async (req, res) => {
    const task = await TaskService.addDependency(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(task, 'Task dependency added successfully'));
  });

  static removeDependency = asyncHandler(async (req, res) => {
    const task = await TaskService.removeDependency(req.params.id, req.params.depTaskId, req.user);
    res.json(successResponse(task, 'Task dependency removed successfully'));
  });

  // Workload & Productivity Analytics
  static getWorkloadAnalytics = asyncHandler(async (req, res) => {
    const analytics = await TaskService.getWorkloadAnalytics(req.query || {}, req.user);
    res.json(successResponse(analytics, 'Workload analytics retrieved successfully'));
  });
}

export default TaskController;
