import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import Lead from '../models/Lead.js';
import Client from '../models/Client.js';
import Proposal from '../models/Proposal.js';
import Project from '../models/Project.js';
import Invoice from '../models/Invoice.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import CalendarEvent from '../models/CalendarEvent.js';
import Activity from '../models/Activity.js';
import Deal from '../models/Deal.js';
import Handover from '../models/Handover.js';
import BDTarget from '../models/BDTarget.js';
import SavedBDReport from '../models/SavedBDReport.js';
import ServiceCatalog from '../models/ServiceCatalog.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';

export class BDService {
  static userObjectId(user) {
    const raw = user?.userId || user?._id;
    return raw && mongoose.Types.ObjectId.isValid(raw) ? new mongoose.Types.ObjectId(raw) : null;
  }

  static async generateUniqueInvoiceNumber() {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    const latest = await Invoice.find({ invoiceNumber: { $regex: `^${prefix}` } })
      .select('invoiceNumber')
      .sort({ invoiceNumber: -1 })
      .limit(20)
      .lean();
    let maxSeq = await Invoice.countDocuments();
    latest.forEach((doc) => {
      const m = String(doc.invoiceNumber || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    });
    let seq = maxSeq + 1;
    let candidate = `${prefix}${String(seq).padStart(4, '0')}`;
    while (await Invoice.exists({ invoiceNumber: candidate })) {
      seq += 1;
      candidate = `${prefix}${String(seq).padStart(4, '0')}`;
    }
    return candidate;
  }

  static normalizeDept(user) {
    return String(user?.department || user?.jobDetails?.department || '').trim().toUpperCase();
  }

  static isBDDept(dept) {
    return ['BUSINESS DEVELOPMENT', 'BD', 'SALES', 'BUSINESS', 'SALES & BD', 'BD DEPARTMENT'].includes(String(dept || '').trim().toUpperCase());
  }

  static isPrivileged(user) {
    const role = String(user?.role || '').toLowerCase();
    const dept = this.normalizeDept(user);
    return ['admin', 'super_admin'].includes(role) || ['HR', 'HUMAN RESOURCES', 'HUMAN RESOURCE', 'HR DEPARTMENT', 'HR & ADMIN', 'PEOPLE & HR'].includes(dept);
  }

  static isBDManager(user) {
    if (this.isPrivileged(user)) return true;
    const dept = this.normalizeDept(user);
    const desig = String(user?.designation || user?.jobDetails?.designation || '').trim().toUpperCase();
    const rbacKey = String(user?.rbacRoleKey || '').trim().toLowerCase();
    const hasManagerRole = ['head', 'lead', 'manager', 'director', 'vp', 'admin'].some((k) => desig.includes(k.toUpperCase()) || rbacKey.includes(k));
    return this.isBDDept(dept) && hasManagerRole;
  }

  static isBDStaff(user) {
    if (this.isPrivileged(user)) return true;
    const dept = this.normalizeDept(user);
    const rbacKey = String(user?.rbacRoleKey || '').trim().toLowerCase();
    return this.isBDDept(dept) || rbacKey.includes('bd') || rbacKey.includes('sales');
  }

  static assertBDManager(user, msg = 'Only Business Development Head/Manager or Admin can perform this action') {
    if (!this.isBDManager(user)) {
      throw createForbiddenError(msg);
    }
  }

  static canAccessOwnedDoc(doc, user, extraFields = []) {
    if (this.isBDManager(user)) return true;
    const uid = String(user?.userId || user?._id || '');
    if (!uid) return false;
    const fields = ['owner', 'createdBy', 'user', 'bdOwner', 'assignedTo', ...extraFields];
    for (const f of fields) {
      const val = doc?.[f];
      if (!val) continue;
      if (Array.isArray(val)) {
        if (val.some((v) => String(v?._id || v) === uid)) return true;
      } else if (String(val?._id || val) === uid) {
        return true;
      }
    }
    if (Array.isArray(doc?.sharedWith) && doc.sharedWith.some((v) => String(v?._id || v) === uid)) return true;
    if (Array.isArray(doc?.participants) && doc.participants.some((v) => String(v?._id || v) === uid)) return true;
    return false;
  }

  static clientScope(user) {
    if (this.isBDManager(user)) return {};
    const uid = this.userObjectId(user);
    if (!uid) return { _id: null };
    return { $or: [{ owner: uid }, { sharedWith: uid }, { createdBy: uid }] };
  }

  static proposalScope(user) {
    if (this.isBDManager(user)) return {};
    const uid = this.userObjectId(user);
    if (!uid) return { _id: null };
    return { createdBy: uid };
  }

  static computeClientHealth(client, { lastActivityDate, hasOverdueInvoices, overdueInvoicesCount, overdueFollowUpsCount } = {}) {
    // 1. Explicit status / health override
    if (client.health === 'At Risk' || client.status === 'At Risk') {
      return { health: 'At Risk', reason: 'High-risk account flag' };
    }
    // 2. Overdue follow-up checks
    if (overdueFollowUpsCount > 0) {
      if (overdueFollowUpsCount >= 2) return { health: 'At Risk', reason: `${overdueFollowUpsCount} overdue follow-ups pending` };
      return { health: 'Needs Attention', reason: 'Pending overdue follow-up' };
    }
    // 3. Overdue invoices check
    if (hasOverdueInvoices || overdueInvoicesCount > 0) {
      return { health: 'Needs Attention', reason: 'Outstanding overdue invoice balance' };
    }
    // 4. Inactivity check (days since last contact or last activity)
    const refDate = lastActivityDate || client.lastContact || client.createdAt;
    if (refDate) {
      const daysSince = Math.floor((Date.now() - new Date(refDate).getTime()) / (1000 * 60 * 60 * 24));
      if (daysSince > 60 && !['Completed', 'Archived', 'Inactive'].includes(client.status)) {
        return { health: 'At Risk', reason: `No interaction logged in ${daysSince} days` };
      }
      if (daysSince > 30 && !['Completed', 'Archived', 'Inactive'].includes(client.status)) {
        return { health: 'Needs Attention', reason: `No interaction logged in ${daysSince} days` };
      }
    }
    // 5. Existing non-risk health
    if (client.health && ['Healthy', 'Attention', 'Needs Attention'].includes(client.health)) {
      return { health: client.health === 'Attention' ? 'Needs Attention' : client.health, reason: 'Regular operational state' };
    }
    // 6. Healthy baseline
    return { health: 'Healthy', reason: 'Good engagement & active relationship' };
  }

  static leadScope(user) {
    if (this.isBDManager(user)) return {};
    const uid = new mongoose.Types.ObjectId(user.userId);
    return {
      $or: [
        { owner: uid },
        { sharedWith: uid },
        { createdBy: uid },
      ],
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 1. DASHBOARD & KPIS
  // ─────────────────────────────────────────────────────────────
  static async getDashboardMetrics(user, query = {}) {
    const scope = this.leadScope(user);
    const now = new Date();
    const period = query.period || 'this_month';

    let dateFilter = null;
    let periodLabel = 'This Month';
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    if (period === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      dateFilter = { $gte: start, $lte: end };
      periodLabel = 'Today';
    } else if (period === 'this_week') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      const start = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0);
      const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000 + 23 * 3600 * 1000 + 59 * 60 * 1000 + 59 * 1000 + 999);
      dateFilter = { $gte: start, $lte: end };
      periodLabel = 'This Week';
    } else if (period === 'this_month') {
      dateFilter = { $gte: startOfMonth, $lte: endOfMonth };
      periodLabel = now.toLocaleString('default', { month: 'long', year: 'numeric' });
    } else if (period === 'this_quarter') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      const start = new Date(now.getFullYear(), qMonth, 1, 0, 0, 0);
      const end = new Date(now.getFullYear(), qMonth + 3, 0, 23, 59, 59, 999);
      dateFilter = { $gte: start, $lte: end };
      periodLabel = `Q${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`;
    } else if (period === 'this_year') {
      const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
      const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      dateFilter = { $gte: start, $lte: end };
      periodLabel = `FY ${now.getFullYear()}`;
    } else if (period === 'custom' && query.startDate && query.endDate) {
      const start = new Date(query.startDate);
      const end = new Date(query.endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter = { $gte: start, $lte: end };
      periodLabel = `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`;
    } else if (period === 'all') {
      dateFilter = null;
      periodLabel = 'All Time';
    }

    // 1. Leads counts
    const [
      totalLeads,
      newLeads,
      contactedLeads,
      qualifiedLeads,
      opportunities,
      wonLeads,
      lostLeads,
      allLeadsForValue,
    ] = await Promise.all([
      Lead.countDocuments(scope),
      Lead.countDocuments({ ...scope, status: 'New' }),
      Lead.countDocuments({ ...scope, status: 'Contacted' }),
      Lead.countDocuments({ ...scope, status: 'Qualified' }),
      Lead.countDocuments({ ...scope, status: { $in: ['Meeting', 'Proposal', 'Quotation', 'Negotiation'] } }),
      Lead.countDocuments({ ...scope, status: { $in: ['Won', 'Converted'] } }),
      Lead.countDocuments({ ...scope, status: 'Lost' }),
      Lead.find(scope).select('estimatedValue dealValue status source lostReason createdAt'),
    ]);

    // 2. Won Deals & Revenue from Deals collection
    const dealScope = this.isBDManager(user) ? {} : { owner: new mongoose.Types.ObjectId(user.userId) };
    const [deals, handovers] = await Promise.all([
      Deal.find(dealScope).sort({ createdAt: -1 }).populate('client', 'name company email').populate('lead', 'name company leadCode'),
      Handover.find(dealScope).sort({ createdAt: -1 }).populate('client', 'name company').populate('deal', 'dealId finalValue title'),
    ]);

    const wonRevenue = deals.reduce((acc, d) => acc + (Number(d.finalValue) || 0), 0);
    const pipelineValue = allLeadsForValue
      .filter((l) => !['Lost', 'Won', 'Converted'].includes(l.status))
      .reduce((acc, l) => acc + (Number(l.estimatedValue) || 0), 0);

    // 3. Proposals & Quotations metrics
    const propScope = this.proposalScope(user);
    const [openProposals, openQuotations] = await Promise.all([
      Proposal.countDocuments({ ...propScope, isArchived: { $ne: true }, documentType: 'Proposal', status: { $in: ['Draft', 'Pending Approval', 'Sent'] } }),
      Proposal.countDocuments({ ...propScope, isArchived: { $ne: true }, documentType: 'Quotation', status: { $in: ['Draft', 'Pending Approval', 'Sent'] } }),
    ]);

    // 4. Follow-up metrics
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    const actScope = this.isBDManager(user) ? {} : { user: new mongoose.Types.ObjectId(user.userId) };
    const [todayFollowUps, upcomingFollowUps, overdueFollowUps] = await Promise.all([
      Activity.countDocuments({
        ...actScope,
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $gte: startOfToday, $lte: endOfToday },
      }),
      Activity.countDocuments({
        ...actScope,
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $gt: endOfToday },
      }),
      Activity.countDocuments({
        ...actScope,
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $lt: startOfToday },
      }),
    ]);

    // 5. Target vs Actual
    const targetMonth = query.month ? Number(query.month) : (now.getMonth() + 1);
    const targetYear = query.year ? Number(query.year) : now.getFullYear();
    const targetDoc = await BDTarget.findOne({
      user: user.userId,
      month: targetMonth,
      year: targetYear,
    });

    const monthWonDeals = deals.filter((d) => new Date(d.createdAt) >= startOfMonth && new Date(d.createdAt) <= endOfMonth);
    const monthWonRevenue = monthWonDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
    const monthLeadsCount = allLeadsForValue.filter((l) => new Date(l.createdAt) >= startOfMonth && new Date(l.createdAt) <= endOfMonth).length;
    const monthMeetingsCount = await Activity.countDocuments({
      ...actScope,
      type: 'Meeting',
      isArchived: { $ne: true },
      createdAt: { $gte: startOfMonth, $lte: endOfMonth },
    });

    const targets = {
      leadTarget: targetDoc?.leadTarget || 0,
      leadActual: monthLeadsCount,
      leadAchievementPct: targetDoc?.leadTarget ? Math.min(100, Math.round((monthLeadsCount / targetDoc.leadTarget) * 100)) : 0,
      meetingTarget: targetDoc?.meetingTarget || 0,
      meetingActual: monthMeetingsCount,
      meetingAchievementPct: targetDoc?.meetingTarget ? Math.min(100, Math.round((monthMeetingsCount / targetDoc.meetingTarget) * 100)) : 0,
      revenueTarget: targetDoc?.revenueTarget || 0,
      revenueActual: monthWonRevenue,
      revenueAchievementPct: targetDoc?.revenueTarget ? Math.min(100, Math.round((monthWonRevenue / targetDoc.revenueTarget) * 100)) : 0,
      wonDealTarget: targetDoc?.wonDealTarget || 0,
      wonDealActual: monthWonDeals.length,
      wonDealAchievementPct: targetDoc?.wonDealTarget ? Math.min(100, Math.round((monthWonDeals.length / targetDoc.wonDealTarget) * 100)) : 0,
      proposalTarget: targetDoc?.proposalTarget || 0,
      proposalActual: openProposals + openQuotations,
      proposalAchievementPct: targetDoc?.proposalTarget ? Math.min(100, Math.round(((openProposals + openQuotations) / targetDoc.proposalTarget) * 100)) : 0,
    };

    // 6. Clients and Projects counts
    const [totalClients, activeProjects, completedProjects] = await Promise.all([
      Client.countDocuments(this.clientScope(user)),
      Project.countDocuments(this.isBDManager(user) ? { status: { $in: ['Active', 'Planning'] }, isArchived: { $ne: true } } : { status: { $in: ['Active', 'Planning'] }, isArchived: { $ne: true }, $or: [{ owner: user.userId }, { sharedWith: user.userId }] }),
      Project.countDocuments(this.isBDManager(user) ? { status: 'Completed', isArchived: { $ne: true } } : { status: 'Completed', isArchived: { $ne: true }, $or: [{ owner: user.userId }, { sharedWith: user.userId }] }),
    ]);

    // 7. Funnel breakdown: Counts and Stage Monetary Values
    const funnel = {
      new: newLeads,
      contacted: contactedLeads,
      qualified: qualifiedLeads,
      meeting: await Lead.countDocuments({ ...scope, status: 'Meeting' }),
      proposal: await Lead.countDocuments({ ...scope, status: 'Proposal' }),
      quotation: await Lead.countDocuments({ ...scope, status: 'Quotation' }),
      negotiation: await Lead.countDocuments({ ...scope, status: 'Negotiation' }),
      won: wonLeads,
      lost: lostLeads,
    };

    const funnelValues = {
      new: 0,
      contacted: 0,
      qualified: 0,
      meeting: 0,
      proposal: 0,
      quotation: 0,
      negotiation: 0,
      won: 0,
      lost: 0,
    };

    allLeadsForValue.forEach((l) => {
      const st = String(l.status || '').toLowerCase();
      const val = Number(l.dealValue || l.estimatedValue) || 0;
      if (funnelValues[st] !== undefined) {
        funnelValues[st] += val;
      }
    });
    funnelValues.won = Math.max(funnelValues.won, wonRevenue);

    // 8. Lead sources breakdown
    const sourcesMap = {};
    allLeadsForValue.forEach((l) => {
      const src = l.source || 'Direct';
      sourcesMap[src] = (sourcesMap[src] || 0) + 1;
    });

    // 9. Lost reasons breakdown
    const lostReasonsMap = {};
    allLeadsForValue.filter((l) => l.status === 'Lost').forEach((l) => {
      const reason = l.lostReason || 'Unspecified';
      lostReasonsMap[reason] = (lostReasonsMap[reason] || 0) + 1;
    });

    // 10. Filtered period metrics
    let periodLeads = allLeadsForValue;
    if (dateFilter) {
      periodLeads = allLeadsForValue.filter((l) => {
        const d = new Date(l.createdAt);
        return d >= dateFilter.$gte && d <= dateFilter.$lte;
      });
    }

    const periodWonDeals = deals.filter((d) => {
      if (!dateFilter) return true;
      const dt = new Date(d.createdAt);
      return dt >= dateFilter.$gte && dt <= dateFilter.$lte;
    });
    const periodWonRevenue = periodWonDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);

    // 11. Recent Leads & Active Leads
    const recentLeads = await Lead.find(scope)
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('owner', 'firstName lastName email');

    const activeLeads = await Lead.find({
      ...scope,
      status: { $nin: ['Won', 'Lost', 'Converted'] },
    })
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(6)
      .select('leadCode name company status priority estimatedValue nextFollowUp nextFollowUpTime contactPerson email phone');

    // 12. Top Opportunities
    let topOpportunities = await Lead.find({
      ...scope,
      status: { $in: ['Qualified', 'Meeting', 'Proposal', 'Quotation', 'Negotiation'] },
    })
      .sort({ estimatedValue: -1, updatedAt: -1 })
      .limit(5)
      .select('name company status estimatedValue priority contactPerson');

    if (topOpportunities.length === 0) {
      topOpportunities = await Lead.find(scope)
        .sort({ estimatedValue: -1 })
        .limit(5)
        .select('name company status estimatedValue priority contactPerson');
    }

    // 13. Quotation Summary by Status
    const quotationDocs = await Proposal.find({ ...propScope, isArchived: { $ne: true }, documentType: 'Quotation' }).select('status total createdAt');
    const quotationSummary = {
      Draft: 0,
      Sent: 0,
      Viewed: 0,
      Negotiation: 0,
      Accepted: 0,
      Rejected: 0,
      Expired: 0,
    };
    quotationDocs.forEach((q) => {
      const st = q.status;
      if (quotationSummary[st] !== undefined) {
        quotationSummary[st]++;
      } else if (st === 'Pending Approval') {
        quotationSummary.Draft++;
      } else if (st === 'Declined' || st === 'Cancelled') {
        quotationSummary.Rejected++;
      } else if (st === 'Converted to Invoice' || st === 'Won') {
        quotationSummary.Accepted++;
      }
    });

    // 14. Today's Follow-ups List
    const todayFollowUpsList = await Activity.find({
      ...actScope,
      isFollowUp: true,
      followUpStatus: { $in: ['Pending', 'Scheduled'] },
      followUpDate: { $gte: startOfToday, $lte: endOfToday },
    })
      .sort({ followUpTime: 1, createdAt: -1 })
      .limit(6)
      .populate('lead', 'name company email phone contactPerson leadCode')
      .populate('client', 'name company email phone');

    // 15. Overdue Follow-ups List
    const rawOverdueFollowUps = await Activity.find({
      ...actScope,
      isFollowUp: true,
      followUpStatus: 'Pending',
      followUpDate: { $lt: startOfToday },
    })
      .sort({ followUpDate: 1 })
      .limit(6)
      .populate('lead', 'name company email phone contactPerson leadCode')
      .populate('client', 'name company email phone');

    const overdueFollowUpsList = rawOverdueFollowUps.map((act) => {
      const item = act.toObject();
      if (item.followUpDate) {
        const diffMs = startOfToday.getTime() - new Date(item.followUpDate).getTime();
        item.daysOverdue = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
      } else {
        item.daysOverdue = null;
      }
      return item;
    });

    // 16. Recent Activities
    const recentActivities = await Activity.find(actScope)
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('lead', 'name company leadCode')
      .populate('client', 'name company');

    const wonCount = deals.length || wonLeads;
    const closedCount = wonCount + lostLeads;
    const conversionRate = closedCount > 0 ? Math.round((wonCount / closedCount) * 100) : (totalLeads > 0 ? Math.round((wonCount / totalLeads) * 100) : 0);
    const averageDealValue = wonCount > 0 ? Math.round(wonRevenue / wonCount) : 0;
    const leadToWonConversionRate = totalLeads > 0 ? Number(((wonCount / totalLeads) * 100).toFixed(1)) : 0;

    let avgConversionDays = 0;
    const diffs = deals
      .map((d) => (d.lead?.createdAt ? (new Date(d.createdAt) - new Date(d.lead.createdAt)) / (1000 * 3600 * 24) : null))
      .filter((d) => d !== null && d >= 0);
    if (diffs.length > 0) {
      avgConversionDays = Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length) || 0;
    }

    const conversionStats = {
      leadToWonRate: leadToWonConversionRate,
      avgConversionDays,
      winRate: conversionRate,
      avgDealSize: averageDealValue || (totalLeads > 0 ? Math.round(pipelineValue / totalLeads) : 0),
    };

    // Trends: Month over month or monthly creations
    const monthLeads = allLeadsForValue.filter((l) => new Date(l.createdAt) >= startOfMonth && new Date(l.createdAt) <= endOfMonth).length;
    const monthNewLeads = allLeadsForValue.filter((l) => l.status === 'New' && new Date(l.createdAt) >= startOfMonth).length;
    const monthQualified = allLeadsForValue.filter((l) => l.status === 'Qualified' && new Date(l.createdAt) >= startOfMonth).length;
    const monthPipelineValue = allLeadsForValue
      .filter((l) => !['Lost', 'Won', 'Converted'].includes(l.status) && new Date(l.createdAt) >= startOfMonth && new Date(l.createdAt) <= endOfMonth)
      .reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0);

    const trends = {
      totalLeads: monthLeads > 0 ? `+${monthLeads} this month` : '0 this month',
      newLeads: monthNewLeads > 0 ? `+${monthNewLeads} this month` : '0 this month',
      qualifiedLeads: monthQualified > 0 ? `+${monthQualified} this month` : '0 this month',
      openProposals: `${openProposals} active`,
      negotiations: `${funnel.negotiation} active`,
      wonDeals: monthWonDeals.length > 0 ? `+${monthWonDeals.length} this month` : '0 this month',
      pipelineValue: monthPipelineValue > 0
        ? `+₹${monthPipelineValue >= 100000 ? (monthPipelineValue / 100000).toFixed(1) + 'L' : Math.round(monthPipelineValue / 1000) + 'K'} this month`
        : '₹0 added this month',
    };

    return {
      period,
      periodLabel,
      periodSummary: {
        newLeads: periodLeads.length,
        wonDeals: periodWonDeals.length,
        wonRevenue: periodWonRevenue,
      },
      kpis: {
        totalLeads,
        newLeads,
        contactedLeads,
        qualifiedLeads,
        opportunities,
        openProposals,
        openQuotations,
        negotiations: funnel.negotiation,
        wonDeals: wonCount,
        lostDeals: lostLeads,
        pipelineValue,
        wonRevenue,
        conversionRate,
        averageDealValue,
        totalClients,
        activeProjects,
        completedProjects,
      },
      conversionStats,
      trends,
      followUps: {
        today: todayFollowUps,
        upcoming: upcomingFollowUps,
        overdue: overdueFollowUps,
      },
      todayFollowUpsList,
      overdueFollowUpsList,
      quotationSummary,
      topOpportunities,
      activeLeads,
      targets,
      funnel,
      funnelValues,
      sources: sourcesMap,
      lostReasons: lostReasonsMap,
      recentLeads,
      recentDeals: deals.slice(0, 6),
      recentHandovers: handovers.slice(0, 6),
      recentActivities,
      monthlyTrend: (() => {
        const months = [];
        for (let i = 5; i >= 0; i -= 1) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const mStart = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0);
          const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
          const mLeads = allLeadsForValue.filter((l) => new Date(l.createdAt) >= mStart && new Date(l.createdAt) <= mEnd).length;
          const mDeals = deals.filter((dl) => new Date(dl.createdAt) >= mStart && new Date(dl.createdAt) <= mEnd);
          const mRev = mDeals.reduce((sum, dl) => sum + (Number(dl.finalValue) || 0), 0);
          months.push({
            label: d.toLocaleDateString('en-US', { month: 'short' }),
            year: d.getFullYear(),
            leads: mLeads,
            wonDeals: mDeals.length,
            revenue: mRev,
          });
        }
        return months;
      })(),
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 2. LEADS MANAGEMENT
  // ─────────────────────────────────────────────────────────────
  static async listLeads(query, user) {
    const filter = this.leadScope(user);

    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.priority && query.priority !== 'all') {
      filter.priority = query.priority;
    }
    if (query.source && query.source !== 'all') {
      filter.source = query.source;
    }
    if (query.owner === 'unassigned') {
      if (this.isBDManager(user)) {
        filter.owner = null;
      } else {
        filter._id = null;
      }
    } else if (query.owner && mongoose.Types.ObjectId.isValid(query.owner)) {
      filter.owner = new mongoose.Types.ObjectId(query.owner);
    }
    if (query.service && query.service !== 'all') {
      filter.interestedService = query.service;
    }
    if (query.industry && query.industry !== 'all') {
      filter.industry = query.industry;
    }
    if (query.search) {
      const s = String(query.search).trim();
      const searchOr = [
        { name: { $regex: s, $options: 'i' } },
        { company: { $regex: s, $options: 'i' } },
        { email: { $regex: s, $options: 'i' } },
        { phone: { $regex: s, $options: 'i' } },
        { leadCode: { $regex: s, $options: 'i' } },
        { contactPerson: { $regex: s, $options: 'i' } },
        { interestedService: { $regex: s, $options: 'i' } },
        { requirement: { $regex: s, $options: 'i' } },
      ];
      if (filter.$or) {
        const existingScopeOr = filter.$or;
        delete filter.$or;
        filter.$and = [{ $or: existingScopeOr }, { $or: searchOr }];
      } else {
        filter.$or = searchOr;
      }
    }

    if (query.dateRange && query.dateRange !== 'all') {
      const now = new Date();
      if (query.dateRange === 'today') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        filter.createdAt = { $gte: start, $lte: end };
      } else if (query.dateRange === 'this_week') {
        const day = now.getDay() || 7;
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1, 0, 0, 0);
        filter.createdAt = { $gte: start };
      } else if (query.dateRange === 'this_month') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
        filter.createdAt = { $gte: start };
      } else if (query.dateRange === 'this_quarter') {
        const qMonth = Math.floor(now.getMonth() / 3) * 3;
        const start = new Date(now.getFullYear(), qMonth, 1, 0, 0, 0);
        filter.createdAt = { $gte: start };
      }
    } else if (query.startDate && query.endDate) {
      filter.createdAt = { $gte: new Date(query.startDate), $lte: new Date(query.endDate) };
    }

    const sortField = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 1 : -1;

    const leads = await Lead.find(filter)
      .sort({ [sortField]: sortOrder })
      .populate('owner', 'firstName lastName email department designation')
      .populate('sharedWith', 'firstName lastName email')
      .populate('convertedClient', 'name company email clientCode')
      .populate('convertedDeal', 'dealId finalValue status');

    return leads;
  }

  static async createLead(data, user) {
    if (!data.name && !data.company) {
      throw createValidationError('Lead name or company is required');
    }
    if (!data.email && !data.phone) {
      throw createValidationError('At least an email or phone number is required');
    }

    const wantsUnassigned = data.owner === 'unassigned' || data.owner === null;
    const owner = (this.isBDManager(user) && wantsUnassigned)
      ? null
      : (this.isBDManager(user) && data.owner)
        ? data.owner
        : user.userId;

    const count = await Lead.countDocuments();
    const leadCode = `LD-${1000 + count + 1}`;

    const lead = new Lead({
      leadCode,
      name: data.name || data.company,
      company: data.company || data.name,
      contactPerson: data.contactPerson || data.name || '',
      designation: data.designation || '',
      email: data.email ? String(data.email).trim().toLowerCase() : `lead-${Date.now()}@placeholder.local`,
      phone: data.phone || '',
      whatsApp: data.whatsApp || data.whatsapp || data.phone || '',
      linkedIn: data.linkedIn || data.linkedin || '',
      source: data.source || 'Direct',
      industry: data.industry || '',
      location: data.location || '',
      website: data.website || '',
      companySize: data.companySize || '',
      priority: data.priority || 'Medium',
      status: data.status || 'New',
      interestedService: data.interestedService || '',
      requirement: data.requirement || '',
      leadScore: Number(data.leadScore) || 0,
      estimatedValue: Number(data.estimatedValue) || 0,
      expectedClosingDate: data.expectedClosingDate || null,
      nextFollowUp: data.nextFollowUp || data.nextFollowUpDate || null,
      nextFollowUpTime: data.nextFollowUpTime || '',
      followUpNotes: data.followUpNotes || '',
      notes: data.notes || '',
      owner,
      createdBy: user.userId,
      createdByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      history: [
        {
          action: 'Lead Created',
          performedBy: user.userId,
          performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          details: `Lead created with initial status: ${data.status || 'New'}`,
          timestamp: new Date(),
        },
      ],
    });

    await lead.save();

    // Notify assignee if assigned to another employee
    if (owner && String(owner) !== String(user.userId)) {
      await Notification.create({
        recipient: owner,
        title: 'New Lead Assigned',
        message: `You have been assigned lead ${lead.leadCode} (${lead.company || lead.name})`,
        type: 'Info',
      });
    }

    // Record initial Activity
    await Activity.create({
      type: 'Note',
      lead: lead._id,
      user: user.userId,
      userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
      title: 'Lead Created',
      notes: data.notes || (owner ? 'Lead record initialized in CRM.' : 'Lead initialized in Unassigned Admin Queue.'),
    });

    // Auto-create Follow-up activity if scheduled
    if (lead.nextFollowUp) {
      const fuDate = new Date(lead.nextFollowUp);
      if (!isNaN(fuDate.getTime())) {
        await Activity.create({
          type: 'Follow-up',
          lead: lead._id,
          user: owner || user.userId,
          userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
          title: `Follow-up: ${lead.company || lead.name}`,
          notes: data.followUpNotes || data.notes || 'Initial follow-up scheduled',
          outcome: 'Pending',
          isFollowUp: true,
          followUpDate: fuDate,
          followUpTime: data.nextFollowUpTime || '',
          followUpStatus: 'Pending',
          priority: lead.priority || 'Medium',
        });
      }
    }

    return Lead.findById(lead._id).populate('owner', 'firstName lastName email department designation');
  }

  static async getLeadDetails(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(id)
      .populate('owner', 'firstName lastName email department designation')
      .populate('sharedWith', 'firstName lastName email')
      .populate('convertedClient', 'name company email clientCode phone address')
      .populate('convertedDeal', 'dealId finalValue status paymentTerms expectedStartDate')
      .populate('assignmentHistory.assignedBy', 'firstName lastName email')
      .populate('assignmentHistory.assignedTo', 'firstName lastName email');

    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you can only view leads assigned to or created by you');
    }

    const [activities, proposals, followUps, meetings, tasks] = await Promise.all([
      Activity.find({ lead: id }).sort({ createdAt: -1 }),
      Proposal.find({ lead: id }).sort({ createdAt: -1 }),
      Activity.find({ lead: id, isFollowUp: true }).sort({ followUpDate: 1 }),
      CalendarEvent.find({ lead: id }).sort({ startAt: -1 }),
      Task.find({ leadId: id, isArchived: { $ne: true } })
        .populate('assignedTo', 'firstName lastName email department')
        .sort({ createdAt: -1 }),
    ]);

    return {
      lead,
      activities,
      proposals,
      followUps,
      meetings,
      tasks,
      attachments: lead.attachments || [],
    };
  }

  static async updateLead(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(id);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to edit this lead');
    }

    const changes = [];
    if (data.status && data.status !== lead.status) {
      changes.push(`Status changed from ${lead.status} to ${data.status}`);
      lead.status = data.status;
    }
    if (data.priority && data.priority !== lead.priority) {
      changes.push(`Priority changed to ${data.priority}`);
      lead.priority = data.priority;
    }
    if (data.estimatedValue !== undefined && Number(data.estimatedValue) !== lead.estimatedValue) {
      changes.push(`Estimated value updated to ₹${data.estimatedValue}`);
      lead.estimatedValue = Number(data.estimatedValue);
    }

    const updatable = [
      'name', 'email', 'phone', 'company', 'contactPerson', 'designation', 'whatsApp', 'linkedIn',
      'source', 'industry', 'location', 'website', 'companySize', 'interestedService', 'requirement',
      'leadScore', 'expectedClosingDate', 'notes', 'nextFollowUpTime', 'followUpNotes',
    ];
    updatable.forEach((f) => {
      if (data[f] !== undefined) lead[f] = data[f];
    });

    if (data.nextFollowUp !== undefined || data.nextFollowUpDate !== undefined) {
      const nextFu = data.nextFollowUp || data.nextFollowUpDate || null;
      lead.nextFollowUp = nextFu;
      changes.push(`Next follow-up updated to ${lead.nextFollowUp ? new Date(lead.nextFollowUp).toLocaleDateString() : 'None'}`);

      if (nextFu) {
        const fuDate = new Date(nextFu);
        if (!isNaN(fuDate.getTime())) {
          await Activity.create({
            type: 'Follow-up',
            lead: lead._id,
            user: lead.owner || user.userId,
            userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
            title: `Follow-up: ${lead.company || lead.name}`,
            notes: data.followUpNotes || 'Follow-up updated',
            outcome: 'Pending',
            isFollowUp: true,
            followUpDate: fuDate,
            followUpTime: data.nextFollowUpTime || '',
            followUpStatus: 'Pending',
            priority: lead.priority || 'Medium',
          });
        }
      }
    }

    if (changes.length > 0) {
      lead.history.push({
        action: 'Lead Updated',
        performedBy: user.userId,
        performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        details: changes.join('; '),
        timestamp: new Date(),
      });
    }

    await lead.save();
    return Lead.findById(id).populate('owner', 'firstName lastName email department designation');
  }

  // ─────────────────────────────────────────────────────────────
  // 3. LEAD ASSIGNMENT, REASSIGNMENT & UNASSIGNMENT
  static async assignLead(id, { assigneeId, assignedTo, unassign, reason }, user) {
    this.assertBDManager(user, 'Only Business Development Head/Manager or Admin can assign or unassign leads');
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');

    const rawTarget = assignedTo !== undefined ? assignedTo : assigneeId;
    const isUnassign = Boolean(unassign) || rawTarget === null || rawTarget === '' || rawTarget === 'unassigned';

    const lead = await Lead.findById(id).populate('owner', 'firstName lastName email');
    if (!lead) throw createNotFoundError('Lead not found');

    const previousOwnerName = lead.owner ? `${lead.owner.firstName || ''} ${lead.owner.lastName || ''}`.trim() || lead.owner.email : 'Unassigned';
    const currentUserName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    if (isUnassign) {
      lead.assignmentHistory.push({
        assignedBy: user.userId,
        assignedByName: currentUserName,
        assignedTo: null,
        assignedToName: 'Unassigned (Admin Queue)',
        assignedAt: new Date(),
        reason: reason || 'Moved to Unassigned Admin Queue',
      });
      lead.owner = null;
      lead.history.push({
        action: 'Lead Unassigned',
        performedBy: user.userId,
        performedByName: currentUserName,
        details: `Unassigned from ${previousOwnerName} and moved to Admin Queue. Reason: ${reason || 'N/A'}`,
        timestamp: new Date(),
      });
      await lead.save();

      await Activity.create({
        type: 'Assignment',
        lead: lead._id,
        user: user.userId,
        userName: currentUserName,
        title: 'Lead Unassigned',
        notes: `Moved to Unassigned Admin Queue from ${previousOwnerName}. Reason: ${reason || 'No reason provided'}`,
      });

      return Lead.findById(id).populate('owner', 'firstName lastName email department');
    }

    const targetId = rawTarget;
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) throw createValidationError('Invalid assignee ID');

    const targetUser = await User.findById(targetId);
    if (!targetUser) throw createNotFoundError('Target employee not found');

    const targetUserName = `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() || targetUser.email;

    lead.assignmentHistory.push({
      assignedBy: user.userId,
      assignedByName: currentUserName,
      assignedTo: targetUser._id,
      assignedToName: targetUserName,
      assignedAt: new Date(),
      reason: reason || 'Workload reassignment',
    });

    lead.owner = targetUser._id;
    lead.history.push({
      action: 'Lead Reassigned',
      performedBy: user.userId,
      performedByName: currentUserName,
      details: `Reassigned from ${previousOwnerName} to ${targetUserName}. Reason: ${reason || 'N/A'}`,
      timestamp: new Date(),
    });

    await lead.save();

    // Real Notification dispatched into MongoDB
    await Notification.create({
      recipient: targetUser._id,
      title: 'Lead Assigned to You',
      message: `Lead ${lead.leadCode} (${lead.company || lead.name}) has been assigned to you by ${currentUserName}.`,
      type: 'Info',
    });

    // Record Activity
    await Activity.create({
      type: 'Assignment',
      lead: lead._id,
      user: user.userId,
      userName: currentUserName,
      title: 'Lead Assigned',
      notes: `Assigned to ${targetUserName}. Reason: ${reason || 'No reason provided'}`,
    });

    return Lead.findById(id).populate('owner', 'firstName lastName email department');
  }

  static async checkLeadDuplicate({ email = '', phone = '', company = '', excludeId = '' } = {}, user) {
    const or = [];
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail && !cleanEmail.endsWith('@placeholder.local')) {
      or.push({ email: cleanEmail });
    }
    const cleanDigits = String(phone || '').replace(/\D/g, '');
    if (cleanDigits.length >= 6) {
      const tail = cleanDigits.slice(-10);
      const escaped = tail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      or.push({ phone: { $regex: `${escaped}$`, $options: 'i' } });
    }
    const cleanCompany = String(company || '').trim();
    if (cleanCompany.length >= 3) {
      const escapedCo = cleanCompany.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      or.push({ company: { $regex: `^${escapedCo}$`, $options: 'i' } });
    }

    if (or.length === 0) return { hasDuplicate: false, matches: [] };

    const filter = { $or: or };
    if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) {
      filter._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
    }

    const rawMatches = await Lead.find(filter)
      .select('leadCode name company email phone status owner createdAt')
      .populate('owner', 'firstName lastName email')
      .limit(10)
      .lean();

    const isMgr = this.isBDManager(user);
    const matches = rawMatches.map((m) => {
      const ownerName = m.owner ? `${m.owner.firstName || ''} ${m.owner.lastName || ''}`.trim() || m.owner.email : 'Unassigned';
      const sameEmail = Boolean(cleanEmail && String(m.email || '').toLowerCase() === cleanEmail);
      const samePhone = Boolean(cleanDigits.length >= 6 && String(m.phone || '').replace(/\D/g, '').endsWith(cleanDigits.slice(-10)));
      const sameCompany = Boolean(cleanCompany && String(m.company || '').trim().toLowerCase() === cleanCompany.toLowerCase());
      return {
        _id: m._id,
        leadCode: m.leadCode,
        company: isMgr || this.canAccessOwnedDoc(m, user) ? m.company : undefined,
        name: isMgr || this.canAccessOwnedDoc(m, user) ? m.name : undefined,
        status: m.status,
        ownerName,
        matchedOn: [
          sameEmail ? 'email' : null,
          samePhone ? 'phone' : null,
          sameCompany ? 'company' : null,
        ].filter(Boolean),
      };
    });

    return { hasDuplicate: matches.length > 0, matches };
  }

  static async bulkUpdateLeads({ ids = [], action, status, priority, assigneeId, unassign, reason } = {}, user) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw createValidationError('Select at least one lead for bulk operation');
    }
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) throw createValidationError('No valid lead IDs provided');

    if (['assign', 'unassign'].includes(action)) {
      this.assertBDManager(user, 'Only Business Development Head/Manager or Admin can perform bulk assignment');
    }

    const updated = [];
    const failed = [];

    for (const id of validIds) {
      try {
        if (action === 'assign' || action === 'unassign') {
          const resLead = await this.assignLead(
            id,
            {
              assigneeId: action === 'unassign' ? null : assigneeId,
              unassign: action === 'unassign' || Boolean(unassign),
              reason: reason || (action === 'unassign' ? 'Bulk unassigned to Admin Queue' : 'Bulk assignment'),
            },
            user
          );
          updated.push(resLead._id);
        } else if (action === 'delete') {
          await this.deleteLead(id, user);
          updated.push(id);
        } else if (action === 'stage' && status) {
          await this.updateLead(id, { status }, user);
          updated.push(id);
        } else if (action === 'priority' && priority) {
          await this.updateLead(id, { priority }, user);
          updated.push(id);
        } else {
          throw createValidationError('Unsupported bulk operation');
        }
      } catch (err) {
        failed.push({ id, message: err.message });
      }
    }

    return { updatedCount: updated.length, failedCount: failed.length, failed };
  }

  static async listLeadTasks(leadId, user) {
    if (!mongoose.Types.ObjectId.isValid(leadId)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(leadId).select('owner sharedWith createdBy company name');
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to view tasks for this lead');
    }
    return Task.find({ leadId, isArchived: { $ne: true } })
      .populate('assignedTo', 'firstName lastName email department')
      .sort({ createdAt: -1 });
  }

  static async createLeadTask(leadId, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(leadId)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(leadId);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to create tasks for this lead');
    }
    if (!String(data.title || '').trim()) {
      throw createValidationError('Task title is required');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const assigneeId = data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo)
      ? data.assignedTo
      : (lead.owner || user.userId);
    let assigneeName = '';
    if (assigneeId) {
      const emp = await User.findById(assigneeId).select('firstName lastName email').lean();
      if (emp) assigneeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email;
    }

    const count = await Task.countDocuments();
    const task = await Task.create({
      taskId: `TSK-${1000 + count + 1}`,
      title: String(data.title).trim(),
      description: data.description || '',
      category: 'Lead Management',
      type: 'Lead Task',
      priority: ['Low', 'Medium', 'High', 'Critical', 'Urgent'].includes(data.priority) ? data.priority : 'Medium',
      status: 'To Do',
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      assignedTo: assigneeId ? [assigneeId] : [],
      assignedToName: assigneeName,
      assignedBy: user.userId,
      assignedByName: userName,
      department: 'Business Development',
      leadId: lead._id,
      leadName: lead.company || lead.name || lead.leadCode,
      createdBy: user.userId,
    });

    lead.history.push({
      action: 'Task Created',
      performedBy: user.userId,
      performedByName: userName,
      details: `Task "${task.title}" created${assigneeName ? ` for ${assigneeName}` : ''}`,
      timestamp: new Date(),
    });
    await lead.save();

    return Task.findById(task._id).populate('assignedTo', 'firstName lastName email department');
  }

  static async updateLeadTaskStatus(leadId, taskId, status, user) {
    if (!mongoose.Types.ObjectId.isValid(leadId) || !mongoose.Types.ObjectId.isValid(taskId)) {
      throw createValidationError('Invalid ID provided');
    }
    const [lead, task] = await Promise.all([Lead.findById(leadId), Task.findOne({ _id: taskId, leadId })]);
    if (!lead || !task) throw createNotFoundError(!lead ? 'Lead not found' : 'Lead task not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update tasks for this lead');
    }
    if (!['To Do', 'Pending', 'In Progress', 'In Review', 'Completed', 'Blocked', 'Cancelled'].includes(status)) {
      throw createValidationError('Invalid task status');
    }
    task.status = status;
    task.progress = status === 'Completed' ? 100 : (status === 'In Progress' ? 50 : 0);
    await task.save();

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    lead.history.push({
      action: 'Task Updated',
      performedBy: user.userId,
      performedByName: userName,
      details: `Task "${task.title}" marked as ${status}`,
      timestamp: new Date(),
    });
    await lead.save();

    return Task.findById(task._id).populate('assignedTo', 'firstName lastName email department');
  }

  static async addLeadAttachment(leadId, file, body = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(leadId)) throw createValidationError('Invalid lead ID');
    if (!file) throw createValidationError('Please select a file to upload');
    const lead = await Lead.findById(leadId);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to upload documents to this lead');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    lead.attachments.push({
      name: body.name || file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype || 'application/octet-stream',
      size: file.size || 0,
      category: body.category || 'Lead Document',
      uploadedBy: user.userId,
      uploadedByName: userName,
      uploadedAt: new Date(),
    });

    lead.history.push({
      action: 'Document Attached',
      performedBy: user.userId,
      performedByName: userName,
      details: `Uploaded "${body.name || file.originalname}" (${body.category || 'Lead Document'})`,
      timestamp: new Date(),
    });

    await lead.save();
    return lead.attachments;
  }

  static async getLeadAttachment(leadId, attachmentId, user) {
    if (!mongoose.Types.ObjectId.isValid(leadId) || !mongoose.Types.ObjectId.isValid(attachmentId)) {
      throw createValidationError('Invalid lead or attachment ID');
    }
    const lead = await Lead.findById(leadId);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied');
    }
    const att = lead.attachments.id(attachmentId);
    if (!att) throw createNotFoundError('Attachment not found');
    const safeName = path.basename(att.storedName || '');
    const filePath = path.resolve('uploads/documents/leads', safeName);
    if (!fs.existsSync(filePath)) throw createNotFoundError('Attachment file missing on server storage');
    return { att, filePath };
  }

  static async deleteLeadAttachment(leadId, attachmentId, user) {
    if (!mongoose.Types.ObjectId.isValid(leadId) || !mongoose.Types.ObjectId.isValid(attachmentId)) {
      throw createValidationError('Invalid lead or attachment ID');
    }
    const lead = await Lead.findById(leadId);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied');
    }
    const att = lead.attachments.id(attachmentId);
    if (!att) throw createNotFoundError('Attachment not found');
    const fileName = att.name;
    const safeName = path.basename(att.storedName || '');
    const filePath = path.resolve('uploads/documents/leads', safeName);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch { }
    }
    att.deleteOne();

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    lead.history.push({
      action: 'Document Removed',
      performedBy: user.userId,
      performedByName: userName,
      details: `Removed attachment "${fileName}"`,
      timestamp: new Date(),
    });
    await lead.save();
    return lead.attachments;
  }

  // ─────────────────────────────────────────────────────────────
  // 4. LEAD QUALIFICATION
  // ─────────────────────────────────────────────────────────────
  static async qualifyLead(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(id);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to qualify this lead');
    }

    const isQualified = data.isQualified === true || data.isQualified === 'true' || String(data.outcome || '').toUpperCase() === 'QUALIFIED' || String(data.status || '').toLowerCase() === 'qualified';
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    lead.qualification = {
      isQualified,
      budget: Number(data.budget) || 0,
      hasBudget: Boolean(data.hasBudget || Number(data.budget) > 0),
      decisionMaker: data.decisionMaker || '',
      timeline: data.timeline || '',
      serviceSuitability: data.serviceSuitability || '',
      qualificationNotes: data.qualificationNotes || data.notes || '',
      disqualificationReason: isQualified ? '' : (data.disqualificationReason || 'Budget / Timeline mismatch'),
      qualifiedAt: new Date(),
      qualifiedBy: user.userId,
    };

    const newStatus = isQualified ? 'Qualified' : 'Unqualified';
    lead.status = newStatus;

    lead.history.push({
      action: isQualified ? 'Lead Qualified' : 'Lead Disqualified',
      performedBy: user.userId,
      performedByName: userName,
      details: isQualified
        ? `Qualified with budget: ₹${data.budget || 0}, Decision Maker: ${data.decisionMaker || 'Yes'}, Timeline: ${data.timeline || 'Standard'}`
        : `Disqualified. Reason: ${data.disqualificationReason || 'Requirement not suitable'}`,
      timestamp: new Date(),
    });

    await lead.save();

    await Activity.create({
      type: 'Qualification',
      lead: lead._id,
      user: user.userId,
      userName,
      title: isQualified ? 'Lead Qualified' : 'Lead Unqualified',
      notes: isQualified
        ? `Budget: ₹${data.budget || 0}. Notes: ${data.qualificationNotes || 'Passed qualification criteria'}`
        : `Disqualification reason: ${data.disqualificationReason || 'Criteria not met'}`,
      outcome: isQualified ? 'Qualified' : 'Unqualified',
    });

    return Lead.findById(id).populate('owner', 'firstName lastName email department');
  }

  // ─────────────────────────────────────────────────────────────
  // 5. ACTIVITIES & FOLLOW-UPS
  // ─────────────────────────────────────────────────────────────
  static async logActivity(data, user) {
    if (!data.type) throw createValidationError('Activity type is required');
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const assignedUserId = (data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo))
      ? data.assignedTo
      : (data.user && mongoose.Types.ObjectId.isValid(data.user) ? data.user : user.userId);

    let clientDoc = null;
    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) {
      clientDoc = await Client.findById(data.client);
    }

    const activity = new Activity({
      type: data.type,
      lead: (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) ? data.lead : null,
      client: clientDoc ? clientDoc._id : null,
      deal: (data.deal && mongoose.Types.ObjectId.isValid(data.deal)) ? data.deal : null,
      user: assignedUserId,
      userName: data.userName || userName,
      title: data.title || `${data.type} with ${clientDoc ? clientDoc.company || clientDoc.name : 'Client'}`,
      notes: data.notes || '',
      outcome: data.outcome || '',
      nextAction: data.nextAction || '',
      nextFollowUpDate: data.nextFollowUpDate || null,
      isFollowUp: Boolean(data.isFollowUp || data.type === 'Follow-up' || data.followUpDate || data.nextFollowUpDate),
      followUpDate: data.followUpDate || data.nextFollowUpDate || null,
      followUpTime: data.followUpTime || '',
      followUpStatus: data.status === 'Completed' ? 'Completed' : (data.followUpStatus || 'Pending'),
      status: data.status || 'Scheduled',
      priority: data.priority || 'Medium',
      contactPerson: data.contactPerson || {
        name: clientDoc?.contactPerson || '',
        phone: clientDoc?.phone || '',
        email: clientDoc?.email || '',
        designation: clientDoc?.designation || '',
      },
    });

    if (data.status === 'Completed') {
      activity.completedAt = new Date();
      activity.completedBy = user.userId;
      activity.completedByName = userName;
    }

    await activity.save();

    // If linked to client, update client's lastContact and nextFollowUp
    if (clientDoc) {
      clientDoc.lastContact = new Date();
      if (activity.followUpDate && activity.status !== 'Completed' && activity.status !== 'Cancelled') {
        clientDoc.nextFollowUp = activity.followUpDate;
      }
      if (clientDoc.history) {
        clientDoc.history.push({
          action: `Activity Logged: ${data.type}`,
          performedBy: user.userId,
          performedByName: userName,
          details: `${activity.title}. Outcome: ${data.outcome || 'N/A'}`,
          timestamp: new Date(),
        });
      }
      await clientDoc.save();
    }

    // If linked to lead, update lead's lastContact and nextFollowUp
    if (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) {
      const lead = await Lead.findById(data.lead);
      if (lead) {
        lead.lastContact = new Date();
        if (data.nextFollowUpDate) lead.nextFollowUp = data.nextFollowUpDate;
        if (data.outcome && ['Contacted', 'Meeting', 'Proposal', 'Negotiation'].includes(data.outcome)) {
          lead.status = data.outcome;
        }
        if (lead.history) {
          lead.history.push({
            action: `Activity Logged: ${data.type}`,
            performedBy: user.userId,
            performedByName: userName,
            details: `${activity.title}. Outcome: ${data.outcome || 'N/A'}. Next action: ${data.nextAction || 'None'}`,
            timestamp: new Date(),
          });
        }
        await lead.save();
      }
    }

    return Activity.findById(activity._id)
      .populate('lead', 'name company leadCode status email phone')
      .populate('client', 'name company clientCode contactPerson email phone status health owner')
      .populate('deal', 'title dealId finalValue service stage client')
      .populate('user', 'firstName lastName email department designation');
  }

  static async listFollowUps(query, user) {
    const actScope = this.isBDManager(user) ? {} : { user: new mongoose.Types.ObjectId(user.userId) };
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    const baseFilter = { ...actScope, isFollowUp: true };

    if (query.status && query.status !== 'all') {
      baseFilter.followUpStatus = query.status;
    }

    let dateFilter = {};
    if (query.range === 'today') {
      dateFilter = { followUpDate: { $gte: startOfToday, $lte: endOfToday } };
    } else if (query.range === 'overdue') {
      dateFilter = { followUpDate: { $lt: startOfToday }, followUpStatus: 'Pending' };
    } else if (query.range === 'upcoming') {
      dateFilter = { followUpDate: { $gt: endOfToday }, followUpStatus: 'Pending' };
    } else if (query.range === 'completed') {
      baseFilter.followUpStatus = 'Completed';
    }

    if (query.lead && mongoose.Types.ObjectId.isValid(query.lead)) {
      baseFilter.lead = new mongoose.Types.ObjectId(query.lead);
    }

    const followUps = await Activity.find({ ...baseFilter, ...dateFilter })
      .sort({ followUpDate: 1 })
      .populate('lead', 'name company leadCode phone email status priority')
      .populate('client', 'name company email phone')
      .populate('user', 'firstName lastName email');

    return followUps;
  }

  static async updateFollowUp(id, { status, notes, rescheduledTo }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid activity ID');
    const act = await Activity.findById(id);
    if (!act) throw createNotFoundError('Activity not found');

    if (status) act.followUpStatus = status;
    if (notes) act.notes = (act.notes ? `${act.notes}\n` : '') + notes;
    if (status === 'Completed') act.completedAt = new Date();
    if (status === 'Cancelled') act.followUpStatus = 'Cancelled';
    if (status === 'Rescheduled' && rescheduledTo) {
      act.rescheduledTo = new Date(rescheduledTo);
      act.followUpDate = new Date(rescheduledTo);
      act.followUpStatus = 'Pending';
    }

    await act.save();
    return act;
  }

  static async listActivities(query, user) {
    const scope = {};
    if (user && !this.isBDManager(user)) {
      const uId = user.userId || user._id;
      if (uId && mongoose.Types.ObjectId.isValid(uId)) {
        scope.user = new mongoose.Types.ObjectId(uId);
      }
    } else if (query.assignedTo && query.assignedTo !== 'all' && mongoose.Types.ObjectId.isValid(query.assignedTo)) {
      scope.user = new mongoose.Types.ObjectId(query.assignedTo);
    } else if (query.user && query.user !== 'all' && mongoose.Types.ObjectId.isValid(query.user)) {
      scope.user = new mongoose.Types.ObjectId(query.user);
    }

    if (query.includeArchived !== 'true') {
      scope.isArchived = { $ne: true };
    }

    if (query.type && query.type !== 'all') {
      scope.type = query.type;
    }
    if (query.lead && mongoose.Types.ObjectId.isValid(query.lead)) {
      scope.lead = new mongoose.Types.ObjectId(query.lead);
    }
    if (query.client && query.client !== 'all' && mongoose.Types.ObjectId.isValid(query.client)) {
      scope.client = new mongoose.Types.ObjectId(query.client);
    }
    if (query.deal && mongoose.Types.ObjectId.isValid(query.deal)) {
      scope.deal = new mongoose.Types.ObjectId(query.deal);
    }
    if (query.status && query.status !== 'all') {
      scope.status = query.status;
    }
    if (query.outcome && query.outcome !== 'all') {
      scope.outcome = { $regex: String(query.outcome).trim(), $options: 'i' };
    }
    if (query.priority && query.priority !== 'all') {
      scope.priority = query.priority;
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (query.range === 'today') {
      scope.$or = [
        { followUpDate: { $gte: startOfToday, $lte: endOfToday } },
        { followUpDate: null, createdAt: { $gte: startOfToday, $lte: endOfToday } },
      ];
    } else if (query.range === 'upcoming') {
      scope.followUpDate = { $gt: endOfToday };
      scope.status = { $nin: ['Completed', 'Cancelled'] };
    } else if (query.range === 'overdue') {
      scope.followUpDate = { $lt: startOfToday };
      scope.status = { $nin: ['Completed', 'Cancelled'] };
      scope.followUpStatus = { $ne: 'Completed' };
    } else if (query.range === 'completed') {
      scope.$or = [{ status: 'Completed' }, { followUpStatus: 'Completed' }];
    } else if (query.range === 'this_week') {
      const dayOfWeek = now.getDay();
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek, 0, 0, 0);
      const endOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (6 - dayOfWeek), 23, 59, 59, 999);
      scope.createdAt = { $gte: startOfWeek, $lte: endOfWeek };
    } else if (query.range === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      scope.createdAt = { $gte: startOfMonth, $lte: endOfMonth };
    }

    if (query.startDate || query.endDate) {
      scope.createdAt = scope.createdAt || {};
      if (query.startDate) scope.createdAt.$gte = new Date(query.startDate);
      if (query.endDate) scope.createdAt.$lte = new Date(query.endDate);
    }

    if (query.search) {
      const s = String(query.search).trim();
      const [matchingClients, matchingLeads] = await Promise.all([
        Client.find({
          $or: [
            { name: { $regex: s, $options: 'i' } },
            { company: { $regex: s, $options: 'i' } },
            { clientCode: { $regex: s, $options: 'i' } },
          ],
        }).select('_id'),
        Lead.find({
          $or: [
            { name: { $regex: s, $options: 'i' } },
            { company: { $regex: s, $options: 'i' } },
            { leadCode: { $regex: s, $options: 'i' } },
          ],
        }).select('_id'),
      ]);

      const clientIds = matchingClients.map((c) => c._id);
      const leadIds = matchingLeads.map((l) => l._id);

      const searchOr = [
        { title: { $regex: s, $options: 'i' } },
        { notes: { $regex: s, $options: 'i' } },
        { outcome: { $regex: s, $options: 'i' } },
        { userName: { $regex: s, $options: 'i' } },
        { nextAction: { $regex: s, $options: 'i' } },
      ];
      if (clientIds.length > 0) searchOr.push({ client: { $in: clientIds } });
      if (leadIds.length > 0) searchOr.push({ lead: { $in: leadIds } });

      if (scope.$or) {
        scope.$and = [{ $or: scope.$or }, { $or: searchOr }];
        delete scope.$or;
      } else {
        scope.$or = searchOr;
      }
    }

    const sortField = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 1 : -1;
    const isPaginated = query.paginated === 'true' || Boolean(query.page);

    if (isPaginated) {
      const page = Math.max(1, parseInt(query.page) || 1);
      const limit = Math.max(1, Math.min(200, parseInt(query.limit) || 25));
      const skip = (page - 1) * limit;

      const [activities, total] = await Promise.all([
        Activity.find(scope)
          .sort({ [sortField]: sortOrder })
          .skip(skip)
          .limit(limit)
          .populate('lead', 'name company leadCode status email phone')
          .populate('client', 'name company clientCode contactPerson email phone status health owner address city state')
          .populate({ path: 'deal', select: 'title dealId finalValue service stage client', populate: { path: 'client', select: 'name company clientCode' } })
          .populate('user', 'firstName lastName email department designation')
          .populate('completedBy', 'firstName lastName email')
          .populate('secondaryAssignee', 'firstName lastName email'),
        Activity.countDocuments(scope),
      ]);

      return {
        activities,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    }

    const queryLimit = Math.max(1, Math.min(500, parseInt(query.limit) || 150));
    return Activity.find(scope)
      .sort({ [sortField]: sortOrder })
      .limit(queryLimit)
      .populate('lead', 'name company leadCode status email phone')
      .populate('client', 'name company clientCode contactPerson email phone status health owner address city state')
      .populate({ path: 'deal', select: 'title dealId finalValue service stage client', populate: { path: 'client', select: 'name company clientCode' } })
      .populate('user', 'firstName lastName email department designation')
      .populate('completedBy', 'firstName lastName email')
      .populate('secondaryAssignee', 'firstName lastName email');
  }

  static async getActivitiesSummary(query = {}, user) {
    const scope = { isArchived: { $ne: true } };
    if (user && !this.isBDManager(user) && !this.isBDStaff(user)) {
      const uId = user.userId || user._id;
      if (uId && mongoose.Types.ObjectId.isValid(uId)) {
        scope.user = new mongoose.Types.ObjectId(uId);
      }
    }
    if (query.client && query.client !== 'all' && mongoose.Types.ObjectId.isValid(query.client)) {
      scope.client = new mongoose.Types.ObjectId(query.client);
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [total, today, upcoming, overdue, completed, requiringFollowUp] = await Promise.all([
      Activity.countDocuments({ ...scope }),
      Activity.countDocuments({
        ...scope,
        status: { $ne: 'Cancelled' },
        $or: [
          { followUpDate: { $gte: startOfToday, $lte: endOfToday } },
          { followUpDate: null, createdAt: { $gte: startOfToday, $lte: endOfToday } },
        ],
      }),
      Activity.countDocuments({
        ...scope,
        status: { $nin: ['Completed', 'Cancelled'] },
        followUpStatus: { $nin: ['Completed', 'Cancelled'] },
        followUpDate: { $gt: endOfToday },
      }),
      Activity.countDocuments({
        ...scope,
        status: { $nin: ['Completed', 'Cancelled'] },
        followUpStatus: { $nin: ['Completed', 'Cancelled'] },
        followUpDate: { $lt: startOfToday },
      }),
      Activity.countDocuments({
        ...scope,
        $or: [{ status: 'Completed' }, { followUpStatus: 'Completed' }],
      }),
      Activity.countDocuments({
        ...scope,
        isFollowUp: true,
        status: { $nin: ['Completed', 'Cancelled'] },
        followUpStatus: { $ne: 'Completed' },
      }),
    ]);

    return {
      total,
      today,
      upcoming,
      overdue,
      completed,
      requiringFollowUp,
      // Backward compatibility aliases
      totalActivities: total,
      pendingFollowUps: requiringFollowUp,
      overdueActionItems: overdue,
      activeDeskItems: today,
    };
  }

  static async getActivitiesKPIs(user) {
    return this.getActivitiesSummary({}, user);
  }

  static async getActivityDetails(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid activity ID');
    const activity = await Activity.findById(id)
      .populate('lead', 'name company leadCode status email phone')
      .populate('client', 'name company clientCode contactPerson email phone status health owner address city state')
      .populate({ path: 'deal', select: 'title dealId finalValue service stage client', populate: { path: 'client', select: 'name company clientCode' } })
      .populate('user', 'firstName lastName email department designation')
      .populate('completedBy', 'firstName lastName email')
      .populate('cancelledBy', 'firstName lastName email')
      .populate('secondaryAssignee', 'firstName lastName email')
      .populate('nextFollowUpId');

    if (!activity) throw createNotFoundError('Activity record not found');
    if (!this.canAccessOwnedDoc(activity, user, ['secondaryAssignee'])) {
      throw createForbiddenError('Access denied: you can only view your own activity records');
    }
    let relatedTask = null;
    const clientId = activity.client?._id || activity.client;

    if (activity.type === 'Meeting' || clientId) {
      relatedMeeting = await CalendarEvent.findOne({
        $or: [
          ...(clientId ? [{ client: clientId }] : []),
          ...(activity.lead ? [{ lead: activity.lead?._id || activity.lead }] : []),
        ],
        startAt: {
          $gte: new Date(activity.createdAt.getTime() - 48 * 60 * 60 * 1000),
          $lte: new Date(activity.createdAt.getTime() + 48 * 60 * 60 * 1000),
        },
      }).select('title startAt endAt location meetingLink status outcome');
    }

    if (clientId) {
      relatedTask = await Task.findOne({
        clientId,
        status: { $ne: 'Completed' },
      }).select('title status priority dueDate');
    }

    return {
      ...activity.toObject(),
      relatedMeeting,
      relatedTask,
    };
  }

  static async updateActivity(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid activity ID');
    const activity = await Activity.findById(id);
    if (!activity) throw createNotFoundError('Activity record not found');
    if (!this.canAccessOwnedDoc(activity, user, ['secondaryAssignee'])) {
      throw createForbiddenError('Access denied: you do not have permission to edit this activity');
    }

    const updatable = [
      'title', 'notes', 'type', 'outcome', 'nextAction',
      'followUpDate', 'followUpTime', 'priority', 'status',
      'followUpStatus', 'nextFollowUpDate'
    ];
    updatable.forEach((field) => {
      if (data[field] !== undefined) activity[field] = data[field];
    });

    if (data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo)) {
      activity.user = data.assignedTo;
    } else if (data.user && mongoose.Types.ObjectId.isValid(data.user)) {
      activity.user = data.user;
    }

    if (data.followUpStatus === 'Completed' || data.status === 'Completed') {
      activity.completedAt = activity.completedAt || new Date();
      activity.completedBy = activity.completedBy || user.userId;
      activity.completedByName = activity.completedByName || userName;
      activity.status = 'Completed';
      activity.followUpStatus = 'Completed';
    }

    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) activity.client = data.client;
    if (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) activity.lead = data.lead;
    if (data.deal && mongoose.Types.ObjectId.isValid(data.deal)) activity.deal = data.deal;

    if (data.contactPerson && typeof data.contactPerson === 'object') {
      activity.contactPerson = {
        name: data.contactPerson.name || activity.contactPerson?.name || '',
        phone: data.contactPerson.phone || activity.contactPerson?.phone || '',
        email: data.contactPerson.email || activity.contactPerson?.email || '',
        designation: data.contactPerson.designation || activity.contactPerson?.designation || '',
      };
    }

    await activity.save();

    // Update Client if connected
    if (activity.client) {
      const client = await Client.findById(activity.client);
      if (client) {
        if (activity.status === 'Completed') {
          client.lastContact = new Date();
        }
        if (activity.followUpDate && activity.status !== 'Completed' && activity.status !== 'Cancelled') {
          client.nextFollowUp = activity.followUpDate;
        }
        await client.save();
      }
    }

    return this.getActivityDetails(id, user);
  }

  static async deleteActivity(id, userOrPermanent, permanentFlag = false) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid activity ID');
    const activity = await Activity.findById(id);
    if (!activity) throw createNotFoundError('Activity record not found');

    const permanent = typeof userOrPermanent === 'boolean' ? userOrPermanent : Boolean(permanentFlag);
    const user = typeof userOrPermanent === 'object' ? userOrPermanent : {};
    if (!this.canAccessOwnedDoc(activity, user, ['secondaryAssignee'])) {
      throw createForbiddenError('Access denied: you do not have permission to delete this activity');
    }

    if (permanent) {
      await Activity.findByIdAndDelete(id);
      return { success: true, deleted: true, permanent: true, isArchived: false, activityId: id, id, message: 'Activity permanently deleted' };
    }

    activity.isArchived = true;
    activity.archivedAt = new Date();
    const uId = user?.userId || user?._id;
    if (uId && mongoose.Types.ObjectId.isValid(uId)) {
      activity.archivedBy = uId;
    }
    await activity.save();

    return { success: true, deleted: true, permanent: false, isArchived: true, activity, activityId: id, id, message: 'Activity archived successfully' };
  }


  // ─────────────────────────────────────────────────────────────
  // 6. MEETINGS MANAGEMENT (Complete Enterprise CRM Meeting Desk)
  // ─────────────────────────────────────────────────────────────
  static async getMeetingsMetrics(query = {}, user) {
    const isMgr = this.isBDManager(user);
    const accessFilter = isMgr
      ? {
        $or: [
          { department: 'Business Development' },
          { type: 'Meeting' },
          { createdBy: user.userId },
          { assignedTo: user.userId },
          { participants: user.userId },
        ],
        isArchived: { $ne: true },
      }
      : {
        $or: [
          { createdBy: user.userId },
          { assignedTo: user.userId },
          { participants: user.userId },
        ],
        isArchived: { $ne: true },
      };

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [total, upcoming, today, completed, cancelled, overdue] = await Promise.all([
      CalendarEvent.countDocuments({ ...accessFilter }),
      CalendarEvent.countDocuments({
        ...accessFilter,
        status: { $in: ['Scheduled', 'Rescheduled'] },
        startAt: { $gte: now },
      }),
      CalendarEvent.countDocuments({
        ...accessFilter,
        startAt: { $gte: startOfToday, $lte: endOfToday },
        status: { $nin: ['Cancelled'] },
      }),
      CalendarEvent.countDocuments({ ...accessFilter, status: 'Completed' }),
      CalendarEvent.countDocuments({ ...accessFilter, status: 'Cancelled' }),
      CalendarEvent.countDocuments({
        ...accessFilter,
        $or: [
          { status: { $in: ['Scheduled', 'Rescheduled'] }, endAt: { $lt: now } },
          { status: { $in: ['No-show', 'Missed'] } },
        ],
      }),
    ]);

    return { total, upcoming, today, completed, cancelled, overdue };
  }

  static async listMeetings(query = {}, user) {
    const isMgr = this.isBDManager(user);
    const filter = isMgr
      ? {
        $or: [
          { department: 'Business Development' },
          { type: 'Meeting' },
          { createdBy: user.userId },
          { assignedTo: user.userId },
          { participants: user.userId },
        ],
        isArchived: { $ne: true },
      }
      : {
        $or: [
          { createdBy: user.userId },
          { assignedTo: user.userId },
          { participants: user.userId },
        ],
        isArchived: { $ne: true },
      };

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Filter by status or quick view
    if (query.status && query.status !== 'all') {
      const st = String(query.status).trim();
      if (st === 'upcoming') {
        filter.status = { $in: ['Scheduled', 'Rescheduled'] };
        filter.startAt = { $gte: now };
      } else if (st === 'today') {
        filter.startAt = { $gte: startOfToday, $lte: endOfToday };
        filter.status = { $nin: ['Cancelled'] };
      } else if (st === 'overdue') {
        filter.$or = [
          { status: { $in: ['Scheduled', 'Rescheduled'] }, endAt: { $lt: now } },
          { status: { $in: ['No-show', 'Missed'] } },
        ];
      } else if (st.toLowerCase() === 'no-show' || st.toLowerCase() === 'missed') {
        filter.status = { $in: ['No-show', 'Missed'] };
      } else {
        filter.status = st;
      }
    }

    // Filter by related entities
    if (query.lead && mongoose.Types.ObjectId.isValid(query.lead)) {
      filter.lead = new mongoose.Types.ObjectId(query.lead);
    }
    if (query.client && mongoose.Types.ObjectId.isValid(query.client)) {
      filter.client = new mongoose.Types.ObjectId(query.client);
    }
    if (query.deal && mongoose.Types.ObjectId.isValid(query.deal)) {
      filter.deal = new mongoose.Types.ObjectId(query.deal);
    }
    if (query.assignedTo && mongoose.Types.ObjectId.isValid(query.assignedTo)) {
      filter.assignedTo = new mongoose.Types.ObjectId(query.assignedTo);
    }

    // Filter by meeting type and mode
    if (query.meetingType && query.meetingType !== 'all') {
      filter.meetingType = query.meetingType;
    }
    if (query.meetingMode && query.meetingMode !== 'all') {
      filter.meetingMode = query.meetingMode;
    }
    if (query.priority && query.priority !== 'all') {
      filter.priority = query.priority;
    }

    // Date range filter
    if (query.dateRange) {
      if (query.dateRange === 'today') {
        filter.startAt = { $gte: startOfToday, $lte: endOfToday };
      } else if (query.dateRange === 'week') {
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        startOfWeek.setHours(0, 0, 0, 0);
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        endOfWeek.setHours(23, 59, 59, 999);
        filter.startAt = { $gte: startOfWeek, $lte: endOfWeek };
      } else if (query.dateRange === 'month') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        filter.startAt = { $gte: startOfMonth, $lte: endOfMonth };
      }
    } else if (query.startDate || query.endDate) {
      filter.startAt = filter.startAt || {};
      if (query.startDate) filter.startAt.$gte = new Date(query.startDate);
      if (query.endDate) {
        const endD = new Date(query.endDate);
        endD.setHours(23, 59, 59, 999);
        filter.startAt.$lte = endD;
      }
    }

    // Enhanced text search across title, agenda, notes, location, lead, client, attendees
    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      const rx = { $regex: term, $options: 'i' };
      const [matchingLeads, matchingClients, matchingUsers] = await Promise.all([
        Lead.find({ $or: [{ name: rx }, { company: rx }, { leadCode: rx }] }).select('_id').lean(),
        Client.find({ $or: [{ name: rx }, { company: rx }] }).select('_id').lean(),
        User.find({ $or: [{ firstName: rx }, { lastName: rx }, { email: rx }] }).select('_id').lean(),
      ]);
      const leadIds = matchingLeads.map((l) => l._id);
      const clientIds = matchingClients.map((c) => c._id);
      const userIds = matchingUsers.map((u) => u._id);

      const searchConditions = [
        { title: rx },
        { description: rx },
        { agenda: rx },
        { preparationNotes: rx },
        { location: rx },
        { meetingLink: rx },
        { outcome: rx },
        { 'externalParticipants.name': rx },
        { 'externalParticipants.email': rx },
      ];
      if (leadIds.length > 0) searchConditions.push({ lead: { $in: leadIds } });
      if (clientIds.length > 0) searchConditions.push({ client: { $in: clientIds } });
      if (userIds.length > 0) searchConditions.push({ assignedTo: { $in: userIds } }, { participants: { $in: userIds } });

      filter.$and = filter.$and || [];
      filter.$and.push({ $or: searchConditions });
    }

    const sortCriteria = {};
    if (query.sortBy) {
      sortCriteria[query.sortBy] = query.sortOrder === 'asc' ? 1 : -1;
    } else {
      sortCriteria.startAt = query.status === 'upcoming' ? 1 : -1;
    }

    const page = parseInt(query.page, 10);
    const limit = parseInt(query.limit, 10);

    const queryBuilder = CalendarEvent.find(filter)
      .sort(sortCriteria)
      .populate('lead', 'name company email phone leadCode status contactPerson')
      .populate('client', 'name company email phone address')
      .populate('deal', 'title value stage probability')
      .populate('assignedTo', 'firstName lastName email department designation')
      .populate('participants', 'firstName lastName email department designation')
      .populate('createdBy', 'firstName lastName email')
      .populate('completedBy', 'firstName lastName email')
      .populate('cancelledBy', 'firstName lastName email')
      .populate('actionItems.owner', 'firstName lastName email')
      .populate('linkedActivity');

    if (!isNaN(page) && !isNaN(limit) && page > 0 && limit > 0) {
      const total = await CalendarEvent.countDocuments(filter);
      const meetings = await queryBuilder.skip((page - 1) * limit).limit(limit).lean();
      return {
        meetings,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      };
    }

    const meetings = await queryBuilder.lean();
    return meetings;
  }

  static async getMeetingDetails(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id)
      .populate('lead', 'name company email phone leadCode status contactPerson')
      .populate('client', 'name company email phone address')
      .populate('deal', 'title value stage probability expectedCloseDate')
      .populate('assignedTo', 'firstName lastName email department designation phone')
      .populate('participants', 'firstName lastName email department designation')
      .populate('createdBy', 'firstName lastName email')
      .populate('completedBy', 'firstName lastName email')
      .populate('cancelledBy', 'firstName lastName email')
      .populate('actionItems.owner', 'firstName lastName email');

    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');
    if (!this.canAccessOwnedDoc(meeting, user)) {
      throw createForbiddenError('Access denied: you do not have permission to view this meeting');
    }
    return meeting;
  }

  static async scheduleMeeting(data, user) {
    if (!data.title?.trim()) throw createValidationError('Meeting title is required');
    const startRaw = data.startAt || data.scheduledAt || data.startTime || (data.date && data.time ? `${data.date}T${data.time}` : data.date);
    if (!startRaw) throw createValidationError('Meeting date and time are required');

    const startAt = new Date(startRaw);
    if (isNaN(startAt.getTime())) throw createValidationError('Invalid start date and time format');

    const duration = Number(data.durationMinutes) || 45;
    const endAt = data.endAt || data.endTime ? new Date(data.endAt || data.endTime) : new Date(startAt.getTime() + duration * 60 * 1000);
    if (endAt <= startAt) throw createValidationError('Meeting end time must be after start time');

    const userId = user.userId || user._id;
    const assignedTo = (data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo))
      ? data.assignedTo
      : userId;

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    // Check for scheduling conflicts with the host
    const conflicts = await CalendarEvent.find({
      assignedTo,
      status: { $in: ['Scheduled', 'Rescheduled'] },
      isArchived: { $ne: true },
      $or: [
        { startAt: { $lt: endAt, $gte: startAt } },
        { endAt: { $gt: startAt, $lte: endAt } },
        { startAt: { $lte: startAt }, endAt: { $gte: endAt } },
      ],
    }).select('title startAt endAt');

    // Parse internal participants
    let participants = [];
    if (Array.isArray(data.participants)) {
      participants = data.participants.filter((p) => mongoose.Types.ObjectId.isValid(p));
    } else if (typeof data.participants === 'string' && mongoose.Types.ObjectId.isValid(data.participants)) {
      participants = [data.participants];
    }
    if (!participants.includes(assignedTo)) {
      participants.push(assignedTo);
    }

    // Parse external participants
    let externalParticipants = [];
    if (Array.isArray(data.externalParticipants)) {
      externalParticipants = data.externalParticipants.filter((ep) => ep && (ep.name || ep.email));
    } else if (Array.isArray(data.attendees)) {
      externalParticipants = data.attendees.filter((ep) => ep && (ep.name || ep.email));
    } else if (typeof data.externalParticipants === 'string' && data.externalParticipants.trim()) {
      externalParticipants = data.externalParticipants.split(',').map((email) => ({
        email: email.trim(),
        name: email.trim().split('@')[0],
      }));
    }

    // 1. Create CalendarEvent
    const calEvent = await CalendarEvent.create({
      title: data.title.trim(),
      description: data.description || data.requirementsDiscussed || '',
      startAt,
      endAt,
      timezone: data.timezone || 'Asia/Kolkata',
      location: data.location || (data.meetingMode === 'Office' ? 'Office' : 'Online'),
      meetingLink: data.meetingLink || data.onlineMeetingUrl || '',
      department: 'Business Development',
      type: 'Meeting',
      meetingType: data.meetingType || 'Discovery Call',
      meetingMode: data.meetingMode || (data.meetingLink || data.onlineMeetingUrl ? 'Google Meet' : 'Office'),
      priority: data.priority === 'Medium' ? 'Medium' : (data.priority || 'Normal'),
      status: 'Scheduled',
      reminderMinutes: Number(data.reminderMinutes) || 15,
      assignedTo,
      participants,
      externalParticipants,
      createdBy: userId,
      relatedEntityType: data.relatedEntityType || (data.client ? 'Client' : data.lead ? 'Lead' : 'None'),
      lead: (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) ? data.lead : (data.leadId && mongoose.Types.ObjectId.isValid(data.leadId) ? data.leadId : null),
      client: (data.client && mongoose.Types.ObjectId.isValid(data.client)) ? data.client : (data.clientId && mongoose.Types.ObjectId.isValid(data.clientId) ? data.clientId : null),
      deal: (data.deal && mongoose.Types.ObjectId.isValid(data.deal)) ? data.deal : null,
      agenda: data.agenda || data.requirementsDiscussed || '',
      preparationNotes: data.preparationNotes || '',
      notes: data.notes || '',
      history: [
        {
          action: 'Meeting Scheduled',
          performedBy: userId,
          performedByName: userName,
          details: `Scheduled on ${startAt.toLocaleString('en-IN')}`,
          timestamp: new Date(),
        },
      ],
    });

    // 2. Create sync Activity record
    const meetingActivity = await Activity.create({
      type: 'Meeting',
      lead: calEvent.lead,
      client: calEvent.client,
      user: assignedTo,
      userName,
      title: `Meeting Scheduled: ${calEvent.title}`,
      notes: `Mode: ${calEvent.meetingMode}. Start: ${startAt.toLocaleString('en-IN')}. Agenda: ${calEvent.agenda || 'N/A'}${calEvent.meetingLink ? ` Link: ${calEvent.meetingLink}` : ''}`,
      outcome: 'Scheduled',
      followUpDate: startAt,
      isFollowUp: false,
    });
    calEvent.linkedActivity = meetingActivity._id;

    // Optional immediate follow-up creation if specified at schedule time
    if (data.nextFollowUpDate) {
      calEvent.nextFollowUpDate = new Date(data.nextFollowUpDate);
      await Activity.create({
        type: 'Follow-up',
        lead: calEvent.lead,
        client: calEvent.client,
        user: assignedTo,
        userName,
        title: `Follow-up: Post-Meeting "${calEvent.title}"`,
        notes: data.followUpNotes || `Follow up scheduled for meeting: ${calEvent.title}`,
        followUpDate: new Date(data.nextFollowUpDate),
        isFollowUp: true,
        priority: data.priority === 'High' || data.priority === 'Urgent' || data.priority === 'Low' ? data.priority : 'Medium',
        status: 'Scheduled',
      });
    }

    await calEvent.save();

    // 3. Update Lead status to Meeting if linked
    if (calEvent.lead) {
      const lead = await Lead.findById(calEvent.lead);
      if (lead) {
        if (!['Proposal', 'Quotation', 'Negotiation', 'Won', 'Lost'].includes(lead.status)) {
          lead.status = 'Meeting';
        }
        lead.history.push({
          action: 'Meeting Scheduled',
          performedBy: user.userId,
          performedByName: userName,
          details: `Meeting "${calEvent.title}" scheduled for ${startAt.toLocaleString('en-IN')}`,
          timestamp: new Date(),
        });
        await lead.save();
      }
    }

    const populated = await this.getMeetingDetails(calEvent._id, user);
    return {
      meeting: populated,
      hasConflict: conflicts.length > 0,
      conflicts,
      message: conflicts.length > 0 ? 'Meeting scheduled with overlapping conflict warnings' : 'Meeting scheduled successfully',
    };
  }

  static async updateMeeting(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');
    if (!this.canAccessOwnedDoc(meeting, user)) {
      throw createForbiddenError('Access denied: you do not have permission to edit this meeting');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    if (data.title?.trim()) meeting.title = data.title.trim();
    if (data.description !== undefined) meeting.description = data.description;
    if (data.agenda !== undefined) meeting.agenda = data.agenda;
    if (data.preparationNotes !== undefined) meeting.preparationNotes = data.preparationNotes;
    if (data.meetingType) meeting.meetingType = data.meetingType;
    if (data.meetingMode) meeting.meetingMode = data.meetingMode;
    if (data.location !== undefined) meeting.location = data.location;
    if (data.meetingLink !== undefined) meeting.meetingLink = data.meetingLink;
    if (data.priority) meeting.priority = data.priority;
    if (data.timezone !== undefined) meeting.timezone = data.timezone;
    if (data.relatedEntityType !== undefined) meeting.relatedEntityType = data.relatedEntityType;
    if (data.reminderMinutes !== undefined) meeting.reminderMinutes = Number(data.reminderMinutes);
    if (data.notes !== undefined) meeting.notes = data.notes;
    if (data.status !== undefined) meeting.status = data.status;
    if (data.outcome !== undefined) meeting.outcome = data.outcome;
    if (data.nextAction !== undefined) meeting.nextAction = data.nextAction;
    if (data.startAt) {
      const s = new Date(data.startAt);
      if (!isNaN(s.getTime())) meeting.startAt = s;
    }
    if (data.endAt) {
      const e = new Date(data.endAt);
      if (!isNaN(e.getTime())) meeting.endAt = e;
    }

    if (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) meeting.lead = data.lead;
    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) meeting.client = data.client;
    if (data.deal && mongoose.Types.ObjectId.isValid(data.deal)) meeting.deal = data.deal;

    if (Array.isArray(data.externalParticipants)) {
      meeting.externalParticipants = data.externalParticipants;
    }

    meeting.history.push({
      action: 'Meeting Updated',
      performedBy: user.userId,
      performedByName: userName,
      details: 'Meeting details edited',
      timestamp: new Date(),
    });

    await meeting.save();
    return this.getMeetingDetails(meeting._id, user);
  }

  static async rescheduleMeeting(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');

    const startRaw = data.startAt || data.scheduledAt || data.startTime || (data.date && data.time ? `${data.date}T${data.time}` : data.date);
    if (!startRaw) throw createValidationError('New start date and time are required');
    const newStart = new Date(startRaw);
    if (isNaN(newStart.getTime())) throw createValidationError('Invalid start date and time');

    const duration = Number(data.durationMinutes) || 45;
    const endRaw = data.endAt || data.endTime;
    const newEnd = endRaw ? new Date(endRaw) : new Date(newStart.getTime() + duration * 60 * 1000);
    if (newEnd <= newStart) throw createValidationError('End time must follow start time');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';
    const reasonText = data.reason || data.rescheduledReason || 'Rescheduled via Meeting Desk';

    // Record previous schedule
    meeting.previousSchedule.push({
      startAt: meeting.startAt,
      endAt: meeting.endAt,
      reason: reasonText,
      changedAt: new Date(),
    });

    meeting.startAt = newStart;
    meeting.endAt = newEnd;
    meeting.status = 'Rescheduled';
    meeting.rescheduledAt = new Date();
    meeting.rescheduledReason = reasonText;

    meeting.history.push({
      action: 'Meeting Rescheduled',
      performedBy: userId,
      performedByName: userName,
      details: `Rescheduled to ${newStart.toLocaleString('en-IN')}. Reason: ${reasonText}`,
      timestamp: new Date(),
    });

    await meeting.save();

    // Log Activity
    await Activity.create({
      type: 'Meeting',
      lead: meeting.lead,
      client: meeting.client,
      user: userId,
      userName,
      title: `Meeting Rescheduled: ${meeting.title}`,
      notes: `New time: ${newStart.toLocaleString('en-IN')}. Reason: ${reasonText}`,
      outcome: 'Rescheduled',
      followUpDate: newStart,
      isFollowUp: false,
    });

    return this.getMeetingDetails(meeting._id, user);
  }

  static async completeMeeting(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    meeting.status = 'Completed';
    meeting.completedAt = new Date();
    meeting.completedBy = userId;
    meeting.actualCompletionDate = data.actualCompletionDate ? new Date(data.actualCompletionDate) : new Date();

    if (data.outcome) meeting.outcome = data.outcome;
    if (data.minutes || data.discussionSummary) meeting.minutes = data.minutes || data.discussionSummary;
    if (data.decisions || data.decisionsTaken) meeting.decisions = data.decisions || data.decisionsTaken;
    if (data.clientRequirements) meeting.clientRequirements = data.clientRequirements;
    if (data.clientFeedback) meeting.clientFeedback = data.clientFeedback;
    if (data.objections) meeting.objections = data.objections;
    if (data.agreedNextSteps || data.nextSteps) meeting.agreedNextSteps = data.agreedNextSteps || data.nextSteps;
    if (data.nextSteps) meeting.nextSteps = data.nextSteps;
    if (data.notes) meeting.notes = (meeting.notes ? `${meeting.notes}\n\n` : '') + data.notes;

    if (Array.isArray(data.actionItems)) {
      meeting.actionItems = data.actionItems.map((ai) => ({
        task: ai.task || 'Action item',
        owner: (ai.owner && mongoose.Types.ObjectId.isValid(ai.owner)) ? ai.owner : null,
        ownerName: ai.ownerName || '',
        dueDate: ai.dueDate ? new Date(ai.dueDate) : null,
        isCompleted: Boolean(ai.isCompleted),
      }));
    }

    if (data.nextFollowUpDate) {
      const followUpDate = new Date(data.nextFollowUpDate);
      meeting.nextFollowUpDate = followUpDate;

      // Prevent duplicate follow-up records if completion action is retried
      const existingFollowUp = await Activity.findOne({
        title: `Follow-up: Post-Meeting "${meeting.title}"`,
        lead: meeting.lead,
        client: meeting.client,
        isFollowUp: true,
      });

      if (existingFollowUp) {
        existingFollowUp.followUpDate = followUpDate;
        existingFollowUp.notes = `Next Steps: ${data.agreedNextSteps || data.nextSteps || 'Follow up with client'}. Outcome: ${data.outcome || 'Completed'}`;
        existingFollowUp.user = data.followUpOwner || meeting.assignedTo || userId;
        await existingFollowUp.save();
      } else {
        await Activity.create({
          type: 'Follow-up',
          lead: meeting.lead,
          client: meeting.client,
          user: data.followUpOwner || meeting.assignedTo || userId,
          userName,
          title: `Follow-up: Post-Meeting "${meeting.title}"`,
          notes: `Next Steps: ${data.agreedNextSteps || data.nextSteps || 'Follow up with client'}. Outcome: ${data.outcome || 'Completed'}`,
          followUpDate,
          isFollowUp: true,
          priority: 'Medium',
          status: 'Scheduled',
        });
      }
    }

    meeting.history.push({
      action: 'Meeting Completed',
      performedBy: userId,
      performedByName: userName,
      details: `Outcome: ${data.outcome || 'Completed successfully'}${meeting.decisions ? ` | Decisions: ${meeting.decisions}` : ''}`,
      timestamp: new Date(),
    });

    await meeting.save();

    // Log Activity
    await Activity.create({
      type: 'Meeting',
      lead: meeting.lead,
      client: meeting.client,
      user: userId,
      userName,
      title: `Meeting Completed: ${meeting.title}`,
      notes: `Outcome: ${meeting.outcome || 'Completed'}. Decisions: ${meeting.decisions || 'N/A'}. Next steps: ${meeting.agreedNextSteps || 'N/A'}${meeting.clientFeedback ? ` Feedback: ${meeting.clientFeedback}` : ''}`,
      outcome: meeting.outcome || 'Completed',
    });

    return this.getMeetingDetails(meeting._id, user);
  }

  static async recordMeetingOutcome(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    if (data.outcome) meeting.outcome = data.outcome;
    if (data.minutes || data.discussionSummary) meeting.minutes = data.minutes || data.discussionSummary;
    if (data.decisions || data.decisionsTaken) meeting.decisions = data.decisions || data.decisionsTaken;
    if (data.clientRequirements) meeting.clientRequirements = data.clientRequirements;
    if (data.clientFeedback) meeting.clientFeedback = data.clientFeedback;
    if (data.objections) meeting.objections = data.objections;
    if (data.agreedNextSteps || data.nextSteps) meeting.agreedNextSteps = data.agreedNextSteps || data.nextSteps;
    if (data.nextSteps) meeting.nextSteps = data.nextSteps;
    if (data.notes) meeting.notes = data.notes;

    if (Array.isArray(data.actionItems)) {
      meeting.actionItems = data.actionItems.map((ai) => ({
        task: ai.task || 'Action Item',
        owner: (ai.owner && mongoose.Types.ObjectId.isValid(ai.owner)) ? ai.owner : null,
        ownerName: ai.ownerName || '',
        dueDate: ai.dueDate ? new Date(ai.dueDate) : null,
        isCompleted: Boolean(ai.isCompleted),
      }));
    }

    if (data.markCompleted) {
      meeting.status = 'Completed';
      meeting.completedAt = new Date();
      meeting.completedBy = userId;
      meeting.actualCompletionDate = data.actualCompletionDate ? new Date(data.actualCompletionDate) : new Date();
    }

    if (data.nextFollowUpDate) {
      const followUpDate = new Date(data.nextFollowUpDate);
      meeting.nextFollowUpDate = followUpDate;

      const existingFollowUp = await Activity.findOne({
        title: `Follow-up: Post-Meeting "${meeting.title}"`,
        lead: meeting.lead,
        client: meeting.client,
        isFollowUp: true,
      });

      if (existingFollowUp) {
        existingFollowUp.followUpDate = followUpDate;
        existingFollowUp.notes = `Agreed next steps: ${data.agreedNextSteps || data.nextSteps || 'Follow up on discussion'}. Outcome: ${data.outcome || 'Reviewed'}`;
        existingFollowUp.user = data.followUpOwner || meeting.assignedTo || userId;
        await existingFollowUp.save();
      } else {
        await Activity.create({
          type: 'Follow-up',
          lead: meeting.lead,
          client: meeting.client,
          user: data.followUpOwner || meeting.assignedTo || userId,
          userName,
          title: `Follow-up: Post-Meeting "${meeting.title}"`,
          notes: `Agreed next steps: ${data.agreedNextSteps || data.nextSteps || 'Follow up on discussion'}. Outcome: ${data.outcome || 'Reviewed'}`,
          followUpDate,
          isFollowUp: true,
          priority: 'Medium',
          status: 'Scheduled',
        });
      }
    }

    meeting.history.push({
      action: 'Outcome & Minutes Recorded',
      performedBy: userId,
      performedByName: userName,
      details: `Outcome: ${data.outcome || 'Recorded'}`,
      timestamp: new Date(),
    });

    await meeting.save();
    return this.getMeetingDetails(meeting._id, user);
  }

  static async cancelMeeting(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const reasonText = (typeof data === 'string' ? data : (data?.reason || data?.cancellationReason || ''))?.trim();
    if (!reasonText) throw createValidationError('Cancellation reason is required');

    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    meeting.status = 'Cancelled';
    meeting.cancellationReason = reasonText;
    meeting.cancelledAt = new Date();
    meeting.cancelledBy = userId;

    meeting.history.push({
      action: 'Meeting Cancelled',
      performedBy: userId,
      performedByName: userName,
      details: `Reason: ${reasonText}`,
      timestamp: new Date(),
    });

    await meeting.save();

    // Log Activity
    await Activity.create({
      type: 'Meeting',
      lead: meeting.lead,
      client: meeting.client,
      user: userId,
      userName,
      title: `Meeting Cancelled: ${meeting.title}`,
      notes: `Cancellation Reason: ${reasonText}`,
      outcome: 'Cancelled',
    });

    return this.getMeetingDetails(meeting._id, user);
  }

  static async assignMeeting(id, { assignedTo, participants }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    if (assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)) {
      meeting.assignedTo = assignedTo;
    }
    if (Array.isArray(participants)) {
      meeting.participants = participants.filter((p) => mongoose.Types.ObjectId.isValid(p));
    }

    meeting.history.push({
      action: 'Meeting Reassigned',
      performedBy: userId,
      performedByName: userName,
      details: 'Meeting host or attendees updated',
      timestamp: new Date(),
    });

    await meeting.save();
    return this.getMeetingDetails(meeting._id, user);
  }

  static async addMeetingFollowUp(id, followUpData = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');

    if (!followUpData.followUpDate && !followUpData.date) {
      throw createValidationError('Follow-up date is required');
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';
    const fDate = new Date(followUpData.followUpDate || followUpData.date);

    const followUpActivity = await Activity.create({
      type: 'Follow-up',
      lead: meeting.lead,
      client: meeting.client,
      user: followUpData.assignedTo || meeting.assignedTo || userId,
      userName,
      title: followUpData.title || `Follow-up for Meeting: ${meeting.title}`,
      notes: followUpData.notes || `Scheduled follow-up after meeting discussion: ${meeting.title}`,
      followUpDate: fDate,
      isFollowUp: true,
      priority: followUpData.priority || 'Normal',
      status: 'Scheduled',
    });

    meeting.nextFollowUpDate = fDate;
    meeting.history.push({
      action: 'Follow-up Scheduled',
      performedBy: userId,
      performedByName: userName,
      details: `Scheduled follow-up for ${fDate.toLocaleDateString('en-IN')}`,
      timestamp: new Date(),
    });

    await meeting.save();
    return {
      meeting: await this.getMeetingDetails(meeting._id, user),
      followUp: followUpActivity,
    };
  }

  static async deleteMeeting(id, user, { permanent = false } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting) throw createNotFoundError('Meeting not found');

    const userId = user.userId || user._id;
    const isOwner = String(meeting.createdBy) === String(userId);
    if (!isOwner && !this.isBDManager(user)) {
      throw createForbiddenError('You do not have permission to delete this meeting');
    }

    if (permanent) {
      await CalendarEvent.findByIdAndDelete(id);
      return { success: true, message: 'Meeting permanently deleted' };
    }

    meeting.isArchived = true;
    await meeting.save();
    return { success: true, message: 'Meeting archived successfully' };
  }

  static async markMeetingNoShow(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid meeting ID');
    const meeting = await CalendarEvent.findById(id);
    if (!meeting || meeting.isArchived) throw createNotFoundError('Meeting not found');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';
    const reasonText = (typeof data === 'string' ? data : (data?.reason || data?.noShowReason || data?.notes || ''))?.trim() || 'Client / Attendee did not join the scheduled call';

    meeting.status = 'No-show';
    meeting.noShowReason = reasonText;
    meeting.noShowAt = new Date();

    meeting.history.push({
      action: 'Marked as No-show',
      performedBy: userId,
      performedByName: userName,
      details: `No-show recorded: ${reasonText}`,
      timestamp: new Date(),
    });

    await meeting.save();

    // Log Activity
    await Activity.create({
      type: 'Meeting',
      lead: meeting.lead,
      client: meeting.client,
      user: userId,
      userName,
      title: `Meeting Missed / No-show: ${meeting.title}`,
      notes: `Meeting marked as No-show. Reason: ${reasonText}`,
      outcome: 'No-show',
    });

    return this.getMeetingDetails(meeting._id, user);
  }

  // Backwards compatibility alias
  static async updateMeetingStatus(id, body, user) {
    if (body.status === 'Completed') {
      return this.completeMeeting(id, body, user);
    }
    if (body.status === 'Cancelled') {
      return this.cancelMeeting(id, { reason: body.notes || body.cancellationReason || 'Cancelled by user' }, user);
    }
    if (body.status === 'No-show' || body.status === 'Missed') {
      return this.markMeetingNoShow(id, { reason: body.reason || body.noShowReason || body.notes }, user);
    }
    return this.recordMeetingOutcome(id, body, user);
  }

  // ─────────────────────────────────────────────────────────────
  // 7. COMMERCIAL DOCUMENTS (PROPOSALS & QUOTATIONS) UNIFIED SERVICE
  // ─────────────────────────────────────────────────────────────
  static async getCommercialDocumentsMetrics(query = {}, user) {
    const now = new Date();
    await Proposal.updateMany(
      {
        validUntil: { $ne: null, $lt: now },
        status: { $in: ['Sent', 'Pending Approval', 'Under Review'] },
        isArchived: { $ne: true },
      },
      { $set: { status: 'Expired' } }
    );

    const baseMatch = { ...this.proposalScope(user), isArchived: { $ne: true } };

    const [
      totalDocuments,
      totalProposals,
      totalQuotations,
      draftDocs,
      sentDocs,
      pendingApprovalDocs,
      negotiationDocs,
      acceptedDocs,
      rejectedDocs,
      expiredDocs,
      allActiveDocs,
      archivedCount
    ] = await Promise.all([
      Proposal.countDocuments(baseMatch),
      Proposal.countDocuments({ ...baseMatch, documentType: 'Proposal' }),
      Proposal.countDocuments({ ...baseMatch, documentType: 'Quotation' }),
      Proposal.countDocuments({ ...baseMatch, status: 'Draft' }),
      Proposal.countDocuments({ ...baseMatch, status: 'Sent' }),
      Proposal.countDocuments({ ...baseMatch, status: { $in: ['Pending Approval', 'Under Review'] } }),
      Proposal.countDocuments({ ...baseMatch, status: { $in: ['Negotiation', 'Under Negotiation', 'Revision Requested'] } }),
      Proposal.countDocuments({ ...baseMatch, status: { $in: ['Accepted', 'Approved', 'Converted to Invoice', 'Won'] } }),
      Proposal.countDocuments({ ...baseMatch, status: { $in: ['Rejected', 'Declined'] } }),
      Proposal.countDocuments({ ...baseMatch, status: 'Expired' }),
      Proposal.find(baseMatch).select('total documentType status'),
      Proposal.countDocuments({ isArchived: true }),
    ]);

    let activeValue = 0;
    let proposalValue = 0;
    let quotationValue = 0;

    allActiveDocs.forEach((doc) => {
      const val = Number(doc.total) || 0;
      if (!['Rejected', 'Declined', 'Cancelled'].includes(doc.status)) {
        activeValue += val;
        if (doc.documentType === 'Quotation') {
          quotationValue += val;
        } else {
          proposalValue += val;
        }
      }
    });

    return {
      totalDocuments,
      totalProposals,
      totalQuotations,
      draft: draftDocs,
      sent: sentDocs,
      pendingApproval: pendingApprovalDocs,
      underNegotiation: negotiationDocs,
      accepted: acceptedDocs,
      rejected: rejectedDocs,
      expired: expiredDocs,
      pendingClientResponses: sentDocs + pendingApprovalDocs,
      activeValue: Math.round(activeValue),
      totalActiveValue: Math.round(activeValue),
      proposalValue: Math.round(proposalValue),
      totalProposalsValue: Math.round(proposalValue),
      quotationValue: Math.round(quotationValue),
      totalQuotationsValue: Math.round(quotationValue),
      archived: archivedCount,
    };
  }

  static async createProposalOrQuotation(data, user) {
    if (!data.client && !data.lead) {
      throw createValidationError('Either a client or lead is required');
    }

    const rawItems = data.items || data.services || [];
    if (!rawItems || !rawItems.length) {
      if (data.amount) {
        rawItems.push({
          name: data.title || 'Professional IT & Development Services',
          description: data.title || 'Professional IT & Development Services',
          qty: 1,
          unit: 'Unit',
          rate: Number(data.amount),
          taxRate: 18,
        });
      } else {
        throw createValidationError('At least one line item is required');
      }
    }

    const items = rawItems.map((it) => {
      const qty = Number(it.qty || it.quantity) || 1;
      const rate = Number(it.rate || it.unitPrice || it.price) || 0;
      const discount = Number(it.discount) || 0;
      const taxRate = Number(it.taxRate) || 18;
      const subtotal = Math.max(0, qty * rate - discount);
      const taxAmount = Math.round(((subtotal * taxRate) / 100) * 100) / 100;
      const amount = Math.round((subtotal + taxAmount) * 100) / 100;
      return {
        name: it.name || it.description || 'Service Item',
        description: it.description || it.name || 'Service Item',
        qty,
        unit: it.unit || 'Unit',
        rate,
        discount,
        taxRate,
        taxAmount,
        amount,
      };
    });

    const docType = data.documentType === 'Quotation' ? 'Quotation' : 'Proposal';
    const year = new Date().getFullYear();
    const count = await Proposal.countDocuments({ documentType: docType });
    const prefix = docType === 'Quotation' ? 'QT' : 'PROP';
    const number = `${prefix}-${year}-${String(1001 + count).padStart(4, '0')}`;

    let clientDoc = null;
    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) {
      clientDoc = await Client.findById(data.client);
    }
    let leadDoc = null;
    if (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) {
      leadDoc = await Lead.findById(data.lead);
    }
    let dealDoc = null;
    if (data.deal && mongoose.Types.ObjectId.isValid(data.deal)) {
      dealDoc = await Deal.findById(data.deal);
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    const prop = new Proposal({
      proposalNumber: number,
      documentType: docType,
      version: 1,
      title: data.title ? data.title.trim() : `${docType} for ${clientDoc?.company || leadDoc?.company || 'Client'}`,
      lead: leadDoc?._id || null,
      client: clientDoc?._id || null,
      deal: dealDoc?._id || null,
      parentProposal: (data.parentProposal && mongoose.Types.ObjectId.isValid(data.parentProposal)) ? data.parentProposal : null,
      clientName: clientDoc?.name || leadDoc?.name || data.clientName || 'Client',
      clientCompany: clientDoc?.company || leadDoc?.company || data.clientCompany || '',
      clientEmail: clientDoc?.email || leadDoc?.email || data.clientEmail || '',
      clientPhone: clientDoc?.phone || leadDoc?.phone || data.clientPhone || '',
      clientAddress: clientDoc?.address || leadDoc?.location || data.clientAddress || '',
      clientGstin: clientDoc?.gstin || data.clientGstin || '',
      items,
      discount: Number(data.discount) || 0,
      taxType: data.taxType === 'INTER_STATE' ? 'INTER_STATE' : 'INTRA_STATE',
      proposalDate: data.proposalDate ? new Date(data.proposalDate) : new Date(),
      validUntil: data.validUntil ? new Date(data.validUntil) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      commercialTerms: {
        paymentTerms: data.paymentTerms || data.commercialTerms?.paymentTerms || '50% Advance, 50% on Final Delivery & Acceptance',
        paymentMilestones: data.paymentMilestones || data.commercialTerms?.paymentMilestones || '',
        deliveryTimeline: data.deliveryTimeline || data.commercialTerms?.deliveryTimeline || '4-6 weeks',
        scopeOfWork: Array.isArray(data.scopeOfWork) ? data.scopeOfWork.join('\n') : (data.scopeOfWork || data.commercialTerms?.scopeOfWork || ''),
        deliverables: Array.isArray(data.deliverables) ? data.deliverables.join('\n') : (data.deliverables || data.commercialTerms?.deliverables || ''),
        exclusions: Array.isArray(data.exclusions) ? data.exclusions.join('\n') : (data.exclusions || data.commercialTerms?.exclusions || 'Third party hosting/API licenses'),
        assumptions: Array.isArray(data.assumptions) ? data.assumptions.join('\n') : (data.assumptions || data.commercialTerms?.assumptions || ''),
        clientNotes: data.clientNotes || data.commercialTerms?.clientNotes || '',
        internalNotes: data.internalNotes || data.commercialTerms?.internalNotes || '',
        termsAndConditions: data.termsAndConditions || data.commercialTerms?.termsAndConditions || 'Standard IT Services Contract Terms apply.',
      },
      status: data.status || 'Draft',
      isArchived: false,
      createdBy: userId,
      createdByName: userName,
      history: [
        {
          action: 'Document Created',
          performedBy: userId,
          performedByName: userName,
          details: `${docType} created (v1) with ${items.length} line item(s).`,
          timestamp: new Date(),
        },
      ],
    });

    await prop.save();

    // If quotation was created from a parent proposal, record reference in parent proposal's history
    if (prop.parentProposal) {
      await Proposal.findByIdAndUpdate(prop.parentProposal, {
        $push: {
          history: {
            action: 'Quotation Generated',
            performedBy: userId,
            performedByName: userName,
            details: `Linked Quotation ${prop.proposalNumber} created from this Proposal.`,
            timestamp: new Date(),
          },
        },
      });
    }

    // Link deal if provided
    if (dealDoc && !dealDoc.proposal) {
      dealDoc.proposal = prop._id;
      await dealDoc.save();
    }

    // If lead exists, update lead status & value
    if (leadDoc) {
      if (!['Negotiation', 'Won', 'Lost'].includes(leadDoc.status)) {
        leadDoc.status = docType === 'Quotation' ? 'Quotation' : 'Proposal';
      }
      leadDoc.estimatedValue = prop.total;
      leadDoc.history.push({
        action: `${docType} Created`,
        performedBy: userId,
        performedByName: userName,
        details: `${docType} ${number} (v1) created with total value ₹${prop.total}`,
        timestamp: new Date(),
      });
      await leadDoc.save();
    }

    // Log Activity
    await Activity.create({
      type: docType === 'Quotation' ? 'Quotation Sent' : 'Proposal Sent',
      lead: leadDoc?._id || null,
      client: clientDoc?._id || null,
      user: userId,
      userName,
      title: `${docType} ${number} Created: ${prop.title}`,
      notes: `Total: ₹${prop.total}. Items count: ${prop.items.length}. Status: ${prop.status}. Valid until: ${prop.validUntil?.toLocaleDateString('en-IN')}`,
      outcome: prop.status,
    });

    return this.getProposalDetails(prop._id, user);
  }

  static async listProposals(query = {}, user) {
    const now = new Date();
    await Proposal.updateMany(
      {
        validUntil: { $ne: null, $lt: now },
        status: { $in: ['Sent', 'Pending Approval', 'Under Review'] },
        isArchived: { $ne: true },
      },
      { $set: { status: 'Expired' } }
    );

    const scope = { ...this.proposalScope(user) };

    if (query.isArchived === 'true' || query.tab === 'archived') {
      scope.$or = [{ isArchived: true }, { status: 'Cancelled' }];
    } else {
      scope.isArchived = { $ne: true };
    }

    if (query.documentType && query.documentType !== 'all') {
      scope.documentType = query.documentType;
    }

    if (query.status && query.status !== 'all') {
      if (query.status === 'Pending Approval') {
        scope.status = { $in: ['Pending Approval', 'Under Review'] };
      } else if (query.status === 'Negotiation') {
        scope.status = { $in: ['Negotiation', 'Under Negotiation', 'Revision Requested'] };
      } else if (query.status === 'Accepted') {
        scope.status = { $in: ['Accepted', 'Approved', 'Converted to Invoice', 'Won'] };
      } else if (query.status === 'Rejected') {
        scope.status = { $in: ['Rejected', 'Declined'] };
      } else {
        scope.status = query.status;
      }
    }

    if (query.lead && mongoose.Types.ObjectId.isValid(query.lead)) {
      scope.lead = query.lead;
    }
    if (query.client && mongoose.Types.ObjectId.isValid(query.client)) {
      scope.client = query.client;
    }
    if (query.deal && mongoose.Types.ObjectId.isValid(query.deal)) {
      scope.deal = query.deal;
    }
    if (query.owner && mongoose.Types.ObjectId.isValid(query.owner)) {
      scope.createdBy = query.owner;
    }

    if (query.minValue || query.maxValue) {
      scope.total = {};
      if (query.minValue) scope.total.$gte = Number(query.minValue);
      if (query.maxValue) scope.total.$lte = Number(query.maxValue);
    }

    if (query.startDate || query.endDate) {
      scope.proposalDate = {};
      if (query.startDate) scope.proposalDate.$gte = new Date(query.startDate);
      if (query.endDate) {
        const eDate = new Date(query.endDate);
        eDate.setHours(23, 59, 59, 999);
        scope.proposalDate.$lte = eDate;
      }
    }

    if (query.search) {
      const s = String(query.search).trim();
      scope.$and = scope.$and || [];
      scope.$and.push({
        $or: [
          { proposalNumber: { $regex: s, $options: 'i' } },
          { title: { $regex: s, $options: 'i' } },
          { clientName: { $regex: s, $options: 'i' } },
          { clientCompany: { $regex: s, $options: 'i' } },
          { clientEmail: { $regex: s, $options: 'i' } },
          { projectName: { $regex: s, $options: 'i' } },
        ],
      });
    }

    let sort = { createdAt: -1 };
    if (query.sortBy === 'oldest') sort = { createdAt: 1 };
    else if (query.sortBy === 'value_high') sort = { total: -1 };
    else if (query.sortBy === 'value_low') sort = { total: 1 };
    else if (query.sortBy === 'validUntil') sort = { validUntil: 1 };
    else if (query.sortBy === 'updated') sort = { updatedAt: -1 };

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const [total, documents] = await Promise.all([
      Proposal.countDocuments(scope),
      Proposal.find(scope)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate('lead', 'name company leadCode status')
        .populate('client', 'name company clientCode')
        .populate('deal', 'title stage value dealValue')
        .populate('parentProposal', 'proposalNumber title total version documentType')
        .populate('createdBy', 'firstName lastName email'),
    ]);

    return {
      documents,
      proposals: documents,
      total,
      totalCount: total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  static async getProposalDetails(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id)
      .populate('lead', 'name company leadCode status phone email')
      .populate('client', 'name company clientCode phone email gstin address')
      .populate('deal', 'title stage value dealValue probability expectedCloseDate')
      .populate('project', 'name status budget')
      .populate('convertedInvoice', 'invoiceNumber issueDate status amount paidAmount balance')
      .populate('parentProposal', 'proposalNumber title total version documentType status')
      .populate('approval.approvedBy', 'firstName lastName email')
      .populate('createdBy', 'firstName lastName email');

    if (!prop) throw createNotFoundError('Commercial document not found');
    if (!this.canAccessOwnedDoc(prop, user, ['createdBy'])) {
      throw createForbiddenError('Access denied: you do not have permission to view this commercial document');
    }

    const childDocuments = await Proposal.find({ parentProposal: prop._id, isArchived: { $ne: true } })
      .select('proposalNumber title total version status documentType createdAt');

    const result = prop.toObject();
    result.childDocuments = childDocuments;
    return result;
  }

  static async updateProposal(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id);
    if (!prop) throw createNotFoundError('Commercial document not found');
    if (!this.canAccessOwnedDoc(prop, user, ['createdBy'])) {
      throw createForbiddenError('Access denied: you do not have permission to edit this commercial document');
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    if (data.title?.trim()) prop.title = data.title.trim();
    if (data.status) prop.status = data.status;
    if (data.validUntil) prop.validUntil = new Date(data.validUntil);
    if (data.discount !== undefined) prop.discount = Number(data.discount) || 0;
    if (data.taxType) prop.taxType = data.taxType;
    if (data.notes !== undefined) prop.notes = data.notes;

    if (data.clientName) prop.clientName = data.clientName;
    if (data.clientCompany !== undefined) prop.clientCompany = data.clientCompany;
    if (data.clientEmail !== undefined) prop.clientEmail = data.clientEmail;
    if (data.clientPhone !== undefined) prop.clientPhone = data.clientPhone;
    if (data.clientAddress !== undefined) prop.clientAddress = data.clientAddress;
    if (data.clientGstin !== undefined) prop.clientGstin = data.clientGstin;

    if (data.deal && mongoose.Types.ObjectId.isValid(data.deal)) prop.deal = data.deal;
    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) prop.client = data.client;
    if (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) prop.lead = data.lead;

    if (data.commercialTerms) {
      prop.commercialTerms = {
        ...prop.commercialTerms.toObject(),
        ...data.commercialTerms,
      };
    }

    const rawItems = data.items || data.services;
    if (Array.isArray(rawItems) && rawItems.length > 0) {
      prop.items = rawItems.map((it) => {
        const qty = Number(it.qty || it.quantity) || 1;
        const rate = Number(it.rate || it.unitPrice || it.price) || 0;
        const discount = Number(it.discount) || 0;
        const taxRate = Number(it.taxRate) || 18;
        const subtotal = Math.max(0, qty * rate - discount);
        const taxAmount = Math.round(((subtotal * taxRate) / 100) * 100) / 100;
        const amount = Math.round((subtotal + taxAmount) * 100) / 100;
        return {
          name: it.name || it.description || 'Service Item',
          description: it.description || it.name || 'Service Item',
          qty,
          unit: it.unit || 'Unit',
          rate,
          discount,
          taxRate,
          taxAmount,
          amount,
        };
      });
    }

    prop.history.push({
      action: 'Document Updated',
      performedBy: userId,
      performedByName: userName,
      details: `Document details edited by ${userName}. New total: ₹${prop.total}`,
      timestamp: new Date(),
    });

    await prop.save();

    // Log Activity
    await Activity.create({
      type: 'Note',
      lead: prop.lead,
      client: prop.client,
      user: userId,
      userName,
      title: `${prop.documentType} Updated: ${prop.proposalNumber}`,
      notes: `Updated by ${userName}. Total: ₹${prop.total}. Status: ${prop.status}`,
    });

    return this.getProposalDetails(prop._id, user);
  }

  static async reviseProposal(id, revisionData = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id);
    if (!prop) throw createNotFoundError('Commercial document not found');
    if (!this.canAccessOwnedDoc(prop, user, ['createdBy'])) {
      throw createForbiddenError('Access denied: you do not have permission to revise this commercial document');
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    // Snapshot existing state into revisions array before mutating
    const snapshot = prop.toObject();
    delete snapshot.revisions;

    const previousVersion = prop.version || 1;

    prop.revisions.push({
      version: previousVersion,
      revisedAt: new Date(),
      revisedBy: userName,
      reason: revisionData.reason || 'Client requested commercial/scope revisions',
      total: prop.total,
      itemsCount: prop.items?.length || 0,
      snapshot,
    });

    prop.version = previousVersion + 1;

    const rawRevItems = revisionData.items || revisionData.services;
    if (rawRevItems && rawRevItems.length) {
      prop.items = rawRevItems.map((it) => {
        const qty = Number(it.qty || it.quantity) || 1;
        const rate = Number(it.rate || it.unitPrice || it.price) || 0;
        const discount = Number(it.discount) || 0;
        const taxRate = Number(it.taxRate) || 18;
        const subtotal = Math.max(0, qty * rate - discount);
        const taxAmount = Math.round(((subtotal * taxRate) / 100) * 100) / 100;
        const amount = Math.round((subtotal + taxAmount) * 100) / 100;
        return {
          name: it.name || it.description || 'Service',
          description: it.description || it.name || 'Service Item',
          qty,
          unit: it.unit || 'Unit',
          rate,
          discount,
          taxRate,
          taxAmount,
          amount,
        };
      });
    }

    if (revisionData.discount !== undefined) {
      prop.discount = Number(revisionData.discount);
    }
    if (revisionData.title) prop.title = revisionData.title;
    if (revisionData.paymentTerms) prop.commercialTerms.paymentTerms = revisionData.paymentTerms;
    if (revisionData.scopeOfWork) prop.commercialTerms.scopeOfWork = revisionData.scopeOfWork;
    if (revisionData.deliverables) prop.commercialTerms.deliverables = revisionData.deliverables;
    if (revisionData.validUntil) prop.validUntil = new Date(revisionData.validUntil);
    prop.status = revisionData.status || 'Draft';

    prop.history.push({
      action: 'Revision Created',
      performedBy: userId,
      performedByName: userName,
      details: `Revision v${prop.version} created (previous: v${previousVersion}). Reason: ${revisionData.reason || 'Adjustments'}. New Total: ₹${prop.total}`,
      timestamp: new Date(),
    });

    await prop.save();

    // Log Activity
    await Activity.create({
      type: 'Note',
      lead: prop.lead,
      client: prop.client,
      user: userId,
      userName,
      title: `${prop.documentType} Revised to V${prop.version}`,
      notes: `Reason: ${revisionData.reason || 'Commercial adjustments'}. New Total: ₹${prop.total}`,
    });

    return this.getProposalDetails(prop._id, user);
  }

  static async updateProposalStatus(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id);
    if (!prop) throw createNotFoundError('Commercial document not found');
    if (!this.canAccessOwnedDoc(prop, user, ['createdBy'])) {
      throw createForbiddenError('Access denied: you do not have permission to update this document status');
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    const newStatus = data.status;
    if (!newStatus) throw createValidationError('Status is required');

    const previousStatus = prop.status;
    prop.status = newStatus;

    if (newStatus === 'Sent') {
      prop.sentAt = new Date();
      if (data.sentTo || prop.clientEmail) prop.sentTo = data.sentTo || prop.clientEmail;
    }

    if (newStatus === 'Accepted' || newStatus === 'Approved') {
      prop.clientResponse = {
        status: 'Accepted',
        responseDate: new Date(),
        contactPerson: data.contactPerson || prop.clientName,
        reason: data.notes || 'Accepted by client',
        notes: data.notes || '',
      };
    }

    if (newStatus === 'Rejected' || newStatus === 'Declined') {
      prop.clientResponse = {
        status: 'Rejected',
        responseDate: new Date(),
        contactPerson: data.contactPerson || prop.clientName,
        reason: data.reason || data.notes || 'Declined',
        notes: data.notes || '',
      };
    }

    if (newStatus === 'Cancelled') {
      prop.isArchived = true;
    }

    prop.history.push({
      action: `Status Changed to ${newStatus}`,
      performedBy: userId,
      performedByName: userName,
      details: `Status transitioned from ${previousStatus} to ${newStatus}. Notes: ${data.notes || data.reason || 'N/A'}`,
      timestamp: new Date(),
    });

    await prop.save();

    // Log Activity
    await Activity.create({
      type: 'Status Change',
      lead: prop.lead,
      client: prop.client,
      user: userId,
      userName,
      title: `${prop.documentType} ${prop.proposalNumber} Status: ${newStatus}`,
      notes: `Status changed from ${previousStatus} to ${newStatus}. ${data.reason ? `Reason: ${data.reason}` : ''}`,
      outcome: newStatus,
    });

    return this.getProposalDetails(prop._id, user);
  }

  static async recordProposalClientResponse(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id);
    if (!prop) throw createNotFoundError('Commercial document not found');
    if (!this.canAccessOwnedDoc(prop, user, ['createdBy'])) {
      throw createForbiddenError('Access denied: you do not have permission to record client response on this document');
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    let respStatus = data.status || 'Awaiting Response';
    if (respStatus === 'Approved') respStatus = 'Accepted';
    if (respStatus === 'Declined') respStatus = 'Rejected';
    if (respStatus === 'Revision Requested') respStatus = 'Changes Requested';

    prop.clientResponse = {
      status: respStatus,
      responseDate: new Date(),
      contactPerson: data.contactPerson || prop.clientName,
      reason: data.reason || data.notes || '',
      notes: data.notes || '',
    };

    if (respStatus === 'Accepted') {
      prop.status = 'Accepted';
    } else if (respStatus === 'Rejected') {
      prop.status = 'Rejected';
    } else if (respStatus === 'Changes Requested') {
      prop.status = 'Revision Requested';
    }

    prop.history.push({
      action: 'Client Response Recorded',
      performedBy: userId,
      performedByName: userName,
      details: `Client response: ${respStatus}. Contact: ${data.contactPerson || 'Client'}. Reason/Notes: ${data.reason || data.notes || 'None'}`,
      timestamp: new Date(),
    });

    await prop.save();

    // Log Activity
    await Activity.create({
      type: 'Follow-up',
      lead: prop.lead,
      client: prop.client,
      user: userId,
      userName,
      title: `Client Response on ${prop.proposalNumber}: ${respStatus}`,
      notes: `Response: ${respStatus}. Feedback: ${data.notes || data.reason || 'N/A'}`,
      outcome: respStatus,
    });

    return this.getProposalDetails(prop._id, user);
  }

  static async duplicateProposal(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id);
    if (!prop) throw createNotFoundError('Commercial document not found');

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    const year = new Date().getFullYear();
    const count = await Proposal.countDocuments({ documentType: prop.documentType });
    const prefix = prop.documentType === 'Quotation' ? 'QT' : 'PROP';
    const number = `${prefix}-${year}-${String(1001 + count).padStart(4, '0')}`;

    const duplicate = new Proposal({
      proposalNumber: number,
      documentType: prop.documentType,
      version: 1,
      title: `Copy of ${prop.title}`,
      lead: prop.lead,
      client: prop.client,
      deal: prop.deal,
      parentProposal: prop.parentProposal,
      clientName: prop.clientName,
      clientCompany: prop.clientCompany,
      clientEmail: prop.clientEmail,
      clientPhone: prop.clientPhone,
      clientAddress: prop.clientAddress,
      clientGstin: prop.clientGstin,
      items: prop.items.map((it) => ({
        name: it.name,
        description: it.description,
        qty: it.qty,
        unit: it.unit || 'Unit',
        rate: it.rate,
        discount: it.discount,
        taxRate: it.taxRate,
        taxAmount: it.taxAmount,
        amount: it.amount,
      })),
      discount: prop.discount,
      taxType: prop.taxType,
      proposalDate: new Date(),
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      commercialTerms: prop.commercialTerms ? prop.commercialTerms.toObject() : {},
      status: 'Draft',
      isArchived: false,
      createdBy: userId,
      createdByName: userName,
      history: [
        {
          action: 'Document Duplicated',
          performedBy: userId,
          performedByName: userName,
          details: `Duplicated from ${prop.proposalNumber} (v${prop.version})`,
          timestamp: new Date(),
        },
      ],
    });

    await duplicate.save();

    // Log Activity
    await Activity.create({
      type: 'Note',
      lead: duplicate.lead,
      client: duplicate.client,
      user: userId,
      userName,
      title: `${duplicate.documentType} Duplicated: ${duplicate.proposalNumber}`,
      notes: `Duplicated from ${prop.proposalNumber}. Total: ₹${duplicate.total}`,
    });

    return this.getProposalDetails(duplicate._id, user);
  }

  static async deleteProposal(id, user, { permanent = false } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id);
    if (!prop) throw createNotFoundError('Commercial document not found');

    const userId = user.userId || user._id;
    const isOwner = String(prop.createdBy) === String(userId);
    if (!isOwner && !this.isBDManager(user)) {
      throw createForbiddenError('You do not have permission to delete this commercial document');
    }

    if (permanent) {
      await Proposal.findByIdAndDelete(id);
      return { deleted: true, permanent: true, documentId: id, proposalNumber: prop.proposalNumber };
    }

    prop.isArchived = true;
    prop.status = 'Cancelled';
    prop.history.push({
      action: 'Document Archived',
      performedBy: userId,
      performedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User',
      details: 'Commercial document archived/cancelled',
      timestamp: new Date(),
    });
    await prop.save();

    return { deleted: true, permanent: false, documentId: id, proposalNumber: prop.proposalNumber, message: 'Document archived successfully' };
  }

  static async convertProposalToInvoice(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid document ID');
    const prop = await Proposal.findById(id)
      .populate('client', 'name company email phone gstin address')
      .populate('deal', 'dealId finalValue project');
    if (!prop) throw createNotFoundError('Commercial document not found');
    if (!this.canAccessOwnedDoc(prop, user, ['createdBy'])) {
      throw createForbiddenError('Access denied: you do not have permission to convert this document to an invoice');
    }

    const userId = user.userId || user._id;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'User';

    // Create a linked Finance Invoice in MongoDB Atlas if not already converted
    let invoiceDoc = null;
    if (prop.convertedInvoice) {
      invoiceDoc = await Invoice.findById(prop.convertedInvoice);
    }

    if (!invoiceDoc) {
      const clientDoc = prop.client;
      const invoiceNumber = await this.generateUniqueInvoiceNumber();

      const subtotal = Number(prop.taxableAmount || prop.subtotal || prop.total || 0);
      const isInterState = prop.taxType === 'INTER_STATE';
      const cgst = isInterState ? 0 : Number(prop.cgst || 0);
      const sgst = isInterState ? 0 : Number(prop.sgst || 0);
      const igst = isInterState ? Number(prop.igst || prop.tax || 0) : 0;
      const totalTax = Number(prop.tax || (cgst + sgst + igst));
      const discount = Number(prop.discount || 0);
      const total = Number(prop.total || Math.max(0, subtotal + totalTax - discount));

      const mappedItems = (prop.items || []).map((it) => ({
        name: it.name || it.description || 'Service Item',
        description: it.description || it.name || '',
        qty: Math.max(0, Number(it.qty) || 1),
        unit: it.unit || 'Unit',
        rate: Math.max(0, Number(it.rate) || 0),
        discount: Math.max(0, Number(it.discount) || 0),
        taxRate: Math.max(0, Number(it.taxRate) ?? 18),
        taxAmount: Math.max(0, Number(it.taxAmount) || 0),
        amount: Math.max(0, Number(it.amount) || 0),
      }));

      invoiceDoc = await Invoice.create({
        user: userId,
        invoiceNumber,
        clientName: prop.clientCompany || prop.clientName || clientDoc?.company || clientDoc?.name || 'Client',
        client: prop.client?._id || prop.client || null,
        project: prop.project || prop.deal?.project || null,
        proposal: prop._id,
        mobileNo: prop.clientPhone || clientDoc?.phone || '',
        email: prop.clientEmail || clientDoc?.email || '',
        gstin: prop.clientGstin || clientDoc?.gstin || '',
        address: prop.clientAddress || clientDoc?.address || '',
        issueDate: new Date(),
        dueDate: prop.validUntil && new Date(prop.validUntil) > new Date()
          ? new Date(prop.validUntil)
          : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        amount: subtotal,
        subtotal,
        discount,
        taxType: isInterState ? 'IGST' : 'GST',
        cgst,
        sgst,
        igst,
        totalTax,
        total,
        currency: prop.currency || 'INR',
        status: 'Draft',
        paymentTerms: prop.commercialTerms?.paymentTerms || 'Net 15',
        description: `Generated from ${prop.documentType} ${prop.proposalNumber}: ${prop.title}`,
        items: mappedItems,
      });

      prop.convertedInvoice = invoiceDoc._id;

      // Link invoice back to Deal if connected
      if (prop.deal?._id || prop.deal) {
        const dealId = prop.deal?._id || prop.deal;
        await Deal.findByIdAndUpdate(dealId, { $set: { invoice: invoiceDoc._id } });
      }
    }

    prop.status = 'Converted to Invoice';
    prop.history.push({
      action: 'Converted to Invoice',
      performedBy: userId,
      performedByName: userName,
      details: `Linked to Finance Invoice ${invoiceDoc.invoiceNumber} by ${userName}`,
      timestamp: new Date(),
    });
    await prop.save();

    // Log Activity
    await Activity.create({
      type: 'Proposal',
      lead: prop.lead,
      client: prop.client?._id || prop.client || null,
      deal: prop.deal?._id || prop.deal || null,
      user: userId,
      userName,
      title: `${prop.documentType} ${prop.proposalNumber} Converted to Invoice (${invoiceDoc.invoiceNumber})`,
      notes: `Finance Invoice ${invoiceDoc.invoiceNumber} created. Total: ₹${invoiceDoc.total}`,
      outcome: 'Converted',
    });

    return this.getProposalDetails(prop._id, user);
  }

  // ─────────────────────────────────────────────────────────────
  // 8. NEGOTIATION TRACKING & WON/LOST WORKFLOW
  // ─────────────────────────────────────────────────────────────
  static async recordNegotiation(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(id);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update negotiation on this lead');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const requestedDiscount = Number(data.discount) || 0;
    const revisedAmount = Number(data.revisedAmount) || (lead.estimatedValue - requestedDiscount);

    lead.status = 'Negotiation';
    lead.history.push({
      action: 'Negotiation Round',
      performedBy: user.userId,
      performedByName: userName,
      details: `Negotiation: Original: ₹${lead.estimatedValue}, Revised: ₹${revisedAmount}, Discount: ₹${requestedDiscount}. Terms: ${data.terms || 'N/A'}. Client Response: ${data.clientResponse || 'In discussion'}`,
      timestamp: new Date(),
    });

    if (revisedAmount > 0) {
      lead.estimatedValue = revisedAmount;
    }
    await lead.save();

    // If discount approval is needed (> 10% or > 50000)
    if (requestedDiscount > 50000) {
      const superAdmins = await User.find({ role: 'super_admin' });
      for (const sa of superAdmins) {
        await Notification.create({
          recipient: sa._id,
          title: 'Discount Approval Required',
          message: `${userName} requested a discount of ₹${requestedDiscount} on lead ${lead.leadCode} (${lead.company})`,
          type: 'Warning',
        });
      }
    }

    await Activity.create({
      type: 'Negotiation',
      lead: lead._id,
      user: user.userId,
      userName,
      title: 'Commercial Negotiation Round',
      notes: `Discussed amount: ₹${revisedAmount}. Discount: ₹${requestedDiscount}. Client feedback: ${data.notes || data.clientResponse || 'Under review'}`,
      outcome: data.outcome || 'In Progress',
      nextAction: data.nextAction || 'Follow up on revised proposal',
      nextFollowUpDate: data.nextFollowUpDate || null,
    });

    return lead;
  }

  static async markWon(id, wonData, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(id);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to close this lead');
    }

    const finalValue = Number(wonData.finalValue) || Number(wonData.finalDealValue) || Number(wonData.dealValue) || lead.dealValue || lead.estimatedValue || 0;
    if (finalValue <= 0) throw createValidationError('Final deal value must be greater than 0');

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    // 1. Create or Find Client
    let client = null;
    if (lead.convertedClient) {
      client = await Client.findById(lead.convertedClient);
    }
    if (!client) {
      // Check if client with same email or company exists
      const clientQuery = lead.company ? { $or: [{ email: lead.email }, { company: lead.company }] } : { email: lead.email };
      client = await Client.findOne(clientQuery);
      if (!client) {
        const cCount = await Client.countDocuments();
        client = await Client.create({
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
          alternatePhone: lead.whatsApp || '',
          whatsApp: lead.whatsApp || lead.phone || '',
          company: lead.company || lead.name,
          website: lead.website || '',
          industry: lead.industry || 'Technology & IT',
          companySize: lead.companySize || '',
          address: lead.location || '',
          status: 'Active',
          health: 'Healthy',
          priority: lead.priority || 'Medium',
          clientType: 'Converted Lead',
          clientCode: `CL-${1000 + cCount + 1}`,
          sourceLead: lead._id,
          source: lead.source || 'Direct',
          convertedFrom: lead.leadCode || 'Lead Won',
          initialRequirement: lead.requirement || '',
          previousDiscussion: lead.notes || '',
          contactPerson: lead.contactPerson || lead.name,
          designation: lead.designation || '',
          owner: lead.owner || user.userId,
          paymentTerms: 30,
          dealValue: finalValue,
          lastContact: new Date(),
          services: lead.interestedService ? [lead.interestedService] : ['Core IT Services'],
          activeSubscriptions: lead.interestedService ? [{
            name: lead.interestedService,
            category: 'Contracted Services',
            startDate: new Date(),
            status: 'Active',
            value: finalValue,
            notes: `Converted from lead ${lead.leadCode}`,
          }] : [],
        });
      } else {
        client.dealValue = (client.dealValue || 0) + finalValue;
        if (lead.interestedService && !client.services.includes(lead.interestedService)) {
          client.services.push(lead.interestedService);
          client.activeSubscriptions.push({
            name: lead.interestedService,
            category: 'Contracted Services',
            startDate: new Date(),
            status: 'Active',
            value: finalValue,
            notes: `Added on deal won from lead ${lead.leadCode}`,
          });
        }
        client.lastContact = new Date();
      }
    }

    // 2. Create Deal Record
    const dealCount = await Deal.countDocuments();
    const dealId = `DEAL-${new Date().getFullYear()}-${String(1001 + dealCount).padStart(4, '0')}`;

    const deal = await Deal.create({
      dealId,
      title: wonData.title || `Deal for ${client.company || lead.company}`,
      lead: lead._id,
      client: client._id,
      company: client.company || lead.company || '',
      service: lead.interestedService || 'Core IT Services',
      proposal: wonData.proposalId || wonData.proposal || null,
      finalValue,
      currency: 'INR',
      probability: 100,
      stage: 'Won',
      services: wonData.services || [{ name: lead.interestedService || lead.requirement || 'Core IT Services', amount: finalValue, qty: 1, rate: finalValue }],
      paymentTerms: wonData.paymentTerms || '50% Advance, 50% on Final Delivery & Acceptance',
      expectedStartDate: wonData.expectedStartDate || new Date(),
      requirements: lead.requirement,
      scopeOfWork: wonData.scopeOfWork || lead.notes,
      specialCommitments: wonData.specialCommitments || '',
      notes: wonData.notes || '',
      status: 'Won',
      owner: lead.owner || user.userId,
      ownerName: userName,
    });

    // 3. Update Client with deal
    client.deals = client.deals || [];
    client.deals.push(deal._id);
    await client.save();

    // 4. Update Lead
    lead.status = 'Won';
    lead.wonAt = new Date();
    lead.dealValue = finalValue;
    lead.convertedClient = client._id;
    lead.convertedDeal = deal._id;
    lead.history.push({
      action: 'Deal Won',
      performedBy: user.userId,
      performedByName: userName,
      details: `Deal ${dealId} won! Final contract value: ₹${finalValue}. Converted to Client ${client.clientCode}.`,
      timestamp: new Date(),
    });
    await lead.save();

    // 5. Notify Super Admin and Team
    const adminRecipients = await User.find({ role: { $in: ['admin', 'super_admin'] } });
    for (const admin of adminRecipients) {
      await Notification.create({
        recipient: admin._id,
        title: '🎉 New Deal Won!',
        message: `${userName} just closed deal ${dealId} for ${client.company || client.name} worth ₹${finalValue}!`,
        type: 'Success',
      });
    }

    // 6. Log Activity
    await Activity.create({
      type: 'Deal Won',
      lead: lead._id,
      client: client._id,
      deal: deal._id,
      user: user.userId,
      userName,
      title: `Deal Won: ₹${finalValue}`,
      notes: `Deal closed successfully. Contract: ${dealId}. Commercial handover initiated.`,
      outcome: 'Won',
    });

    return { lead, client, deal };
  }

  static async markLost(id, { lostReason, lostNotes }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');
    if (!lostReason) throw createValidationError('Lost reason is required when marking a lead as Lost');

    const lead = await Lead.findById(id);
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to close this lead');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    lead.status = 'Lost';
    lead.lostReason = lostReason;
    lead.lostNotes = lostNotes || '';
    lead.lostAt = new Date();
    lead.history.push({
      action: 'Deal Lost',
      performedBy: user.userId,
      performedByName: userName,
      details: `Opportunity marked as Lost. Reason: ${lostReason}. Notes: ${lostNotes || 'None'}`,
      timestamp: new Date(),
    });

    await lead.save();

    await Activity.create({
      type: 'Deal Lost',
      lead: lead._id,
      user: user.userId,
      userName,
      title: `Opportunity Lost: ${lostReason}`,
      notes: lostNotes || `Opportunity dropped. Reason: ${lostReason}`,
      outcome: 'Lost',
    });

    return lead;
  }

  // ─────────────────────────────────────────────────────────────
  // 9. COMMERCIAL HANDOVER TO PROJECT MANAGEMENT & FINANCE
  // ─────────────────────────────────────────────────────────────
  static handoverScope(user) {
    if (this.isBDManager(user)) return { isArchived: { $ne: true } };
    const uid = this.userObjectId(user);
    if (!uid) return { _id: null };
    return {
      isArchived: { $ne: true },
      $or: [{ bdOwner: uid }, { projectManager: uid }, { financeOwner: uid }],
    };
  }

  static async getHandoverMetrics(query = {}, user) {
    const filter = this.handoverScope(user);
    const [
      totalHandovers,
      drafts,
      pendingReview,
      changesRequested,
      accepted,
      valueAgg,
      liveProjectsCount,
      liveInvoicesCount,
    ] = await Promise.all([
      Handover.countDocuments(filter),
      Handover.countDocuments({ ...filter, status: 'Draft' }),
      Handover.countDocuments({ ...filter, status: { $in: ['Submitted', 'Under Review', 'Resubmitted'] } }),
      Handover.countDocuments({ ...filter, status: 'Changes Requested' }),
      Handover.countDocuments({ ...filter, status: { $in: ['Accepted', 'Completed'] } }),
      Handover.aggregate([
        { $match: filter },
        { $group: { _id: null, totalValue: { $sum: '$finalAmount' } } },
      ]),
      Handover.countDocuments({ ...filter, project: { $ne: null } }),
      Handover.countDocuments({ ...filter, invoice: { $ne: null } }),
    ]);

    return {
      totalHandovers,
      drafts,
      pendingReview,
      changesRequested,
      accepted,
      totalCommercialValue: valueAgg[0]?.totalValue || 0,
      liveProjectsCount,
      liveInvoicesCount,
    };
  }

  static async getHandoverEligibleDeals(user) {
    const dealScope = this.dealScope(user);
    const wonDeals = await Deal.find({
      ...dealScope,
      $or: [{ stage: 'Won' }, { status: 'Won' }, { status: 'In Handover' }, { status: 'Handover Accepted' }],
      isArchived: { $ne: true },
    })
      .populate('client', 'name company email phone gstin address city clientCode contactPerson')
      .populate('lead', 'leadCode name company contactPerson phone email requirement notes')
      .populate('proposal', 'proposalNumber title totalAmount grandTotal status scopeOfWork terms')
      .populate('owner', 'firstName lastName email department designation')
      .sort({ updatedAt: -1 })
      .lean();

    const existingHandovers = await Handover.find({
      isArchived: { $ne: true },
      status: { $nin: ['Rejected', 'Archived'] },
    }).select('deal handoverId status projectName').lean();

    const handoverMap = new Map();
    existingHandovers.forEach((h) => {
      if (h.deal) handoverMap.set(String(h.deal), h);
    });

    return wonDeals.map((deal) => {
      const activeHandover = handoverMap.get(String(deal._id));
      return {
        ...deal,
        hasActiveHandover: Boolean(activeHandover),
        existingHandoverId: activeHandover?.handoverId || null,
        existingHandoverStatus: activeHandover?.status || null,
      };
    });
  }

  static async listHandovers(query = {}, user) {
    const { status, search, startDate, endDate, page = 1, limit = 20, sort = '-createdAt' } = query;
    const filter = this.handoverScope(user);
    if (query.includeArchived === 'true') {
      delete filter.isArchived;
    }

    if (status && status !== 'all' && status !== 'All') {
      if (status === 'Pending Review' || status === 'pending_review') {
        filter.status = { $in: ['Submitted', 'Under Review', 'Resubmitted'] };
      } else if (status === 'Under Review') {
        filter.status = { $in: ['Under Review', 'Resubmitted'] };
      } else if (status === 'Accepted') {
        filter.status = { $in: ['Accepted', 'Completed'] };
      } else {
        filter.status = status;
      }
    }

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    if (search && search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q, 'i');
      const [matchingDeals, matchingClients] = await Promise.all([
        Deal.find({ $or: [{ dealId: regex }, { title: regex }] }).select('_id'),
        Client.find({ $or: [{ name: regex }, { company: regex }] }).select('_id'),
      ]);
      const searchCond = {
        $or: [
          { handoverId: regex },
          { projectName: regex },
          { projectManagerName: regex },
          { financeOwnerName: regex },
          { deal: { $in: matchingDeals.map((d) => d._id) } },
          { client: { $in: matchingClients.map((c) => c._id) } },
        ],
      };
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, searchCond];
        delete filter.$or;
      } else {
        filter.$or = searchCond.$or;
      }
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [total, handovers] = await Promise.all([
      Handover.countDocuments(filter),
      Handover.find(filter)
        .populate('deal', 'dealId title finalValue value stage status paymentTerms proposal')
        .populate('client', 'name company email phone clientCode contactPerson gstin address')
        .populate('lead', 'leadCode name company contactPerson requirement')
        .populate('proposal', 'proposalNumber title total status')
        .populate('projectManager', 'firstName lastName email department designation')
        .populate('financeOwner', 'firstName lastName email department designation')
        .populate('bdOwner', 'firstName lastName email department designation')
        .populate('reviewedBy', 'firstName lastName email')
        .populate('project', 'name category status budget startDate dueDate')
        .populate('invoice', 'invoiceNumber total amount subtotal status')
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    return {
      handovers,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  static async getHandover(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Handover ID');

    const handover = await Handover.findById(id)
      .populate('deal')
      .populate('client')
      .populate('lead')
      .populate('proposal')
      .populate('projectManager', 'firstName lastName email designation department')
      .populate('financeOwner', 'firstName lastName email designation department')
      .populate('bdOwner', 'firstName lastName email designation department')
      .populate('reviewedBy', 'firstName lastName email')
      .populate('project')
      .populate('invoice')
      .populate('history.performedBy', 'firstName lastName email')
      .lean();

    if (!handover || handover.isArchived) throw createNotFoundError('Commercial handover not found');
    if (!this.canAccessOwnedDoc(handover, user, ['bdOwner', 'projectManager', 'financeOwner'])) {
      throw createForbiddenError('Access denied: you do not have permission to view this handover');
    }
    return handover;
  }

  static async createHandover(data, user) {
    if (!data.dealId && !data.deal) throw createValidationError('Deal reference is required');
    const dealId = data.dealId || data.deal;

    const deal = await Deal.findById(dealId).populate('client').populate('lead').populate('proposal');
    if (!deal) throw createNotFoundError('Referenced Won Deal not found');
    if (!this.canAccessOwnedDoc(deal, user)) {
      throw createForbiddenError('Access denied: you do not have permission to initiate handover for this deal');
    }

    const existing = await Handover.findOne({
      deal: deal._id,
      isArchived: { $ne: true },
      status: { $nin: ['Rejected', 'Archived'] },
    });
    if (existing) {
      throw createValidationError(`An active commercial handover (${existing.handoverId}) already exists for this deal.`);
    }

    const userId = user.userId || user._id;
    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || user?.email || 'BD Team';
    const count = await Handover.countDocuments();
    const handoverId = `HO-${new Date().getFullYear()}-${String(1001 + count).padStart(4, '0')}`;

    const initialStatus = data.status === 'Draft' && data.isSubmit !== true ? 'Draft' : 'Submitted';
    const isSubmitted = initialStatus === 'Submitted';

    let pmName = data.projectManagerName || '';
    if (data.projectManager && mongoose.Types.ObjectId.isValid(data.projectManager)) {
      const pmUser = await User.findById(data.projectManager).select('firstName lastName name');
      if (pmUser) pmName = `${pmUser.firstName || ''} ${pmUser.lastName || ''}`.trim() || pmUser.name;
    }

    let finName = data.financeOwnerName || '';
    if (data.financeOwner && mongoose.Types.ObjectId.isValid(data.financeOwner)) {
      const finUser = await User.findById(data.financeOwner).select('firstName lastName name');
      if (finUser) finName = `${finUser.firstName || ''} ${finUser.lastName || ''}`.trim() || finUser.name;
    }

    const handover = new Handover({
      handoverId,
      deal: deal._id,
      client: deal.client?._id || data.client || deal.client,
      lead: deal.lead?._id || data.lead || null,
      proposal: deal.proposal?._id || deal.proposal || data.proposal || null,
      projectName: data.projectName || deal.title || `${deal.client?.company || deal.client?.name || 'Client'} - Project Execution`,
      finalAmount: Number(data.finalAmount || data.finalValue || deal.finalValue || deal.value || 0),
      currency: data.currency || deal.currency || 'INR',
      scopeOfWork: data.scopeOfWork || deal.scopeOfWork || deal.lead?.requirement || '',
      requirements: data.requirements || deal.requirements || '',
      deliverables: Array.isArray(data.deliverables) ? data.deliverables.join(', ') : (data.deliverables || ''),
      timeline: data.timeline || '6-8 weeks',
      startDate: data.startDate ? new Date(data.startDate) : (deal.expectedStartDate || new Date()),
      targetDeliveryDate: data.targetDeliveryDate ? new Date(data.targetDeliveryDate) : (deal.expectedEndDate || new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)),
      paymentTerms: data.paymentTerms || deal.paymentTerms || '50% Advance, 50% on Delivery',
      specialCommitments: Array.isArray(data.specialCommitments)
        ? data.specialCommitments.join(', ')
        : (data.specialCommitments || deal.specialCommitments || ''),
      bdNotes: data.bdNotes || data.internalNotes || '',
      bdOwner: deal.owner || userId,
      bdOwnerName: userName,
      projectManager: data.projectManager && mongoose.Types.ObjectId.isValid(data.projectManager) ? data.projectManager : null,
      projectManagerName: pmName,
      financeOwner: data.financeOwner && mongoose.Types.ObjectId.isValid(data.financeOwner) ? data.financeOwner : null,
      financeOwnerName: finName,
      submittedAt: isSubmitted ? new Date() : null,
      advancePayment: Number(data.advancePayment || 0),
      poNumber: data.poNumber || '',
      dependencies: data.dependencies || '',
      risks: data.risks || '',
      exclusions: data.exclusions || '',
      clientBillingDetails: data.clientBillingDetails || '',
      invoicePrerequisites: data.invoicePrerequisites || '',
      billingMilestones: data.billingMilestones || '',
      readinessChecklist: data.readinessChecklist || {
        commercialScopeConfirmed: Boolean(data.scopeOfWork || deal.scopeOfWork),
        deliverablesDocumented: Boolean(data.deliverables),
        proposalVerified: Boolean(deal.proposal),
        projectOwnerAssigned: Boolean(data.projectManager),
        financeOwnerAssigned: Boolean(data.financeOwner),
        paymentTermsConfirmed: Boolean(data.paymentTerms || deal.paymentTerms),
        billingInfoVerified: Boolean(data.clientBillingDetails || deal.client?.gstin),
        documentsAttached: false,
        risksRecorded: Boolean(data.risks),
      },
      status: initialStatus,
      history: [
        {
          action: isSubmitted ? 'Submitted Handover' : 'Created Draft',
          fromStatus: '',
          toStatus: initialStatus,
          performedBy: userId,
          performedByName: userName,
          note: isSubmitted ? 'Handover created and submitted for PM/Finance review' : 'Handover draft created',
          timestamp: new Date(),
        },
      ],
    });

    await handover.save();

    deal.handover = handover._id;
    if (isSubmitted) {
      deal.status = 'In Handover';
    }
    await deal.save();

    if (isSubmitted) {
      const reviewUsers = await User.find({
        isActive: true,
        $or: [
          { role: { $in: ['admin', 'super_admin'] } },
          { department: { $in: ['Finance', 'Tech', 'IT'] } },
        ],
      }).select('_id').limit(15);

      for (const rUser of reviewUsers) {
        await Notification.create({
          recipient: rUser._id,
          title: 'Commercial Handover Review Required',
          message: `Commercial Handover ${handoverId} for ${handover.projectName} has been submitted for review.`,
          type: 'Warning',
        });
      }
    }

    return this.getHandover(handover._id, user);
  }

  static async updateHandover(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Handover ID');
    const handover = await Handover.findById(id);
    if (!handover || handover.isArchived) throw createNotFoundError('Handover not found');
    if (!this.canAccessOwnedDoc(handover, user, ['bdOwner', 'projectManager', 'financeOwner'])) {
      throw createForbiddenError('Access denied: you do not have permission to update this handover');
    }

    const userId = user.userId || user._id;
    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || user?.email || 'User';

    const isSubmitting = data.isSubmit === true;
    const prevStatus = handover.status;
    let nextStatus = prevStatus;

    if (isSubmitting && (prevStatus === 'Draft' || prevStatus === 'Changes Requested')) {
      nextStatus = prevStatus === 'Changes Requested' ? 'Resubmitted' : 'Submitted';
      handover.submittedAt = new Date();
    }

    const updatable = [
      'projectName', 'currency', 'scopeOfWork', 'deliverables', 'requirements',
      'timeline', 'paymentTerms', 'specialCommitments', 'bdNotes', 'poNumber',
      'dependencies', 'risks', 'exclusions', 'clientBillingDetails',
      'invoicePrerequisites', 'billingMilestones',
    ];
    updatable.forEach((f) => {
      if (data[f] !== undefined) handover[f] = data[f];
    });
    if (data.finalAmount !== undefined) handover.finalAmount = Number(data.finalAmount);
    if (data.advancePayment !== undefined) handover.advancePayment = Number(data.advancePayment);
    if (data.startDate !== undefined) handover.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.targetDeliveryDate !== undefined) handover.targetDeliveryDate = data.targetDeliveryDate ? new Date(data.targetDeliveryDate) : null;

    if (data.projectManager !== undefined) {
      handover.projectManager = data.projectManager && mongoose.Types.ObjectId.isValid(data.projectManager) ? data.projectManager : null;
      if (handover.projectManager) {
        const pmUser = await User.findById(handover.projectManager).select('firstName lastName name');
        handover.projectManagerName = pmUser ? `${pmUser.firstName || ''} ${pmUser.lastName || ''}`.trim() || pmUser.name : '';
      } else {
        handover.projectManagerName = '';
      }
    }

    if (data.financeOwner !== undefined) {
      handover.financeOwner = data.financeOwner && mongoose.Types.ObjectId.isValid(data.financeOwner) ? data.financeOwner : null;
      if (handover.financeOwner) {
        const finUser = await User.findById(handover.financeOwner).select('firstName lastName name');
        handover.financeOwnerName = finUser ? `${finUser.firstName || ''} ${finUser.lastName || ''}`.trim() || finUser.name : '';
      } else {
        handover.financeOwnerName = '';
      }
    }

    if (data.readinessChecklist) {
      handover.readinessChecklist = {
        ...(handover.readinessChecklist?.toObject ? handover.readinessChecklist.toObject() : (handover.readinessChecklist || {})),
        ...data.readinessChecklist,
      };
    }

    if (nextStatus !== prevStatus) {
      handover.status = nextStatus;
      handover.history.push({
        action: `${nextStatus} Handover`,
        fromStatus: prevStatus,
        toStatus: nextStatus,
        performedBy: userId,
        performedByName: userName,
        note: data.notes || 'Handover submitted for review',
        timestamp: new Date(),
      });
    } else {
      handover.history.push({
        action: 'Updated Handover',
        fromStatus: prevStatus,
        toStatus: prevStatus,
        performedBy: userId,
        performedByName: userName,
        note: data.notes || 'Handover details updated',
        timestamp: new Date(),
      });
    }

    await handover.save();
    return this.getHandover(id, user);
  }

  static async updateHandoverStatus(id, { status, targetStatus, note, reason, reviewNotes }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Handover ID');
    const handover = await Handover.findById(id).populate('deal').populate('client');
    if (!handover || handover.isArchived) throw createNotFoundError('Handover not found');
    if (!this.canAccessOwnedDoc(handover, user, ['bdOwner', 'projectManager', 'financeOwner'])) {
      throw createForbiddenError('Access denied: you do not have permission to update this handover');
    }

    const nextStatus = status || targetStatus;
    if (!nextStatus) throw createValidationError('Target status is required');

    // Review decisions (Accepted/Rejected/Changes Requested) require BD Manager, Admin, or assigned PM/Finance reviewer
    const userId = user.userId || user._id;
    const isReviewer = this.isBDManager(user) || String(handover.projectManager) === String(userId) || String(handover.financeOwner) === String(userId);
    if (['Accepted', 'Rejected', 'Under Review', 'Changes Requested', 'Completed'].includes(nextStatus) && !isReviewer) {
      throw createForbiddenError('Only BD Head/Manager, Admin, or assigned PM/Finance Reviewer can review or accept handovers');
    }

    const validTransitions = {
      Draft: ['Submitted', 'Archived'],
      Submitted: ['Under Review', 'Changes Requested', 'Accepted', 'Rejected'],
      'Under Review': ['Accepted', 'Changes Requested', 'Rejected'],
      'Changes Requested': ['Submitted', 'Resubmitted', 'Draft'],
      Resubmitted: ['Under Review', 'Accepted', 'Changes Requested', 'Rejected'],
      Accepted: ['Completed', 'Archived'],
      Rejected: ['Draft', 'Archived'],
    };

    const allowed = validTransitions[handover.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw createValidationError(`Cannot transition handover from "${handover.status}" to "${nextStatus}". Allowed: ${allowed.join(', ')}`);
    }

    const finalNote = reviewNotes || note || reason || '';
    if (nextStatus === 'Changes Requested' && !finalNote.trim()) {
      throw createValidationError('A note or reason is required when requesting changes.');
    }

    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || user?.email || 'Reviewer';
    const prevStatus = handover.status;
    handover.status = nextStatus;

    if (nextStatus === 'Submitted' || nextStatus === 'Resubmitted') {
      handover.submittedAt = new Date();
      if (handover.deal) {
        await Deal.findByIdAndUpdate(handover.deal._id || handover.deal, { $set: { status: 'In Handover', handover: handover._id } });
      }
    }

    if (['Accepted', 'Rejected', 'Changes Requested', 'Under Review'].includes(nextStatus)) {
      handover.reviewedBy = userId;
      handover.reviewedByName = userName;
      handover.reviewedAt = new Date();
      if (finalNote) handover.reviewNotes = finalNote;
    }

    if (nextStatus === 'Accepted') {
      await this.integrateAcceptedHandover(handover, user);
    }

    handover.history.push({
      action: `Status changed to ${nextStatus}`,
      fromStatus: prevStatus,
      toStatus: nextStatus,
      performedBy: userId,
      performedByName: userName,
      note: finalNote || `Status updated to ${nextStatus}`,
      timestamp: new Date(),
    });

    await handover.save();
    return this.getHandover(id, user);
  }

  static async reviewHandover(id, { status, reviewNotes, note, reason }, user) {
    return this.updateHandoverStatus(id, { status, reviewNotes, note, reason }, user);
  }

  static async integrateAcceptedHandover(handover, user) {
    const userId = user?.userId || user?._id || handover.bdOwner;

    // 1. Create linked Project if missing
    if (!handover.project) {
      const newProject = await Project.create({
        name: handover.projectName || 'Commercial Handover Project',
        description: `${handover.scopeOfWork || ''}${handover.deliverables ? `\n\nDeliverables:\n${handover.deliverables}` : ''}`.trim() || 'Automated project created from Commercial Handover',
        scope: handover.scopeOfWork || '',
        category: 'Tech',
        status: 'Active',
        startDate: handover.startDate || new Date(),
        dueDate: handover.targetDeliveryDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        owner: handover.projectManager || handover.bdOwner || userId,
        clientId: handover.client?._id || handover.client || null,
        deal: handover.deal?._id || handover.deal || null,
        handover: handover._id,
        department: 'PROJECT MANAGEMENT',
        priority: 'High',
        budget: Number(handover.finalAmount || 0),
        actualCost: 0,
      });
      handover.project = newProject._id;
    }

    // 2. Create linked Finance Invoice if missing
    if (!handover.invoice) {
      const clientId = handover.client?._id || handover.client;
      const clientDoc = clientId ? await Client.findById(clientId).select('name company email phone gstin address') : null;
      const invoiceNumber = await this.generateUniqueInvoiceNumber();

      const subtotal = Number(handover.finalAmount || 0);
      const cgst = Math.round(subtotal * 0.09);
      const sgst = Math.round(subtotal * 0.09);
      const totalTax = cgst + sgst;
      const total = subtotal + totalTax;

      const newInvoice = await Invoice.create({
        user: handover.financeOwner || handover.bdOwner || userId,
        invoiceNumber,
        clientName: clientDoc?.company || clientDoc?.name || handover.projectName,
        client: clientId || null,
        project: handover.project || null,
        proposal: handover.proposal?._id || handover.proposal || null,
        mobileNo: clientDoc?.phone || '',
        email: clientDoc?.email || '',
        gstin: clientDoc?.gstin || '',
        address: clientDoc?.address || '',
        issueDate: new Date(),
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        amount: subtotal,
        subtotal,
        discount: 0,
        taxType: 'GST',
        cgst,
        sgst,
        totalTax,
        total,
        currency: handover.currency || 'INR',
        status: 'Draft',
        paymentTerms: handover.paymentTerms || '50% Advance, 50% on Delivery',
        description: `Commercial Invoice for ${handover.projectName} (${handover.handoverId})`,
        items: [
          {
            name: handover.projectName,
            description: handover.scopeOfWork || 'Commercial Deliverables',
            qty: 1,
            unit: 'Package',
            rate: subtotal,
            discount: 0,
            taxRate: 18,
            taxAmount: totalTax,
            amount: subtotal,
          },
        ],
      });
      handover.invoice = newInvoice._id;
    }

    // 3. Back-link Deal with Project, Invoice, Handover & status
    if (handover.deal) {
      const dealId = handover.deal?._id || handover.deal;
      await Deal.findByIdAndUpdate(dealId, {
        $set: {
          project: handover.project,
          invoice: handover.invoice,
          handover: handover._id,
          status: 'Handover Accepted',
        },
      });
    }

    // 4. Notify BD Owner
    if (handover.bdOwner) {
      await Notification.create({
        recipient: handover.bdOwner,
        title: '✅ Handover Accepted!',
        message: `Commercial Handover ${handover.handoverId} has been accepted. Project & Finance Invoice are linked and active.`,
        type: 'Success',
      });
    }
  }

  static async updateHandoverChecklist(id, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Handover ID');
    const handover = await Handover.findById(id);
    if (!handover || handover.isArchived) throw createNotFoundError('Handover not found');
    if (!this.canAccessOwnedDoc(handover, user, ['bdOwner', 'projectManager', 'financeOwner'])) {
      throw createForbiddenError('Access denied: you do not have permission to update this checklist');
    }

    const userId = user.userId || user._id;
    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || user?.email || 'User';
    const patch = data.checklist || data;

    if (patch && typeof patch === 'object') {
      const currentChecklist = handover.readinessChecklist?.toObject
        ? handover.readinessChecklist.toObject()
        : (handover.readinessChecklist || {});
      handover.readinessChecklist = { ...currentChecklist, ...patch };
      handover.history.push({
        action: 'Updated Readiness Checklist',
        fromStatus: handover.status,
        toStatus: handover.status,
        performedBy: userId,
        performedByName: userName,
        note: 'Readiness checklist items updated',
        timestamp: new Date(),
      });
      await handover.save();
    }
    return this.getHandover(id, user);
  }

  static async deleteHandover(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid Handover ID');
    const handover = await Handover.findById(id);
    if (!handover) throw createNotFoundError('Handover not found');
    if (!this.canAccessOwnedDoc(handover, user, ['bdOwner'])) {
      throw createForbiddenError('Access denied: you do not have permission to archive this handover');
    }

    const userId = user.userId || user._id;
    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || user?.email || 'User';

    const prevStatus = handover.status;
    handover.isArchived = true;
    handover.status = 'Archived';
    handover.history.push({
      action: 'Archived Handover',
      fromStatus: prevStatus,
      toStatus: 'Archived',
      performedBy: userId,
      performedByName: userName,
      note: 'Record archived according to retention policy',
      timestamp: new Date(),
    });

    await handover.save();
    return { success: true, message: 'Handover archived successfully', handoverId: handover.handoverId };
  }

  static async createDeal(data, user) {
    if (!data.title && !data.dealName) {
      throw createValidationError('Deal title is required');
    }
    const finalValue = Number(data.finalValue) || Number(data.value) || 0;
    if (finalValue < 0) throw createValidationError('Deal value cannot be negative');

    const dealCount = await Deal.countDocuments();
    const dealId = `DEAL-${new Date().getFullYear()}-${String(1001 + dealCount).padStart(4, '0')}`;
    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'BD User';

    let leadDoc = null;
    if (data.lead && mongoose.Types.ObjectId.isValid(data.lead)) {
      leadDoc = await Lead.findById(data.lead);
    }

    let clientDoc = null;
    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) {
      clientDoc = await Client.findById(data.client);
    }

    const companyName = data.company || clientDoc?.company || clientDoc?.name || leadDoc?.company || leadDoc?.name || '';
    const initialStage = data.stage || 'Identified';

    let initialStatus = 'Opportunity';
    if (initialStage === 'Won') initialStatus = 'Won';
    else if (initialStage === 'Lost') initialStatus = 'Lost';
    else if (data.status) initialStatus = data.status;

    const probVal = data.probability !== undefined
      ? Math.min(100, Math.max(0, Number(data.probability)))
      : (initialStage === 'Won' ? 100 : (initialStage === 'Lost' ? 0 : 50));

    const deal = new Deal({
      dealId,
      title: data.title || data.dealName || `Deal for ${companyName || 'Opportunity'}`,
      lead: leadDoc ? leadDoc._id : (data.lead && mongoose.Types.ObjectId.isValid(data.lead) ? data.lead : null),
      client: clientDoc ? clientDoc._id : (data.client && mongoose.Types.ObjectId.isValid(data.client) ? data.client : (leadDoc?.convertedClient || null)),
      company: companyName,
      service: data.service || data.interestedService || leadDoc?.interestedService || '',
      finalValue: finalValue || (leadDoc?.estimatedValue || 0),
      probability: probVal,
      expectedCloseDate: data.expectedCloseDate ? new Date(data.expectedCloseDate) : (leadDoc?.expectedClosingDate || null),
      expectedStartDate: data.expectedStartDate ? new Date(data.expectedStartDate) : new Date(),
      stage: initialStage,
      status: initialStatus,
      notes: data.notes || '',
      requirements: data.requirements || leadDoc?.requirement || '',
      scopeOfWork: data.scopeOfWork || '',
      paymentTerms: data.paymentTerms || '50% Advance, 50% on Final Delivery & Acceptance',
      owner: (this.isBDManager(user) && data.owner && mongoose.Types.ObjectId.isValid(data.owner))
        ? data.owner
        : (leadDoc?.owner || user?.userId),
      ownerName: userName,
      stageHistory: [
        {
          fromStage: '',
          toStage: initialStage,
          date: new Date(),
          changedBy: user?.userId,
          changedByName: userName,
          note: data.notes || 'Deal created in pipeline',
        },
      ],
    });

    await deal.save();

    if (leadDoc && !leadDoc.convertedDeal) {
      leadDoc.convertedDeal = deal._id;
      leadDoc.history.push({
        action: 'Deal/Opportunity Created',
        performedBy: user?.userId,
        performedByName: userName,
        details: `Opportunity ${deal.dealId} logged with stage: ${deal.stage}, value: ₹${deal.finalValue}`,
        timestamp: new Date(),
      });
      await leadDoc.save();
    }

    await Activity.create({
      type: 'Note',
      lead: deal.lead,
      client: deal.client,
      deal: deal._id,
      user: user?.userId,
      userName,
      title: `Opportunity Created: ${deal.title}`,
      notes: `Deal ${deal.dealId} created with stage: ${deal.stage}, probability: ${deal.probability}%, value: ₹${deal.finalValue}`,
      outcome: 'In Progress',
    });

    return Deal.findById(deal._id)
      .populate('client', 'name company email phone clientCode')
      .populate('lead', 'leadCode name company contactPerson phone email priority status interestedService estimatedValue')
      .populate('owner', 'firstName lastName email department');
  }

  static async getDeal(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid deal ID');
    const scope = this.dealScope(user);
    const deal = await Deal.findOne({ _id: id, ...scope })
      .populate('client', 'name company email phone clientCode contactPerson address')
      .populate('lead', 'leadCode name company contactPerson phone email priority status interestedService estimatedValue source')
      .populate('owner', 'firstName lastName email department')
      .populate('project', 'name status budget')
      .populate('invoice', 'invoiceNumber total status')
      .populate('handover', 'handoverId status')
      .populate('proposal', 'title proposalId grandTotal status');

    if (!deal) throw createNotFoundError('Deal record not found');

    const [activities, handovers, documents] = await Promise.all([
      Activity.find({ deal: id })
        .sort({ createdAt: -1 })
        .populate('user', 'firstName lastName email')
        .populate('client', 'name company')
        .lean(),
      Handover.find({ deal: id })
        .populate('project', 'name status')
        .populate('invoice', 'invoiceNumber total')
        .lean(),
      Proposal.find({ deal: id })
        .select('title proposalId grandTotal status validUntil createdAt')
        .lean(),
    ]);

    return {
      deal,
      activities: activities || [],
      handovers: handovers || [],
      documents: documents || [],
    };
  }

  static async updateDeal(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid deal ID');
    const scope = this.dealScope(user);
    const deal = await Deal.findOne({ _id: id, ...scope });
    if (!deal) throw createNotFoundError('Deal not found or access denied');

    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'BD User';
    const oldStage = deal.stage;

    // Updatable fields
    if (data.title !== undefined && String(data.title).trim()) deal.title = String(data.title).trim();
    if (data.finalValue !== undefined || data.value !== undefined) {
      const val = Number(data.finalValue !== undefined ? data.finalValue : data.value);
      if (!isNaN(val) && val >= 0) deal.finalValue = val;
    }
    if (data.probability !== undefined) {
      const prob = Number(data.probability);
      if (!isNaN(prob) && prob >= 0 && prob <= 100) deal.probability = prob;
    }
    if (data.expectedCloseDate !== undefined) deal.expectedCloseDate = data.expectedCloseDate ? new Date(data.expectedCloseDate) : null;
    if (data.expectedStartDate !== undefined) deal.expectedStartDate = data.expectedStartDate ? new Date(data.expectedStartDate) : null;
    if (data.service !== undefined) deal.service = data.service;
    if (data.company !== undefined) deal.company = data.company;
    if (data.notes !== undefined) deal.notes = data.notes;
    if (data.requirements !== undefined) deal.requirements = data.requirements;
    if (data.scopeOfWork !== undefined) deal.scopeOfWork = data.scopeOfWork;
    if (data.paymentTerms !== undefined) deal.paymentTerms = data.paymentTerms;
    if (data.priority !== undefined) deal.priority = data.priority;
    if (data.source !== undefined) deal.source = data.source;
    if (data.nextAction !== undefined) deal.nextAction = data.nextAction;
    if (data.nextActionDate !== undefined) deal.nextActionDate = data.nextActionDate ? new Date(data.nextActionDate) : null;

    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) deal.client = data.client;
    if (data.owner && mongoose.Types.ObjectId.isValid(data.owner) && this.isBDManager(user)) {
      deal.owner = data.owner;
    }

    // Stage update if specified
    const targetStage = data.stage || data.targetStage;
    if (targetStage && targetStage !== oldStage) {
      deal.stage = targetStage;
      if (targetStage === 'Won') {
        deal.status = 'Won';
      } else if (targetStage === 'Lost') {
        deal.status = 'Lost';
        deal.lostDate = new Date();
        if (data.lostReason) deal.lostReason = data.lostReason;
      } else if (deal.status === 'Won' || deal.status === 'Lost') {
        deal.status = 'Opportunity';
      }

      deal.stageHistory.push({
        fromStage: oldStage,
        toStage: targetStage,
        date: new Date(),
        changedBy: user?.userId,
        changedByName: userName,
        note: data.note || data.stageNote || data.notes || `Stage transitioned from ${oldStage} to ${targetStage}`,
      });

      deal.lastActivityDate = new Date();

      await Activity.create({
        type: 'Note',
        deal: deal._id,
        client: deal.client,
        lead: deal.lead,
        user: user?.userId,
        userName,
        title: `Deal Stage Changed: ${oldStage} → ${targetStage}`,
        notes: data.note || data.stageNote || `Stage updated for deal ${deal.dealId}. New stage: ${targetStage}`,
        outcome: targetStage,
      });
    }

    await deal.save();

    return Deal.findById(deal._id)
      .populate('client', 'name company email phone clientCode')
      .populate('lead', 'leadCode name company contactPerson')
      .populate('owner', 'firstName lastName email department');
  }

  static async deleteDeal(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid deal ID');
    const scope = this.dealScope(user);
    const deal = await Deal.findOne({ _id: id, ...scope });
    if (!deal) throw createNotFoundError('Deal not found or access denied');

    deal.status = 'Closed';
    await deal.save();

    return { success: true, deleted: true, dealId: deal.dealId, id };
  }

  static dealScope(user, query = {}) {
    const isMgr = this.isBDManager(user);
    const scope = {};
    if (!isMgr) {
      const uid = this.userObjectId(user);
      if (uid) {
        scope.$or = [{ owner: uid }, { sharedWith: uid }, { createdBy: uid }];
      }
    } else {
      if (query.owner && query.owner !== 'all' && mongoose.Types.ObjectId.isValid(query.owner)) {
        scope.owner = new mongoose.Types.ObjectId(query.owner);
      } else if (query.myDeals === 'true' && user?.userId && mongoose.Types.ObjectId.isValid(user.userId)) {
        scope.owner = new mongoose.Types.ObjectId(user.userId);
      }
    }
    return scope;
  }

  static async listDeals(query, user) {
    const scope = this.dealScope(user, query);

    // Stage filter
    if (query.stage && query.stage !== 'all') {
      scope.stage = query.stage;
    }

    // Status filter
    if (query.status && query.status !== 'all') {
      scope.status = query.status;
    } else if (query.includeClosed !== 'true' && query.includeArchived !== 'true') {
      scope.status = { $ne: 'Closed' };
    }

    // Client filter
    if (query.client && query.client !== 'all' && mongoose.Types.ObjectId.isValid(query.client)) {
      scope.client = new mongoose.Types.ObjectId(query.client);
    }

    // Lead filter
    if (query.lead && query.lead !== 'all' && mongoose.Types.ObjectId.isValid(query.lead)) {
      scope.lead = new mongoose.Types.ObjectId(query.lead);
    }

    // Lead Source filter
    if (query.source && query.source !== 'all') {
      scope.source = query.source;
    }

    // Value Range filter
    if (query.minVal !== undefined && query.minVal !== '') {
      scope.finalValue = { ...(scope.finalValue || {}), $gte: Number(query.minVal) };
    }
    if (query.maxVal !== undefined && query.maxVal !== '') {
      scope.finalValue = { ...(scope.finalValue || {}), $lte: Number(query.maxVal) };
    }

    // Expected Close Date Range filter
    if (query.startDate || query.endDate) {
      scope.expectedCloseDate = {};
      if (query.startDate) scope.expectedCloseDate.$gte = new Date(query.startDate);
      if (query.endDate) scope.expectedCloseDate.$lte = new Date(query.endDate);
    }

    // Search query across title, company, service, dealId
    if (query.search) {
      const s = String(query.search).trim();
      scope.$or = [
        { title: { $regex: s, $options: 'i' } },
        { company: { $regex: s, $options: 'i' } },
        { service: { $regex: s, $options: 'i' } },
        { dealId: { $regex: s, $options: 'i' } },
      ];
    }

    // Sorting resolution
    let sortSpec = { updatedAt: -1, createdAt: -1 };
    if (query.sortBy === 'value_high' || query.sortBy === 'value_desc') {
      sortSpec = { finalValue: -1 };
    } else if (query.sortBy === 'value_low' || query.sortBy === 'value_asc') {
      sortSpec = { finalValue: 1 };
    } else if (query.sortBy === 'closing_soon' || query.sortBy === 'close_asc') {
      sortSpec = { expectedCloseDate: 1 };
    } else if (query.sortBy === 'closing_furthest' || query.sortBy === 'close_desc') {
      sortSpec = { expectedCloseDate: -1 };
    } else if (query.sortBy === 'prob_high' || query.sortBy === 'prob_desc') {
      sortSpec = { probability: -1 };
    } else if (query.sortBy === 'prob_low' || query.sortBy === 'prob_asc') {
      sortSpec = { probability: 1 };
    } else if (query.sortBy === 'name_asc') {
      sortSpec = { title: 1 };
    } else if (query.sortBy === 'name_desc') {
      sortSpec = { title: -1 };
    } else if (query.sortBy === 'oldest') {
      sortSpec = { createdAt: 1 };
    }

    // Query builder
    const queryBuilder = Deal.find(scope)
      .sort(sortSpec)
      .populate('client', 'name company email phone clientCode contactPerson address')
      .populate('lead', 'leadCode name company contactPerson phone email priority status interestedService estimatedValue source')
      .populate('owner', 'firstName lastName email department')
      .populate('project', 'name status budget')
      .populate('invoice', 'invoiceNumber total status')
      .populate('handover', 'handoverId status');

    // Support pagination if requested
    if (query.page !== undefined && query.limit !== undefined) {
      const page = Math.max(1, parseInt(query.page, 10) || 1);
      const limit = Math.max(1, parseInt(query.limit, 10) || 20);
      const skip = (page - 1) * limit;

      const [total, deals] = await Promise.all([
        Deal.countDocuments(scope),
        queryBuilder.skip(skip).limit(limit),
      ]);

      return {
        deals,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit) || 1,
        },
      };
    }

    // Always execute the query so we return an array, not a Mongoose Query object
    const deals = await queryBuilder;
    return { deals, pagination: { total: deals.length, page: 1, limit: deals.length, pages: 1 } };
  }

  static async getOpportunityKPIs(query, user) {
    const scope = this.dealScope(user, query);

    if (query.client && query.client !== 'all' && mongoose.Types.ObjectId.isValid(query.client)) {
      scope.client = new mongoose.Types.ObjectId(query.client);
    }
    if (query.lead && query.lead !== 'all' && mongoose.Types.ObjectId.isValid(query.lead)) {
      scope.lead = new mongoose.Types.ObjectId(query.lead);
    }
    if (query.owner && query.owner !== 'all' && mongoose.Types.ObjectId.isValid(query.owner)) {
      scope.owner = new mongoose.Types.ObjectId(query.owner);
    }
    if (query.source && query.source !== 'all') {
      scope.source = query.source;
    }
    if (query.status && query.status !== 'all') {
      scope.status = query.status;
    } else if (query.includeClosed !== 'true' && query.includeArchived !== 'true') {
      scope.status = { $ne: 'Closed' };
    }
    if (query.startDate || query.endDate) {
      scope.expectedCloseDate = {};
      if (query.startDate) scope.expectedCloseDate.$gte = new Date(query.startDate);
      if (query.endDate) scope.expectedCloseDate.$lte = new Date(query.endDate);
    }

    const deals = await Deal.find(scope)
      .select('stage status finalValue probability expectedCloseDate createdAt')
      .lean();

    const openDeals = deals.filter((d) => d.stage !== 'Won' && d.stage !== 'Lost');
    const wonDeals = deals.filter((d) => d.stage === 'Won');
    const lostDeals = deals.filter((d) => d.stage === 'Lost');

    const totalOpportunities = deals.length;
    const openCount = openDeals.length;
    const openPipelineValue = openDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
    const weightedPipelineForecast = Math.round(
      openDeals.reduce((sum, d) => {
        const prob = d.probability !== undefined ? Number(d.probability) : 50;
        return sum + (Number(d.finalValue) || 0) * (prob / 100);
      }, 0)
    );

    const wonCount = wonDeals.length;
    const wonRevenue = wonDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
    const lostCount = lostDeals.length;
    const lostValue = lostDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);

    const closedCount = wonCount + lostCount;
    const winRate = closedCount > 0 ? Math.round((wonCount / closedCount) * 100) : 0;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const closingThisMonth = openDeals.filter((d) => {
      if (!d.expectedCloseDate) return false;
      const cDate = new Date(d.expectedCloseDate);
      return cDate.getFullYear() === currentYear && cDate.getMonth() === currentMonth;
    });
    const closingThisMonthCount = closingThisMonth.length;
    const closingThisMonthValue = closingThisMonth.reduce(
      (sum, d) => sum + (Number(d.finalValue) || 0),
      0
    );

    // Overdue follow-ups linked to deals
    const dealIds = deals.map((d) => d._id);
    const overdueFollowUpsCount = await Activity.countDocuments({
      deal: { $in: dealIds },
      followUpDate: { $lt: now },
      followUpStatus: { $nin: ['Completed', 'Cancelled'] },
    });

    const pipelineStages = ['Identified', 'Discussion', 'Proposal', 'Negotiation', 'Won', 'Lost'];
    const stageBreakdown = {};
    pipelineStages.forEach((st) => {
      const inStage = deals.filter((d) => d.stage === st);
      stageBreakdown[st] = {
        count: inStage.length,
        value: inStage.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0),
      };
    });

    return {
      totalOpportunities,
      openCount,
      openPipelineValue,
      weightedPipelineForecast,
      wonCount,
      wonRevenue,
      lostCount,
      lostValue,
      winRate,
      closingThisMonthCount,
      closingThisMonthValue,
      overdueFollowUpsCount,
      stageBreakdown,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 9B. DEALS DASHBOARD SUMMARY (SUPPORTING CRM SECTIONS)
  // ─────────────────────────────────────────────────────────────
  static async getDealsDashboardSummary(query, user) {
    const kpis = await this.getOpportunityKPIs(query, user);
    const scope = this.dealScope(user, query);

    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // 1. Pipeline by Stage with shares
    const totalOpenVal = kpis.openPipelineValue || 1;
    const pipelineByStage = Object.entries(kpis.stageBreakdown || {}).map(([stage, info]) => ({
      stage,
      count: info.count,
      totalValue: info.value,
      sharePercentage: stage !== 'Won' && stage !== 'Lost'
        ? Math.round((info.value / totalOpenVal) * 100)
        : 0,
    }));

    // 2. Real deals for Closing Soon
    const closingSoon = await Deal.find({
      ...scope,
      stage: { $nin: ['Won', 'Lost'] },
      status: { $ne: 'Closed' },
      expectedCloseDate: { $exists: true, $ne: null },
    })
      .sort({ expectedCloseDate: 1 })
      .limit(6)
      .populate('client', 'name company email')
      .populate('owner', 'firstName lastName email')
      .lean();

    // 3. Real Recently Updated Deals
    const recentlyUpdated = await Deal.find({
      ...scope,
      status: { $ne: 'Closed' },
    })
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(6)
      .populate('client', 'name company email')
      .populate('owner', 'firstName lastName email')
      .lean();

    // 4. Overdue Follow-ups linked to deals
    const dealIds = (await Deal.find(scope).select('_id').lean()).map((d) => d._id);

    const overdueFollowUps = await Activity.find({
      deal: { $in: dealIds },
      followUpDate: { $lt: now },
      followUpStatus: { $nin: ['Completed', 'Cancelled'] },
    })
      .sort({ followUpDate: 1 })
      .limit(8)
      .populate('deal', 'dealId title finalValue stage')
      .populate('client', 'name company')
      .populate('user', 'firstName lastName email')
      .lean();

    // 5. Upcoming Follow-ups linked to deals
    const upcomingFollowUps = await Activity.find({
      deal: { $in: dealIds },
      followUpDate: { $gte: now, $lte: thirtyDaysFromNow },
      followUpStatus: { $nin: ['Completed', 'Cancelled'] },
    })
      .sort({ followUpDate: 1 })
      .limit(8)
      .populate('deal', 'dealId title finalValue stage')
      .populate('client', 'name company')
      .populate('user', 'firstName lastName email')
      .lean();

    return {
      kpis,
      pipelineByStage,
      closingSoon,
      recentlyUpdated,
      overdueFollowUps,
      upcomingFollowUps,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 9.4 DEALS AI ASSISTANT & SALES RECOMMENDATIONS
  // ─────────────────────────────────────────────────────────────
  static async getDealsRecommendationsOverview(user) {
    const scope = this.dealScope(user);
    const now = new Date();
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

    const openDeals = await Deal.find({
      ...scope,
      stage: { $nin: ['Won', 'Lost'] },
      status: { $ne: 'Closed' },
    })
      .populate('client', 'name company email phone')
      .populate('owner', 'firstName lastName email')
      .sort({ updatedAt: -1 })
      .lean();

    const closingOpportunities = openDeals.filter(
      (d) => d.stage === 'Negotiation' || d.stage === 'Proposal' || (d.probability && d.probability >= 60)
    );

    const stalledDeals = openDeals.filter((d) => {
      const act = d.lastActivityDate || d.updatedAt || d.createdAt;
      return new Date(act) < tenDaysAgo;
    });

    const crossSellingRecommendations = (await Deal.find({
      ...scope,
      stage: 'Won',
      status: { $ne: 'Closed' },
    })
      .populate('client', 'name company industry')
      .sort({ updatedAt: -1 })
      .limit(6)
      .lean()).map((d) => ({
        _id: d._id,
        dealId: d.dealId,
        title: d.title,
        client: d.client,
        finalValue: d.finalValue,
        suggestedUpsell: 'Cloud Infrastructure & 24/7 SLA Retainer',
        potentialValue: Math.round((d.finalValue || 200000) * 0.35),
        pitchSnippet: `Based on delivered ${d.title}, client is primed for a 12-month AMC and Cloud Security Retainer.`,
      }));

    const totalPipelineValue = openDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
    const weightedForecast = openDeals.reduce((sum, d) => {
      const prob = d.probability !== undefined ? d.probability : 50;
      return sum + (Number(d.finalValue) || 0) * (prob / 100);
    }, 0);

    return {
      summary: {
        closingOpportunitiesCount: closingOpportunities.length,
        stalledCount: stalledDeals.length,
        weightedForecast: Math.round(weightedForecast),
        totalPipelineValue,
      },
      openDeals,
      closingRecommendations: closingOpportunities,
      stalledDeals,
      crossSellingRecommendations,
    };
  }

  static async generateDealRecommendation(dealId, actionType = 'closing', user) {
    if (!mongoose.Types.ObjectId.isValid(dealId)) throw createValidationError('Invalid deal ID');
    const deal = await Deal.findById(dealId)
      .populate('client', 'name company industry contactPerson phone email')
      .populate('lead', 'leadCode name company contactPerson')
      .populate('owner', 'firstName lastName email')
      .lean();
    if (!deal) throw createNotFoundError('Deal not found');

    const clientName = deal.client?.company || deal.client?.name || deal.company || 'Enterprise Client';
    const valStr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(deal.finalValue || 0);

    let title = '';
    let strategy = '';
    let script = '';
    let milestones = [];

    if (actionType === 'negotiation') {
      title = `Negotiation & Terms Optimization • ${deal.title}`;
      strategy = `Protect gross margin on ${valStr} contract value by trading scope flexibility for structured upfront milestone payments.`;
      script = `Hi ${deal.client?.contactPerson || 'Sir/Ma\'am'}, we have finalized the project architecture for ${deal.title}. To honor your target budget while maintaining our top-tier engineering velocity, we propose a 50% initial milestone with 30% on mid-sprint acceptance, and 20% on go-live deployment.`;
      milestones = [
        'Present itemized architecture deliverables to stakeholder committee',
        'Offer 5% discount ONLY if paid 100% upfront in advance',
        'Lock scope of work in commercial annexure to prevent mid-project scope creep',
        'Secure signed proposal and advance payment within 5 business days',
      ];
    } else if (actionType === 'cross_sell') {
      title = `Upsell & Retainer Expansion • ${deal.title}`;
      strategy = `Attach high-margin Managed Cloud Operations & Annual Support Contract to ${deal.title}.`;
      script = `During our technical review for ${deal.title}, we identified that deploying without ongoing performance monitoring can increase downtime risk. We recommend bundling our 24/7 Cloud SRE & Security Maintenance pack at a discounted quarterly rate.`;
      milestones = [
        'Audit client infrastructure requirements and SLA expectations',
        'Draft Tier-2 Cloud Maintenance proposal at 25% of project contract value',
        'Schedule joint review with Client CTO / Operations Lead',
        'Add recurring retainer agreement to final contract signing',
      ];
    } else {
      title = `Fast Closing Acceleration Playbook • ${deal.title}`;
      strategy = `Accelerate closure for ${deal.title} (${valStr}) currently in ${deal.stage} stage with ${deal.probability || 50}% confidence.`;
      script = `Hello ${deal.client?.contactPerson || 'Team'}, we have reserved our senior engineering team slot for ${deal.title} starting this month. To guarantee our deployment schedule and dedicated PM allocation, let us finalize the agreement before the upcoming cutoff date.`;
      milestones = [
        'Send personalized executive summary highlighting immediate business ROI',
        'Address legal or procurement redlines with pre-approved standard clauses',
        'Conduct 15-minute alignment call with primary decision-maker',
        'Execute agreement via digital signature and initiate project handover',
      ];
    }

    return {
      dealId: deal._id,
      dealTitle: deal.title,
      clientName,
      stage: deal.stage,
      finalValue: deal.finalValue,
      actionType,
      recommendation: {
        title,
        overview: strategy,
        actionPlan: milestones,
        script,
        potentialValue: deal.finalValue,
      },
    };
  }

  static async handleDealsAIChat({ query, dealId }, user) {
    const scope = this.dealScope(user);
    const text = String(query || '').toLowerCase().trim();

    const [deals, kpis] = await Promise.all([
      Deal.find({ ...scope, status: { $ne: 'Closed' } })
        .populate('client', 'name company')
        .populate('owner', 'firstName lastName')
        .lean(),
      this.getOpportunityKPIs({}, user),
    ]);

    const openDeals = deals.filter((d) => d.stage !== 'Won' && d.stage !== 'Lost');
    const wonDeals = deals.filter((d) => d.stage === 'Won');

    const fmtINR = (val) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

    let reply = '';

    if (dealId && mongoose.Types.ObjectId.isValid(dealId)) {
      const targetDeal = deals.find((d) => String(d._id) === String(dealId));
      if (targetDeal) {
        reply = `### 📋 Deal Analysis: **${targetDeal.title}** (${targetDeal.dealId || 'DEAL'})\n\n` +
          `- **Client**: ${targetDeal.client?.company || targetDeal.company || 'Enterprise Client'}\n` +
          `- **Value**: ${fmtINR(targetDeal.finalValue)}\n` +
          `- **Current Stage**: \`${targetDeal.stage}\` (Win Probability: **${targetDeal.probability || 50}%**)\n` +
          `- **Weighted Forecast**: ${fmtINR((targetDeal.finalValue || 0) * ((targetDeal.probability || 50) / 100))}\n` +
          `- **Expected Close Date**: ${targetDeal.expectedCloseDate ? new Date(targetDeal.expectedCloseDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not specified'}\n\n` +
          `**AI Recommendation**: Focus on resolving procurement approvals and proposal milestones. Reach out to the client champion to lock in the contract this cycle.`;
      }
    }

    if (!reply) {
      if (text.includes('forecast') || text.includes('weighted') || text.includes('pipeline') || text.includes('revenue')) {
        reply = `### 📈 **Pipeline Forecast & Revenue Analysis**\n\n` +
          `- **Active Open Deals**: **${openDeals.length}** opportunities\n` +
          `- **Total Open Pipeline**: **${fmtINR(kpis.openPipelineValue)}**\n` +
          `- **Probability-Weighted Forecast**: **${fmtINR(kpis.weightedPipelineForecast)}**\n` +
          `- **Won Revenue to Date**: **${fmtINR(kpis.wonRevenue)}** (${wonDeals.length} deals closed won)\n` +
          `- **Closing This Month**: **${kpis.closingThisMonthCount} deal(s)** representing **${fmtINR(kpis.closingThisMonthValue)}**\n\n` +
          `**Key Insight**: Your pipeline health shows strong conversion potential in Negotiation (${kpis.stageBreakdown?.Negotiation?.count || 0} deals, ${fmtINR(kpis.stageBreakdown?.Negotiation?.value)}). Prioritize final contract sign-offs to realize the forecast.`;
      } else if (text.includes('stalled') || text.includes('risk') || text.includes('bottleneck') || text.includes('overdue')) {
        const now = new Date();
        const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
        const stalled = openDeals.filter((d) => new Date(d.lastActivityDate || d.updatedAt || d.createdAt) < tenDaysAgo);
        reply = `### ⏱️ **Pipeline Risk & Velocity Report**\n\n` +
          `- **Stalled Deals (>10 days inactive)**: **${stalled.length}**\n` +
          `- **Overdue Follow-ups**: **${kpis.overdueFollowUpsCount || 0}** activities requiring immediate action\n\n` +
          (stalled.length > 0
            ? `**Top Stalled Deals Needing Follow-up**:\n` +
            stalled.slice(0, 3).map((d) => `• **${d.title}** (${fmtINR(d.finalValue)}) in \`${d.stage}\``).join('\n') +
            `\n\n**Action Item**: Trigger re-engagement playbooks or schedule follow-up calls today.`
            : `All open deals currently have recent activity logged within the last 10 days.`);
      } else if (text.includes('negotiation') || text.includes('proposal') || text.includes('closing')) {
        const highProb = openDeals.filter((d) => d.stage === 'Negotiation' || d.stage === 'Proposal');
        reply = `### 🎯 **High-Priority Closing Opportunities**\n\n` +
          `Found **${highProb.length}** deal(s) in Proposal or Negotiation:\n\n` +
          highProb.map((d) => `• **${d.title}** — ${fmtINR(d.finalValue)} (Stage: \`${d.stage}\`, Prob: ${d.probability || 50}%)`).join('\n') +
          `\n\n**Recommendation**: Review proposal pricing and offer structured milestone payment terms (50/30/20) to close deals faster.`;
      } else {
        reply = `### 💼 **Pipeline Intelligence Summary**\n\n` +
          `- **Total Opportunities**: **${deals.length}** records\n` +
          `- **Active Open Pipeline**: **${fmtINR(kpis.openPipelineValue)}** (${openDeals.length} deals)\n` +
          `- **Weighted Forecast**: **${fmtINR(kpis.weightedPipelineForecast)}**\n` +
          `- **Won Deals**: **${wonDeals.length}** (${fmtINR(kpis.wonRevenue)})\n` +
          `- **Win Rate**: **${kpis.winRate}%**\n\n` +
          `You can ask me about:\n` +
          `- *"What is our weighted pipeline forecast?"*\n` +
          `- *"Which deals are stalled or at risk?"*\n` +
          `- *"Show me deals in negotiation"*\n` +
          `- Or select any deal to generate a targeted closing playbook!`;
      }
    }

    return {
      reply,
      dealId: dealId || null,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 10. TARGETS & SERVICE CATALOG
  // ─────────────────────────────────────────────────────────────
  static async getTargets(userId, month, year, periodType = 'monthly', requestingUser = null) {
    const now = new Date();
    const m = month ? Number(month) : now.getMonth() + 1;
    const y = year ? Number(year) : now.getFullYear();
    const mode = String(periodType || 'monthly').toLowerCase();

    if (requestingUser && userId && String(userId) !== String(requestingUser.userId || requestingUser._id)) {
      this.assertBDManager(requestingUser, 'Access denied: only BD Head/Manager or Admin can view other team members targets');
    }

    const targetUserId = userId || requestingUser?.userId || requestingUser?._id;
    const uid = targetUserId && mongoose.Types.ObjectId.isValid(targetUserId)
      ? new mongoose.Types.ObjectId(targetUserId)
      : null;

    let startDate = new Date(y, m - 1, 1, 0, 0, 0);
    let endDate = new Date(y, m, 0, 23, 59, 59, 999);
    let targetMatch = { year: y, month: m };

    if (mode === 'quarterly') {
      const qIdx = Math.floor((m - 1) / 3);
      const qStartMonth = qIdx * 3 + 1;
      const qEndMonth = qStartMonth + 2;
      startDate = new Date(y, qStartMonth - 1, 1, 0, 0, 0);
      endDate = new Date(y, qEndMonth, 0, 23, 59, 59, 999);
      targetMatch = { year: y, month: { $gte: qStartMonth, $lte: qEndMonth } };
    } else if (mode === 'yearly') {
      startDate = new Date(y, 0, 1, 0, 0, 0);
      endDate = new Date(y, 11, 31, 23, 59, 59, 999);
      targetMatch = { year: y };
    }

    if (uid) {
      targetMatch.user = uid;
    }

    const targetDocs = await BDTarget.find(targetMatch).lean();
    const aggregatedTarget = targetDocs.reduce(
      (acc, t) => ({
        leadTarget: acc.leadTarget + (Number(t.leadTarget) || 0),
        meetingTarget: acc.meetingTarget + (Number(t.meetingTarget) || 0),
        proposalTarget: acc.proposalTarget + (Number(t.proposalTarget) || 0),
        wonDealTarget: acc.wonDealTarget + (Number(t.wonDealTarget) || 0),
        revenueTarget: acc.revenueTarget + (Number(t.revenueTarget) || 0),
      }),
      { leadTarget: 0, meetingTarget: 0, proposalTarget: 0, wonDealTarget: 0, revenueTarget: 0 }
    );

    const userFilter = uid ? { owner: uid } : {};
    const [actualLeads, actualDeals, actualMeetings, actualProposals] = await Promise.all([
      Lead.countDocuments({ ...userFilter, createdAt: { $gte: startDate, $lte: endDate } }),
      Deal.find({ ...(uid ? { owner: uid } : {}), $or: [{ stage: 'Won' }, { status: 'Won' }, { status: 'In Handover' }, { status: 'Handover Accepted' }], createdAt: { $gte: startDate, $lte: endDate } }).select('finalValue'),
      Activity.countDocuments({ ...(uid ? { user: uid } : {}), type: 'Meeting', isArchived: { $ne: true }, createdAt: { $gte: startDate, $lte: endDate } }),
      Proposal.countDocuments({ ...(uid ? { createdBy: uid } : {}), isArchived: { $ne: true }, createdAt: { $gte: startDate, $lte: endDate } }),
    ]);

    const actualRevenue = actualDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);

    return {
      periodType: mode,
      month: m,
      year: y,
      target: targetDocs.length === 1 && mode === 'monthly' ? targetDocs[0] : aggregatedTarget,
      actuals: {
        leads: actualLeads,
        meetings: actualMeetings,
        proposals: actualProposals,
        wonDeals: actualDeals.length,
        revenue: actualRevenue,
      },
      achievement: {
        leadsPct: aggregatedTarget.leadTarget ? Math.min(100, Math.round((actualLeads / aggregatedTarget.leadTarget) * 100)) : 0,
        meetingsPct: aggregatedTarget.meetingTarget ? Math.min(100, Math.round((actualMeetings / aggregatedTarget.meetingTarget) * 100)) : 0,
        proposalsPct: aggregatedTarget.proposalTarget ? Math.min(100, Math.round((actualProposals / aggregatedTarget.proposalTarget) * 100)) : 0,
        dealsPct: aggregatedTarget.wonDealTarget ? Math.min(100, Math.round((actualDeals.length / aggregatedTarget.wonDealTarget) * 100)) : 0,
        revenuePct: aggregatedTarget.revenueTarget ? Math.min(100, Math.round((actualRevenue / aggregatedTarget.revenueTarget) * 100)) : 0,
      },
    };
  }

  static async saveTarget(data, user) {
    const currentUid = String(user.userId || user._id || '');
    const uid = data.userId || currentUid;
    if (String(uid) !== currentUid) {
      this.assertBDManager(user, 'Only Business Development Head/Manager or Admin can assign targets for other employees');
    }
    const m = Number(data.month) || (new Date().getMonth() + 1);
    const y = Number(data.year) || new Date().getFullYear();

    const target = await BDTarget.findOneAndUpdate(
      { user: uid, month: m, year: y },
      {
        leadTarget: Number(data.leadTarget) || 0,
        meetingTarget: Number(data.meetingTarget) || 0,
        proposalTarget: Number(data.proposalTarget) || 0,
        wonDealTarget: Number(data.wonDealTarget) || 0,
        revenueTarget: Number(data.revenueTarget) || 0,
        setBy: user.userId || user._id,
      },
      { upsert: true, new: true }
    );

    return target;
  }

  static async listServices(category) {
    const filter = { isActive: true };
    if (category) filter.category = category;
    return ServiceCatalog.find(filter).sort({ category: 1, basePrice: 1 });
  }

  static async createService(data, user) {
    this.assertBDManager(user, 'Only Business Development Head/Manager or Admin can add catalog services');
    if (!data.name || !data.category) throw createValidationError('Name and Category are required');
    const service = await ServiceCatalog.create({
      category: data.category,
      name: data.name,
      tier: data.tier || 'Standard',
      description: data.description || '',
      basePrice: Number(data.basePrice) || 0,
      billingUnit: data.billingUnit || 'Project',
      features: Array.isArray(data.features) ? data.features : (data.features ? String(data.features).split(',').map((f) => f.trim()).filter(Boolean) : []),
      isActive: true,
    });
    return service;
  }

  static async seedDefaultServicesIfEmpty() {
    const count = await ServiceCatalog.countDocuments();
    if (count === 0) {
      await ServiceCatalog.insertMany([
        { category: 'Web Development', name: 'Custom Website Design & Development', tier: 'Basic', description: '5-7 pages responsive site, modern UI, contact forms', basePrice: 25000, billingUnit: 'Project', features: ['Responsive Design', '5-7 Pages', 'Contact Form', 'SEO Ready'] },
        { category: 'Web Development', name: 'Corporate Business Portal', tier: 'Standard', description: 'Dynamic corporate web application with CMS & Admin panel', basePrice: 65000, billingUnit: 'Project', features: ['Custom UI/UX', 'CMS Integration', 'User Auth', 'Speed Optimization'] },
        { category: 'Web Development', name: 'Enterprise SaaS / Web Platform', tier: 'Premium', description: 'High-availability SaaS platform with complex backend APIs & DB', basePrice: 150000, billingUnit: 'Project', features: ['Microservices Architecture', 'Cloud Deployment', 'Role-Based Access', 'API Gateway'] },
        { category: 'Digital Marketing', name: 'Search Engine Optimization (SEO)', tier: 'Standard', description: 'Technical, on-page, and off-page monthly SEO campaign', basePrice: 18000, billingUnit: 'Month', features: ['Keyword Research', 'Backlink Audit', 'Monthly Ranking Report'] },
        { category: 'Digital Marketing', name: 'Meta & Google Ads Campaign Management', tier: 'Standard', description: 'Lead generation campaigns on Google Ads and Meta platforms', basePrice: 22000, billingUnit: 'Month', features: ['Campaign Setup', 'Creative Copywriting', 'Conversion Tracking'] },
        { category: 'Maintenance & AMC', name: 'Annual Software Maintenance Contract', tier: 'Standard', description: '24/7 SLA maintenance, bug fixes, database backups & updates', basePrice: 45000, billingUnit: 'Year', features: ['Monthly Backup', 'Security Patches', '99.9% Uptime Support'] },
      ]);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 12. CLIENT MANAGEMENT & CRM LIFECYCLE
  // ─────────────────────────────────────────────────────────────
  static async listClients(query = {}, user) {
    const isMgr = this.isBDManager(user);
    const scope = {};

    // Scoping: BD Heads/Managers and Admins view department/company clients;
    // regular BD employees only view clients they own, created, or are shared on.
    if (!isMgr || query.owner === 'me' || query.scope === 'my') {
      const uid = this.userObjectId(user);
      scope.$or = [
        { owner: uid },
        { sharedWith: uid },
        { createdBy: uid },
      ];
    } else if (query.owner === 'unassigned') {
      scope.owner = null;
    } else if (query.owner && query.owner !== 'all' && mongoose.Types.ObjectId.isValid(query.owner)) {
      scope.owner = new mongoose.Types.ObjectId(query.owner);
    }

    // Filter by status
    if (query.status && query.status !== 'all') {
      scope.status = query.status;
    }

    // Filter by health
    if (query.health && query.health !== 'all') {
      scope.health = query.health;
    }

    // Filter by industry
    if (query.industry && query.industry !== 'all') {
      scope.industry = query.industry;
    }

    // Filter by company type
    if (query.companyType && query.companyType !== 'all') {
      scope.companyType = query.companyType;
    }

    // Filter by source
    if (query.source && query.source !== 'all') {
      scope.source = query.source;
    }

    // Date range filter
    if (query.dateRange) {
      const now = new Date();
      if (query.dateRange === 'today') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        scope.createdAt = { $gte: start };
      } else if (query.dateRange === 'this_week') {
        const start = new Date(now);
        start.setDate(now.getDate() - 7);
        scope.createdAt = { $gte: start };
      } else if (query.dateRange === 'this_month') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        scope.createdAt = { $gte: start };
      } else if (query.dateRange === 'this_year') {
        const start = new Date(now.getFullYear(), 0, 1);
        scope.createdAt = { $gte: start };
      }
    } else if (query.startDate && query.endDate) {
      scope.createdAt = {
        $gte: new Date(query.startDate),
        $lte: new Date(query.endDate),
      };
    }

    // Search filter across company, name, email, phone, clientCode, contactPerson, website
    if (query.search) {
      const s = String(query.search).trim();
      const searchRegex = { $regex: s, $options: 'i' };
      const searchCond = [
        { name: searchRegex },
        { company: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
        { clientCode: searchRegex },
        { contactPerson: searchRegex },
        { website: searchRegex },
      ];
      if (scope.$or) {
        scope.$and = [{ $or: scope.$or }, { $or: searchCond }];
        delete scope.$or;
      } else {
        scope.$or = searchCond;
      }
    }

    // Sorting
    let sortObj = { createdAt: -1 };
    if (query.sortBy) {
      const order = query.sortOrder === 'asc' ? 1 : -1;
      sortObj = { [query.sortBy]: order };
    }

    // Fetch clients matching criteria
    const clients = await Client.find(scope)
      .sort(sortObj)
      .populate('owner', 'firstName lastName email department designation')
      .populate('sourceLead', 'leadCode name company estimatedValue status')
      .lean();

    // Reconcile KPIs across real MongoDB database records
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const baseScope = (!isMgr || query.scope === 'my' || query.owner === 'me')
      ? { $or: [{ owner: new mongoose.Types.ObjectId(user.userId) }, { sharedWith: new mongoose.Types.ObjectId(user.userId) }] }
      : {};

    const clientIds = clients.map((c) => c._id);

    const [
      totalClients,
      activeClients,
      onboardingClients,
      atRiskClients,
      dealsRevenueAgg,
      openProjectsCount,
      unpaidInvoicesAgg,
      upcomingMeetingsCount,
      overdueFollowUpsCount,
      pendingTasksCount,
      contractsDueForRenewalCount,
      allActivities,
      allDeals,
      allProjects,
      allInvoices,
      overdueFollowUpsList,
    ] = await Promise.all([
      Client.countDocuments(baseScope),
      Client.countDocuments({ ...baseScope, status: 'Active' }),
      Client.countDocuments({ ...baseScope, status: { $in: ['Onboarding', 'Prospect', 'New'] } }),
      Client.countDocuments({ ...baseScope, $or: [{ health: 'At Risk' }, { status: 'At Risk' }] }),
      Deal.aggregate([
        { $match: { $or: [{ status: 'Won' }, { stage: 'Won' }] } },
        { $group: { _id: null, total: { $sum: '$finalValue' } } },
      ]),
      Project.countDocuments({ status: { $nin: ['Completed', 'Cancelled'] } }),
      Invoice.aggregate([
        { $match: { status: { $in: ['Sent', 'Overdue', 'Partially Paid', 'Pending Approval', 'Issued'] } } },
        { $group: { _id: null, pending: { $sum: { $subtract: ['$total', '$paidAmount'] } }, count: { $sum: 1 } } },
      ]),
      CalendarEvent.countDocuments({
        startAt: { $gte: now },
        status: { $nin: ['Cancelled', 'Completed'] },
      }),
      Activity.countDocuments({
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $lt: startOfToday },
      }),
      Activity.countDocuments({
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $gte: startOfToday, $lte: endOfToday },
      }),
      Client.countDocuments({
        activeSubscriptions: {
          $elemMatch: {
            status: 'Active',
            renewalDate: { $gte: now, $lte: thirtyDaysFromNow },
          },
        },
      }),
      Activity.find({ client: { $in: clientIds } })
        .sort({ createdAt: -1 })
        .select('client type title createdAt outcome')
        .lean(),
      Deal.find({ client: { $in: clientIds } })
        .select('client finalValue status stage')
        .lean(),
      Project.find({ clientId: { $in: clientIds } })
        .select('clientId status name')
        .lean(),
      Invoice.find({ client: { $in: clientIds } })
        .select('client total paidAmount balance status dueDate')
        .lean(),
      Activity.find({
        client: { $in: clientIds },
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $lt: startOfToday },
      })
        .select('client')
        .lean(),
    ]);

    // Build lookup maps for fast enrichment
    const actMap = {};
    allActivities.forEach((a) => {
      if (a.client && !actMap[a.client.toString()]) {
        actMap[a.client.toString()] = a;
      }
    });

    const dealMap = {};
    allDeals.forEach((d) => {
      if (d.client && (d.stage === 'Won' || d.status === 'Won')) {
        const cid = d.client.toString();
        dealMap[cid] = (dealMap[cid] || 0) + (d.finalValue || 0);
      }
    });

    const projMap = {};
    allProjects.forEach((p) => {
      if (p.clientId) {
        const cid = p.clientId.toString();
        projMap[cid] = projMap[cid] || [];
        projMap[cid].push(p);
      }
    });

    const invMap = {};
    allInvoices.forEach((i) => {
      if (i.client) {
        const cid = i.client.toString();
        invMap[cid] = invMap[cid] || { totalBilled: 0, paid: 0, pending: 0, hasOverdue: false, overdueCount: 0 };
        invMap[cid].totalBilled += i.total || 0;
        invMap[cid].paid += i.paidAmount || 0;
        const bal = (i.balance !== undefined && i.balance !== null) ? i.balance : (i.total - (i.paidAmount || 0));
        invMap[cid].pending += Math.max(0, bal);
        if (i.status === 'Overdue' || (i.dueDate && new Date(i.dueDate) < now && bal > 0)) {
          invMap[cid].hasOverdue = true;
          invMap[cid].overdueCount += 1;
        }
      }
    });

    const overdueFollowUpsMap = {};
    overdueFollowUpsList.forEach((a) => {
      if (a.client) {
        const cid = a.client.toString();
        overdueFollowUpsMap[cid] = (overdueFollowUpsMap[cid] || 0) + 1;
      }
    });

    // Enrich clients with real relational metadata and transparent health score
    const enrichedClients = clients.map((c) => {
      const cid = c._id.toString();
      const cProjects = projMap[cid] || [];
      const cInv = invMap[cid] || { totalBilled: 0, paid: 0, pending: 0, hasOverdue: false, overdueCount: 0 };
      const wonValue = dealMap[cid] || c.dealValue || 0;
      const lastAct = actMap[cid] || null;

      let projectStatusText = 'No Project';
      if (cProjects.length > 0) {
        const activeProj = cProjects.find((p) => p.status === 'Active');
        projectStatusText = activeProj ? `Active (${cProjects.length})` : `${cProjects[0].status} (${cProjects.length})`;
      }

      let paymentStatusText = 'No Invoices';
      if (cInv.totalBilled > 0) {
        if (cInv.hasOverdue) paymentStatusText = 'Overdue';
        else if (cInv.pending > 0) paymentStatusText = `Pending ₹${cInv.pending.toLocaleString('en-IN')}`;
        else paymentStatusText = 'Fully Paid';
      }

      // Compute dynamic, rule-based client health
      const healthAssessment = BDService.computeClientHealth(c, {
        lastActivityDate: lastAct?.createdAt || c.lastContact,
        hasOverdueInvoices: cInv.hasOverdue,
        overdueInvoicesCount: cInv.overdueCount,
        overdueFollowUpsCount: overdueFollowUpsMap[cid] || 0,
      });

      const effectiveHealth = c.health || healthAssessment.health;

      return {
        ...c,
        clientCode: c.clientCode || (`CL-${c._id.toString().slice(-4).toUpperCase()}`),
        health: effectiveHealth,
        healthReason: healthAssessment.reason,
        dealValue: wonValue,
        lastActivity: lastAct,
        projectStatus: projectStatusText,
        projectCount: cProjects.length,
        paymentStatus: paymentStatusText,
        totalBilled: cInv.totalBilled,
        pendingPayment: cInv.pending,
        outstandingBalance: cInv.pending,
      };
    });

    const wonRevenue = dealsRevenueAgg[0]?.total || 0;
    const clientDealSum = clients.reduce((acc, c) => acc + (c.dealValue || 0), 0);
    const totalContractValue = Math.max(wonRevenue, clientDealSum);
    const outstandingPayments = unpaidInvoicesAgg[0]?.pending || 0;

    const kpis = {
      totalClients,
      activeClients,
      onboardingClients,
      atRiskClients: Math.max(atRiskClients, enrichedClients.filter((c) => c.health === 'At Risk').length),
      totalContractValue,
      totalRevenue: totalContractValue,
      outstandingPayments,
      pendingPayments: outstandingPayments,
      pendingPaymentsCount: unpaidInvoicesAgg[0]?.count || 0,
      openProjects: openProjectsCount,
      // Operational summary
      upcomingMeetings: upcomingMeetingsCount,
      overdueFollowUps: overdueFollowUpsCount,
      pendingTasks: pendingTasksCount,
      contractsDueForRenewal: contractsDueForRenewalCount,
      operationalSummary: {
        upcomingMeetings: upcomingMeetingsCount,
        overdueFollowUps: overdueFollowUpsCount,
        pendingTasks: pendingTasksCount,
        contractsDueForRenewal: contractsDueForRenewalCount,
      },
    };

    return {
      clients: enrichedClients,
      kpis,
      total: enrichedClients.length,
    };
  }

  static async getClientDetails(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(id)
      .populate('owner', 'firstName lastName email department designation')
      .populate('sharedWith', 'firstName lastName email')
      .populate('sourceLead');
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to view this client');
    }

    const leadRef = client.sourceLead?._id || client.sourceLead;

    const [deals, projects, invoices, proposals, activities, meetings, handovers, tasks] = await Promise.all([
      Deal.find({ client: id })
        .sort({ createdAt: -1 })
        .populate('owner', 'firstName lastName email')
        .populate('proposal', 'proposalNumber title total status'),
      Project.find({ clientId: id })
        .sort({ createdAt: -1 })
        .populate('owner', 'firstName lastName email'),
      Invoice.find({ client: id }).sort({ createdAt: -1 }),
      Proposal.find({ client: id }).sort({ createdAt: -1 }),
      Activity.find({
        $or: [
          { client: id },
          ...(leadRef ? [{ lead: leadRef }] : []),
        ],
      })
        .sort({ createdAt: -1 })
        .populate('user', 'firstName lastName email'),
      CalendarEvent.find({
        $or: [
          { client: id },
          ...(leadRef ? [{ lead: leadRef }] : []),
        ],
      })
        .sort({ startAt: -1 })
        .populate('assignedTo', 'firstName lastName email')
        .populate('createdBy', 'firstName lastName email'),
      Handover.find({ client: id })
        .sort({ createdAt: -1 })
        .populate('deal', 'dealId finalValue title')
        .populate('bdOwner', 'firstName lastName email')
        .populate('reviewedBy', 'firstName lastName email'),
      Task.find({ clientId: id, isArchived: { $ne: true } })
        .populate('assignedTo', 'firstName lastName email department')
        .sort({ createdAt: -1 }),
    ]);

    const totalBilled = invoices.reduce((sum, inv) => sum + (inv.total || 0), 0);
    const totalPaid = invoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0);
    const totalPending = Math.max(0, totalBilled - totalPaid);
    const totalOverdue = invoices
      .filter((inv) => inv.status === 'Overdue' || (inv.dueDate && new Date(inv.dueDate) < new Date() && (inv.balance > 0 || (inv.total - (inv.paidAmount || 0) > 0))))
      .reduce((sum, inv) => sum + (inv.balance !== undefined ? inv.balance : (inv.total - (inv.paidAmount || 0))), 0);

    const clientObj = client.toObject ? client.toObject() : { ...client };
    if (!clientObj.clientCode) {
      clientObj.clientCode = `CL-${clientObj._id.toString().slice(-4).toUpperCase()}`;
    }
    const healthAssessment = BDService.computeClientHealth(clientObj, {
      lastActivityDate: activities[0]?.createdAt || clientObj.lastContact,
      hasOverdueInvoices: totalOverdue > 0,
      overdueInvoicesCount: totalOverdue > 0 ? 1 : 0,
    });
    clientObj.health = clientObj.health || healthAssessment.health;
    clientObj.healthReason = healthAssessment.reason;

    return {
      client: clientObj,
      deals,
      projects,
      invoices,
      proposals,
      activities,
      meetings,
      handovers,
      tasks,
      attachments: clientObj.attachments || [],
      ownershipHistory: clientObj.ownershipHistory || [],
      financeSummary: {
        totalBilled,
        paid: totalPaid,
        pending: totalPending,
        overdue: totalOverdue,
        invoiceCount: invoices.length,
      },
    };
  }

  static async createClient(data, user) {
    if (!data.name && !data.company) throw createValidationError('Company name or client name is required');
    if (!data.email) throw createValidationError('Valid email address is required');

    const email = String(data.email).trim().toLowerCase();
    const company = (data.company || data.name).trim();

    // Prevent duplicate clients by email or exact company name
    const existing = await Client.findOne({
      $or: [
        { email },
        { company: { $regex: new RegExp(`^${company}$`, 'i') } },
      ],
    });
    if (existing) {
      throw createValidationError(
        `A client record with this email or company already exists (${existing.clientCode || 'Existing'} - ${existing.company || existing.name})`
      );
    }

    const count = await Client.countDocuments();
    const clientCode = `CL-${1000 + count + 1}`;
    const wantsUnassigned = data.owner === 'unassigned' || data.owner === null;
    const owner = (this.isBDManager(user) && wantsUnassigned)
      ? null
      : (this.isBDManager(user) && data.owner && mongoose.Types.ObjectId.isValid(data.owner))
        ? data.owner
        : user.userId;

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    const client = await Client.create({
      name: data.name || company,
      company,
      companyType: data.companyType || 'Private Limited',
      companySize: data.companySize || '',
      website: data.website || '',
      email,
      phone: data.phone || '',
      alternatePhone: data.alternatePhone || '',
      whatsApp: data.whatsApp || data.phone || '',
      industry: data.industry || 'Technology & IT',
      address: data.address || '',
      city: data.city || '',
      state: data.state || '',
      country: data.country || 'India',
      pincode: data.pincode || '',
      status: data.status || 'Active',
      health: data.health || 'Healthy',
      priority: data.priority || 'Medium',
      clientType: data.clientType || 'Standard',
      clientCode,
      contactPerson: data.contactPerson || data.name || company,
      designation: data.designation || '',
      source: data.source || 'Direct',
      convertedFrom: data.convertedFrom || '',
      initialRequirement: data.initialRequirement || '',
      previousDiscussion: data.previousDiscussion || '',
      services: Array.isArray(data.services) ? data.services : (data.services ? [data.services] : []),
      activeSubscriptions: Array.isArray(data.activeSubscriptions) ? data.activeSubscriptions : [],
      dealValue: Number(data.dealValue || data.expectedBusinessValue) || 0,
      billingAddress: data.billingAddress || data.address || '',
      gstin: data.gstin || '',
      pan: data.pan || '',
      paymentTerms: Number(data.paymentTerms) || 30,
      creditLimit: Number(data.creditLimit) || 0,
      notes: data.notes || '',
      lastContact: data.lastContact ? new Date(data.lastContact) : new Date(),
      nextFollowUp: data.nextFollowUp || null,
      owner,
      history: [
        {
          action: 'Client Created',
          performedBy: user.userId,
          performedByName: userName,
          details: `Client created directly via CRM with initial status ${data.status || 'Active'}.`,
          timestamp: new Date(),
        },
      ],
    });

    // Auto-create Follow-up activity if nextFollowUp was set
    if (client.nextFollowUp) {
      await Activity.create({
        type: 'Follow-up',
        client: client._id,
        user: owner || user.userId,
        userName,
        title: `Follow-up: ${client.company}`,
        notes: data.notes || 'Initial follow-up scheduled on client onboarding',
        outcome: 'Pending',
        isFollowUp: true,
        followUpDate: new Date(client.nextFollowUp),
        followUpTime: data.followUpTime || '',
        followUpStatus: 'Pending',
        priority: data.priority || 'Medium',
      });
    }

    // Log Activity for client creation
    await Activity.create({
      type: 'Note',
      client: client._id,
      user: user.userId,
      userName,
      title: 'Client Onboarded',
      notes: `Client account ${clientCode} successfully onboarded into system.`,
    });

    return Client.findById(client._id).populate('owner', 'firstName lastName email department');
  }

  static async updateClient(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update this client');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const updatable = [
      'name', 'company', 'companyType', 'companySize', 'website', 'email', 'phone', 'alternatePhone',
      'whatsApp', 'industry', 'address', 'city', 'state', 'country', 'pincode', 'status', 'health',
      'priority', 'clientType', 'contactPerson', 'designation', 'source', 'convertedFrom',
      'initialRequirement', 'previousDiscussion', 'services', 'dealValue', 'billingAddress',
      'gstin', 'pan', 'paymentTerms', 'creditLimit', 'advanceBalance', 'notes', 'lastContact', 'nextFollowUp',
    ];

    const changes = [];
    updatable.forEach((field) => {
      if (data[field] !== undefined && String(data[field]) !== String(client[field])) {
        changes.push(`${field}: "${client[field] ?? ''}" → "${data[field]}"`);
        client[field] = data[field];
      }
    });

    if (Array.isArray(data.contacts)) {
      client.contacts = data.contacts;
      changes.push('contacts updated');
    }
    if (Array.isArray(data.activeSubscriptions)) {
      client.activeSubscriptions = data.activeSubscriptions;
      changes.push('subscriptions updated');
    }

    if (changes.length > 0) {
      client.history.push({
        action: 'Client Updated',
        performedBy: user.userId,
        performedByName: userName,
        details: changes.slice(0, 5).join('; '),
        timestamp: new Date(),
      });
    }

    await client.save();
    return Client.findById(id)
      .populate('owner', 'firstName lastName email department')
      .populate('sourceLead', 'leadCode name company');
  }

  static async updateClientStatus(id, { status, reason }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const allowed = ['Active', 'Inactive', 'Prospect', 'Onboarding', 'On Hold', 'At Risk', 'Completed', 'Archived'];
    if (!allowed.includes(status)) {
      throw createValidationError(`Invalid status. Must be one of: ${allowed.join(', ')}`);
    }

    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update client status');
    }

    const previousStatus = client.status;
    if (previousStatus === status) return client;

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.status = status;
    client.history.push({
      action: 'Status Changed',
      performedBy: user.userId,
      performedByName: userName,
      details: `Status changed from ${previousStatus} to ${status}. Reason: ${reason || 'N/A'}`,
      timestamp: new Date(),
    });

    await client.save();

    await Activity.create({
      type: 'Status Change',
      client: client._id,
      user: user.userId,
      userName,
      title: `Client Status Changed to ${status}`,
      notes: `Status changed from ${previousStatus} to ${status}. Reason: ${reason || 'Updated by user'}`,
    });

    return Client.findById(id).populate('owner', 'firstName lastName email department');
  }

  static async updateClientOwner(id, { ownerId, assigneeId, unassign, reason }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    if (!this.isBDManager(user)) {
      throw createForbiddenError('Only BD Managers or Admins can assign, reassign, or unassign clients');
    }

    const rawTarget = ownerId !== undefined ? ownerId : assigneeId;
    const isUnassign = Boolean(unassign) || rawTarget === null || rawTarget === '' || rawTarget === 'unassigned';

    const client = await Client.findById(id).populate('owner', 'firstName lastName email');
    if (!client) throw createNotFoundError('Client not found');

    const prevOwnerName = client.owner ? `${client.owner.firstName || ''} ${client.owner.lastName || ''}`.trim() || client.owner.email : 'Unassigned';
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    if (isUnassign) {
      client.ownershipHistory.push({
        assignedBy: user.userId,
        assignedByName: userName,
        assignedTo: null,
        assignedToName: 'Unassigned (Admin Queue)',
        assignedAt: new Date(),
        reason: reason || 'Moved to Unassigned Admin Queue',
      });
      client.owner = null;
      client.history.push({
        action: 'Owner Unassigned',
        performedBy: user.userId,
        performedByName: userName,
        details: `Unassigned from ${prevOwnerName} and moved to Admin Queue. Reason: ${reason || 'N/A'}`,
        timestamp: new Date(),
      });
      await client.save();

      await Activity.create({
        type: 'Assignment',
        client: client._id,
        user: user.userId,
        userName,
        title: 'Client Unassigned',
        notes: `Moved to Unassigned Admin Queue from ${prevOwnerName}. Reason: ${reason || 'No reason provided'}`,
      });

      return Client.findById(id).populate('owner', 'firstName lastName email department');
    }

    if (!rawTarget || !mongoose.Types.ObjectId.isValid(rawTarget)) throw createValidationError('Invalid new owner ID');
    const newOwner = await User.findById(rawTarget);
    if (!newOwner) throw createNotFoundError('New owner not found');

    const newOwnerName = `${newOwner.firstName || ''} ${newOwner.lastName || ''}`.trim() || newOwner.email;

    client.ownershipHistory.push({
      assignedBy: user.userId,
      assignedByName: userName,
      assignedTo: newOwner._id,
      assignedToName: newOwnerName,
      assignedAt: new Date(),
      reason: reason || 'Workload reassignment',
    });
    client.owner = newOwner._id;
    client.history.push({
      action: 'Owner Reassigned',
      performedBy: user.userId,
      performedByName: userName,
      details: `Reassigned from ${prevOwnerName} to ${newOwnerName}. Reason: ${reason || 'N/A'}`,
      timestamp: new Date(),
    });

    await client.save();

    await Notification.create({
      recipient: newOwner._id,
      title: 'Client Reassigned to You',
      message: `Client ${client.clientCode} (${client.company || client.name}) has been assigned to you by ${userName}.`,
      type: 'Info',
    });

    await Activity.create({
      type: 'Assignment',
      client: client._id,
      user: user.userId,
      userName,
      title: `Owner Reassigned to ${newOwnerName}`,
      notes: `Reassigned from ${prevOwnerName}. Reason: ${reason || 'Workload reassignment'}`,
    });

    return Client.findById(id).populate('owner', 'firstName lastName email department');
  }

  static async bulkUpdateClients({ ids = [], action, status, priority, health, ownerId, unassign, reason } = {}, user) {
    if (!Array.isArray(ids) || ids.length === 0) throw createValidationError('Select at least one client');
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) throw createValidationError('No valid client IDs provided');

    if (['assign', 'unassign', 'archive', 'delete'].includes(action)) {
      this.assertBDManager(user, 'Only BD Managers or Admins can perform this bulk client action');
    }

    const updated = [];
    const failed = [];
    for (const id of validIds) {
      try {
        if (action === 'assign' || action === 'unassign') {
          await this.updateClientOwner(
            id,
            { ownerId: action === 'unassign' ? null : ownerId, unassign: action === 'unassign' || Boolean(unassign), reason },
            user
          );
          updated.push(id);
        } else if (action === 'status' && status) {
          await this.updateClientStatus(id, { status, reason }, user);
          updated.push(id);
        } else if (action === 'priority' && priority) {
          await this.updateClient(id, { priority }, user);
          updated.push(id);
        } else if (action === 'health' && health) {
          await this.updateClientHealth(id, { health, reason }, user);
          updated.push(id);
        } else if (action === 'archive') {
          await this.deleteClient(id, user, false);
          updated.push(id);
        } else if (action === 'delete') {
          await this.deleteClient(id, user, true);
          updated.push(id);
        } else {
          throw createValidationError('Unsupported bulk client action');
        }
      } catch (err) {
        failed.push({ id, message: err.message });
      }
    }
    return { updatedCount: updated.length, failedCount: failed.length, failed };
  }

  static async listClientTasks(clientId, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(clientId).select('owner sharedWith createdBy company name');
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) throw createForbiddenError('Access denied');
    return Task.find({ clientId, isArchived: { $ne: true } })
      .populate('assignedTo', 'firstName lastName email department')
      .sort({ createdAt: -1 });
  }

  static async createClientTask(clientId, data = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) throw createForbiddenError('Access denied');
    if (!String(data.title || '').trim()) throw createValidationError('Task title is required');

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const assigneeId = data.assignedTo && mongoose.Types.ObjectId.isValid(data.assignedTo)
      ? data.assignedTo
      : (client.owner || user.userId);
    let assigneeName = '';
    if (assigneeId) {
      const emp = await User.findById(assigneeId).select('firstName lastName email').lean();
      if (emp) assigneeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email;
    }

    const count = await Task.countDocuments();
    const task = await Task.create({
      taskId: `TSK-${1000 + count + 1}`,
      title: String(data.title).trim(),
      description: data.description || '',
      category: 'Client Management',
      type: 'Client Task',
      priority: ['Low', 'Medium', 'High', 'Critical', 'Urgent'].includes(data.priority) ? data.priority : 'Medium',
      status: 'To Do',
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      assignedTo: assigneeId ? [assigneeId] : [],
      assignedToName: assigneeName,
      assignedBy: user.userId,
      assignedByName: userName,
      department: 'Business Development',
      clientId: client._id,
      clientName: client.company || client.name || client.clientCode,
      createdBy: user.userId,
    });

    client.history.push({
      action: 'Task Created',
      performedBy: user.userId,
      performedByName: userName,
      details: `Task "${task.title}" created${assigneeName ? ` for ${assigneeName}` : ''}`,
      timestamp: new Date(),
    });
    await client.save();

    return Task.findById(task._id).populate('assignedTo', 'firstName lastName email department');
  }

  static async updateClientTaskStatus(clientId, taskId, status, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId) || !mongoose.Types.ObjectId.isValid(taskId)) {
      throw createValidationError('Invalid ID provided');
    }
    const [client, task] = await Promise.all([Client.findById(clientId), Task.findOne({ _id: taskId, clientId })]);
    if (!client || !task) throw createNotFoundError(!client ? 'Client not found' : 'Client task not found');
    if (!this.canAccessOwnedDoc(client, user)) throw createForbiddenError('Access denied');
    if (!['To Do', 'Pending', 'In Progress', 'In Review', 'Completed', 'Blocked', 'Cancelled'].includes(status)) {
      throw createValidationError('Invalid task status');
    }
    task.status = status;
    task.progress = status === 'Completed' ? 100 : (status === 'In Progress' ? 50 : 0);
    await task.save();

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.history.push({
      action: 'Task Updated',
      performedBy: user.userId,
      performedByName: userName,
      details: `Task "${task.title}" marked as ${status}`,
      timestamp: new Date(),
    });
    await client.save();

    return Task.findById(task._id).populate('assignedTo', 'firstName lastName email department');
  }

  static async addClientAttachment(clientId, file, body = {}, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    if (!file) throw createValidationError('Please select a file to upload');
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) throw createForbiddenError('Access denied');

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.attachments.push({
      name: body.name || file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype || 'application/octet-stream',
      size: file.size || 0,
      category: body.category || 'Contract / MSA',
      uploadedBy: user.userId,
      uploadedByName: userName,
      uploadedAt: new Date(),
    });

    client.history.push({
      action: 'Document Attached',
      performedBy: user.userId,
      performedByName: userName,
      details: `Uploaded "${body.name || file.originalname}" (${body.category || 'Client Document'})`,
      timestamp: new Date(),
    });
    await client.save();
    return client.attachments;
  }

  static async getClientAttachment(clientId, attachmentId, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId) || !mongoose.Types.ObjectId.isValid(attachmentId)) {
      throw createValidationError('Invalid ID');
    }
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) throw createForbiddenError('Access denied');
    const att = client.attachments.id(attachmentId);
    if (!att) throw createNotFoundError('Attachment not found');
    const safeName = path.basename(att.storedName || '');
    const filePath = path.resolve('uploads/documents/clients', safeName);
    if (!fs.existsSync(filePath)) throw createNotFoundError('Attachment file missing on server');
    return { att, filePath };
  }

  static async deleteClientAttachment(clientId, attachmentId, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId) || !mongoose.Types.ObjectId.isValid(attachmentId)) {
      throw createValidationError('Invalid ID');
    }
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) throw createForbiddenError('Access denied');
    const att = client.attachments.id(attachmentId);
    if (!att) throw createNotFoundError('Attachment not found');
    const fileName = att.name;
    const safeName = path.basename(att.storedName || '');
    const filePath = path.resolve('uploads/documents/clients', safeName);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch { }
    }
    att.deleteOne();

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.history.push({
      action: 'Document Removed',
      performedBy: user.userId,
      performedByName: userName,
      details: `Removed document "${fileName}"`,
      timestamp: new Date(),
    });
    await client.save();
    return client.attachments;
  }

  static async updateClientHealth(id, { health, reason }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const allowed = ['Healthy', 'Attention', 'At Risk'];
    if (!allowed.includes(health)) {
      throw createValidationError(`Invalid health value. Must be one of: ${allowed.join(', ')}`);
    }

    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update client health');
    }

    const prevHealth = client.health || 'Healthy';
    if (prevHealth === health) return client;

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.health = health;
    client.history.push({
      action: 'Health Status Changed',
      performedBy: user.userId,
      performedByName: userName,
      details: `Health rating changed from ${prevHealth} to ${health}. Reason: ${reason || 'N/A'}`,
      timestamp: new Date(),
    });

    await client.save();

    await Activity.create({
      type: 'Note',
      client: client._id,
      user: user.userId,
      userName,
      title: `Client Health Updated: ${health}`,
      notes: `Rating adjusted from ${prevHealth} to ${health}. Reason: ${reason || 'Routine account health review'}`,
    });

    return Client.findById(id).populate('owner', 'firstName lastName email department');
  }

  static async deleteClient(id, user, permanent = false) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    if (!this.isBDManager(user)) {
      throw createForbiddenError('Only BD Managers or Admins have permission to archive or delete clients');
    }

    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    if (permanent && ['admin', 'super_admin'].includes(String(user.role).toLowerCase())) {
      await Client.findByIdAndDelete(id);
      return { deleted: true, permanent: true, clientId: id, clientCode: client.clientCode };
    }

    client.status = 'Archived';
    client.history.push({
      action: 'Client Archived',
      performedBy: user.userId,
      performedByName: userName,
      details: `Client account archived by ${userName}`,
      timestamp: new Date(),
    });
    await client.save();

    return { archived: true, clientId: id, clientCode: client.clientCode };
  }

  static async importClients(rawList, user) {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      throw createValidationError('No client records provided for import');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const imported = [];
    const duplicates = [];
    const errors = [];

    let count = await Client.countDocuments();

    for (let i = 0; i < rawList.length; i++) {
      const row = rawList[i];
      const email = String(row.email || '').trim().toLowerCase();
      const company = String(row.company || row.name || '').trim();

      if (!company) {
        errors.push({ row: i + 1, error: 'Company or Name is required', data: row });
        continue;
      }
      if (!email) {
        errors.push({ row: i + 1, error: 'Email is required', data: row });
        continue;
      }

      // Check existing duplicate
      const exists = await Client.findOne({
        $or: [
          { email },
          { company: { $regex: new RegExp(`^${company}$`, 'i') } },
        ],
      });

      if (exists) {
        duplicates.push({ row: i + 1, email, company, existingCode: exists.clientCode });
        continue;
      }

      count += 1;
      const clientCode = `CL-${1000 + count}`;

      try {
        const newClient = await Client.create({
          name: row.name || company,
          company,
          companyType: row.companyType || 'Private Limited',
          website: row.website || '',
          email,
          phone: row.phone || '',
          alternatePhone: row.alternatePhone || '',
          industry: row.industry || 'Technology & IT',
          address: row.address || '',
          city: row.city || '',
          state: row.state || '',
          country: row.country || 'India',
          pincode: row.pincode || '',
          status: row.status || 'Active',
          health: row.health || 'Healthy',
          clientCode,
          contactPerson: row.contactPerson || row.name || company,
          designation: row.designation || '',
          source: row.source || 'Import',
          services: Array.isArray(row.services) ? row.services : (row.services ? String(row.services).split(',').map((s) => s.trim()) : []),
          dealValue: Number(row.dealValue) || 0,
          billingAddress: row.billingAddress || row.address || '',
          gstin: row.gstin || '',
          pan: row.pan || '',
          paymentTerms: Number(row.paymentTerms) || 30,
          notes: row.notes || 'Imported via CSV',
          owner: user.userId,
          history: [
            {
              action: 'Client Imported',
              performedBy: user.userId,
              performedByName: userName,
              details: 'Bulk imported into CRM.',
              timestamp: new Date(),
            },
          ],
        });
        imported.push({ clientCode, company, email, _id: newClient._id });
      } catch (err) {
        errors.push({ row: i + 1, error: err.message, data: row });
      }
    }

    return {
      total: rawList.length,
      importedCount: imported.length,
      duplicateCount: duplicates.length,
      errorCount: errors.length,
      imported,
      duplicates,
      errors,
    };
  }

  static async exportClients(query = {}, user) {
    const data = await this.listClients({ ...query, limit: 1000 }, user);
    return data.clients || [];
  }

  // ── CLIENT CONTACT MANAGEMENT ──────────────────────────────────────────────
  static async addClientContact(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    if (!data.name && !data.email) throw createValidationError('Contact name or email is required');

    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to manage contacts for this client');
    }

    const newContact = {
      name: data.name || '',
      email: data.email ? String(data.email).trim().toLowerCase() : '',
      phone: data.phone || '',
      designation: data.designation || '',
      department: data.department || '',
      role: data.role || 'Primary Contact',
      isPrimary: Boolean(data.isPrimary),
    };

    if (newContact.isPrimary) {
      client.contacts.forEach((c) => { c.isPrimary = false; });
    }

    client.contacts.push(newContact);
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.history.push({
      action: 'Contact Added',
      performedBy: user.userId,
      performedByName: userName,
      details: `Added stakeholder: ${newContact.name} (${newContact.role})`,
      timestamp: new Date(),
    });

    await client.save();
    return client.contacts;
  }

  static async updateClientContact(id, contactId, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update client contacts');
    }

    const contact = client.contacts.id(contactId);
    if (!contact) throw createNotFoundError('Contact not found');

    if (data.name !== undefined) contact.name = data.name;
    if (data.email !== undefined) contact.email = String(data.email).trim().toLowerCase();
    if (data.phone !== undefined) contact.phone = data.phone;
    if (data.designation !== undefined) contact.designation = data.designation;
    if (data.department !== undefined) contact.department = data.department;
    if (data.role !== undefined) contact.role = data.role;
    if (data.isPrimary !== undefined) {
      contact.isPrimary = Boolean(data.isPrimary);
      if (contact.isPrimary) {
        client.contacts.forEach((c) => {
          if (c._id.toString() !== contactId) c.isPrimary = false;
        });
      }
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.history.push({
      action: 'Contact Updated',
      performedBy: user.userId,
      performedByName: userName,
      details: `Updated contact: ${contact.name}`,
      timestamp: new Date(),
    });

    await client.save();
    return client.contacts;
  }

  static async deleteClientContact(id, contactId, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to delete client contacts');
    }

    const contact = client.contacts.id(contactId);
    const contactName = contact ? contact.name : 'Contact';
    client.contacts.pull(contactId);

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.history.push({
      action: 'Contact Removed',
      performedBy: user.userId,
      performedByName: userName,
      details: `Removed stakeholder contact: ${contactName}`,
      timestamp: new Date(),
    });

    await client.save();
    return { success: true, removedContactId: contactId };
  }

  // ── CLIENT INTERNAL CRM NOTES ──────────────────────────────────────────────
  static async addClientNote(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    if (!data.content && !data.note) throw createValidationError('Note content is required');

    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to add notes for this client');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const content = (data.content || data.note).trim();

    const note = {
      content,
      createdBy: user.userId,
      createdByName: userName,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    client.crmNotes = client.crmNotes || [];
    client.crmNotes.unshift(note);

    client.history.push({
      action: 'Internal Note Added',
      performedBy: user.userId,
      performedByName: userName,
      details: `Added note: "${content.substring(0, 60)}${content.length > 60 ? '...' : ''}"`,
      timestamp: new Date(),
    });

    await client.save();

    await Activity.create({
      type: 'Note',
      client: client._id,
      user: user.userId,
      userName,
      title: 'CRM Internal Note',
      notes: content,
    });

    return client.crmNotes;
  }

  static async updateClientNote(id, noteId, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update notes for this client');
    }

    const note = client.crmNotes?.id(noteId);
    if (!note) throw createNotFoundError('Note not found');

    if (data.content || data.note) {
      note.content = (data.content || data.note).trim();
      note.updatedAt = new Date();
    }

    await client.save();
    return client.crmNotes;
  }

  static async deleteClientNote(id, noteId, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(id);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to delete notes for this client');
    }

    client.crmNotes?.pull(noteId);
    await client.save();
    return { success: true, removedNoteId: noteId };
  }

  // ── UNIFIED CHRONOLOGICAL CLIENT TIMELINE ──────────────────────────────────
  static async getClientTimeline(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(id).populate('sourceLead');
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to view this client timeline');
    }

    const leadId = client.sourceLead?._id || client.sourceLead;

    const [deals, projects, invoices, proposals, activities, meetings, handovers] = await Promise.all([
      Deal.find({ client: id }).lean(),
      Project.find({ clientId: id }).lean(),
      Invoice.find({ client: id }).lean(),
      Proposal.find({ client: id }).lean(),
      Activity.find({ $or: [{ client: id }, ...(leadId ? [{ lead: leadId }] : [])] }).populate('user', 'firstName lastName').lean(),
      CalendarEvent.find({ $or: [{ client: id }, ...(leadId ? [{ lead: leadId }] : [])] }).lean(),
      Handover.find({ client: id }).lean(),
    ]);

    const timelineEvents = [];

    // Client Creation
    timelineEvents.push({
      id: `client-created-${client._id}`,
      type: 'Client Account Initialized',
      category: 'account',
      title: `Client Account Created (${client.clientCode})`,
      description: `Account initialized with initial status ${client.status}.`,
      date: client.createdAt,
      actor: 'CRM System',
      icon: '🏢',
    });

    // Deals Won
    deals.forEach((d) => {
      timelineEvents.push({
        id: `deal-${d._id}`,
        type: 'Commercial Deal',
        category: 'deal',
        title: `Deal ${d.dealId}: ${d.title} (₹${d.finalValue})`,
        description: `Stage: ${d.stage} • Terms: ${d.paymentTerms || 'Standard'}`,
        date: d.createdAt,
        actor: d.ownerName || 'BD Team',
        icon: '💼',
        data: d,
      });
    });

    // Handovers
    handovers.forEach((h) => {
      timelineEvents.push({
        id: `handover-${h._id}`,
        type: 'Commercial Delivery Handover',
        category: 'handover',
        title: `Handover ${h.handoverId}: ${h.projectName}`,
        description: `Status: ${h.status} • Final Amount: ₹${h.finalAmount}`,
        date: h.createdAt,
        actor: 'BD & Operations',
        icon: '🤝',
        data: h,
      });
    });

    // Projects
    projects.forEach((p) => {
      timelineEvents.push({
        id: `project-${p._id}`,
        type: 'Production Project',
        category: 'project',
        title: `Project Started: ${p.name}`,
        description: `Status: ${p.status} • Priority: ${p.priority || 'Medium'} • Category: ${p.category}`,
        date: p.startDate || p.createdAt,
        actor: 'Project Manager',
        icon: '🚀',
        data: p,
      });
    });

    // Proposals & Quotes
    proposals.forEach((pr) => {
      timelineEvents.push({
        id: `proposal-${pr._id}`,
        type: `${pr.documentType || 'Proposal'} Generated`,
        category: 'proposal',
        title: `${pr.proposalNumber}: ${pr.title} (₹${pr.total})`,
        description: `Status: ${pr.status} • Valid until: ${pr.validUntil ? new Date(pr.validUntil).toLocaleDateString() : 'N/A'}`,
        date: pr.createdAt,
        actor: 'Sales Team',
        icon: '📄',
        data: pr,
      });
    });

    // Invoices & Payments
    invoices.forEach((inv) => {
      timelineEvents.push({
        id: `invoice-${inv._id}`,
        type: `Invoice ${inv.status === 'Paid' ? 'Paid' : 'Issued'}`,
        category: 'finance',
        title: `Invoice ${inv.invoiceNumber}: ₹${inv.total}`,
        description: `Paid: ₹${inv.paidAmount || 0} • Balance: ₹${inv.balance || (inv.total - (inv.paidAmount || 0))} • Status: ${inv.status}`,
        date: inv.issueDate || inv.createdAt,
        actor: 'Finance Dept',
        icon: '🧾',
        data: inv,
      });
    });

    // Meetings
    meetings.forEach((m) => {
      timelineEvents.push({
        id: `meeting-${m._id}`,
        type: `Meeting: ${m.status}`,
        category: 'meeting',
        title: m.title,
        description: `Time: ${new Date(m.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Link: ${m.meetingLink || m.location || 'Online'}`,
        date: m.startAt,
        actor: 'Account Team',
        icon: '📅',
        data: m,
      });
    });

    // Activities
    activities.forEach((act) => {
      timelineEvents.push({
        id: `activity-${act._id}`,
        type: act.type,
        category: 'activity',
        title: act.title || act.type,
        description: act.notes || act.outcome || '',
        date: act.createdAt,
        actor: act.userName || 'User',
        icon: act.type === 'Call' ? '📞' : act.type === 'WhatsApp' ? '💬' : act.type === 'Email' ? '✉️' : '📝',
        data: act,
      });
    });

    timelineEvents.sort((a, b) => new Date(b.date) - new Date(a.date));
    return timelineEvents;
  }

  // ─────────────────────────────────────────────────────────────
  // 12.1 CLIENT DASHBOARD & EXECUTIVE CRM KPIS
  // ─────────────────────────────────────────────────────────────
  static async getClientDashboardSummary(user, query = {}) {
    const isBDStaffMember = this.isBDStaff(user);
    const baseScope = (isBDStaffMember && query.owner !== 'me' && query.scope !== 'my')
      ? {}
      : {
        $or: [
          { owner: new mongoose.Types.ObjectId(user.userId) },
          { sharedWith: new mongoose.Types.ObjectId(user.userId) },
        ],
      };

    const clients = await Client.find(baseScope)
      .populate('owner', 'firstName lastName email department designation')
      .lean();
    const clientIds = clients.map((c) => c._id);

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [
      safeTotalClients,
      safeActiveClients,
      rawNewClients,
      onboardingClients,
      followUpsDueTodayCount,
      overdueFollowUpsCount,
      atRiskClients,
      openOpportunitiesCount,
      dealsWonAgg,
      unpaidInvoicesAgg,
      upcomingMeetingsCount,
      contractsDueForRenewalCount,
      followUpsDueTodayList,
      recentClientActivities,
      allDeals,
      allProposals,
    ] = await Promise.all([
      Client.countDocuments(baseScope),
      Client.countDocuments({ ...baseScope, status: 'Active' }),
      Client.countDocuments({
        ...baseScope,
        $or: [{ status: 'New' }, { createdAt: { $gte: thirtyDaysAgo } }],
      }),
      Client.countDocuments({
        ...baseScope,
        status: { $in: ['Onboarding', 'Prospect', 'New'] },
      }),
      Activity.countDocuments({
        client: { $in: clientIds },
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $gte: startOfToday, $lte: endOfToday },
      }),
      Activity.countDocuments({
        client: { $in: clientIds },
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $lt: startOfToday },
      }),
      Client.countDocuments({
        ...baseScope,
        $or: [{ health: 'At Risk' }, { status: 'At Risk' }],
      }),
      Deal.countDocuments({
        client: { $in: clientIds },
        stage: { $nin: ['Won', 'Lost'] },
      }),
      Deal.aggregate([
        { $match: { client: { $in: clientIds }, $or: [{ stage: 'Won' }, { status: 'Won' }] } },
        { $group: { _id: null, total: { $sum: '$finalValue' } } },
      ]),
      Invoice.aggregate([
        { $match: { status: { $in: ['Sent', 'Overdue', 'Partially Paid', 'Pending Approval', 'Issued'] } } },
        { $group: { _id: null, pending: { $sum: { $subtract: ['$total', '$paidAmount'] } }, count: { $sum: 1 } } },
      ]),
      CalendarEvent.countDocuments({
        startAt: { $gte: now },
        status: { $nin: ['Cancelled', 'Completed'] },
      }),
      Client.countDocuments({
        activeSubscriptions: {
          $elemMatch: {
            status: 'Active',
            renewalDate: { $gte: now, $lte: thirtyDaysFromNow },
          },
        },
      }),
      Activity.find({
        client: { $in: clientIds },
        isFollowUp: true,
        followUpStatus: 'Pending',
        followUpDate: { $gte: startOfToday, $lte: endOfToday },
      })
        .populate('client', 'name company phone email lastContact clientCode priority health')
        .populate('user', 'firstName lastName email')
        .sort({ priority: -1, followUpDate: 1 })
        .limit(25)
        .lean(),
      Activity.find({ client: { $in: clientIds } })
        .populate('client', 'name company clientCode')
        .populate('user', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Deal.find({ client: { $in: clientIds } })
        .populate('client', 'name company clientCode phone email')
        .populate('owner', 'firstName lastName email')
        .sort({ finalValue: -1 })
        .lean(),
      Proposal.find({ client: { $in: clientIds } })
        .populate('client', 'name company clientCode')
        .lean(),
    ]);

    // Consistent KPI logic: newClients can NEVER exceed totalClients in scope
    const safeNewClients = Math.min(rawNewClients, safeTotalClients);
    const wonRevenue = dealsWonAgg[0]?.total || 0;
    const clientDealSum = clients.reduce((acc, c) => acc + (c.dealValue || 0), 0);
    const totalClientValue = Math.max(wonRevenue, clientDealSum);
    const outstandingPayments = unpaidInvoicesAgg[0]?.pending || 0;

    // Value insights calculation
    const avgClientValue = safeTotalClients > 0 ? Math.round(totalClientValue / safeTotalClients) : 0;
    const highestValClient = clients.length > 0
      ? clients.reduce((max, c) => ((c.dealValue || 0) > (max?.dealValue || 0) ? c : max), clients[0])
      : null;
    const openOpportunityValue = allDeals
      .filter((d) => !['Won', 'Lost'].includes(d.stage))
      .reduce((acc, d) => acc + (Number(d.finalValue) || 0), 0);

    // Open opportunities list (Section 19)
    const openOpportunitiesList = allDeals
      .filter((d) => !['Won', 'Lost'].includes(d.stage))
      .slice(0, 10);

    // My clients list (Section 20: logged-in BD user's assigned accounts)
    const myUserIdStr = user.userId?.toString();
    const myClientsList = clients
      .filter((c) => {
        const ownerId = c.owner?._id ? c.owner._id.toString() : c.owner?.toString();
        return ownerId === myUserIdStr;
      })
      .slice(0, 10);

    // Health breakdown (Section 21)
    const healthyClientsCount = clients.filter((c) => c.health === 'Healthy').length;
    const attentionClientsCount = clients.filter((c) => ['Attention', 'Needs Attention'].includes(c.health)).length;
    const atRiskClientsCount = clients.filter((c) => c.health === 'At Risk' || c.status === 'At Risk').length;

    // Group Clients Requiring Attention (Section 18)
    const noContactClients = clients
      .filter((c) => {
        if (!c.lastContact && !c.createdAt) return true;
        const refDate = c.lastContact ? new Date(c.lastContact) : new Date(c.createdAt);
        return refDate < fourteenDaysAgo && c.status !== 'Completed' && c.status !== 'Archived';
      })
      .slice(0, 15);

    const overdueFollowUps = await Activity.find({
      client: { $in: clientIds },
      isFollowUp: true,
      followUpStatus: 'Pending',
      followUpDate: { $lt: startOfToday },
    })
      .populate('client', 'name company phone email lastContact clientCode priority health')
      .populate('user', 'firstName lastName email')
      .sort({ followUpDate: 1 })
      .limit(15)
      .lean();

    const pendingQuotations = allProposals
      .filter((p) => p.documentType === 'Quotation' && ['Draft', 'Sent', 'In Review', 'Under Review'].includes(p.status))
      .slice(0, 15);

    const pendingProposals = allProposals
      .filter((p) => p.documentType === 'Proposal' && ['Draft', 'Sent', 'Submitted', 'In Review'].includes(p.status))
      .slice(0, 15);

    const negotiationDeals = allDeals
      .filter((d) => d.stage === 'Negotiation')
      .slice(0, 15);

    const atRiskList = clients
      .filter((c) => c.health === 'At Risk' || c.status === 'At Risk')
      .slice(0, 15);

    return {
      kpis: {
        totalClients: safeTotalClients,
        activeClients: safeActiveClients,
        onboardingClients,
        atRiskClients,
        totalContractValue: totalClientValue,
        totalClientValue,
        outstandingPayments,
        pendingPayments: outstandingPayments,
        pendingPaymentsCount: unpaidInvoicesAgg[0]?.count || 0,
        newClients: safeNewClients,
        followUpsDueToday: followUpsDueTodayCount,
        overdueFollowUps: overdueFollowUpsCount,
        openOpportunities: openOpportunitiesCount,
        averageClientValue: avgClientValue,
        highestClientValue: highestValClient?.dealValue || 0,
        highestClientName: highestValClient?.company || highestValClient?.name || 'N/A',
        openOpportunityValue,
        // Operational summary
        upcomingMeetings: upcomingMeetingsCount,
        pendingTasks: followUpsDueTodayCount,
        contractsDueForRenewal: contractsDueForRenewalCount,
        operationalSummary: {
          upcomingMeetings: upcomingMeetingsCount,
          overdueFollowUps: overdueFollowUpsCount,
          pendingTasks: followUpsDueTodayCount,
          contractsDueForRenewal: contractsDueForRenewalCount,
        },
      },
      healthBreakdown: {
        healthy: healthyClientsCount,
        needsAttention: attentionClientsCount,
        atRisk: atRiskClientsCount,
      },
      followUpsDueToday: followUpsDueTodayList,
      openOpportunities: openOpportunitiesList,
      myClients: myClientsList,
      recentActivities: recentClientActivities,
      requiringAttention: {
        noContact: noContactClients,
        overdueFollowUp: overdueFollowUps,
        pendingQuotation: pendingQuotations,
        pendingProposal: pendingProposals,
        pendingNegotiation: negotiationDeals,
        atRisk: atRiskList,
      },
      valueInsights: {
        totalClientValue,
        averageClientValue: avgClientValue,
        highestClientValue: highestValClient ? { name: highestValClient.company || highestValClient.name, value: highestValClient.dealValue || 0 } : null,
        openOpportunityValue,
      },
    };
  }

  // ── 12.1.1 WON LEADS → CLIENT CONVERSION (Section 9, 29) ──────
  static async listWonLeadsForConversion(user) {
    const isBDStaffMember = this.isBDStaff(user);
    const scope = isBDStaffMember
      ? { status: { $in: ['Won', 'Converted'] } }
      : {
        status: { $in: ['Won', 'Converted'] },
        $or: [
          { owner: new mongoose.Types.ObjectId(user.userId) },
          { sharedWith: new mongoose.Types.ObjectId(user.userId) },
        ],
      };

    const wonLeads = await Lead.find(scope)
      .populate('owner', 'firstName lastName email')
      .populate('convertedClient', 'name company clientCode email')
      .sort({ updatedAt: -1 })
      .lean();

    return wonLeads;
  }

  static async convertLeadToClient(leadId, user) {
    if (!mongoose.Types.ObjectId.isValid(leadId)) {
      throw createValidationError('Invalid lead ID');
    }

    const lead = await Lead.findById(leadId);
    if (!lead) {
      throw createNotFoundError('Lead record not found');
    }
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to convert this lead to a client');
    }

    // If already converted, return existing client
    if (lead.convertedClient) {
      const existing = await Client.findById(lead.convertedClient);
      if (existing) {
        return { client: existing, alreadyConverted: true };
      }
    }

    const company = (lead.company || lead.name).trim();
    const email = lead.email ? String(lead.email).trim().toLowerCase() : '';

    // Check duplicate
    let client = null;
    if (email || company) {
      const conds = [];
      if (email) conds.push({ email });
      if (company) conds.push({ company: { $regex: new RegExp(`^${company}$`, 'i') } });
      client = await Client.findOne({ $or: conds });
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const finalValue = Number(lead.dealValue || lead.estimatedValue) || 0;

    if (!client) {
      const cCount = await Client.countDocuments();
      client = await Client.create({
        name: lead.name,
        company,
        companyType: lead.companyType || 'Private Limited',
        companySize: lead.companySize || '',
        website: lead.website || '',
        email: email || `${(lead.leadCode || 'CL').toLowerCase()}@client.placeholder`,
        phone: lead.phone || '',
        alternatePhone: lead.alternatePhone || '',
        whatsApp: lead.whatsApp || lead.phone || '',
        industry: lead.industry || 'Technology & IT',
        address: lead.location || '',
        city: lead.city || '',
        state: lead.state || '',
        country: lead.country || 'India',
        status: 'Active',
        health: 'Healthy',
        priority: lead.priority || 'Medium',
        clientType: 'Converted Lead',
        clientCode: `CL-${1000 + cCount + 1}`,
        sourceLead: lead._id,
        source: lead.source || 'Direct',
        convertedFrom: lead.leadCode || 'Lead Won',
        initialRequirement: lead.requirement || '',
        previousDiscussion: lead.notes || '',
        contactPerson: lead.contactPerson || lead.name,
        designation: lead.designation || '',
        owner: lead.owner || user.userId,
        paymentTerms: 30,
        dealValue: finalValue,
        lastContact: new Date(),
        services: lead.interestedService ? [lead.interestedService] : ['Core IT Services'],
        activeSubscriptions: lead.interestedService
          ? [
            {
              name: lead.interestedService,
              category: 'Contracted Services',
              startDate: new Date(),
              status: 'Active',
              value: finalValue,
              notes: `Converted from lead ${lead.leadCode}`,
            },
          ]
          : [],
        history: [
          {
            action: 'Lead Converted to Client',
            performedBy: user.userId,
            performedByName: userName,
            details: `Successfully converted won lead ${lead.leadCode} (${company}) to Client.`,
            timestamp: new Date(),
          },
        ],
      });
    } else {
      client.dealValue = (client.dealValue || 0) + finalValue;
      if (lead.interestedService && !client.services.includes(lead.interestedService)) {
        client.services.push(lead.interestedService);
        client.activeSubscriptions.push({
          name: lead.interestedService,
          category: 'Contracted Services',
          startDate: new Date(),
          status: 'Active',
          value: finalValue,
          notes: `Additional service from won lead ${lead.leadCode}`,
        });
      }
      client.history.push({
        action: 'Lead Linked to Existing Client',
        performedBy: user.userId,
        performedByName: userName,
        details: `Linked won lead ${lead.leadCode} to existing client account.`,
        timestamp: new Date(),
      });
      await client.save();
    }

    lead.convertedClient = client._id;
    lead.status = 'Won';
    lead.history.push({
      action: 'Converted to Client',
      performedBy: user.userId,
      performedByName: userName,
      details: `Converted lead to client account ${client.clientCode} (${client.company})`,
      timestamp: new Date(),
    });
    await lead.save();

    // Backfill historical activities so they directly link to client
    await Activity.updateMany(
      { lead: lead._id, client: null },
      { $set: { client: client._id } }
    );

    await Activity.create({
      type: 'Note',
      client: client._id,
      lead: lead._id,
      user: user.userId,
      userName,
      title: `Lead ${lead.leadCode} converted to Client ${client.clientCode}`,
      notes: `Requirements carried forward: ${lead.requirement || 'N/A'}. Contract value: ₹${finalValue}`,
      outcome: 'Converted',
    });

    return { client, alreadyConverted: false };
  }

  // ── 12.2 DUPLICATE CLIENT DETECTION ──────────────────────────
  static async checkDuplicateClient({ email, phone, company, currentClientId = null }) {
    const conditions = [];
    if (email && String(email).trim()) {
      conditions.push({ email: String(email).trim().toLowerCase() });
    }
    if (phone && String(phone).trim()) {
      const cleanPhone = String(phone).replace(/[^\d]/g, '');
      if (cleanPhone.length >= 7) {
        conditions.push({ phone: { $regex: cleanPhone.slice(-10) } });
      }
    }
    if (company && String(company).trim()) {
      conditions.push({ company: { $regex: new RegExp(`^${String(company).trim()}$`, 'i') } });
    }

    if (conditions.length === 0) {
      return { isDuplicate: false, count: 0, matches: [] };
    }

    const query = { $or: conditions };
    if (currentClientId && mongoose.Types.ObjectId.isValid(currentClientId)) {
      query._id = { $ne: new mongoose.Types.ObjectId(currentClientId) };
    }

    const matches = await Client.find(query)
      .select('name company email phone clientCode status owner health')
      .populate('owner', 'firstName lastName email')
      .lean();

    return {
      isDuplicate: matches.length > 0,
      count: matches.length,
      matches,
    };
  }

  // ── 12.3 ENTERPRISE FOLLOW-UP MANAGEMENT SYSTEM ─────────────────────────
  static deriveFollowUpStatus(followUp, now = new Date()) {
    const rawStatus = followUp.status || followUp.followUpStatus || 'Scheduled';
    if (rawStatus === 'Completed' || followUp.followUpStatus === 'Completed') return 'Completed';
    if (rawStatus === 'Cancelled' || followUp.followUpStatus === 'Cancelled') return 'Cancelled';

    if (!followUp.followUpDate) return rawStatus;
    const d = new Date(followUp.followUpDate);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (d < startOfToday) return 'Overdue';
    if (d >= startOfToday && d <= endOfToday) return 'Due Today';
    return 'Upcoming';
  }

  static async getFollowUpDashboardMetrics(user, query = {}) {
    const isBDStaffMember = this.isBDStaff(user);
    const isBDMgr = this.isBDManager(user);

    const baseScope = { isFollowUp: true, isArchived: { $ne: true } };
    if (!isBDStaffMember) {
      baseScope.user = new mongoose.Types.ObjectId(user.userId);
    } else if (query.scope === 'my' || query.view === 'my') {
      baseScope.user = new mongoose.Types.ObjectId(user.userId);
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const openStatusFilter = {
      $nin: ['Completed', 'Cancelled'],
    };

    const [
      totalOpen,
      dueToday,
      overdue,
      upcoming,
      completed,
      highPriorityOpen,
      myAssigned,
      unassigned,
    ] = await Promise.all([
      Activity.countDocuments({
        ...baseScope,
        status: openStatusFilter,
        followUpStatus: { $ne: 'Completed' },
      }),
      Activity.countDocuments({
        ...baseScope,
        status: openStatusFilter,
        followUpStatus: { $ne: 'Completed' },
        followUpDate: { $gte: startOfToday, $lte: endOfToday },
      }),
      Activity.countDocuments({
        ...baseScope,
        status: openStatusFilter,
        followUpStatus: { $ne: 'Completed' },
        followUpDate: { $lt: startOfToday },
      }),
      Activity.countDocuments({
        ...baseScope,
        status: openStatusFilter,
        followUpStatus: { $ne: 'Completed' },
        followUpDate: { $gt: endOfToday },
      }),
      Activity.countDocuments({
        ...baseScope,
        $or: [{ status: 'Completed' }, { followUpStatus: 'Completed' }],
      }),
      Activity.countDocuments({
        ...baseScope,
        status: openStatusFilter,
        followUpStatus: { $ne: 'Completed' },
        priority: { $in: ['High', 'Urgent'] },
      }),
      Activity.countDocuments({
        isFollowUp: true,
        isArchived: { $ne: true },
        status: openStatusFilter,
        followUpStatus: { $ne: 'Completed' },
        $or: [
          { user: new mongoose.Types.ObjectId(user.userId) },
          { secondaryAssignee: new mongoose.Types.ObjectId(user.userId) },
        ],
      }),
      isBDMgr
        ? Activity.countDocuments({
          isFollowUp: true,
          isArchived: { $ne: true },
          status: openStatusFilter,
          followUpStatus: { $ne: 'Completed' },
          $or: [{ user: null }, { user: { $exists: false } }],
        })
        : Promise.resolve(0),
    ]);

    return {
      totalOpen,
      dueToday,
      overdue,
      upcoming,
      completed,
      highPriorityOpen,
      myAssigned,
      unassigned,
    };
  }

  static async listAllFollowUps(query = {}, user) {
    const isBDStaffMember = this.isBDStaff(user);
    const isBDMgr = this.isBDManager(user);

    const filter = { isFollowUp: true, isArchived: { $ne: true } };

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const openFilter = {
      status: { $nin: ['Completed', 'Cancelled'] },
      followUpStatus: { $ne: 'Completed' },
    };

    // View filter
    const view = query.view || query.range || 'all';
    if (view === 'my') {
      filter.$or = [
        { user: new mongoose.Types.ObjectId(user.userId) },
        { secondaryAssignee: new mongoose.Types.ObjectId(user.userId) },
      ];
      Object.assign(filter, openFilter);
    } else if (view === 'today') {
      filter.followUpDate = { $gte: startOfToday, $lte: endOfToday };
      Object.assign(filter, openFilter);
    } else if (view === 'overdue') {
      filter.followUpDate = { $lt: startOfToday };
      Object.assign(filter, openFilter);
    } else if (view === 'upcoming') {
      filter.followUpDate = { $gt: endOfToday };
      Object.assign(filter, openFilter);
    } else if (view === 'completed') {
      filter.$or = [{ status: 'Completed' }, { followUpStatus: 'Completed' }];
    } else if (view === 'rescheduled') {
      filter.status = 'Rescheduled';
    } else if (view === 'cancelled') {
      filter.$or = [{ status: 'Cancelled' }, { followUpStatus: 'Cancelled' }];
    } else if (view === 'unassigned') {
      filter.$or = [{ user: null }, { user: { $exists: false } }];
      Object.assign(filter, openFilter);
    } else if (view === 'all') {
      // Default: if non-manager and not requesting team view, keep default accessible view
      if (!isBDStaffMember) {
        filter.user = new mongoose.Types.ObjectId(user.userId);
      }
    }

    // Specific Client filter
    if (query.client && mongoose.Types.ObjectId.isValid(query.client)) {
      filter.client = new mongoose.Types.ObjectId(query.client);
    }

    // Specific Employee filter
    if (query.employee && mongoose.Types.ObjectId.isValid(query.employee)) {
      filter.user = new mongoose.Types.ObjectId(query.employee);
    }

    // Status filter
    if (query.status && query.status !== 'all') {
      if (query.status === 'Overdue') {
        filter.followUpDate = { $lt: startOfToday };
        Object.assign(filter, openFilter);
      } else if (query.status === 'Due Today') {
        filter.followUpDate = { $gte: startOfToday, $lte: endOfToday };
        Object.assign(filter, openFilter);
      } else if (query.status === 'Completed') {
        filter.$or = [{ status: 'Completed' }, { followUpStatus: 'Completed' }];
      } else {
        filter.status = query.status;
      }
    }

    // Priority filter
    if (query.priority && query.priority !== 'all') {
      filter.priority = query.priority;
    }

    // Follow-up Type filter
    if (query.type && query.type !== 'all') {
      filter.type = query.type;
    }

    // Purpose filter
    if (query.purpose && query.purpose !== 'all') {
      filter.purpose = query.purpose;
    }

    // Date range filter
    if (query.startDate || query.endDate) {
      filter.followUpDate = filter.followUpDate || {};
      if (query.startDate) filter.followUpDate.$gte = new Date(query.startDate);
      if (query.endDate) filter.followUpDate.$lte = new Date(query.endDate);
    }

    // Text search filter
    if (query.search && query.search.trim()) {
      const searchRegex = new RegExp(query.search.trim(), 'i');
      filter.$or = [
        { title: searchRegex },
        { notes: searchRegex },
        { followUpCode: searchRegex },
        { 'contactPerson.name': searchRegex },
        { 'contactPerson.phone': searchRegex },
        { 'contactPerson.email': searchRegex },
      ];
    }

    // Sorting
    const sortField = query.sortBy || 'followUpDate';
    const sortDir = query.sortOrder === 'desc' ? -1 : 1;
    const sortObj = { [sortField]: sortDir, createdAt: -1 };

    // Pagination
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.max(1, Math.min(200, parseInt(query.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const [rawFollowUps, totalCount, metrics] = await Promise.all([
      Activity.find(filter)
        .populate('client', 'name company phone email lastContact clientCode priority health address contactPerson')
        .populate('lead', 'name company phone email leadCode requirement')
        .populate('deal', 'title dealId finalValue service stage')
        .populate('project', 'name projectCode status')
        .populate('user', 'firstName lastName email department designation')
        .populate('secondaryAssignee', 'firstName lastName email')
        .populate('completedBy', 'firstName lastName email')
        .populate('cancelledBy', 'firstName lastName email')
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .lean(),
      Activity.countDocuments(filter),
      this.getFollowUpDashboardMetrics(user, query),
    ]);

    const followUps = rawFollowUps.map((f) => {
      const derivedStatus = this.deriveFollowUpStatus(f, now);
      const isOverdue = derivedStatus === 'Overdue';
      return {
        ...f,
        followUpCode: f.followUpCode || `FU-${f._id.toString().slice(-4).toUpperCase()}`,
        derivedStatus,
        isOverdue,
      };
    });

    return {
      followUps,
      total: totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit) || 1,
      metrics,
    };
  }

  // Alias for backward compatibility
  static async listAllClientFollowUps(query = {}, user) {
    const res = await this.listAllFollowUps(query, user);
    return res.followUps || [];
  }

  static async getFollowUpDetails(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    const f = await Activity.findById(id)
      .populate('client', 'name company phone email lastContact clientCode priority health address contactPerson')
      .populate('lead', 'name company phone email leadCode requirement')
      .populate('deal', 'title dealId finalValue service stage')
      .populate('project', 'name projectCode status')
      .populate('user', 'firstName lastName email department designation')
      .populate('secondaryAssignee', 'firstName lastName email')
      .populate('completedBy', 'firstName lastName email')
      .populate('cancelledBy', 'firstName lastName email')
      .populate('nextFollowUpId', 'followUpCode title followUpDate followUpTime status')
      .lean();

    if (!f) throw createNotFoundError('Follow-up record not found');
    const derivedStatus = this.deriveFollowUpStatus(f);
    return {
      ...f,
      followUpCode: f.followUpCode || `FU-${f._id.toString().slice(-4).toUpperCase()}`,
      derivedStatus,
      isOverdue: derivedStatus === 'Overdue',
    };
  }

  static async createFollowUp(data, user) {
    const rawDate = data.followUpDate || data.dueDate;
    if (!rawDate) throw createValidationError('Follow-up due date is required');
    data.followUpDate = rawDate;
    if (!data.title && !data.purpose) throw createValidationError('Follow-up title or purpose is required');

    let client = null;
    if (data.client && mongoose.Types.ObjectId.isValid(data.client)) {
      client = await Client.findById(data.client);
      if (!client) throw createNotFoundError('Selected client not found');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const fDate = new Date(rawDate);
    const count = await Activity.countDocuments({ isFollowUp: true });
    const followUpCode = `FU-${1000 + count + 1}`;

    const assignedUserId = (data.user || data.userId || data.assignedTo) && mongoose.Types.ObjectId.isValid(data.user || data.userId || data.assignedTo)
      ? (data.user || data.userId || data.assignedTo)
      : user.userId;

    // Contact person extraction
    const contactPerson = {
      name: data.contactPersonName || data.contactPerson?.name || client?.contactPerson || '',
      designation: data.contactPersonDesignation || data.contactPerson?.designation || client?.designation || '',
      phone: data.contactPersonPhone || data.contactPerson?.phone || client?.phone || '',
      email: data.contactPersonEmail || data.contactPerson?.email || client?.email || '',
    };

    const newActivity = await Activity.create({
      type: data.type || 'Call',
      isFollowUp: true,
      followUpCode,
      client: client?._id || null,
      lead: data.lead && mongoose.Types.ObjectId.isValid(data.lead) ? data.lead : null,
      deal: data.deal && mongoose.Types.ObjectId.isValid(data.deal) ? data.deal : null,
      project: data.project && mongoose.Types.ObjectId.isValid(data.project) ? data.project : null,
      user: assignedUserId,
      secondaryAssignee: data.secondaryAssignee && mongoose.Types.ObjectId.isValid(data.secondaryAssignee) ? data.secondaryAssignee : null,
      userName,
      title: data.title || `${data.purpose || 'Follow-up'}: ${client?.company || client?.name || 'Client'}`,
      purpose: data.purpose || 'Proposal Discussion',
      notes: data.notes || data.description || '',
      contactPerson,
      followUpDate: fDate,
      followUpTime: data.followUpTime || '',
      followUpStatus: 'Pending',
      status: 'Scheduled',
      priority: data.priority || 'Medium',
      reminders: {
        reminderBeforeMinutes: Number(data.reminderBeforeMinutes) || 30,
        reminderSent: false,
      },
    });

    // Update Client's nextFollowUp if linked
    if (client) {
      if (!client.nextFollowUp || new Date(client.nextFollowUp) > fDate) {
        client.nextFollowUp = fDate;
      }
      client.history.push({
        action: 'Follow-up Scheduled',
        performedBy: user.userId,
        performedByName: userName,
        details: `Scheduled follow-up ${followUpCode} for ${fDate.toLocaleDateString()}${data.followUpTime ? ` at ${data.followUpTime}` : ''}. Purpose: ${data.purpose || 'General'}`,
        timestamp: new Date(),
      });
      await client.save();
    }

    // In-app Notification for assigned user if assigned to someone else
    if (String(assignedUserId) !== String(user.userId)) {
      try {
        await Notification.create({
          recipient: assignedUserId,
          title: 'New Follow-up Assigned',
          message: `Follow-up ${followUpCode} (${newActivity.title}) has been assigned to you by ${userName}.`,
          type: 'Info',
        });
      } catch (err) {
        // Non-blocking notification
      }
    }

    return this.getFollowUpDetails(newActivity._id, user);
  }

  // Alias for backward compatibility
  static async createClientFollowUp(clientId, data, user) {
    return this.createFollowUp({ ...data, client: clientId }, user);
  }

  static async updateFollowUp(id, data, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    const act = await Activity.findOne({ _id: id, isFollowUp: true });
    if (!act) throw createNotFoundError('Follow-up record not found');
    if (!this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update this follow-up');
    }

    const updatable = ['title', 'notes', 'priority', 'purpose', 'type', 'followUpTime'];
    updatable.forEach((field) => {
      if (data[field] !== undefined) act[field] = data[field];
    });

    if (data.status) {
      act.status = data.status;
      act.followUpStatus = data.status;
      if (data.status === 'Completed') {
        act.completedAt = new Date();
        act.completedBy = user.userId;
      }
    }
    if (data.rescheduledTo) {
      act.rescheduledTo = new Date(data.rescheduledTo);
      act.followUpDate = new Date(data.rescheduledTo);
      act.status = 'Rescheduled';
      act.followUpStatus = 'Pending';
    }
    if (data.followUpDate) act.followUpDate = new Date(data.followUpDate);
    if (data.contactPerson) act.contactPerson = { ...act.contactPerson, ...data.contactPerson };

    await act.save();
    return this.getFollowUpDetails(id, user);
  }

  static async assignFollowUp(id, { assigneeId, notes }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    if (!assigneeId || !mongoose.Types.ObjectId.isValid(assigneeId)) throw createValidationError('Valid assignee ID is required');

    const [act, targetUser] = await Promise.all([
      Activity.findById(id).populate('client', 'company name'),
      User.findById(assigneeId),
    ]);

    if (!act) throw createNotFoundError('Activity record not found');
    if (!targetUser) throw createNotFoundError('Assigned employee not found');
    if (!this.isBDManager(user) && String(act.user) !== String(user.userId)) {
      throw createForbiddenError('Access denied: only BD Managers or the current owner can reassign this follow-up');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const targetName = `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() || targetUser.email;

    act.user = targetUser._id;
    if (notes) {
      act.notes = `${act.notes ? `${act.notes}\n` : ''}[Reassigned to ${targetName} by ${userName}]: ${notes}`;
    }
    await act.save();

    // Create Notification
    try {
      await Notification.create({
        recipient: targetUser._id,
        title: 'Follow-up Assigned to You',
        message: `Follow-up ${act.followUpCode || act.title} has been assigned to you by ${userName}.`,
        type: 'Info',
      });
    } catch (err) { }

    return this.getFollowUpDetails(id, user);
  }

  static async startFollowUp(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    const act = await Activity.findOne({ _id: id, isFollowUp: true });
    if (!act) throw createNotFoundError('Follow-up record not found');
    if (!this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to start this follow-up');
    }

    act.status = 'In Progress';
    act.startedAt = new Date();
    act.startedBy = user.userId;
    await act.save();

    return this.getFollowUpDetails(id, user);
  }

  static async logFollowUpAttempt(id, { type = 'Call', outcome, notes }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    if (!outcome) throw createValidationError('Attempt outcome is required');

    const act = await Activity.findOne({ _id: id, isFollowUp: true });
    if (!act) throw createNotFoundError('Follow-up record not found');
    if (!this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update this follow-up');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    act.attempts = act.attempts || [];
    act.attempts.push({
      timestamp: new Date(),
      type: type || act.type || 'Call',
      outcome,
      notes: notes || '',
      performedBy: user.userId,
      performedByName: userName,
    });

    act.status = 'Attempted';
    act.outcome = outcome;
    if (notes) {
      act.notes = `${act.notes ? `${act.notes}\n` : ''}[Attempt (${outcome}) by ${userName}]: ${notes}`;
    }
    await act.save();

    return this.getFollowUpDetails(id, user);
  }

  static async completeFollowUp(id, data = {}, user = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    const act = await Activity.findById(id);
    if (!act) throw createNotFoundError('Activity record not found');
    if (user?.userId && !this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to complete this activity');
    }

    if (act.status === 'Completed' || act.followUpStatus === 'Completed') {
      throw createValidationError('This activity or follow-up is already completed');
    }
    if (act.status === 'Cancelled' || act.followUpStatus === 'Cancelled') {
      throw createValidationError('A cancelled meeting or activity cannot be marked as completed');
    }

    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'User';
    const userId = user?.userId || user?._id || (mongoose.Types.ObjectId.isValid(user) ? user : null);

    act.status = 'Completed';
    act.followUpStatus = 'Completed';
    act.completedAt = new Date();
    act.completedBy = userId;
    act.completedByName = userName;
    act.outcome = data.outcome || act.outcome || 'Connected';
    if (data.notes) {
      act.notes = `${act.notes ? `${act.notes}\n` : ''}[Completed by ${userName}]: ${data.notes}`;
    }

    let nextFollowUp = null;
    // Check if next follow-up is requested
    const shouldScheduleNext = Boolean(data.scheduleNextFollowUp || data.scheduleNext);
    const nextDate = data.nextFollowUpDate || data.nextDate || data.followUpDate;
    if (shouldScheduleNext && nextDate) {
      const count = await Activity.countDocuments({ isFollowUp: true });
      const nextCode = `FU-${1000 + count + 1}`;

      nextFollowUp = await Activity.create({
        type: data.nextFollowUpType || act.type || 'Call',
        isFollowUp: true,
        followUpCode: nextCode,
        client: act.client,
        lead: act.lead,
        deal: act.deal,
        project: act.project,
        user: data.nextAssigneeId || act.user,
        userName,
        title: data.nextFollowUpTitle || `Follow-up: ${act.title}`,
        purpose: data.nextFollowUpPurpose || act.purpose || 'Proposal Discussion',
        notes: data.nextFollowUpNotes || 'Next follow-up after completing previous engagement',
        contactPerson: act.contactPerson,
        followUpDate: new Date(nextDate),
        followUpTime: data.nextFollowUpTime || '',
        followUpStatus: 'Pending',
        status: 'Scheduled',
        priority: data.nextPriority || act.priority || 'Medium',
      });

      act.nextFollowUpId = nextFollowUp._id;
    }

    await act.save();

    // Update Client's lastContact and nextFollowUp
    if (act.client) {
      const client = await Client.findById(act.client);
      if (client) {
        client.lastContact = new Date();
        if (nextFollowUp) {
          client.nextFollowUp = nextFollowUp.followUpDate;
        } else {
          // Check for any remaining pending follow-up
          const nextPending = await Activity.findOne({
            client: client._id,
            isFollowUp: true,
            status: { $nin: ['Completed', 'Cancelled'] },
            followUpStatus: { $ne: 'Completed' },
          }).sort({ followUpDate: 1 });
          client.nextFollowUp = nextPending ? nextPending.followUpDate : null;
        }

        client.history.push({
          action: 'Follow-up Completed',
          performedBy: user.userId,
          performedByName: userName,
          details: `Completed follow-up ${act.followUpCode || act.title}. Outcome: ${act.outcome}${nextFollowUp ? `. Next follow-up ${nextFollowUp.followUpCode} scheduled.` : ''}`,
          timestamp: new Date(),
        });
        await client.save();
      }
    }

    const updatedAct = await this.getFollowUpDetails(id, user);
    return {
      followUp: updatedAct,
      nextFollowUp: nextFollowUp ? await this.getFollowUpDetails(nextFollowUp._id, user) : null,
    };
  }

  // Alias for backward compatibility
  static async completeClientFollowUp(activityId, data, user) {
    const res = await this.completeFollowUp(activityId, data, user);
    return res.followUp;
  }

  static async rescheduleFollowUp(id, data = {}, user = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    const newDateStr = data.rescheduledToDate || data.rescheduledTo || data.newDate || data.followUpDate || data.dueDate;
    if (!newDateStr) throw createValidationError('New follow-up date is required');

    const act = await Activity.findById(id);
    if (!act) throw createNotFoundError('Activity record not found');
    if (user?.userId && !this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to reschedule this activity');
    }

    if (act.status === 'Completed' || act.followUpStatus === 'Completed') {
      throw createValidationError('Cannot reschedule an activity or follow-up that is already completed');
    }
    if (act.status === 'Cancelled' || act.followUpStatus === 'Cancelled') {
      throw createValidationError('Cannot reschedule a cancelled activity or follow-up');
    }

    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'User';
    const userId = user?.userId || user?._id || (mongoose.Types.ObjectId.isValid(user) ? user : null);
    const newDate = new Date(newDateStr);
    const newTime = data.rescheduledToTime || data.newTime || data.followUpTime || act.followUpTime || '';

    act.isFollowUp = true;
    act.reschedulingHistory = act.reschedulingHistory || [];
    act.reschedulingHistory.push({
      fromDate: act.followUpDate || act.nextFollowUpDate,
      fromTime: act.followUpTime,
      toDate: newDate,
      toTime: newTime,
      reason: data.reason || data.notes || 'Client requested reschedule',
      rescheduledBy: userId,
      rescheduledByName: userName,
      timestamp: new Date(),
    });

    act.followUpDate = newDate;
    act.nextFollowUpDate = newDate;

    act.followUpDate = newDate;
    act.followUpTime = newTime;
    act.rescheduledTo = newDate;
    act.status = 'Rescheduled';
    act.followUpStatus = 'Pending';
    if (data.notes) {
      act.notes = `${act.notes ? `${act.notes}\n` : ''}[Rescheduled by ${userName}]: ${data.notes}`;
    }

    // Optional re-assignment on reschedule
    if (data.assigneeId && mongoose.Types.ObjectId.isValid(data.assigneeId)) {
      act.user = data.assigneeId;
    }

    await act.save();

    // Update Client
    if (act.client) {
      const client = await Client.findById(act.client);
      if (client) {
        client.nextFollowUp = newDate;
        client.history.push({
          action: 'Follow-up Rescheduled',
          performedBy: user.userId,
          performedByName: userName,
          details: `Rescheduled follow-up ${act.followUpCode || act.title} to ${newDate.toLocaleDateString()} at ${newTime}. Reason: ${data.reason || 'N/A'}`,
          timestamp: new Date(),
        });
        await client.save();
      }
    }

    return this.getFollowUpDetails(id, user);
  }

  // Alias for backward compatibility
  static async rescheduleClientFollowUp(activityId, data, user) {
    return this.rescheduleFollowUp(activityId, data, user);
  }

  static async cancelFollowUp(id, data = {}, user = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid activity / follow-up ID');
    const reason = (typeof data === 'string' ? data : data.reason || data.notes || data.cancellationReason || '').trim() || 'Cancelled by user';

    const act = await Activity.findById(id);
    if (!act) throw createNotFoundError('Activity record not found');
    if (user?.userId && !this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to cancel this activity');
    }

    const userName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'User';
    const userId = user?.userId || user?._id || (mongoose.Types.ObjectId.isValid(user) ? user : null);

    act.status = 'Cancelled';
    act.followUpStatus = 'Cancelled';
    act.cancellationReason = reason;
    act.cancelledBy = userId;
    act.cancelledByName = userName;
    act.cancelledAt = new Date();
    await act.save();

    // Update Client history
    if (act.client) {
      const client = await Client.findById(act.client);
      if (client) {
        client.history.push({
          action: 'Follow-up Cancelled',
          performedBy: user.userId,
          performedByName: userName,
          details: `Cancelled follow-up ${act.followUpCode || act.title}. Reason: ${reason}`,
          timestamp: new Date(),
        });
        await client.save();
      }
    }

    return this.getFollowUpDetails(id, user);
  }

  static async reopenFollowUp(id, { reason }, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    const act = await Activity.findOne({ _id: id, isFollowUp: true });
    if (!act) throw createNotFoundError('Follow-up record not found');
    if (!this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to reopen this follow-up');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    act.status = 'Scheduled';
    act.followUpStatus = 'Pending';
    act.reopenedAt = new Date();
    act.reopenedBy = user.userId;
    act.reopenedByName = userName;
    if (reason) {
      act.notes = `${act.notes ? `${act.notes}\n` : ''}[Reopened by ${userName}]: ${reason}`;
    }
    await act.save();

    return this.getFollowUpDetails(id, user);
  }

  static async deleteFollowUp(id, user, permanent = false) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid follow-up ID');
    const act = await Activity.findOne({ _id: id, isFollowUp: true });
    if (!act) throw createNotFoundError('Follow-up record not found');
    if (!this.canAccessOwnedDoc(act, user)) {
      throw createForbiddenError('Access denied: you do not have permission to delete this follow-up');
    }

    if (permanent && this.isPrivileged(user)) {
      await Activity.deleteOne({ _id: id });
      return { success: true, permanent: true };
    }

    act.isArchived = true;
    await act.save();
    return { success: true, archived: true };
  }

  static async bulkAssignFollowUps({ ids = [], assigneeId, reason }, user) {
    if (!this.isBDManager(user)) throw createForbiddenError('Only BD Managers or Admins can bulk reassign follow-ups');
    if (!Array.isArray(ids) || ids.length === 0) throw createValidationError('Follow-up IDs are required');
    if (!assigneeId || !mongoose.Types.ObjectId.isValid(assigneeId)) throw createValidationError('Assignee ID is required');

    const targetUser = await User.findById(assigneeId);
    if (!targetUser) throw createNotFoundError('Assigned employee not found');

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const targetName = `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() || targetUser.email;

    await Activity.updateMany(
      { _id: { $in: ids }, isFollowUp: true },
      { $set: { user: targetUser._id } }
    );

    try {
      await Notification.create({
        recipient: targetUser._id,
        title: 'Bulk Follow-ups Assigned',
        message: `${ids.length} follow-up tasks have been assigned to you by ${userName}.`,
        type: 'Info',
      });
    } catch (e) { }

    return { success: true, count: ids.length, assignedTo: targetName };
  }

  static async bulkRescheduleFollowUps({ ids = [], date, time, reason }, user) {
    if (!Array.isArray(ids) || ids.length === 0) throw createValidationError('Follow-up IDs are required');
    if (!date) throw createValidationError('New date is required');

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const newDate = new Date(date);
    const newTime = time || '';

    const items = await Activity.find({ _id: { $in: ids }, isFollowUp: true });
    for (const item of items) {
      item.reschedulingHistory = item.reschedulingHistory || [];
      item.reschedulingHistory.push({
        fromDate: item.followUpDate,
        fromTime: item.followUpTime,
        toDate: newDate,
        toTime: newTime,
        reason: reason || 'Bulk rescheduled',
        rescheduledBy: user.userId,
        rescheduledByName: userName,
        timestamp: new Date(),
      });
      item.followUpDate = newDate;
      item.followUpTime = newTime;
      item.rescheduledTo = newDate;
      item.status = 'Rescheduled';
      item.followUpStatus = 'Pending';
      await item.save();
    }

    return { success: true, count: items.length };
  }

  static async exportFollowUps(query = {}, user) {
    const res = await this.listAllFollowUps({ ...query, limit: 2000 }, user);
    return res.followUps || [];
  }

  static async getFollowUpCalendar(query = {}, user) {
    const isBDStaffMember = this.isBDStaff(user);
    const scope = { isFollowUp: true, isArchived: { $ne: true } };

    if (!isBDStaffMember) {
      scope.user = new mongoose.Types.ObjectId(user.userId);
    } else if (query.employee && mongoose.Types.ObjectId.isValid(query.employee)) {
      scope.user = new mongoose.Types.ObjectId(query.employee);
    }

    if (query.startDate || query.endDate) {
      scope.followUpDate = {};
      if (query.startDate) scope.followUpDate.$gte = new Date(query.startDate);
      if (query.endDate) scope.followUpDate.$lte = new Date(query.endDate);
    }

    const items = await Activity.find(scope)
      .populate('client', 'company name clientCode')
      .populate('user', 'firstName lastName')
      .lean();

    return items.map((f) => {
      const start = f.followUpDate ? new Date(f.followUpDate).toISOString().split('T')[0] : '';
      return {
        id: f._id,
        title: `${f.followUpCode || 'FU'}: ${f.title}`,
        start,
        allDay: true,
        time: f.followUpTime || 'Time not set',
        status: f.status || f.followUpStatus || 'Scheduled',
        priority: f.priority || 'Medium',
        clientName: f.client?.company || f.client?.name || 'N/A',
        assignedTo: f.user ? `${f.user.firstName} ${f.user.lastName || ''}`.trim() : 'Unassigned',
      };
    });
  }

  static async getFollowUpAnalytics(query = {}, user) {
    const isBDStaffMember = this.isBDStaff(user);
    const baseScope = { isFollowUp: true, isArchived: { $ne: true } };

    if (!isBDStaffMember) {
      baseScope.user = new mongoose.Types.ObjectId(user.userId);
    } else if (query.employee && mongoose.Types.ObjectId.isValid(query.employee)) {
      baseScope.user = new mongoose.Types.ObjectId(query.employee);
    }

    const items = await Activity.find(baseScope)
      .populate('client', 'company name industry')
      .populate('user', 'firstName lastName')
      .lean();

    const totalScheduled = items.length;
    const completedItems = items.filter((f) => f.status === 'Completed' || f.followUpStatus === 'Completed');
    const totalCompleted = completedItems.length;
    const completionRate = totalScheduled > 0 ? Math.round((totalCompleted / totalScheduled) * 100) : 0;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);

    const overdueItems = items.filter(
      (f) =>
        f.status !== 'Completed' &&
        f.followUpStatus !== 'Completed' &&
        f.status !== 'Cancelled' &&
        f.followUpDate &&
        new Date(f.followUpDate) < startOfToday
    );
    const overdueCount = overdueItems.length;

    let totalOverdueDays = 0;
    overdueItems.forEach((f) => {
      const diffMs = now - new Date(f.followUpDate);
      totalOverdueDays += Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    });
    const avgOverdueDays = overdueCount > 0 ? Math.round(totalOverdueDays / overdueCount) : 0;

    const rescheduledItems = items.filter((f) => f.status === 'Rescheduled' || (f.reschedulingHistory && f.reschedulingHistory.length > 0));
    const reschedulingRate = totalScheduled > 0 ? Math.round((rescheduledItems.length / totalScheduled) * 100) : 0;

    // Outcome Breakdown
    const outcomeMap = {};
    completedItems.forEach((f) => {
      const o = f.outcome || 'Connected';
      outcomeMap[o] = (outcomeMap[o] || 0) + 1;
    });

    // Type Breakdown
    const typeMap = {};
    items.forEach((f) => {
      const t = f.type || 'Call';
      typeMap[t] = (typeMap[t] || 0) + 1;
    });

    // Purpose Breakdown
    const purposeMap = {};
    items.forEach((f) => {
      const p = f.purpose || 'Proposal Discussion';
      purposeMap[p] = (purposeMap[p] || 0) + 1;
    });

    // By Employee
    const employeeMap = {};
    items.forEach((f) => {
      const empName = f.user ? `${f.user.firstName} ${f.user.lastName || ''}`.trim() : 'Unassigned';
      if (!employeeMap[empName]) {
        employeeMap[empName] = { scheduled: 0, completed: 0, overdue: 0 };
      }
      employeeMap[empName].scheduled += 1;
      if (f.status === 'Completed' || f.followUpStatus === 'Completed') employeeMap[empName].completed += 1;
      if (f.status !== 'Completed' && f.status !== 'Cancelled' && f.followUpDate && new Date(f.followUpDate) < startOfToday) {
        employeeMap[empName].overdue += 1;
      }
    });

    return {
      totalScheduled,
      totalCompleted,
      completionRate,
      overdueCount,
      avgOverdueDays,
      rescheduledCount: rescheduledItems.length,
      reschedulingRate,
      outcomeBreakdown: outcomeMap,
      typeBreakdown: typeMap,
      purposeBreakdown: purposeMap,
      employeeBreakdown: Object.entries(employeeMap).map(([name, stats]) => ({ name, ...stats })),
    };
  }

  static async getClientFollowUps(clientId, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    return this.listAllFollowUps({ client: clientId, limit: 100 }, user);
  }


  // ── 12.4 CLIENT COMMUNICATION LOGGING ────────────────────────
  static async logClientCommunication(clientId, data, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    if (!data.summary && !data.title && !data.notes) throw createValidationError('Communication summary or notes required');

    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const commType = data.type || 'Call';
    const commDate = data.date ? new Date(data.date) : new Date();

    const activity = await Activity.create({
      type: commType,
      client: clientId,
      user: user.userId,
      userName,
      title: data.summary || data.title || `${commType} with ${client.contactPerson || client.company}`,
      notes: data.notes || data.summary || '',
      outcome: data.outcome || 'Connected',
      nextAction: data.nextAction || '',
      nextFollowUpDate: data.nextFollowUpDate ? new Date(data.nextFollowUpDate) : null,
    });

    client.lastContact = commDate;

    if (data.nextFollowUpDate) {
      client.nextFollowUp = new Date(data.nextFollowUpDate);
      await Activity.create({
        type: 'Follow-up',
        client: clientId,
        user: user.userId,
        userName,
        title: `Follow-up: ${client.company}`,
        notes: data.nextAction || `Follow-up after ${commType}`,
        outcome: 'Pending',
        isFollowUp: true,
        followUpDate: new Date(data.nextFollowUpDate),
        followUpTime: data.nextFollowUpTime || '',
        followUpStatus: 'Pending',
        priority: data.priority || 'Medium',
      });
    }

    client.history.push({
      action: `${commType} Recorded`,
      performedBy: user.userId,
      performedByName: userName,
      details: `${commType} logged. Outcome: ${data.outcome || 'Connected'}. Summary: ${data.summary || data.notes || ''}`,
      timestamp: new Date(),
    });

    await client.save();
    return activity;
  }

  // ── 12.5 CLIENT OPPORTUNITIES & STAGE LIFECYCLE ──────────────
  static async getClientOpportunities(clientId, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(clientId).select('owner sharedWith createdBy').lean();
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to view opportunities for this client');
    }
    const deals = await Deal.find({ client: clientId, isArchived: { $ne: true } })
      .populate('owner', 'firstName lastName email')
      .populate('proposal', 'proposalNumber title total status')
      .sort({ createdAt: -1 })
      .lean();
    return deals;
  }

  static async createClientOpportunity(clientId, data, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    if (!data.title && !data.opportunityName) throw createValidationError('Opportunity title or name is required');

    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to add opportunities to this client');
    }

    const count = await Deal.countDocuments();
    const dealId = `OPP-${new Date().getFullYear()}-${String(1001 + count).padStart(4, '0')}`;
    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const finalValue = Number(data.expectedValue || data.finalValue) || 0;
    const oppTitle = (data.title || data.opportunityName).trim();

    const deal = await Deal.create({
      dealId,
      title: oppTitle,
      client: clientId,
      company: client.company || client.name,
      service: data.service || 'Digital Solutions',
      stage: data.stage || 'Identified',
      status: data.stage === 'Won' ? 'Won' : data.stage === 'Lost' ? 'Lost' : 'Opportunity',
      finalValue,
      expectedCloseDate: data.expectedClosingDate ? new Date(data.expectedClosingDate) : (data.expectedCloseDate ? new Date(data.expectedCloseDate) : null),
      nextAction: data.nextAction || '',
      notes: data.notes || '',
      requirements: data.requirements || '',
      owner: (data.owner && mongoose.Types.ObjectId.isValid(data.owner)) ? data.owner : user.userId,
      ownerName: userName,
      lastActivityDate: new Date(),
    });

    client.deals = client.deals || [];
    client.deals.push(deal._id);

    client.history.push({
      action: 'Opportunity Created',
      performedBy: user.userId,
      performedByName: userName,
      details: `Created opportunity ${dealId}: ${deal.title} (₹${finalValue}). Stage: ${deal.stage}`,
      timestamp: new Date(),
    });
    await client.save();

    await Activity.create({
      type: 'Opportunity Created',
      client: clientId,
      deal: deal._id,
      user: user.userId,
      userName,
      title: `Opportunity Created: ${deal.title}`,
      notes: `Service: ${deal.service} • Value: ₹${finalValue} • Stage: ${deal.stage}`,
    });

    return deal;
  }

  static async updateOpportunityStage(dealId, data, user) {
    if (!mongoose.Types.ObjectId.isValid(dealId)) throw createValidationError('Invalid opportunity/deal ID');
    const deal = await Deal.findById(dealId);
    if (!deal) throw createNotFoundError('Opportunity not found');
    if (!this.canAccessOwnedDoc(deal, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update this opportunity');
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const prevStage = deal.stage;
    const newStage = data.stage;

    deal.stage = newStage;
    deal.lastActivityDate = new Date();
    if (data.nextAction !== undefined) deal.nextAction = data.nextAction;
    if (data.finalValue !== undefined) deal.finalValue = Number(data.finalValue);
    if (data.expectedCloseDate) deal.expectedCloseDate = new Date(data.expectedCloseDate);
    if (data.notes !== undefined) deal.notes = data.notes;

    // Track stage progression history
    if (newStage && newStage !== prevStage) {
      deal.stageHistory = deal.stageHistory || [];
      deal.stageHistory.push({
        fromStage: prevStage || 'Identified',
        toStage: newStage,
        date: new Date(),
        changedBy: user.userId,
        changedByName: userName,
        note: data.notes || data.stageChangeNote || `Stage updated from ${prevStage || 'Identified'} to ${newStage}`,
      });
    }

    if (newStage === 'Won') {
      deal.status = 'Won';
      if (deal.client) {
        const client = await Client.findById(deal.client);
        if (client) {
          client.dealValue = (client.dealValue || 0) + (deal.finalValue || 0);
          client.history.push({
            action: 'Opportunity Won',
            performedBy: user.userId,
            performedByName: userName,
            details: `Opportunity ${deal.dealId} won! Final contract value: ₹${deal.finalValue}`,
            timestamp: new Date(),
          });
          await client.save();
        }
      }
    } else if (newStage === 'Lost') {
      deal.status = 'Lost';
      deal.lostReason = data.lostReason || 'Not Specified';
      deal.lostDate = data.lostDate ? new Date(data.lostDate) : new Date();
      deal.competitor = data.competitor || '';
      deal.futureFollowUpDate = data.futureFollowUpDate ? new Date(data.futureFollowUpDate) : null;
      if (data.lostNotes) deal.notes = `${deal.notes ? `${deal.notes}\n` : ''}[Lost]: ${data.lostNotes}`;

      if (deal.client) {
        const client = await Client.findById(deal.client);
        if (client) {
          client.history.push({
            action: 'Opportunity Lost',
            performedBy: user.userId,
            performedByName: userName,
            details: `Opportunity ${deal.dealId} marked lost. Reason: ${deal.lostReason}. Competitor: ${deal.competitor || 'None'}`,
            timestamp: new Date(),
          });
          if (deal.futureFollowUpDate) {
            client.nextFollowUp = deal.futureFollowUpDate;
            await Activity.create({
              type: 'Follow-up',
              client: client._id,
              user: user.userId,
              userName,
              title: `Follow-up on Lost Deal: ${deal.title}`,
              notes: `Check back on opportunity ${deal.dealId}. Reason lost was: ${deal.lostReason}`,
              outcome: 'Pending',
              isFollowUp: true,
              followUpDate: deal.futureFollowUpDate,
              followUpTime: '',
              followUpStatus: 'Pending',
              priority: 'Low',
            });
          }
          await client.save();
        }
      }
    } else {
      deal.status = 'Opportunity';
    }

    await deal.save();

    await Activity.create({
      type: 'Opportunity Updated',
      client: deal.client,
      deal: deal._id,
      user: user.userId,
      userName,
      title: `Opportunity Stage: ${prevStage} → ${newStage}`,
      notes: `Updated by ${userName}. Next Action: ${deal.nextAction || 'None'}`,
    });

    return deal;
  }

  // ── 12.6 CLIENT SERVICES (SUBSCRIPTIONS & RENEWALS) ──────────
  static async getClientServices(clientId, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(clientId).select('activeSubscriptions services').lean();
    if (!client) throw createNotFoundError('Client not found');
    return {
      activeSubscriptions: client.activeSubscriptions || [],
      services: client.services || [],
    };
  }

  static async addClientService(clientId, data, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    if (!data.name) throw createValidationError('Service name is required');

    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to modify client services');
    }

    const newSub = {
      name: data.name.trim(),
      category: data.category || 'Digital Services',
      startDate: data.startDate ? new Date(data.startDate) : new Date(),
      endDate: data.endDate ? new Date(data.endDate) : null,
      renewalDate: data.renewalDate ? new Date(data.renewalDate) : null,
      status: data.status || 'Active',
      value: Number(data.value) || 0,
      assignedTeam: data.assignedTeam || 'Operations',
      notes: data.notes || '',
    };

    client.activeSubscriptions = client.activeSubscriptions || [];
    client.activeSubscriptions.push(newSub);

    if (!client.services.includes(newSub.name)) {
      client.services.push(newSub.name);
    }

    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    client.history.push({
      action: 'Service Added',
      performedBy: user.userId,
      performedByName: userName,
      details: `Added active service: ${newSub.name} (₹${newSub.value}). Renewal: ${newSub.renewalDate ? newSub.renewalDate.toLocaleDateString() : 'N/A'}`,
      timestamp: new Date(),
    });

    await client.save();
    return client.activeSubscriptions;
  }

  static async updateClientService(clientId, serviceId, data, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to update client services');
    }

    const sub = client.activeSubscriptions?.id(serviceId);
    if (!sub) throw createNotFoundError('Service subscription not found');

    if (data.name !== undefined) sub.name = data.name.trim();
    if (data.category !== undefined) sub.category = data.category;
    if (data.startDate !== undefined) sub.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.endDate !== undefined) sub.endDate = data.endDate ? new Date(data.endDate) : null;
    if (data.renewalDate !== undefined) sub.renewalDate = data.renewalDate ? new Date(data.renewalDate) : null;
    if (data.status !== undefined) sub.status = data.status;
    if (data.value !== undefined) sub.value = Number(data.value);
    if (data.assignedTeam !== undefined) sub.assignedTeam = data.assignedTeam;
    if (data.notes !== undefined) sub.notes = data.notes;

    await client.save();
    return client.activeSubscriptions;
  }

  static async deleteClientService(clientId, serviceId, user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(clientId);
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to delete client services');
    }

    client.activeSubscriptions?.pull(serviceId);
    await client.save();
    return { success: true, removedServiceId: serviceId };
  }

  // ── 12.7 BUSINESS GROWTH ASSISTANT (AI & CONTEXTUAL STRATEGY) ─
  static async getClientRecommendationsOverview(user) {
    const scope = this.clientScope(user);

    const clients = await Client.find(scope)
      .select('name company clientCode industry status health dealValue services lastContact nextFollowUp')
      .populate('owner', 'firstName lastName')
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    return clients;
  }

  static async generateClientRecommendation(clientId, actionType = 'strategy', user) {
    if (!mongoose.Types.ObjectId.isValid(clientId)) throw createValidationError('Invalid client ID');
    const client = await Client.findById(clientId).populate('owner', 'firstName lastName email').lean();
    if (!client) throw createNotFoundError('Client not found');
    if (!this.canAccessOwnedDoc(client, user)) {
      throw createForbiddenError('Access denied: you do not have permission to view recommendations for this client');
    }
    if (!client) throw createNotFoundError('Client not found');

    const [deals, proposals, activities] = await Promise.all([
      Deal.find({ client: clientId }).sort({ createdAt: -1 }).lean(),
      Proposal.find({ client: clientId }).sort({ createdAt: -1 }).lean(),
      Activity.find({ client: clientId }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const now = new Date();
    const lastContactDate = client.lastContact
      ? new Date(client.lastContact)
      : activities[0]?.createdAt
        ? new Date(activities[0].createdAt)
        : null;
    const daysSinceLastContact = lastContactDate
      ? Math.floor((now - lastContactDate) / (1000 * 60 * 60 * 24))
      : 999;

    const existingServices = [
      ...(client.services || []),
      ...((client.activeSubscriptions || []).map((s) => s.name)),
    ];
    const uniqueServices = Array.from(new Set(existingServices.filter(Boolean)));

    const wonDeals = deals.filter((d) => d.stage === 'Won');
    const openDeals = deals.filter((d) => !['Won', 'Lost'].includes(d.stage));
    const recentActivitiesSummary = activities
      .map((a) => `${a.type} (${new Date(a.createdAt).toLocaleDateString()}): ${a.title || a.notes || ''}`)
      .join(' | ');

    return this.buildContextualRecommendation({
      client,
      industry: client.industry || 'Technology & IT',
      company: client.company || client.name,
      contactPerson: client.contactPerson || client.name,
      uniqueServices,
      daysSinceLastContact,
      openDeals,
      wonDeals,
      proposals,
      activities,
      actionType,
      recentActivitiesSummary,
    });
  }

  static buildContextualRecommendation({
    client,
    industry,
    company,
    contactPerson,
    uniqueServices,
    daysSinceLastContact,
    openDeals,
    wonDeals,
    proposals,
    activities,
    actionType,
    recentActivitiesSummary,
  }) {
    const servicesText = uniqueServices.length > 0 ? uniqueServices.join(', ') : 'No contracted services recorded yet';
    const contactText = daysSinceLastContact === 999 ? 'No previous direct contact logged' : `${daysSinceLastContact} day(s) ago`;
    const openOppText = openDeals.length > 0 ? `${openDeals.length} active deal(s) (₹${openDeals.reduce((a, b) => a + (b.finalValue || 0), 0).toLocaleString('en-IN')})` : 'No open opportunities';

    // Industry-specific service recommendations matrix
    const industryMatrix = {
      'Technology & IT': ['Cloud Infrastructure & DevOps', 'Cybersecurity Audit & Pentesting', 'Microservices Architecture', 'AI / LLM Integration', 'Annual Maintenance Contract (AMC)'],
      'Healthcare': ['HIPAA-Compliant Patient Portal', 'Clinic Appointment Automation', 'Local Healthcare SEO & GMB', 'Telehealth Mobile App', 'Google Ads for Specialized Care'],
      'Real Estate': ['High-Conversion Property Landing Pages', 'Meta Lead Ads & Retargeting', 'WhatsApp Chatbot Automation', 'Virtual 3D Tour Integration', 'CRM Pipeline Integration'],
      'E-Commerce & Retail': ['Conversion Rate Optimization (CRO)', 'Omnichannel Performance Marketing', 'Shopify Plus / Headless Architecture', 'Cart Abandonment Automation', 'Inventory ERP Sync'],
      'Hospitality & Tourism': ['Direct Booking Engine Engine', 'Google Business Profile Optimization', 'Social Media Influencer Management', 'Food Ordering Automation', 'Reputation & Review Management'],
      'Manufacturing': ['B2B Export Lead Generation', 'Custom ERP & Inventory Portal', 'Industrial Catalog Website', 'Distributor Onboarding Automation', 'Corporate Video & Branding'],
      'Education': ['Student Admission Funnel Automation', 'Learning Management System (LMS)', 'Google Search Ads for Courses', 'Parent Communication WhatsApp Bot', 'Virtual Campus Walkthrough'],
      'Finance & Banking': ['Fintech Regulatory Compliance UX', 'Secure Client Onboarding KYC Portal', 'Financial Calculators & Lead Magnets', 'LinkedIn Enterprise B2B Ads', 'Data Security Architecture'],
    };

    const suggestedCatalog = industryMatrix[industry] || industryMatrix['Technology & IT'];
    const unservedServices = suggestedCatalog.filter((s) => !uniqueServices.some((u) => u.toLowerCase().includes(s.toLowerCase().slice(0, 5))));

    switch (actionType) {
      case 'strategy':
        return {
          actionType: 'strategy',
          title: `Executive Account Growth Strategy • ${company}`,
          contextSummary: `Industry: ${industry} • Active Services: ${servicesText} • Last Contact: ${contactText} • Pipeline: ${openOppText}`,
          recommendedAction: `Execute a structured 90-Day Account Expansion Plan focusing on ${unservedServices[0] || 'Digital Transformation'} & Retainer Stabilization.`,
          why: `Client currently operates with ${uniqueServices.length} contracted service(s). In ${industry}, clients who add ${unservedServices[0] || 'Automation'} experience higher retention and 38% greater lifetime contract value.`,
          suggestedDiscussion: `Present a Quarterly Business Review (QBR) summarizing delivered ROI to date, followed by a roadmap demonstration for ${unservedServices[0] || 'Process Automation'}.`,
          potentialService: `${unservedServices.slice(0, 2).join(' + ')}`,
          recommendedFollowUp: daysSinceLastContact > 14 ? 'Immediate: Within 24-48 Hours' : 'Within 3-5 Business Days',
          milestones: [
            'Week 1: Schedule Executive QBR & review operational KPIs',
            `Week 3: Deliver proof-of-concept proposal for ${unservedServices[0] || 'New Services'}`,
            'Week 6: Commercial negotiation & contract renewal lock-in',
            'Week 12: Expansion sign-off & multi-quarter retainer billing',
          ],
        };

      case 'next_action':
        return {
          actionType: 'next_action',
          title: `Next Best Action for Business Developer`,
          contextSummary: `Account: ${company} (${contactPerson}) • Health: ${client.health} • Status: ${client.status}`,
          recommendedAction: daysSinceLastContact > 21
            ? `Re-engagement outreach: Initiate high-touch call with ${contactPerson} regarding quarterly performance.`
            : openDeals.length > 0
              ? `Accelerate open opportunity "${openDeals[0].title}" towards ${openDeals[0].stage === 'Proposal' ? 'Quotation & Commercial Review' : 'Final Negotiation'}.`
              : `Schedule a 20-minute Strategy Alignment Call to introduce ${unservedServices[0] || 'Performance Optimization'}.`,
          why: daysSinceLastContact > 21
            ? `Account has had no documented touchpoint for ${daysSinceLastContact} days. Without regular check-ins, client health risks degradation.`
            : openDeals.length > 0
              ? `Open opportunity has ₹${(openDeals[0].finalValue || 0).toLocaleString('en-IN')} pending in ${openDeals[0].stage} stage.`
              : `Client has established relationship in ${industry} with strong potential for service cross-selling.`,
          suggestedDiscussion: `Ask: "How has the current ${uniqueServices[0] || 'service'} performance impacted your customer acquisition this month? We have benchmark data from other ${industry} peers we'd like to share."`,
          potentialService: unservedServices[0] || 'Managed Support Retainer',
          recommendedFollowUp: 'Within 2–3 Days',
        };

      case 'lead_generation':
        return {
          actionType: 'lead_generation',
          title: `Account Referral & Subsidiary Expansion Playbook`,
          contextSummary: `Company: ${company} • Location: ${client.city || 'India'} • Industry: ${industry}`,
          recommendedAction: `Leverage successful delivery milestones with ${contactPerson} to request referrals to industry peers and sister companies.`,
          why: `Satisfied B2B clients in ${industry} represent the highest-converting source of warm qualified leads with zero ad acquisition cost.`,
          suggestedDiscussion: `"We've really enjoyed partnering with ${company} on your ${uniqueServices[0] || 'initiatives'}. Do you know 1 or 2 fellow business leaders in your network who could benefit from similar outcomes?"`,
          potentialService: 'Client Referral Program Incentive / Enterprise Partnership',
          recommendedFollowUp: 'At the conclusion of the next successful milestone delivery',
        };

      case 'follow_up':
        return {
          actionType: 'follow_up',
          title: `Contextual Follow-Up Script & Timing`,
          contextSummary: `Last Contact: ${contactText} • Next Scheduled: ${client.nextFollowUp ? new Date(client.nextFollowUp).toLocaleDateString() : 'None Scheduled'}`,
          recommendedAction: `Send targeted message via WhatsApp/Email followed by a direct phone call to ${contactPerson}.`,
          why: `Proactive follow-ups with contextual business updates show accountability and keep AASHA SM TECH top-of-mind before competitors pitch.`,
          suggestedDiscussion: `Draft Script:\n"Hi ${contactPerson}, hope you're having a productive week! I was reviewing our recent progress on ${uniqueServices[0] || 'our work'} and spotted a key opportunity in ${industry} search trends that could drive additional revenue for ${company}. When would you have 10 minutes this Wednesday or Thursday to review?"`,
          potentialService: unservedServices[0] || 'Performance Tuning',
          recommendedFollowUp: 'Within 48 Hours',
        };

      case 'meeting_prep':
        return {
          actionType: 'meeting_prep',
          title: `Meeting Strategy & Discovery Agenda for ${company}`,
          contextSummary: `Key Stakeholder: ${contactPerson} (${client.designation || 'Decision Maker'}) • Deal Value: ₹${(client.dealValue || 0).toLocaleString('en-IN')}`,
          recommendedAction: `Conduct a structured Discovery & Commercial Expansion session with decision-maker.`,
          why: `A structured consultative agenda positions AASHA SM TECH as a strategic growth partner rather than a transactional vendor.`,
          suggestedDiscussion: `5-Point Discovery Agenda:\n1. Review recent project deliverables & stakeholder satisfaction\n2. Review ${company}'s current bottlenecks in customer acquisition\n3. Walk through industry benchmarks in ${industry}\n4. Introduce solution architecture for ${unservedServices[0] || 'Expansion'}\n5. Agree on next evaluation date & commercial terms`,
          potentialService: `${unservedServices.slice(0, 2).join(' & ')}`,
          recommendedFollowUp: 'Confirm meeting invitation 24 hours prior with clear agenda link',
        };

      case 'suggest_services':
        return {
          actionType: 'suggest_services',
          title: `Tailored Service Catalog for ${industry}`,
          contextSummary: `Industry: ${industry} • Existing Services: ${servicesText}`,
          recommendedAction: `Present a multi-tiered package combining ${unservedServices.slice(0, 3).join(', ')}.`,
          why: `These services directly address the operational bottlenecks typical for enterprises in the ${industry} vertical.`,
          suggestedDiscussion: `"Many of our clients in ${industry} discover that combining ${uniqueServices[0] || 'their core platform'} with ${unservedServices[0] || 'Automation'} multiplies overall business ROI."`,
          potentialService: unservedServices.slice(0, 3).join(' • '),
          recommendedFollowUp: 'Within 1 Week',
        };

      case 'upsell':
        return {
          actionType: 'upsell',
          title: `Upsell & Cross-Sell Opportunities`,
          contextSummary: `Current Spend: ₹${(client.dealValue || 0).toLocaleString('en-IN')} • Open Deals: ${openDeals.length}`,
          recommendedAction: `Pitch an annual maintenance and optimization retainer for ${unservedServices[0] || 'Digital Growth Acceleration'}.`,
          why: `Converting project-based clients into recurring monthly or annual retainers increases customer lifetime value (LTV) by over 2.4x.`,
          suggestedDiscussion: `"Rather than sporadic project updates, let's establish a dedicated monthly growth retainer covering ${unservedServices[0] || 'continuous development'} so your team never loses momentum."`,
          potentialService: `Annual Retainer for ${unservedServices[0] || 'Enterprise IT Support'} (Est. ₹35,000–₹75,000/mo)`,
          recommendedFollowUp: 'Within 5 Business Days',
        };

      case 'discussion_points':
      default:
        return {
          actionType: 'discussion_points',
          title: `High-Impact Talking Points for ${company}`,
          contextSummary: `Stakeholder: ${contactPerson} • Status: ${client.status} • Health: ${client.health}`,
          recommendedAction: `Use these 4 conversation anchors on your next call or meeting with ${contactPerson}:`,
          why: `Direct, data-backed discussion points anchor the conversation in commercial value and remove sales resistance.`,
          suggestedDiscussion: `1. Current Satisfaction: "How is the team finding our delivery cadence on your ${uniqueServices[0] || 'active deliverables'}?"\n2. Market Dynamics: "We are seeing competitors in ${industry} aggressively investing in ${unservedServices[0] || 'Digital Channels'}. How is ${company} positioning against that?"\n3. Upcoming Milestones: "What are your top 2 commercial targets for the upcoming quarter?"\n4. Commercial Roadmap: "We have packaged an end-to-end framework for ${unservedServices[0] || 'Growth'} ready to deploy."`,
          potentialService: unservedServices[0] || 'Turnkey Solution Package',
          recommendedFollowUp: 'Within 2–4 Days',
        };
    }
  }


  // ─────────────────────────────────────────────────────────────
  // DELETE LEAD
  // ─────────────────────────────────────────────────────────────
  static async deleteLead(id, user) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(id);
    if (!lead) throw createNotFoundError('Lead not found');
    const uid = String(user?.userId || user?._id || '');
    if (!this.isBDManager(user) && String(lead.createdBy) !== uid && String(lead.owner) !== uid) {
      throw createForbiddenError('Access denied: only lead owner or BD Head/Admin can delete this lead');
    }
    await Lead.findByIdAndDelete(id);
    return { deleted: true, leadId: id, leadCode: lead.leadCode };
  }

  // ─────────────────────────────────────────────────────────────
  // UPDATE SERVICE CATALOG ITEM
  // ─────────────────────────────────────────────────────────────
  static async updateService(id, data, user) {
    this.assertBDManager(user, 'Only Business Development Head/Manager or Admin can update catalog services');
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid service ID');
    const service = await ServiceCatalog.findById(id);
    if (!service) throw createNotFoundError('Service not found');
    const updatable = ['name', 'category', 'tier', 'description', 'basePrice', 'billingUnit', 'isActive'];
    updatable.forEach((f) => { if (data[f] !== undefined) service[f] = data[f]; });
    if (data.features !== undefined) {
      service.features = Array.isArray(data.features)
        ? data.features
        : String(data.features).split(',').map((f) => f.trim()).filter(Boolean);
    }
    await service.save();
    return service;
  }

  // ─────────────────────────────────────────────────────────────
  // DELETE SERVICE
  // ─────────────────────────────────────────────────────────────
  static async deleteService(id, user) {
    this.assertBDManager(user, 'Only Business Development Head/Manager or Admin can remove catalog services');
    if (!mongoose.Types.ObjectId.isValid(id)) throw createValidationError('Invalid service ID');
    const service = await ServiceCatalog.findById(id);
    if (!service) throw createNotFoundError('Service not found');
    service.isActive = false;
    await service.save();
    return { deactivated: true, serviceId: id };
  }

  // ─────────────────────────────────────────────────────────────
  // BD REPORTS & ANALYTICS — FULL DYNAMIC ENGINE
  // ─────────────────────────────────────────────────────────────
  static parseReportingPeriod(query) {
    const now = new Date();
    const period = query.period || 'this_month';
    let currentStart, currentEnd, prevStart, prevEnd, periodLabel, prevLabel;

    if (period === 'today') {
      currentStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      currentEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      prevStart = new Date(currentStart.getTime() - 24 * 60 * 60 * 1000);
      prevEnd = new Date(currentEnd.getTime() - 24 * 60 * 60 * 1000);
      periodLabel = 'Today';
      prevLabel = 'Yesterday';
    } else if (period === 'this_week') {
      const day = now.getDay();
      const diffToMonday = now.getDate() - day + (day === 0 ? -6 : 1);
      currentStart = new Date(now.getFullYear(), now.getMonth(), diffToMonday, 0, 0, 0, 0);
      currentEnd = new Date(currentStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
      prevStart = new Date(currentStart.getTime() - 7 * 24 * 60 * 60 * 1000);
      prevEnd = new Date(currentStart.getTime() - 1);
      periodLabel = 'This Week';
      prevLabel = 'Last Week';
    } else if (period === 'this_month') {
      currentStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      currentEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      periodLabel = now.toLocaleString('default', { month: 'short', year: 'numeric' });
      prevLabel = prevStart.toLocaleString('default', { month: 'short', year: 'numeric' });
    } else if (period === 'this_quarter') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      currentStart = new Date(now.getFullYear(), qMonth, 1, 0, 0, 0, 0);
      currentEnd = new Date(now.getFullYear(), qMonth + 3, 0, 23, 59, 59, 999);
      prevStart = new Date(now.getFullYear(), qMonth - 3, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear(), qMonth, 0, 23, 59, 59, 999);
      const qNum = Math.floor(now.getMonth() / 3) + 1;
      periodLabel = `Q${qNum} ${now.getFullYear()}`;
      prevLabel = `Q${qNum === 1 ? 4 : qNum - 1} ${qNum === 1 ? now.getFullYear() - 1 : now.getFullYear()}`;
    } else if (period === 'this_year') {
      currentStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      currentEnd = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      prevStart = new Date(now.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
      periodLabel = `FY ${now.getFullYear()}`;
      prevLabel = `FY ${now.getFullYear() - 1}`;
    } else if (period === 'custom' && query.startDate && query.endDate) {
      currentStart = new Date(query.startDate);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd = new Date(query.endDate);
      currentEnd.setHours(23, 59, 59, 999);
      const span = currentEnd.getTime() - currentStart.getTime() + 1;
      prevStart = new Date(currentStart.getTime() - span);
      prevEnd = new Date(currentStart.getTime() - 1);
      periodLabel = `${currentStart.toLocaleDateString()} - ${currentEnd.toLocaleDateString()}`;
      prevLabel = `${prevStart.toLocaleDateString()} - ${prevEnd.toLocaleDateString()}`;
    } else { // 'all'
      currentStart = new Date(2020, 0, 1);
      currentEnd = new Date(now.getFullYear() + 5, 11, 31, 23, 59, 59, 999);
      prevStart = new Date(2015, 0, 1);
      prevEnd = new Date(2019, 11, 31, 23, 59, 59, 999);
      periodLabel = 'All Time';
      prevLabel = 'Historical';
    }

    return { currentStart, currentEnd, prevStart, prevEnd, periodLabel, prevLabel, period };
  }

  static buildReportScopes(query, user, start, end) {
    const isManager = this.isBDManager(user);
    const uid = new mongoose.Types.ObjectId(user.userId);

    let baseLeadScope = isManager ? {} : { $or: [{ owner: uid }, { sharedWith: uid }, { createdBy: uid }] };
    let baseDealScope = isManager ? {} : { $or: [{ owner: uid }, { sharedWith: uid }, { createdBy: uid }] };
    let baseActScope = isManager ? {} : { $or: [{ user: uid }, { secondaryAssignee: uid }, { createdBy: uid }] };

    if (query.owner && query.owner !== 'all') {
      try {
        const ownerObjId = new mongoose.Types.ObjectId(query.owner);
        if (isManager || String(query.owner) === String(user.userId)) {
          baseLeadScope = { ...baseLeadScope, owner: ownerObjId };
          baseDealScope = { ...baseDealScope, owner: ownerObjId };
          baseActScope = { ...baseActScope, user: ownerObjId };
        }
      } catch (e) {
        // invalid object id ignored
      }
    }

    if (query.source && query.source !== 'all') {
      baseLeadScope = { ...baseLeadScope, source: query.source };
      baseDealScope = { ...baseDealScope, source: query.source };
    }

    if (query.stage && query.stage !== 'all') {
      baseDealScope = { ...baseDealScope, stage: query.stage };
      baseLeadScope = { ...baseLeadScope, status: query.stage };
    }

    const leadDateMatch = start && end && query.period !== 'all' ? { createdAt: { $gte: start, $lte: end } } : {};
    const dealDateMatch = start && end && query.period !== 'all' ? { createdAt: { $gte: start, $lte: end } } : {};
    const actDateMatch = start && end && query.period !== 'all' ? { createdAt: { $gte: start, $lte: end } } : {};

    return {
      leadScope: { ...baseLeadScope, ...leadDateMatch },
      dealScope: { ...baseDealScope, ...dealDateMatch },
      actScope: { ...baseActScope, ...actDateMatch },
      baseLeadScope,
      baseDealScope,
      baseActScope,
    };
  }

  static async getBDReports(query, user) {
    const { currentStart, currentEnd, prevStart, prevEnd, periodLabel, prevLabel, period } = this.parseReportingPeriod(query);
    const currScopes = this.buildReportScopes(query, user, currentStart, currentEnd);
    const prevScopes = this.buildReportScopes(query, user, prevStart, prevEnd);
    const now = new Date();

    // 1. Concurrent Aggregations for KPIs & Core Distributions
    const [
      currLeadsCount,
      prevLeadsCount,
      currOpenDealsAgg,
      prevOpenDealsAgg,
      currWonDealsAgg,
      prevWonDealsAgg,
      overdueFollowUpsCount,
      completedFollowUpsCount,
      totalFollowUpsCount,
      sourceBreakdown,
      stageBreakdown,
      lostReasonsBreakdown,
      dealsOverTime,
      bdUsers,
      recentExceptionsOverdue,
      recentExceptionsStaleDeals,
      recentExceptionsNoNextAction,
      recentExceptionsStaleLeads,
    ] = await Promise.all([
      // KPI 1: Leads created in period
      Lead.countDocuments(currScopes.leadScope),
      Lead.countDocuments(prevScopes.leadScope),

      // KPI 2: Open Pipeline Value (Stage not Won/Lost, Status not Closed)
      Deal.aggregate([
        {
          $match: {
            ...currScopes.baseDealScope,
            stage: { $nin: ['Won', 'Lost'] },
            status: { $nin: ['Closed'] },
            ...(period !== 'all' ? { createdAt: { $lte: currentEnd } } : {}),
          },
        },
        { $group: { _id: null, totalValue: { $sum: '$finalValue' }, count: { $sum: 1 } } },
      ]),
      Deal.aggregate([
        {
          $match: {
            ...prevScopes.baseDealScope,
            stage: { $nin: ['Won', 'Lost'] },
            status: { $nin: ['Closed'] },
            ...(period !== 'all' ? { createdAt: { $lte: prevEnd } } : {}),
          },
        },
        { $group: { _id: null, totalValue: { $sum: '$finalValue' }, count: { $sum: 1 } } },
      ]),

      // KPI 3: Won Revenue in period
      Deal.aggregate([
        {
          $match: {
            ...currScopes.baseDealScope,
            stage: 'Won',
            ...(period !== 'all' ? { createdAt: { $gte: currentStart, $lte: currentEnd } } : {}),
          },
        },
        { $group: { _id: null, totalRevenue: { $sum: '$finalValue' }, count: { $sum: 1 } } },
      ]),
      Deal.aggregate([
        {
          $match: {
            ...prevScopes.baseDealScope,
            stage: 'Won',
            ...(period !== 'all' ? { createdAt: { $gte: prevStart, $lte: prevEnd } } : {}),
          },
        },
        { $group: { _id: null, totalRevenue: { $sum: '$finalValue' }, count: { $sum: 1 } } },
      ]),

      // KPI 5: Overdue follow-ups & Activity metrics
      Activity.countDocuments({
        ...currScopes.baseActScope,
        isFollowUp: true,
        followUpStatus: { $in: ['Pending', 'Scheduled', 'In Progress'] },
        followUpDate: { $lt: now },
      }),
      Activity.countDocuments({
        ...currScopes.actScope,
        isFollowUp: true,
        followUpStatus: 'Completed',
      }),
      Activity.countDocuments({
        ...currScopes.actScope,
        isFollowUp: true,
      }),

      // Chart B: Lead Source Effectiveness
      Lead.aggregate([
        { $match: currScopes.leadScope },
        {
          $group: {
            _id: { $ifNull: ['$source', 'Direct'] },
            totalLeads: { $sum: 1 },
            qualifiedLeads: { $sum: { $cond: [{ $in: ['$status', ['Qualified', 'Meeting', 'Proposal', 'Quotation', 'Negotiation', 'Won', 'Converted']] }, 1, 0] } },
            wonLeads: { $sum: { $cond: [{ $in: ['$status', ['Won', 'Converted']] }, 1, 0] } },
            estimatedValue: { $sum: '$estimatedValue' },
          },
        },
        { $sort: { totalLeads: -1 } },
      ]),

      // Chart C: Opportunity Pipeline by Stage
      Deal.aggregate([
        {
          $match: {
            ...currScopes.baseDealScope,
            ...(period !== 'all' ? { createdAt: { $lte: currentEnd } } : {}),
          },
        },
        {
          $group: {
            _id: '$stage',
            count: { $sum: 1 },
            totalValue: { $sum: '$finalValue' },
          },
        },
        { $sort: { totalValue: -1 } },
      ]),

      // Chart D: Lost Reasons Breakdown
      Deal.aggregate([
        {
          $match: {
            ...currScopes.baseDealScope,
            stage: 'Lost',
            ...(period !== 'all' ? { createdAt: { $gte: currentStart, $lte: currentEnd } } : {}),
          },
        },
        {
          $group: {
            _id: { $ifNull: ['$lostReason', 'Unspecified'] },
            count: { $sum: 1 },
            lostValue: { $sum: '$finalValue' },
          },
        },
        { $sort: { count: -1 } },
      ]),

      // Chart A: Deals / Sales Trend Over Time (Last 6-12 Months)
      Deal.aggregate([
        {
          $match: {
            ...currScopes.baseDealScope,
            createdAt: { $gte: new Date(now.getFullYear(), now.getMonth() - 11, 1) },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              stage: '$stage',
            },
            count: { $sum: 1 },
            revenue: { $sum: '$finalValue' },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),

      // BD Users for Employee Performance Table
      User.find({
        $or: [
          { department: { $regex: /Business Development|Sales/i } },
          { designation: { $regex: /Sales|BD|Business Development/i } },
        ],
        isActive: true,
      }).select('_id firstName lastName email designation department'),

      // Section 9 Exceptions: Top Overdue Follow-ups
      Activity.find({
        ...currScopes.baseActScope,
        isFollowUp: true,
        followUpStatus: { $in: ['Pending', 'Scheduled', 'In Progress'] },
        followUpDate: { $lt: now },
      })
        .populate('lead', 'name leadCode company')
        .populate('client', 'name company')
        .populate('user', 'firstName lastName')
        .sort({ followUpDate: 1 })
        .limit(6),

      // Section 9 Exceptions: Stale Deals Past Expected Close Date
      Deal.find({
        ...currScopes.baseDealScope,
        expectedCloseDate: { $ne: null, $lt: now },
        stage: { $nin: ['Won', 'Lost'] },
        status: { $nin: ['Closed'] },
      })
        .populate('client', 'name company')
        .populate('owner', 'firstName lastName')
        .sort({ expectedCloseDate: 1 })
        .limit(6),

      // Section 9 Exceptions: Open Deals Missing Next Action
      Deal.find({
        ...currScopes.baseDealScope,
        stage: { $nin: ['Won', 'Lost'] },
        status: { $nin: ['Closed'] },
        $or: [{ nextAction: null }, { nextAction: '' }],
      })
        .populate('client', 'name company')
        .populate('owner', 'firstName lastName')
        .sort({ createdAt: -1 })
        .limit(6),

      // Section 9 Exceptions: Stale Leads (> 30 days without progression)
      Lead.find({
        ...currScopes.baseLeadScope,
        status: { $in: ['New', 'Contacted'] },
        createdAt: { $lt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
      })
        .populate('owner', 'firstName lastName')
        .sort({ createdAt: 1 })
        .limit(6),
    ]);

    // Format KPI Values
    const currPipeline = currOpenDealsAgg[0] || { totalValue: 0, count: 0 };
    const prevPipeline = prevOpenDealsAgg[0] || { totalValue: 0, count: 0 };

    const currWon = currWonDealsAgg[0] || { totalRevenue: 0, count: 0 };
    const prevWon = prevWonDealsAgg[0] || { totalRevenue: 0, count: 0 };

    // KPI 4: Conversion Rate = (Won Deals in period / Total Leads in period) * 100
    const currConvRate = currLeadsCount > 0 ? Math.round((currWon.count / currLeadsCount) * 1000) / 10 : (currWon.count > 0 ? 100 : 0);
    const prevConvRate = prevLeadsCount > 0 ? Math.round((prevWon.count / prevLeadsCount) * 1000) / 10 : (prevWon.count > 0 ? 100 : 0);

    // KPI 6: Target Achievement (Lookup BDTarget for current month and year)
    const targetMonth = currentStart.getMonth() + 1;
    const targetYear = currentStart.getFullYear();
    const targetQuery = {
      month: targetMonth,
      year: targetYear,
    };
    if (query.owner && query.owner !== 'all') {
      try {
        targetQuery.user = new mongoose.Types.ObjectId(query.owner);
      } catch (e) {
        // ignore
      }
    } else if (!this.isBDManager(user)) {
      targetQuery.user = new mongoose.Types.ObjectId(user.userId);
    }

    const targetDocs = await BDTarget.find(targetQuery);
    const targetRevenue = targetDocs.reduce((acc, t) => acc + (t.revenueTarget || 0), 0);
    const targetLeadCount = targetDocs.reduce((acc, t) => acc + (t.leadTarget || 0), 0);
    const targetWonCount = targetDocs.reduce((acc, t) => acc + (t.wonDealTarget || 0), 0);
    const hasTarget = targetRevenue > 0 || targetLeadCount > 0 || targetWonCount > 0;
    const targetAchievementPct = targetRevenue > 0 ? Math.round((currWon.totalRevenue / targetRevenue) * 100) : null;

    // Build KPI Summary Object
    const kpis = {
      totalLeads: {
        value: currLeadsCount,
        prevValue: prevLeadsCount,
        trendPct: prevLeadsCount > 0 ? Math.round(((currLeadsCount - prevLeadsCount) / prevLeadsCount) * 100) : (currLeadsCount > 0 ? 100 : 0),
        unit: 'leads',
        label: 'Total Leads',
        definition: 'Total prospective leads created in the selected reporting period',
      },
      openPipelineValue: {
        value: currPipeline.totalValue,
        prevValue: prevPipeline.totalValue,
        dealCount: currPipeline.count,
        trendPct: prevPipeline.totalValue > 0 ? Math.round(((currPipeline.totalValue - prevPipeline.totalValue) / prevPipeline.totalValue) * 100) : 0,
        unit: 'INR',
        label: 'Open Pipeline Value',
        definition: 'Total value of active opportunities currently in negotiation, proposal, or qualification (excludes Won and Lost deals)',
      },
      wonRevenue: {
        value: currWon.totalRevenue,
        prevValue: prevWon.totalRevenue,
        wonCount: currWon.count,
        trendPct: prevWon.totalRevenue > 0 ? Math.round(((currWon.totalRevenue - prevWon.totalRevenue) / prevWon.totalRevenue) * 100) : (currWon.totalRevenue > 0 ? 100 : 0),
        unit: 'INR',
        label: 'Won Revenue',
        definition: 'Total contract value of deals successfully closed and marked as Won in the selected period',
      },
      conversionRate: {
        value: currConvRate,
        prevValue: prevConvRate,
        trendDelta: Math.round((currConvRate - prevConvRate) * 10) / 10,
        unit: '%',
        label: 'Lead-to-Won Conversion',
        definition: 'Ratio of deals won to total leads generated during the selected period cohort: (Won Deals / Total Leads) * 100',
      },
      overdueFollowUps: {
        value: overdueFollowUpsCount,
        totalScheduled: totalFollowUpsCount,
        completedCount: completedFollowUpsCount,
        completionRate: totalFollowUpsCount > 0 ? Math.round((completedFollowUpsCount / totalFollowUpsCount) * 100) : 0,
        unit: 'activities',
        label: 'Overdue Follow-ups',
        definition: 'Count of scheduled calls, meetings, or client follow-ups whose due date has passed without being completed or cancelled',
      },
      targetAchievement: {
        hasTarget,
        targetRevenue,
        actualRevenue: currWon.totalRevenue,
        achievementPct: targetAchievementPct,
        wonDealTarget: targetWonCount,
        wonDealActual: currWon.count,
        leadTarget: targetLeadCount,
        leadActual: currLeadsCount,
        unit: '%',
        label: 'Target Achievement',
        definition: 'Actual won deal revenue attained vs target quota assigned for the same reporting period in BD Target Master',
      },
    };

    // Format Monthly Sales Performance Trend
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const salesTrendMap = {};
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      salesTrendMap[key] = {
        label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        wonRevenue: 0,
        wonDeals: 0,
        pipelineValue: 0,
        openDeals: 0,
      };
    }

    dealsOverTime.forEach((item) => {
      const key = `${item._id.year}-${item._id.month}`;
      if (salesTrendMap[key]) {
        if (item._id.stage === 'Won') {
          salesTrendMap[key].wonRevenue += item.revenue || 0;
          salesTrendMap[key].wonDeals += item.count || 0;
        } else if (item._id.stage !== 'Lost') {
          salesTrendMap[key].pipelineValue += item.revenue || 0;
          salesTrendMap[key].openDeals += item.count || 0;
        }
      }
    });

    const salesPerformanceTimeline = Object.values(salesTrendMap);

    // Format Opportunity Pipeline Distribution by Stage
    const stageOrder = ['Identified', 'Discussion', 'Proposal', 'Quotation', 'Negotiation', 'Won', 'Lost'];
    const stageMap = {};
    stageOrder.forEach((s) => {
      stageMap[s] = { stage: s, count: 0, totalValue: 0, percentage: 0 };
    });
    stageBreakdown.forEach((item) => {
      const stageName = item._id || 'Identified';
      stageMap[stageName] = {
        stage: stageName,
        count: item.count,
        totalValue: item.totalValue,
        percentage: 0,
      };
    });
    const totalPipelineForPct = Object.values(stageMap).reduce((sum, s) => sum + s.totalValue, 0);
    const pipelineDistribution = Object.values(stageMap).map((s) => ({
      ...s,
      percentage: totalPipelineForPct > 0 ? Math.round((s.totalValue / totalPipelineForPct) * 100) : 0,
    }));

    // Format Won vs Lost Metrics
    const wonStage = stageMap['Won'] || { count: 0, totalValue: 0 };
    const lostStage = stageMap['Lost'] || { count: 0, totalValue: 0 };
    const totalResolved = wonStage.count + lostStage.count;
    const winLossAnalysis = {
      wonCount: wonStage.count,
      wonValue: wonStage.totalValue,
      lostCount: lostStage.count,
      lostValue: lostStage.totalValue,
      winRate: totalResolved > 0 ? Math.round((wonStage.count / totalResolved) * 100) : (wonStage.count > 0 ? 100 : 0),
      lostReasons: lostReasonsBreakdown.map((lr) => ({
        reason: lr._id || 'Unspecified',
        count: lr.count,
        lostValue: lr.lostValue,
        pct: lostStage.count > 0 ? Math.round((lr.count / lostStage.count) * 100) : 0,
      })),
    };

    // Format Lead Source Effectiveness
    const totalSourceLeads = sourceBreakdown.reduce((sum, s) => sum + s.totalLeads, 0);
    const sourceEffectiveness = sourceBreakdown.map((s) => ({
      source: s._id || 'Direct',
      totalLeads: s.totalLeads,
      qualifiedLeads: s.qualifiedLeads,
      wonLeads: s.wonLeads,
      estimatedValue: s.estimatedValue,
      percentageOfTotal: totalSourceLeads > 0 ? Math.round((s.totalLeads / totalSourceLeads) * 100) : 0,
      conversionRate: s.totalLeads > 0 ? Math.round((s.wonLeads / s.totalLeads) * 100) : 0,
    }));

    // Employee Performance & Target Realization
    const employeePerformance = await Promise.all(
      bdUsers.map(async (emp) => {
        const empId = emp._id;
        const [empLeads, empWonDeals, empOverdueFollowUps, empTarget] = await Promise.all([
          Lead.countDocuments({ owner: empId, ...(period !== 'all' ? { createdAt: { $gte: currentStart, $lte: currentEnd } } : {}) }),
          Deal.aggregate([
            {
              $match: {
                owner: empId,
                stage: 'Won',
                ...(period !== 'all' ? { createdAt: { $gte: currentStart, $lte: currentEnd } } : {}),
              },
            },
            { $group: { _id: null, wonValue: { $sum: '$finalValue' }, count: { $sum: 1 } } },
          ]),
          Activity.countDocuments({
            user: empId,
            isFollowUp: true,
            followUpStatus: { $in: ['Pending', 'Scheduled', 'In Progress'] },
            followUpDate: { $lt: now },
          }),
          BDTarget.findOne({
            user: empId,
            month: targetMonth,
            year: targetYear,
          }),
        ]);

        const wonStats = empWonDeals[0] || { wonValue: 0, count: 0 };
        const revTarget = empTarget?.revenueTarget || 0;
        const revAchieved = wonStats.wonValue;
        const achPct = revTarget > 0 ? Math.round((revAchieved / revTarget) * 100) : null;

        return {
          id: emp._id,
          name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email,
          email: emp.email,
          designation: emp.designation || 'BD Executive',
          leadsManaged: empLeads,
          dealsWon: wonStats.count,
          wonRevenue: revAchieved,
          targetRevenue: revTarget,
          hasTarget: revTarget > 0,
          achievementPct: achPct,
          overdueFollowUps: empOverdueFollowUps,
          status: achPct >= 100 ? 'Achieved' : achPct >= 70 ? 'On Track' : revTarget > 0 ? 'Behind' : 'No Target',
        };
      })
    );

    // Attention Required (Exceptions)
    const attentionRequired = [
      ...recentExceptionsOverdue.map((act) => ({
        id: act._id,
        type: 'Overdue Follow-up',
        title: act.title || `Follow-up with ${act.lead?.name || act.client?.name || 'Client'}`,
        recordType: act.lead ? 'Lead' : act.client ? 'Client' : 'Activity',
        recordId: act.lead?._id || act.client?._id || act._id,
        owner: act.user ? `${act.user.firstName || ''} ${act.user.lastName || ''}`.trim() : 'Unassigned',
        dueDate: act.followUpDate,
        severity: 'Urgent',
        ageDays: Math.max(1, Math.floor((now - new Date(act.followUpDate)) / (1000 * 60 * 60 * 24))),
        actionLabel: 'Complete Follow-up',
        actionType: 'complete_activity',
      })),
      ...recentExceptionsStaleDeals.map((deal) => ({
        id: deal._id,
        type: 'Expired Close Date',
        title: deal.title || deal.dealId,
        recordType: 'Deal',
        recordId: deal._id,
        owner: deal.owner ? `${deal.owner.firstName || ''} ${deal.owner.lastName || ''}`.trim() : 'Unassigned',
        dueDate: deal.expectedCloseDate,
        severity: 'High',
        ageDays: Math.max(1, Math.floor((now - new Date(deal.expectedCloseDate)) / (1000 * 60 * 60 * 24))),
        actionLabel: 'Update Opportunity',
        actionType: 'open_deal',
      })),
      ...recentExceptionsNoNextAction.map((deal) => ({
        id: deal._id,
        type: 'Missing Next Action',
        title: deal.title || deal.dealId,
        recordType: 'Deal',
        recordId: deal._id,
        owner: deal.owner ? `${deal.owner.firstName || ''} ${deal.owner.lastName || ''}`.trim() : 'Unassigned',
        dueDate: deal.createdAt,
        severity: 'Medium',
        ageDays: Math.max(1, Math.floor((now - new Date(deal.createdAt)) / (1000 * 60 * 60 * 24))),
        actionLabel: 'Set Next Action',
        actionType: 'set_next_action',
      })),
      ...recentExceptionsStaleLeads.map((lead) => ({
        id: lead._id,
        type: 'Stale Lead (>30 Days)',
        title: `${lead.leadCode || 'Lead'}: ${lead.name} (${lead.company || 'No Company'})`,
        recordType: 'Lead',
        recordId: lead._id,
        owner: lead.owner ? `${lead.owner.firstName || ''} ${lead.owner.lastName || ''}`.trim() : 'Unassigned',
        dueDate: lead.createdAt,
        severity: 'Medium',
        ageDays: Math.floor((now - new Date(lead.createdAt)) / (1000 * 60 * 60 * 24)),
        actionLabel: 'Contact Lead',
        actionType: 'open_lead',
      })),
    ].slice(0, 8);

    return {
      period: {
        currentStart,
        currentEnd,
        prevStart,
        prevEnd,
        periodLabel,
        prevLabel,
        selectedPeriod: period,
      },
      kpis,
      charts: {
        salesPerformanceTimeline,
        sourceEffectiveness,
        pipelineDistribution,
        winLossAnalysis,
        employeePerformance,
        followUpEffectiveness: {
          total: totalFollowUpsCount,
          completed: completedFollowUpsCount,
          overdue: overdueFollowUpsCount,
          completionRate: totalFollowUpsCount > 0 ? Math.round((completedFollowUpsCount / totalFollowUpsCount) * 100) : 0,
        },
      },
      attentionRequired,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // DETAILED REPORT RECORDS TABLE (SERVER FILTERED & PAGINATED)
  // ─────────────────────────────────────────────────────────────
  static async getBDReportRecords(query, user) {
    const { currentStart, currentEnd, period } = this.parseReportingPeriod(query);
    const scopes = this.buildReportScopes(query, user, currentStart, currentEnd);
    const reportType = query.reportType || 'deals';
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(5, parseInt(query.limit || '10', 10)));
    const skip = (page - 1) * limit;
    const search = (query.search || '').trim();
    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 1 : -1;
    const sortObj = { [sortBy]: sortOrder };

    if (reportType === 'leads') {
      const match = { ...scopes.leadScope };
      if (search) {
        match.$or = [
          { name: { $regex: search, $options: 'i' } },
          { leadCode: { $regex: search, $options: 'i' } },
          { company: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ];
      }
      const [records, total] = await Promise.all([
        Lead.find(match)
          .populate('owner', 'firstName lastName email')
          .sort(sortObj)
          .skip(skip)
          .limit(limit)
          .lean(),
        Lead.countDocuments(match),
      ]);
      return {
        records: records.map((l) => ({
          _id: l._id,
          recordType: 'lead',
          code: l.leadCode || 'LD-N/A',
          title: l.name,
          client: l.company || l.name,
          owner: l.owner ? `${l.owner.firstName || ''} ${l.owner.lastName || ''}`.trim() : 'Unassigned',
          source: l.source || 'Direct',
          stage: l.status,
          status: l.status,
          value: l.estimatedValue || 0,
          date: l.createdAt,
          contactEmail: l.email,
          contactPhone: l.phone,
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    } else if (reportType === 'activities') {
      const match = { ...scopes.actScope };
      if (search) {
        match.$or = [
          { title: { $regex: search, $options: 'i' } },
          { notes: { $regex: search, $options: 'i' } },
          { outcome: { $regex: search, $options: 'i' } },
        ];
      }
      const [records, total] = await Promise.all([
        Activity.find(match)
          .populate('user', 'firstName lastName email')
          .populate('lead', 'name company leadCode')
          .populate('client', 'name company')
          .populate('deal', 'title dealId')
          .sort(sortObj)
          .skip(skip)
          .limit(limit)
          .lean(),
        Activity.countDocuments(match),
      ]);
      return {
        records: records.map((a) => ({
          _id: a._id,
          recordType: 'activity',
          code: a.type,
          title: a.title || `${a.type} interaction`,
          client: a.client?.company || a.client?.name || a.lead?.company || a.lead?.name || 'General',
          owner: a.user ? `${a.user.firstName || ''} ${a.user.lastName || ''}`.trim() : 'Unassigned',
          source: a.type,
          stage: a.followUpStatus || a.status || 'Pending',
          status: a.followUpStatus || a.status || 'Pending',
          value: 0,
          date: a.followUpDate || a.createdAt,
          notes: a.notes,
          isFollowUp: a.isFollowUp,
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    } else {
      // Default: 'deals' or 'won_lost'
      const match = { ...scopes.dealScope };
      if (reportType === 'won_lost') {
        match.stage = { $in: ['Won', 'Lost'] };
      }
      if (search) {
        match.$or = [
          { title: { $regex: search, $options: 'i' } },
          { dealId: { $regex: search, $options: 'i' } },
          { company: { $regex: search, $options: 'i' } },
        ];
      }
      const [records, total] = await Promise.all([
        Deal.find(match)
          .populate('owner', 'firstName lastName email')
          .populate('client', 'name company email')
          .populate('lead', 'name company leadCode')
          .sort(sortObj)
          .skip(skip)
          .limit(limit)
          .lean(),
        Deal.countDocuments(match),
      ]);
      return {
        records: records.map((d) => ({
          _id: d._id,
          recordType: 'deal',
          code: d.dealId || 'DEAL-N/A',
          title: d.title,
          client: d.client?.company || d.client?.name || d.company || 'Enterprise Client',
          owner: d.owner ? `${d.owner.firstName || ''} ${d.owner.lastName || ''}`.trim() : d.ownerName || 'Unassigned',
          source: d.source || 'Direct',
          stage: d.stage,
          status: d.status,
          value: d.finalValue || 0,
          date: d.createdAt,
          expectedCloseDate: d.expectedCloseDate,
          lostReason: d.lostReason,
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    }
  }

  // ─────────────────────────────────────────────────────────────
  // SAVED BD REPORTS MANAGEMENT (PERSISTENCE & ACTIONS)
  // ─────────────────────────────────────────────────────────────
  static async listSavedReports(query = {}, user) {
    const isManager = this.isBDManager(user);
    const filter = {
      isArchived: query.archived === 'true' ? true : false,
    };
    if (!isManager) {
      filter.createdBy = new mongoose.Types.ObjectId(user.userId);
    }
    if (query.reportType && query.reportType !== 'all') {
      filter.reportType = query.reportType;
    }
    if (query.search) {
      filter.reportName = { $regex: query.search.trim(), $options: 'i' };
    }

    const reports = await SavedBDReport.find(filter)
      .populate('createdBy', 'firstName lastName email')
      .sort({ updatedAt: -1 });

    return reports;
  }

  static async getSavedReportById(id, user) {
    const report = await SavedBDReport.findById(id).populate('createdBy', 'firstName lastName email');
    if (!report) {
      throw createNotFoundError('Saved report not found');
    }
    return report;
  }

  static async createSavedReport(payload, user) {
    if (!payload.reportName || !payload.reportName.trim()) {
      throw createValidationError('Report name is required');
    }
    const report = new SavedBDReport({
      ...payload,
      createdBy: user.userId,
      createdByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'BD Staff',
    });
    await report.save();
    return report;
  }

  static async updateSavedReport(id, payload, user) {
    const report = await SavedBDReport.findById(id);
    if (!report) {
      throw createNotFoundError('Saved report not found');
    }
    if (!this.isBDManager(user) && String(report.createdBy) !== String(user.userId)) {
      throw createForbiddenError('You do not have permission to edit this report');
    }
    Object.assign(report, payload);
    await report.save();
    return report;
  }

  static async duplicateSavedReport(id, user) {
    const original = await SavedBDReport.findById(id);
    if (!original) {
      throw createNotFoundError('Saved report not found');
    }
    const duplicate = new SavedBDReport({
      ...original.toObject(),
      _id: new mongoose.Types.ObjectId(),
      reportName: `Copy of ${original.reportName}`,
      createdBy: user.userId,
      createdByName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'BD Staff',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await duplicate.save();
    return duplicate;
  }

  static async archiveSavedReport(id, user) {
    const report = await SavedBDReport.findById(id);
    if (!report) {
      throw createNotFoundError('Saved report not found');
    }
    if (!this.isBDManager(user) && String(report.createdBy) !== String(user.userId)) {
      throw createForbiddenError('You do not have permission to archive this report');
    }
    report.isArchived = true;
    await report.save();
    return { success: true, message: 'Report archived successfully', id: report._id };
  }

  static async restoreSavedReport(id, user) {
    const report = await SavedBDReport.findById(id);
    if (!report) {
      throw createNotFoundError('Saved report not found');
    }
    if (!this.isBDManager(user) && String(report.createdBy) !== String(user.userId)) {
      throw createForbiddenError('You do not have permission to restore this report');
    }
    report.isArchived = false;
    await report.save();
    return { success: true, message: 'Report restored successfully', id: report._id };
  }

  static async deleteSavedReport(id, user) {
    const report = await SavedBDReport.findById(id);
    if (!report) {
      throw createNotFoundError('Saved report not found');
    }
    if (!this.isBDManager(user) && String(report.createdBy) !== String(user.userId)) {
      throw createForbiddenError('You do not have permission to delete this report');
    }
    await SavedBDReport.findByIdAndDelete(id);
    return { success: true, message: 'Report permanently deleted', id };
  }


  // ─────────────────────────────────────────────────────────────
  // LEADS AI INTELLIGENCE & RECOMMENDATIONS (REAL MONGODB DATA)
  // ─────────────────────────────────────────────────────────────
  static computeLeadAIScore(lead, activities = []) {
    let score = 40;
    const priority = String(lead.priority || 'Medium');
    if (priority === 'Urgent') score += 25;
    else if (priority === 'High') score += 18;
    else if (priority === 'Medium') score += 8;

    const status = String(lead.status || 'New');
    if (status === 'Negotiation') score += 25;
    else if (status === 'Proposal' || status === 'Quotation') score += 20;
    else if (status === 'Meeting') score += 15;
    else if (status === 'Qualified') score += 12;
    else if (status === 'Contacted') score += 6;

    if (Number(lead.estimatedValue) >= 100000) score += 10;
    else if (Number(lead.estimatedValue) >= 25000) score += 5;
    if (lead.qualification?.isQualified) score += 8;

    const lastDate = activities[0]?.createdAt || lead.lastContact || lead.updatedAt || lead.createdAt;
    const daysSinceContact = lastDate
      ? Math.max(0, Math.floor((Date.now() - new Date(lastDate).getTime()) / (1000 * 60 * 60 * 24)))
      : 0;
    if (daysSinceContact > 14) score -= 12;
    else if (daysSinceContact > 7) score -= 6;

    const bounded = Math.max(15, Math.min(99, Math.round(score)));
    const grade = bounded >= 80 ? 'A' : bounded >= 60 ? 'B' : 'C';
    const urgency = bounded >= 80 || priority === 'Urgent' ? 'high' : bounded >= 60 ? 'medium' : 'low';
    return { score: bounded, grade, urgency, daysSinceContact };
  }

  static async getLeadsRecommendationsOverview(user) {
    const scope = this.leadScope(user);
    const activeLeads = await Lead.find({
      ...scope,
      status: { $nin: ['Won', 'Lost', 'Converted', 'Unqualified'] },
    })
      .populate('owner', 'firstName lastName email')
      .sort({ updatedAt: -1 })
      .lean();

    const leadIds = activeLeads.map((l) => l._id);
    const recentActivities = leadIds.length > 0
      ? await Activity.find({ lead: { $in: leadIds }, isArchived: { $ne: true } })
        .sort({ createdAt: -1 })
        .select('lead createdAt followUpDate isFollowUp followUpStatus')
        .lean()
      : [];

    const actByLead = new Map();
    const followUpDueSet = new Set();
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    recentActivities.forEach((a) => {
      const lid = String(a.lead || '');
      if (!lid) return;
      if (!actByLead.has(lid)) actByLead.set(lid, []);
      actByLead.get(lid).push(a);
      if (a.isFollowUp && a.followUpStatus === 'Pending' && a.followUpDate && new Date(a.followUpDate) <= endOfToday) {
        followUpDueSet.add(lid);
      }
    });

    const enriched = activeLeads.map((l) => {
      const acts = actByLead.get(String(l._id)) || [];
      const { score, grade, daysSinceContact } = this.computeLeadAIScore(l, acts);
      const dueNext = l.nextFollowUp && new Date(l.nextFollowUp) <= endOfToday;
      return {
        ...l,
        leadScore: score,
        grade,
        daysSinceContact,
        hasFollowUpDue: followUpDueSet.has(String(l._id)) || Boolean(dueNext),
      };
    });

    const urgentAttention = enriched.filter(
      (l) => l.status === 'New' || l.priority === 'Urgent' || l.hasFollowUpDue
    );
    const highPotential = enriched.filter(
      (l) => l.grade === 'A' || l.grade === 'B' || Number(l.estimatedValue) >= 50000
    );
    const stalledLeads = enriched.filter((l) => l.daysSinceContact >= 7);
    const followUpRequired = enriched.filter((l) => l.hasFollowUpDue);

    return {
      summary: {
        totalActiveLeads: enriched.length,
        attentionCount: urgentAttention.length,
        highPotentialCount: highPotential.length,
        stalledCount: stalledLeads.length,
        followUpCount: followUpRequired.length,
      },
      leads: enriched,
      urgentAttention,
      highPotential,
      stalledLeads,
      followUpRequired,
    };
  }

  static async generateLeadRecommendation(leadId, actionType = 'conversion', user) {
    if (!mongoose.Types.ObjectId.isValid(leadId)) throw createValidationError('Invalid lead ID');
    const lead = await Lead.findById(leadId).populate('owner', 'firstName lastName email').lean();
    if (!lead) throw createNotFoundError('Lead not found');
    if (!this.canAccessOwnedDoc(lead, user)) {
      throw createForbiddenError('Access denied: you do not have permission to access AI insights for this lead');
    }

    const [activities, proposals, catalogServices] = await Promise.all([
      Activity.find({ lead: leadId, isArchived: { $ne: true } }).sort({ createdAt: -1 }).limit(10).lean(),
      Proposal.find({ lead: leadId, isArchived: { $ne: true } }).sort({ createdAt: -1 }).lean(),
      ServiceCatalog.find({ isActive: true }).select('name category basePrice').limit(6).lean(),
    ]);

    const { score, grade, urgency, daysSinceContact } = this.computeLeadAIScore(lead, activities);
    const contact = lead.contactPerson || lead.name || 'Prospect';
    const company = lead.company || lead.name || 'Account';
    const servicePitch = lead.interestedService || catalogServices[0]?.name || 'Custom IT & Web Solutions';
    const valStr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(lead.estimatedValue) || 0);

    let title = `Conversion Acceleration Playbook • ${company}`;
    let recommendedAction = `Advance ${company} from "${lead.status}" to the next commercial milestone`;
    let why = `Estimated deal value is ${valStr} with ${activities.length} logged touchpoint(s) and last contact ${daysSinceContact} day(s) ago.`;
    let script = `Hi ${contact}, following up from ASHA SM Technologies regarding ${lead.requirement || servicePitch} for ${company}. Based on our review, we can share a structured rollout plan & commercial milestone quote this week. When works for a 15-min alignment call?`;
    let recommendedFollowUp = daysSinceContact >= 5 ? 'Today (High Priority)' : 'Within 24–48 Hours';

    if (actionType === 'follow_up') {
      title = `Personalized Follow-Up Cadence • ${company}`;
      recommendedAction = `Send a concise value recap via WhatsApp/Call referencing ${lead.requirement || servicePitch}`;
      why = `Proactive follow-ups within 48 hours keep prospect engagement active (${proposals.length} proposal(s) on record).`;
      script = `Hi ${contact}, hope you're having a great week! Wanted to check if you had a chance to review our thoughts on ${servicePitch} for ${company}. Happy to jump on a quick 10-min call to clarify scope or pricing.`;
    } else if (actionType === 'meeting_prep') {
      title = `Discovery & Solution Agenda • ${company}`;
      recommendedAction = 'Confirm budget range, decision timeline, and technical stakeholders during discovery';
      why = lead.qualification?.isQualified ? 'Lead is already qualified — focus on scope lock & proposal sign-off.' : 'Qualification details are incomplete; capture BANT before quoting.';
      script = `Discovery Agenda for ${company}:\n1. Core business bottlenecks around ${lead.requirement || servicePitch}\n2. Target launch date & decision-maker committee\n3. Recommended architecture & phased pricing\n4. Next step: Commercial Proposal delivery`;
    } else if (actionType === 'service_pitch') {
      title = `IT Services Cross-Sell Matrix • ${company}`;
      recommendedAction = `Bundle ${servicePitch} with ongoing maintenance/cloud support`;
      why = `Bundling core delivery with AMC/support increases deal value and retention.`;
      const bundleNames = catalogServices.slice(0, 3).map((s) => `${s.name} (₹${Number(s.basePrice || 0).toLocaleString('en-IN')})`).join(', ');
      script = `Recommended Packages for ${company}: ${bundleNames || servicePitch}. Pitch tiered scope (Basic / Standard / Enterprise) so ${contact} can align budget cleanly.`;
    } else if (actionType === 'next_action') {
      title = `Stage-Gate Next Best Action • ${lead.status}`;
      recommendedAction = lead.status === 'New'
        ? 'Complete initial discovery call & log qualification details'
        : lead.status === 'Qualified' || lead.status === 'Meeting'
          ? 'Generate & send Commercial Proposal / Quotation'
          : 'Lock commercial payment terms and advance to Won Deal';
      script = `Next Milestone Checklist for ${lead.leadCode || company}:\n• Verify stakeholder contact (${lead.phone || lead.email || 'pending'})\n• Confirm estimated value (${valStr})\n• Schedule dated follow-up in Activity Desk`;
    }

    return {
      leadId: lead._id,
      leadCode: lead.leadCode,
      company,
      leadScore: score,
      grade,
      scoring: { score, grade, urgency },
      title,
      contextSummary: `Stage: ${lead.status} • Value: ${valStr} • Touchpoints: ${activities.length} • Proposals: ${proposals.length}`,
      recommendedAction,
      recommendation: `${recommendedAction}. ${why}`,
      why,
      actionPlan: recommendedAction,
      suggestedScriptOrAgenda: script,
      script,
      potentialService: servicePitch,
      recommendedService: servicePitch,
      recommendedFollowUp,
    };
  }

  static async handleLeadsAIChat({ query, leadId }, user) {
    const scope = this.leadScope(user);
    const text = String(query || '').toLowerCase().trim();
    const leads = await Lead.find(scope).sort({ updatedAt: -1 }).lean();
    const fmtINR = (val) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

    if (leadId && mongoose.Types.ObjectId.isValid(leadId)) {
      const target = leads.find((l) => String(l._id) === String(leadId));
      if (!target) throw createForbiddenError('Lead not found or access denied');
      const acts = await Activity.find({ lead: target._id, isArchived: { $ne: true } }).sort({ createdAt: -1 }).limit(5).lean();
      const { score, grade, daysSinceContact } = this.computeLeadAIScore(target, acts);
      return {
        leadId: target._id,
        reply: `### 🎯 Lead Intelligence: **${target.company || target.name}** (${target.leadCode || 'LD'})\n\n` +
          `- **Status**: \`${target.status}\` | **Priority**: ${target.priority} | **AI Score**: **${score}/100 (Grade ${grade})**\n` +
          `- **Estimated Value**: **${fmtINR(target.estimatedValue)}**\n` +
          `- **Last Contact**: ${daysSinceContact} day(s) ago (${acts.length} logged activities)\n` +
          `- **Requirement**: ${target.requirement || 'Not captured yet'}\n\n` +
          `**Next Recommended Step**: ${target.status === 'New' ? 'Initiate discovery call and qualify budget.' : 'Send/follow up on commercial proposal and confirm target close date.'}`,
      };
    }

    const activeLeads = leads.filter((l) => !['Won', 'Lost', 'Converted', 'Unqualified'].includes(l.status));
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const stalled = activeLeads.filter((l) => new Date(l.lastContact || l.updatedAt || l.createdAt).getTime() < sevenDaysAgo);
    const highValue = [...activeLeads].sort((a, b) => (Number(b.estimatedValue) || 0) - (Number(a.estimatedValue) || 0)).slice(0, 5);
    const proposalLeads = activeLeads.filter((l) => ['Proposal', 'Quotation', 'Negotiation'].includes(l.status));

    let reply = '';
    if (text.includes('stalled') || text.includes('7 day') || text.includes('inactive')) {
      reply = `### 🚨 **Stalled Leads (>7 Days Without Activity)**\n\n` +
        `Found **${stalled.length}** stalled lead(s) in your active scope:\n\n` +
        (stalled.length
          ? stalled.slice(0, 6).map((l) => `• **${l.company || l.name}** (\`${l.status}\`) — ${fmtINR(l.estimatedValue)}`).join('\n')
          : 'All active leads have recent touchpoints within the last 7 days.');
    } else if (text.includes('high') || text.includes('value') || text.includes('priority')) {
      reply = `### ⭐ **Top High-Value Leads**\n\n` +
        (highValue.length
          ? highValue.map((l) => `• **${l.company || l.name}** — **${fmtINR(l.estimatedValue)}** (\`${l.status}\`, ${l.priority})`).join('\n')
          : 'No active leads found.');
    } else if (text.includes('proposal') || text.includes('conversion') || text.includes('follow')) {
      reply = `### 📈 **Proposal & Follow-up Focus**\n\n` +
        `- **Leads in Proposal / Negotiation**: **${proposalLeads.length}**\n` +
        `- **Total Active Leads**: **${activeLeads.length}**\n\n` +
        (proposalLeads.length
          ? proposalLeads.slice(0, 5).map((l) => `• **${l.company || l.name}** — ${fmtINR(l.estimatedValue)} (\`${l.status}\`)`).join('\n')
          : 'Advance qualified leads into Proposal/Quotation stage to accelerate monthly closures.');
    } else {
      const totalPipeline = activeLeads.reduce((s, l) => s + (Number(l.estimatedValue) || 0), 0);
      reply = `### ✨ **Live Leads Summary (${leads.length} Total)**\n\n` +
        `- **Active Leads**: **${activeLeads.length}**\n` +
        `- **Active Pipeline Value**: **${fmtINR(totalPipeline)}**\n` +
        `- **Stalled (>7d)**: **${stalled.length}**\n` +
        `- **Proposal/Negotiation Stage**: **${proposalLeads.length}**`;
    }
    return { reply, leadId: null };
  }

  // ─────────────────────────────────────────────────────────────
  // CLIENT AI INSIGHTS & CHAT (MATCHES ClientAIInsightsDrawer)
  // ─────────────────────────────────────────────────────────────
  static async getClientAIInsights(clientId, user) {
    const details = await this.getClientDetails(clientId, user);
    const client = details.client;
    const recommendation = await this.generateClientRecommendation(clientId, 'strategy', user);
    return {
      summary: {
        clientId: client._id,
        clientCode: client.clientCode,
        company: client.company || client.name,
        status: client.status,
        health: client.health,
        dealValue: client.dealValue || 0,
        totalBilled: details.financeSummary?.totalBilled || 0,
        pendingPayments: details.financeSummary?.pending || 0,
      },
      recommendation,
      recentActivitiesCount: details.activities?.length || 0,
      openDealsCount: (details.deals || []).filter((d) => !['Won', 'Lost'].includes(d.stage)).length,
    };
  }

  static async handleClientAIChat(clientId, { query }, user) {
    const details = await this.getClientDetails(clientId, user);
    const c = details.client;
    const fmt = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);
    const q = String(query || '').trim();
    const response = `### 🤖 Client Account Analysis: **${c.company || c.name}**\n\n` +
      `- **Account Health**: **${c.health || 'Healthy'}** (${c.healthReason || 'Active'})\n` +
      `- **Deals**: **${details.deals?.length || 0}** | **Projects**: **${details.projects?.length || 0}** | **Proposals**: **${details.proposals?.length || 0}**\n` +
      `- **Total Billed**: **${fmt(details.financeSummary?.totalBilled)}** • **Pending**: **${fmt(details.financeSummary?.pending)}**\n\n` +
      (q ? `**Regarding your query** (*"${q}"*): Focus on resolving any pending receivables (${fmt(details.financeSummary?.pending)}) and scheduling a milestone review with ${c.contactPerson || c.name}.` : '');
    return {
      response,
      sources: ['Client Profile', 'Deals', 'Finance Invoices', 'Activity Timeline'],
    };
  }

  // ─────────────────────────────────────────────────────────────
  // BD TEAM OVERVIEW & WORKLOAD ANALYTICS (REAL MONGODB DATA)
  // ─────────────────────────────────────────────────────────────
  static async getBDTeamOverview(user, query = {}) {
    const period = query.period || 'this_month';
    const now = new Date();
    let dateMatch = {};
    if (period === 'this_month') {
      dateMatch = { createdAt: { $gte: new Date(now.getFullYear(), now.getMonth(), 1), $lte: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999) } };
    } else if (period === 'this_quarter') {
      const qm = Math.floor(now.getMonth() / 3) * 3;
      dateMatch = { createdAt: { $gte: new Date(now.getFullYear(), qm, 1), $lte: new Date(now.getFullYear(), qm + 3, 0, 23, 59, 59, 999) } };
    } else if (period === 'this_year') {
      dateMatch = { createdAt: { $gte: new Date(now.getFullYear(), 0, 1), $lte: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999) } };
    }

    const isMgr = this.isBDManager(user);
    const bdUsers = await User.find({
      isActive: true,
      $or: [
        { department: { $in: ['Business Development', 'BD', 'Sales', 'Business', 'Sales & BD'] } },
        { rbacRoleKey: /bd|sales/i },
      ],
    })
      .select('firstName lastName email department designation rbacRoleKey')
      .sort({ firstName: 1 })
      .lean();

    const userIds = bdUsers.map((u) => u._id);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetMonth = now.getMonth() + 1;
    const targetYear = now.getFullYear();

    const [leads, deals, activities, handovers, bdTargets] = await Promise.all([
      Lead.find({ owner: { $in: userIds } }).select('owner status estimatedValue dealValue createdAt').lean(),
      Deal.find({ owner: { $in: userIds }, isArchived: { $ne: true } }).select('owner stage status finalValue createdAt').lean(),
      Activity.find({ user: { $in: userIds }, isArchived: { $ne: true } }).select('user isFollowUp followUpStatus followUpDate createdAt').lean(),
      Handover.find({ bdOwner: { $in: userIds }, isArchived: { $ne: true } }).select('bdOwner status finalAmount').lean(),
      BDTarget.find({ user: { $in: userIds }, month: targetMonth, year: targetYear }).lean(),
    ]);

    const currentUid = String(user?.userId || user?._id || '');
    const members = bdUsers.map((m) => {
      const mid = String(m._id);
      const myLeads = leads.filter((l) => String(l.owner) === mid);
      const activeLeads = myLeads.filter((l) => !['Won', 'Lost', 'Converted', 'Unqualified'].includes(l.status));
      const myDeals = deals.filter((d) => String(d.owner) === mid);
      const wonDeals = myDeals.filter((d) => d.stage === 'Won' || d.status === 'Won' || d.status === 'In Handover' || d.status === 'Handover Accepted');
      const periodWonDeals = dateMatch.createdAt
        ? wonDeals.filter((d) => new Date(d.createdAt) >= dateMatch.createdAt.$gte && new Date(d.createdAt) <= dateMatch.createdAt.$lte)
        : wonDeals;
      const myActs = activities.filter((a) => String(a.user) === mid);
      const overdueFollowUps = myActs.filter((a) => a.isFollowUp && a.followUpStatus === 'Pending' && a.followUpDate && new Date(a.followUpDate) < startOfToday).length;
      const myHandovers = handovers.filter((h) => String(h.bdOwner) === mid);
      const myTarget = bdTargets.find((t) => String(t.user) === mid) || null;

      const pipelineValue = activeLeads.reduce((s, l) => s + (Number(l.estimatedValue) || 0), 0);
      const wonRevenue = periodWonDeals.reduce((s, d) => s + (Number(d.finalValue) || 0), 0);
      const revTarget = Number(myTarget?.revenueTarget || 0);
      const achievementPct = revTarget > 0 ? Math.min(200, Math.round((wonRevenue / revTarget) * 100)) : 0;

      const fullName = `${m.firstName || ''} ${m.lastName || ''}`.trim() || m.email;
      const isSelf = mid === currentUid;

      return {
        _id: m._id,
        name: fullName,
        email: isMgr || isSelf ? m.email : '',
        department: m.department,
        designation: m.designation || 'BD Associate',
        isSelf,
        isManager: /head|lead|manager|director/i.test(String(m.designation || '')) || /head|lead|manager|admin/i.test(String(m.rbacRoleKey || '')),
        metrics: (isMgr || isSelf)
          ? {
            totalLeads: myLeads.length,
            activeLeads: activeLeads.length,
            totalDeals: myDeals.length,
            wonDeals: periodWonDeals.length,
            pipelineValue,
            wonRevenue,
            activitiesCount: myActs.length,
            overdueFollowUps,
            handoversCount: myHandovers.length,
            revenueTarget: revTarget,
            leadTarget: Number(myTarget?.leadTarget || 0),
            achievementPct,
          }
          : null,
      };
    });

    const summary = {
      totalMembers: members.length,
      totalActiveLeads: members.reduce((s, m) => s + (m.metrics?.activeLeads || 0), 0),
      totalWonDeals: members.reduce((s, m) => s + (m.metrics?.wonDeals || 0), 0),
      totalPipelineValue: members.reduce((s, m) => s + (m.metrics?.pipelineValue || 0), 0),
      totalWonRevenue: members.reduce((s, m) => s + (m.metrics?.wonRevenue || 0), 0),
      totalOverdueFollowUps: members.reduce((s, m) => s + (m.metrics?.overdueFollowUps || 0), 0),
      canManageTeam: isMgr,
    };

    return { members, summary, period, canManageTeam: isMgr };
  }
}

export default BDService;
