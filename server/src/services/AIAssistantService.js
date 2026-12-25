import mongoose from 'mongoose';
import ITTicket from '../models/ITTicket.js';
import ITTechnicalRequest from '../models/ITTechnicalRequest.js';
import ITBug from '../models/ITBug.js';
import Task from '../models/Task.js';
import { ITService } from './ITService.js';
import TaskService from './TaskService.js';
import ProjectService from './ProjectService.js';
import { RbacService } from './RbacService.js';
import { effectiveDepartment, isHrDepartment } from '../middleware/auth.middleware.js';
import { createValidationError } from '../utils/apiError.js';

export class AIAssistantService {
  /**
   * Check whether an external LLM provider (e.g. Gemini) is configured in environment
   */
  static getProviderStatus() {
    const geminiKey = process.env.GEMINI_API_KEY;
    const isConfigured = Boolean(geminiKey && geminiKey.trim().length > 10);

    return {
      isConfigured,
      provider: 'google-gemini',
      model: 'gemini-1.5-flash',
      message: isConfigured
        ? 'Google Gemini Generative AI active and ready.'
        : 'Gemini AI provider not configured. Set GEMINI_API_KEY in server/.env to enable external generative intelligence.',
    };
  }

  /**
   * Search authorized CRM records across tickets, requests, bugs, and tasks
   */
  static async searchCRMRecords(user, queryText) {
    if (!queryText || queryText.trim().length < 2) return [];

    const trimmed = queryText.trim();
    const regex = new RegExp(trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [ctx, effective] = await Promise.all([
      ITService.resolveItsmContext(user),
      RbacService.effectivePermissions(user),
    ]);

    const role = String(user?.role || '').trim().toLowerCase();
    const isHrOrAdmin =
      ['admin', 'super_admin'].includes(role) ||
      isHrDepartment(effectiveDepartment(user)) ||
      String(user?.rbacRoleKey || '').toLowerCase().includes('hr');

    const restricted = new Set((user?.restrictedModules || []).map((m) => String(m).trim().toLowerCase()));
    const canViewTasks =
      !restricted.has('projects') &&
      !restricted.has('tasks') &&
      (effective?.bypass || isHrOrAdmin || Boolean(effective?.permissions?.projects?.tasks?.view));

    const textSearch = { $or: [{ ticketId: regex }, { title: regex }, { description: regex }] };
    const ticketAccessClauses = [{ assignedTo: ctx.userObjectId }, { watchers: ctx.userObjectId }];
    if (ctx.email) {
      ticketAccessClauses.push({
        requesterEmail: { $regex: new RegExp(`^${ctx.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      });
    }
    const ticketFilter = ctx.isITStaff
      ? textSearch
      : {
          $and: [
            textSearch,
            { $or: ticketAccessClauses },
          ],
        };

    const reqTextSearch = { $or: [{ requestId: regex }, { title: regex }, { description: regex }] };
    const reqScopeFilter = ITService.buildRequestListFilter({}, ctx);
    const requestFilter =
      reqScopeFilter && Object.keys(reqScopeFilter).length > 0
        ? { $and: [reqTextSearch, reqScopeFilter] }
        : reqTextSearch;

    const [tickets, requests, bugs, tasksResult] = await Promise.all([
      ITTicket.find(ticketFilter)
        .select('ticketId title status priority category createdAt')
        .limit(5)
        .lean(),
      ITTechnicalRequest.find(requestFilter)
        .select('requestId title status priority category createdAt')
        .limit(5)
        .lean(),
      ctx.isITStaff
        ? ITBug.find({ $or: [{ bugId: regex }, { title: regex }, { description: regex }] })
            .select('bugId title status severity environment createdAt')
            .limit(5)
            .lean()
        : Promise.resolve([]),
      canViewTasks
        ? TaskService.getTasks({ search: trimmed, limit: 5 }, user).catch(() => ({ tasks: [] }))
        : Promise.resolve({ tasks: [] }),
    ]);

    const tasks = Array.isArray(tasksResult?.tasks) ? tasksResult.tasks : [];

    const results = [];

    tickets.forEach((t) =>
      results.push({
        type: 'Support Ticket',
        id: t.ticketId,
        _id: t._id,
        title: t.title,
        status: t.status,
        meta: `Priority: ${t.priority} | ${t.category}`,
        tab: 'tickets',
      })
    );

    requests.forEach((r) =>
      results.push({
        type: 'Technical Request',
        id: r.requestId,
        _id: r._id,
        title: r.title,
        status: r.status,
        meta: `Status: ${r.status} | ${r.category}`,
        tab: 'requests',
      })
    );

    bugs.forEach((b) =>
      results.push({
        type: 'Defect / Bug',
        id: b.bugId,
        _id: b._id,
        title: b.title,
        status: b.status,
        meta: `Severity: ${b.severity} | ${b.environment}`,
        tab: 'bugs',
      })
    );

    tasks.forEach((k) =>
      results.push({
        type: 'IT Task',
        id: k.taskId || k._id,
        _id: k._id,
        title: k.title,
        status: k.status,
        meta: `Priority: ${k.priority} | ${k.totalLoggedHours || 0}h logged`,
        tab: 'tasks',
      })
    );

    return results;
  }

  /**
   * Main Conversational Handler
   */
  static async handleChat(user, { message, history = [], context = 'IT Department' }) {
    if (!message || !message.trim()) {
      throw createValidationError('Message text is required.');
    }

    const trimmedMsg = message.trim();
    const lower = trimmedMsg.toLowerCase();
    const status = this.getProviderStatus();

    // ── 1. DETERMINISTIC CONVERSATIONAL INTENTS & RUNBOOKS ──

    // A. Login / Connection Troubleshooting
    if (lower.includes('login') && (lower.includes('not working') || lower.includes('fail') || lower.includes('error') || lower.includes('cannot') || lower.includes('cant') || lower.includes('unable'))) {
      return {
        reply: `### 🔐 CRM Login Troubleshooting Runbook

Here are the verified diagnostic steps for CRM login issues:

1. **Backend Connectivity**: Confirm the Express server is running on port **5005** and accepting connections.
2. **Network/Proxy Verification**: The React client routes API calls via the Vite proxy at \`/api/v1\`. If using direct access, ensure CORS allows your client origin.
3. **Account Status**: Check that your user account has not been suspended or marked inactive in the Employee Directory.
4. **Credentials Cache**: Try clearing browser localStorage keys (\`authToken\`, \`authUser\`) or open an Incognito window.

Would you like me to open a **Priority Support Ticket** for the IT Helpdesk team to investigate your authentication credentials?`,
        suggestedActions: [
          { label: '🎫 Open Login Issue Ticket', intent: 'CREATE_TICKET_PROPOSAL', data: { title: 'CRM Login Connection Failure', category: 'Authentication & Access', priority: 'High', description: 'User reported unable to sign in to CRM portal.' } },
          { label: 'Check Server Health', intent: 'HEALTH_CHECK' },
        ],
        matches: [],
        providerStatus: status,
      };
    }

    // B. Website Maintenance or Development Request
    if (lower.includes('website maintenance') || lower.includes('website development') || lower.includes('crm development') || lower.includes('raise request') || lower.includes('new request')) {
      const category = lower.includes('crm') ? 'CRM Development' : lower.includes('maintenance') ? 'Website Maintenance' : 'Website Development';
      return {
        reply: `### 📋 Technical Demand Intake

I can help you submit an official Technical Request directly to the IT Department engineering queue.

**Proposed Request Summary**:
- **Category**: ${category}
- **Assigned Workspace**: IT Department Technical Requests Queue
- **Persistence**: MongoDB Atlas (Permanent record with audit tracking)

Click **Review & Submit Request** below to inspect the details and confirm submission to Atlas.`,
        suggestedActions: [
          {
            label: '📝 Review & Submit Request',
            intent: 'CREATE_REQUEST_PROPOSAL',
            data: {
              title: `${category} Demand: ${trimmedMsg.slice(0, 50)}`,
              category,
              priority: 'Medium',
              urgency: 'Standard',
              businessImpact: 'Moderate',
              description: trimmedMsg,
            },
          },
        ],
        matches: [],
        providerStatus: status,
      };
    }

    // C. Support Ticket Status Check
    if (lower.includes('my ticket') || lower.includes('status of my ticket') || lower.includes('ticket status')) {
      const ctx = await ITService.resolveItsmContext(user);
      const myTicketClauses = [{ assignedTo: ctx.userObjectId }, { watchers: ctx.userObjectId }];
      if (ctx.email) {
        myTicketClauses.push({
          requesterEmail: { $regex: new RegExp(`^${ctx.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        });
      }
      const recentTickets = await ITTicket.find({
        $or: myTicketClauses,
      })
        .sort({ updatedAt: -1 })
        .limit(4)
        .lean();

      if (!recentTickets.length) {
        return {
          reply: `You currently have no open IT support tickets assigned to you or submitted by you in MongoDB Atlas.\n\nWould you like me to raise a **New Support Ticket** for you?`,
          suggestedActions: [
            { label: '🎫 Raise Support Ticket', intent: 'CREATE_TICKET_PROPOSAL', data: { title: 'Support Request', category: 'General IT Helpdesk', priority: 'Medium', description: '' } },
          ],
          matches: [],
          providerStatus: status,
        };
      }

      let summaryText = `### 🎫 Your Recent IT Support Tickets:\n\n`;
      recentTickets.forEach((t) => {
        summaryText += `- **[${t.ticketId}]** ${t.title}\n  • Status: \`${t.status}\` | Priority: \`${t.priority}\` | Category: ${t.category}\n  • Target Resolution: ${t.resolutionSla ? new Date(t.resolutionSla).toLocaleDateString() : 'Standard'}\n\n`;
      });

      return {
        reply: summaryText,
        suggestedActions: [
          { label: 'View All Tickets', intent: 'NAVIGATE_TAB', tab: 'tickets' },
          { label: 'Raise Another Ticket', intent: 'CREATE_TICKET_PROPOSAL', data: { title: '', category: 'General IT Helpdesk', priority: 'Medium', description: '' } },
        ],
        matches: recentTickets.map((t) => ({ type: 'Support Ticket', id: t.ticketId, title: t.title, status: t.status, tab: 'tickets' })),
        providerStatus: status,
      };
    }

    // D. Report a Bug
    if (lower.includes('report a bug') || lower.includes('found a bug') || lower.includes('defect') || lower.includes('system crash')) {
      return {
        reply: `### 🐞 Software Defect / Bug Reporting

To ensure developers can rapidly triage and resolve the issue, please verify the following:
1. **Affected System / Page**: Which CRM URL or module is failing?
2. **Steps to Reproduce**: What exact sequence of clicks causes the defect?
3. **Expected vs Actual Result**: What did you expect to happen versus what error occurred?

You can submit this immediately into the IT Bug Tracking & QA Queue.`,
        suggestedActions: [
          {
            label: '🐞 Open Bug Reporter',
            intent: 'NAVIGATE_TAB',
            tab: 'bugs',
          },
        ],
        matches: [],
        providerStatus: status,
      };
    }

    // E. Pending Tasks / Workload
    if (lower.includes('my tasks') || lower.includes('attention') || lower.includes('what should i do') || lower.includes('priorities')) {
      const userId = user.userId || user._id;
      const tasks = await Task.find({
        assignedTo: userId,
        status: { $ne: 'Completed' },
      })
        .sort({ dueDate: 1, priority: -1 })
        .limit(5)
        .lean();

      if (!tasks.length) {
        return {
          reply: `🎉 Great news! You have no open pending tasks assigned to you right now. Your personal sprint queue is clean.`,
          suggestedActions: [{ label: 'View Personal Desk', intent: 'NAVIGATE_TAB', tab: 'personal-desk' }],
          matches: [],
          providerStatus: status,
        };
      }

      let taskReply = `### ⏱️ Tasks Requiring Your Attention:\n\n`;
      tasks.forEach((tk) => {
        taskReply += `- **${tk.title}** (${tk.taskId || 'Task'})\n  • Priority: \`${tk.priority || 'Medium'}\` | Status: \`${tk.status}\` | Due: ${tk.dueDate ? new Date(tk.dueDate).toLocaleDateString() : 'Flexible'}\n  • Effort: ${tk.totalLoggedHours || 0}h logged / ${tk.estimatedHours || 8}h est.\n\n`;
      });

      return {
        reply: taskReply,
        suggestedActions: [
          { label: 'Go to My Tasks', intent: 'NAVIGATE_TAB', tab: 'tasks' },
          { label: 'Open Personal Desk', intent: 'NAVIGATE_TAB', tab: 'personal-desk' },
        ],
        matches: tasks.map((tk) => ({ type: 'IT Task', id: tk.taskId || tk._id, title: tk.title, status: tk.status, tab: 'tasks' })),
        providerStatus: status,
      };
    }

    // ── 2. GENERAL CRM SEARCH MATCHES ──
    const searchMatches = await this.searchCRMRecords(user, trimmedMsg);

    // ── 3. EXTERNAL GENERATIVE AI (GOOGLE GEMINI) CALL IF KEY AVAILABLE ──
    if (status.isConfigured) {
      try {
        const apiKey = process.env.GEMINI_API_KEY;
        const systemPrompt = `You are the Asha SM Technologies CRM AI Assistant. You assist employees and managers with IT department operations, technical requests, project milestones, task management, QA bugs, helpdesk support tickets, and attendance.
Context workspace: "${context}". Authenticated user: "${user.name || user.email}". Role: "${user.role}".
Provide accurate, professional, concise markdown answers. Do not make up fake IDs. If user asks to create a ticket or request, advise them clearly.`;

        const requestBody = {
          contents: [
            {
              role: 'user',
              parts: [{ text: `${systemPrompt}\n\nUser Question: ${trimmedMsg}` }],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 600,
          },
        };

        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });

        if (res.ok) {
          const json = await res.json();
          const generatedText = json.candidates?.[0]?.content?.parts?.[0]?.text;
          if (generatedText) {
            return {
              reply: generatedText,
              suggestedActions: searchMatches.length ? [{ label: 'View Matching Records', intent: 'SEARCH' }] : [],
              matches: searchMatches,
              providerStatus: status,
            };
          }
        }
      } catch (err) {
        console.warn('[Gemini AI Call Error]:', err.message);
      }
    }

    // ── 4. FALLBACK INTELLIGENT CRM RESPONSE ──
    let fallbackReply = `I have searched the authorized CRM records for **"${trimmedMsg}"**.`;
    if (searchMatches.length > 0) {
      fallbackReply += ` Found **${searchMatches.length} matching operational records** in MongoDB Atlas:\n\n`;
      searchMatches.forEach((m) => {
        fallbackReply += `- **${m.type} [${m.id}]**: ${m.title} (\`${m.status}\`)\n`;
      });
      fallbackReply += `\nClick on any record below to jump directly to its workspace.`;
    } else {
      fallbackReply += ` No existing tickets, tasks, or requests matched this query.\n\n**Common actions you can take:**\n- Raise a Support Ticket for helpdesk assistance\n- Submit a Technical Request for engineering work\n- Check attendance or punch your daily log`;
    }

    return {
      reply: fallbackReply,
      suggestedActions: [
        { label: '🎫 Raise Support Ticket', intent: 'CREATE_TICKET_PROPOSAL', data: { title: trimmedMsg.slice(0, 60), category: 'General IT Helpdesk', priority: 'Medium', description: trimmedMsg } },
        { label: '📋 Submit Technical Request', intent: 'CREATE_REQUEST_PROPOSAL', data: { title: trimmedMsg.slice(0, 60), category: 'Website Development', priority: 'Medium', urgency: 'Standard', businessImpact: 'Moderate', description: trimmedMsg } },
      ],
      matches: searchMatches,
      providerStatus: status,
    };
  }

  /**
   * Confirms and persists a ticket or technical request created via the AI Chatbot
   */
  static async confirmCreateRecord(user, { type, data }) {
    if (!type || !data) throw createValidationError('Type and record data are required.');

    if (type === 'ticket') {
      const ticket = await ITService.createTicket(user, {
        title: data.title || 'Support Inquiry via AI Assistant',
        category: data.category || 'General IT Helpdesk',
        priority: data.priority || 'Medium',
        description: data.description || 'Raised interactively via Asha SM Technologies AI Assistant.',
        affectedSystem: data.affectedSystem || 'CRM Portal',
      });
      return {
        success: true,
        type: 'ticket',
        id: ticket.ticketId,
        _id: ticket._id,
        record: ticket,
        message: `Support Ticket [${ticket.ticketId}] created successfully in MongoDB Atlas.`,
      };
    }

    if (type === 'request') {
      const request = await ITService.createTechnicalRequest(user, {
        title: data.title || 'Technical Demand via AI Assistant',
        category: data.category || 'Website Development',
        priority: data.priority || 'Medium',
        urgency: data.urgency || 'Standard',
        businessImpact: data.businessImpact || 'Moderate',
        description: data.description || 'Submitted interactively via Asha SM Technologies AI Assistant.',
      });
      return {
        success: true,
        type: 'request',
        id: request.requestId,
        _id: request._id,
        record: request,
        message: `Technical Request [${request.requestId}] created successfully in MongoDB Atlas.`,
      };
    }

    throw createValidationError(`Unsupported record type: ${type}`);
  }

  /**
   * AI Task Workload Advisor
   */
  static async analyzeTaskWorkload(user) {
    const rawUserId = user?.userId || user?._id;
    const uidFilter = mongoose.Types.ObjectId.isValid(String(rawUserId || ''))
      ? [rawUserId, new mongoose.Types.ObjectId(String(rawUserId))]
      : [rawUserId];

    const tasks = await Task.find({
      isArchived: { $ne: true },
      status: { $ne: 'Completed' },
      $or: [
        { assignedTo: { $in: uidFilter } },
        { collaborators: { $in: uidFilter } },
        { 'memberResponsibilities.user': { $in: uidFilter } },
        { 'subtasks.assignedTo': { $in: uidFilter } },
      ],
    }).lean();

    const now = new Date();
    let overdueCount = 0;
    let criticalCount = 0;
    let totalEstHours = 0;
    let totalLoggedHours = 0;

    const prioritizedTasks = tasks.map((t) => {
      const dueDate = t.dueDate ? new Date(t.dueDate) : null;
      const isOverdue = dueDate && dueDate < now;
      if (isOverdue) overdueCount++;
      if (t.priority === 'Critical' || t.priority === 'High') criticalCount++;

      totalEstHours += t.estimatedHours || 8;
      totalLoggedHours += t.totalLoggedHours || 0;

      // Smart Priority Score: Overdue (40) + Priority (30) + Progress Gap (30)
      let score = 0;
      if (isOverdue) score += 40;
      if (t.priority === 'Critical') score += 30;
      else if (t.priority === 'High') score += 20;
      else if (t.priority === 'Medium') score += 10;

      const remainingEffort = Math.max(0, (t.estimatedHours || 8) - (t.totalLoggedHours || 0));
      if (remainingEffort > 10) score += 20;

      return {
        _id: t._id,
        taskId: t.taskId || t._id,
        title: t.title,
        priority: t.priority || 'Medium',
        status: t.status,
        dueDate: t.dueDate,
        isOverdue,
        estimatedHours: t.estimatedHours || 8,
        totalLoggedHours: t.totalLoggedHours || 0,
        score,
        suggestedNextAction: isOverdue
          ? 'Urgent: Address overdue deliverables immediately'
          : t.status === 'In Progress'
            ? 'Continue active sprint development'
            : 'Review requirements and initiate work',
      };
    });

    prioritizedTasks.sort((a, b) => b.score - a.score);

    return {
      totalOpenTasks: tasks.length,
      overdueCount,
      criticalCount,
      totalEstHours,
      totalLoggedHours,
      burnRatePercent: totalEstHours > 0 ? Math.round((totalLoggedHours / totalEstHours) * 100) : 0,
      prioritizedQueue: prioritizedTasks,
      aiSummary: overdueCount > 0
        ? `⚠️ You have ${overdueCount} overdue task(s) requiring immediate intervention. Focus on high-impact blocker items.`
        : `✅ Workload pacing is healthy. ${tasks.length} sprint tasks pending across ${totalEstHours} estimated hours.`,
    };
  }

  /**
   * AI Project Health & Delivery Copilot
   */
  static async analyzeProjectHealth(user, projectId) {
    const project = await ProjectService.getProject(projectId, user);
    const tasks = Array.isArray(project.tasks) ? project.tasks : [];
    const completedTasks = tasks.filter((t) => t.status === 'Completed');
    const overdueTasks = tasks.filter((t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'Completed');

    const progress = project.progress || (tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0);
    const health = overdueTasks.length > 2 ? 'At Risk' : overdueTasks.length > 0 ? 'Needs Attention' : 'Good';

    return {
      projectId: project._id,
      name: project.name,
      status: project.status,
      health,
      progress,
      totalTasks: tasks.length,
      completedTasks: completedTasks.length,
      overdueTasks: overdueTasks.length,
      milestonesCount: project.milestones?.length || 0,
      aiAssessment: health === 'At Risk'
        ? `⚠️ Project delivery is at risk due to ${overdueTasks.length} overdue task(s). Schedule milestone realignment with Project Head.`
        : health === 'Needs Attention'
          ? `⚡ Project is progressing (${progress}%), but has ${overdueTasks.length} upcoming or delayed items.`
          : `✅ Project delivery is on track with ${progress}% completion and no blocker delays.`,
    };
  }
}
