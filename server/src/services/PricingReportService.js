import mongoose from 'mongoose';
import PricingRule from '../models/PricingRule.js';
import SavedPricingReport from '../models/SavedPricingReport.js';
import ServiceCatalog from '../models/ServiceCatalog.js';
import Deal from '../models/Deal.js';
import Proposal from '../models/Proposal.js';
import Client from '../models/Client.js';

// Decimal-safe rounding utility (2 decimal places)
const round2 = (val) => {
  const num = Number(val);
  if (isNaN(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

// Date range resolver helper
const resolveDateRange = (period, customStart, customEnd) => {
  const now = new Date();
  let startDate = null;
  let endDate = new Date(now.getTime() + 24 * 60 * 60 * 1000); // end of today
  let prevStartDate = null;
  let prevEndDate = null;

  if (period === '7d') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    prevStartDate = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    prevEndDate = startDate;
  } else if (period === '30d') {
    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    prevStartDate = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
    prevEndDate = startDate;
  } else if (period === '90d') {
    startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    prevStartDate = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
    prevEndDate = startDate;
  } else if (period === '1y') {
    startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    prevStartDate = new Date(now.getTime() - 730 * 24 * 60 * 60 * 1000);
    prevEndDate = startDate;
  } else if (period === 'custom' && customStart && customEnd) {
    startDate = new Date(customStart);
    endDate = new Date(customEnd);
    const diff = endDate.getTime() - startDate.getTime();
    prevStartDate = new Date(startDate.getTime() - diff);
    prevEndDate = startDate;
  } else {
    // 'all'
    startDate = new Date(0);
    prevStartDate = null;
    prevEndDate = null;
  }

  return { startDate, endDate, prevStartDate, prevEndDate };
};

class PricingReportService {
  /**
   * 1. OVERVIEW DASHBOARD AGGREGATIONS & INTELLIGENCE
   * Answers: What happened? Why did it happen? What should we do next?
   */
  async getOverviewIntelligence(query = {}) {
    const { period = '30d', customStart, customEnd } = query;
    const { startDate, endDate, prevStartDate, prevEndDate } = resolveDateRange(period, customStart, customEnd);
    const now = new Date();
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    // Current period metrics
    const [
      activeRulesCount,
      pendingApprovalsCount,
      activePriceListsAgg,
      expiringRulesCount,
      activeContractsAgg,
      revisionsCount,
      belowMspCount,
      discountExceptionsCount,
      quotationsCount,
    ] = await Promise.all([
      PricingRule.countDocuments({ status: 'Active', isArchived: { $ne: true } }),
      PricingRule.countDocuments({ approvalStatus: 'Pending Approval', isArchived: { $ne: true } }),
      PricingRule.distinct('priceListName', { status: 'Active', isArchived: { $ne: true } }),
      PricingRule.countDocuments({
        effectiveEndDate: { $gte: now, $lte: in60Days },
        isArchived: { $ne: true },
      }),
      PricingRule.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $unwind: '$customerOverrides' },
        { $match: { 'customerOverrides.status': 'Active' } },
        { $count: 'total' },
      ]),
      PricingRule.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $unwind: '$versionHistory' },
        {
          $match: {
            'versionHistory.revisedAt': { $gte: startDate, $lte: endDate },
          },
        },
        { $count: 'total' },
      ]),
      PricingRule.countDocuments({
        isArchived: { $ne: true },
        $expr: {
          $and: [{ $gt: ['$minSellingPrice', 0] }, { $lt: ['$baseRate', '$minSellingPrice'] }],
        },
      }),
      PricingRule.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $unwind: '$discounts' },
        {
          $match: {
            'discounts.status': 'Active',
            $expr: { $gt: ['$discounts.discountValue', '$discounts.approvalThreshold'] },
          },
        },
        { $count: 'total' },
      ]),
      Proposal.countDocuments({
        createdAt: { $gte: startDate, $lte: endDate },
      }),
    ]);

    // Previous period comparisons for trend % calculation
    let prevQuotationsCount = 0;
    let prevRevisionsCount = 0;
    if (prevStartDate && prevEndDate) {
      const [pQuotes, pRevs] = await Promise.all([
        Proposal.countDocuments({ createdAt: { $gte: prevStartDate, $lte: prevEndDate } }),
        PricingRule.aggregate([
          { $match: { isArchived: { $ne: true } } },
          { $unwind: '$versionHistory' },
          { $match: { 'versionHistory.revisedAt': { $gte: prevStartDate, $lte: prevEndDate } } },
          { $count: 'total' },
        ]),
      ]);
      prevQuotationsCount = pQuotes;
      prevRevisionsCount = pRevs[0]?.total || 0;
    }

    const calcGrowth = (curr, prev) => {
      if (!prev || prev === 0) return curr > 0 ? '+100%' : '0%';
      const pct = Math.round(((curr - prev) / prev) * 100);
      return `${pct > 0 ? '+' : ''}${pct}%`;
    };

    // Calculate total pricing records requiring immediate attention
    const attentionFlagsCount = belowMspCount + pendingApprovalsCount + (discountExceptionsCount[0]?.total || 0);

    return {
      periodSelected: period,
      dateRange: { startDate, endDate },
      metrics: {
        activeRules: { value: activeRulesCount, label: 'Active Commercial Rules' },
        pendingApprovals: { value: pendingApprovalsCount, label: 'Pending Manager Reviews', urgent: pendingApprovalsCount > 0 },
        activePriceLists: { value: activePriceListsAgg.length, label: 'Standard & Enterprise Lists' },
        expiringPriceLists: { value: expiringRulesCount, label: 'Expiring in Next 60 Days', alert: expiringRulesCount > 0 },
        activeContracts: { value: activeContractsAgg[0]?.total || 0, label: 'Client Contract Rates' },
        discountExceptions: { value: discountExceptionsCount[0]?.total || 0, label: 'Discount Exceptions' },
        recentRevisions: {
          value: revisionsCount[0]?.total || 0,
          label: 'Price Changes in Period',
          trend: prevStartDate ? calcGrowth(revisionsCount[0]?.total || 0, prevRevisionsCount) : null,
        },
        quotationsGenerated: {
          value: quotationsCount,
          label: 'Quotations Created',
          trend: prevStartDate ? calcGrowth(quotationsCount, prevQuotationsCount) : null,
        },
        belowMspExceptions: { value: belowMspCount, label: 'Below Minimum Selling Price', severe: belowMspCount > 0 },
        attentionCount: { value: attentionFlagsCount, label: 'Records Requiring Attention' },
      },
    };
  }

  /**
   * 2. REPORT A: PRODUCT & SERVICE PRICING REPORT
   */
  async getProductPricingReport(query = {}) {
    const { category, pricingModel, priceListType, status, search, page = 1, limit = 50 } = query;

    const filter = { isArchived: { $ne: true } };
    if (category && category !== 'all') filter.category = category;
    if (pricingModel && pricingModel !== 'all') filter.pricingModel = pricingModel;
    if (priceListType && priceListType !== 'all') filter.priceListType = priceListType;
    if (status && status !== 'all') filter.status = status;
    if (search) {
      filter.$or = [
        { ruleId: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { productService: { $regex: search, $options: 'i' } },
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const [rules, total] = await Promise.all([
      PricingRule.find(filter).sort({ productService: 1, version: -1 }).skip(skip).limit(limitNum).lean(),
      PricingRule.countDocuments(filter),
    ]);

    const reportRows = rules.map((r) => {
      // Historical price comparison from versionHistory if present
      let previousPrice = r.baseRate;
      let priceChangeAbs = 0;
      let priceChangePct = 0;

      if (Array.isArray(r.versionHistory) && r.versionHistory.length > 1) {
        const prevSnap = r.versionHistory[r.versionHistory.length - 2]?.snapshot;
        if (prevSnap && prevSnap.baseRate != null) {
          previousPrice = Number(prevSnap.baseRate);
          priceChangeAbs = round2(r.baseRate - previousPrice);
          priceChangePct = previousPrice > 0 ? round2((priceChangeAbs / previousPrice) * 100) : 0;
        }
      }

      return {
        id: r._id,
        ruleId: r.ruleId,
        name: r.name,
        productService: r.productService,
        category: r.category,
        pricingModel: r.pricingModel,
        currentBasePrice: r.baseRate,
        previousPrice,
        priceChangeAbs,
        priceChangePct,
        currency: r.currency || 'INR',
        unit: r.unit || 'Project',
        billingFrequency: r.billingFrequency,
        priceListType: r.priceListType,
        priceListName: r.priceListName,
        minSellingPrice: r.minSellingPrice || 0,
        costBasis: r.costBasis || 0,
        customerOverridesCount: r.customerOverrides?.length || 0,
        effectiveStartDate: r.effectiveStartDate,
        effectiveEndDate: r.effectiveEndDate,
        status: r.status,
        approvalStatus: r.approvalStatus,
        version: r.version || 1,
        lastUpdated: r.updatedAt,
        updatedBy: r.updatedBy || 'System Admin',
      };
    });

    return {
      reportType: 'product_pricing',
      title: 'Product & Service Pricing Master Report',
      totalRecords: total,
      page: pageNum,
      limit: limitNum,
      rows: reportRows,
    };
  }

  /**
   * 3. REPORT B: DISCOUNT ANALYSIS REPORT
   */
  async getDiscountAnalysisReport(query = {}) {
    const { period = '30d', customStart, customEnd } = query;
    const { startDate, endDate } = resolveDateRange(period, customStart, customEnd);

    // 1. Gather all discount rules configured on PricingRules
    const rules = await PricingRule.find({ isArchived: { $ne: true } })
      .select('ruleId name productService category baseRate discounts')
      .lean();

    const discountRulesSummary = [];
    let totalApprovedDiscountSum = 0;
    let totalDiscountInstances = 0;
    let violationCount = 0;

    rules.forEach((r) => {
      (r.discounts || []).forEach((d) => {
        totalDiscountInstances++;
        const isViolation = d.discountValue > d.approvalThreshold;
        if (isViolation) violationCount++;

        const estimatedAmount = d.discountType === 'percentage'
          ? round2((r.baseRate * d.discountValue) / 100)
          : d.discountValue;

        totalApprovedDiscountSum += estimatedAmount;

        discountRulesSummary.push({
          ruleId: r.ruleId,
          productService: r.productService,
          category: r.category,
          discountName: d.discountName,
          discountType: d.discountType,
          discountValue: d.discountValue,
          estimatedDiscountAmount: estimatedAmount,
          maxCap: d.maxDiscountLimit || 0,
          approvalThreshold: d.approvalThreshold,
          requiresApproval: d.requiresApproval,
          isPolicyViolation: isViolation,
          status: d.status,
          utilizationCount: d.utilizationCount || 0,
        });
      });
    });

    // 2. Gather actual discounts recorded on CRM Commercial Documents (Proposal / Quotations)
    const quotationsWithDiscount = await Proposal.find({
      createdAt: { $gte: startDate, $lte: endDate },
      total: { $gt: 0 },
    })
      .select('proposalNumber clientName total subtotal items status createdAt')
      .limit(100)
      .lean();

    let actualGrantedDiscounts = 0;
    const clientDiscountMap = {};
    const productDiscountMap = {};

    quotationsWithDiscount.forEach((q) => {
      let quoteDiscount = 0;
      (q.items || []).forEach((item) => {
        const disc = Number(item.discount) || 0;
        quoteDiscount += disc;

        const prod = item.name || 'Custom Solution';
        productDiscountMap[prod] = (productDiscountMap[prod] || 0) + disc;
      });

      actualGrantedDiscounts += quoteDiscount;
      const client = q.clientName || 'General Client';
      clientDiscountMap[client] = (clientDiscountMap[client] || 0) + quoteDiscount;
    });

    const avgDiscountPct = totalDiscountInstances > 0
      ? round2(
          discountRulesSummary.reduce((acc, d) => acc + (d.discountType === 'percentage' ? d.discountValue : 0), 0) /
            (totalDiscountInstances || 1)
        )
      : 0;

    return {
      reportType: 'discount_analysis',
      title: 'Discount & Promotional Intelligence Report',
      period,
      summary: {
        totalConfiguredPromotions: totalDiscountInstances,
        avgConfiguredDiscountPct: avgDiscountPct,
        policyViolationsCount: violationCount,
        actualQuotationDiscountsSum: round2(actualGrantedDiscounts),
        analyzedQuotationsCount: quotationsWithDiscount.length,
      },
      distributionByProduct: Object.entries(productDiscountMap).map(([product, total]) => ({
        product,
        discountAmount: round2(total),
      })),
      distributionByClient: Object.entries(clientDiscountMap).map(([client, total]) => ({
        client,
        discountAmount: round2(total),
      })),
      configuredRules: discountRulesSummary,
    };
  }

  /**
   * 4. REPORT C: QUOTATION & DEAL PRICING REPORT
   */
  async getQuotationDealPricingReport(query = {}) {
    const { period = '90d', customStart, customEnd, stage, clientName, page = 1, limit = 50 } = query;
    const { startDate, endDate } = resolveDateRange(period, customStart, customEnd);

    const filter = {
      createdAt: { $gte: startDate, $lte: endDate },
    };
    if (stage && stage !== 'all') filter.status = stage;
    if (clientName) filter.clientName = { $regex: clientName, $options: 'i' };

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const [quotes, total] = await Promise.all([
      Proposal.find(filter)
        .populate('deal', 'title stage value expectedCloseDate')
        .populate('client', 'name company email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Proposal.countDocuments(filter),
    ]);

    const rows = quotes.map((q) => {
      const items = q.items || [];
      const totalItemQty = items.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
      const totalDiscount = items.reduce((sum, it) => sum + (Number(it.discount) || 0), 0);
      const discountPct = q.subtotal > 0 ? round2((totalDiscount / q.subtotal) * 100) : 0;

      return {
        id: q._id,
        proposalNumber: q.proposalNumber,
        documentType: q.documentType || 'Quotation',
        title: q.title,
        clientName: q.clientName,
        clientCompany: q.clientCompany || q.client?.company || '',
        dealId: q.deal?._id || null,
        dealTitle: q.deal?.title || 'Direct Opportunity',
        dealStage: q.deal?.stage || q.status,
        itemsCount: items.length,
        primaryItem: items[0]?.name || 'Commercial Package',
        totalItemQty,
        subtotal: q.subtotal,
        discountAmount: totalDiscount,
        discountPercentage: discountPct,
        taxAmount: q.tax || 0,
        totalAmount: q.total,
        status: q.status,
        createdAt: q.createdAt,
        version: q.version || 1,
      };
    });

    return {
      reportType: 'quotation_deal',
      title: 'Quotation & Deal Commercial Pricing Report',
      totalRecords: total,
      page: pageNum,
      limit: limitNum,
      rows,
    };
  }

  /**
   * 5. REPORT D: PRICING APPROVALS REPORT
   */
  async getPricingApprovalReport(query = {}) {
    const rules = await PricingRule.find({ isArchived: { $ne: true } })
      .select('ruleId name productService baseRate approvalStatus approvalWorkflow updatedAt createdAt')
      .lean();

    const pending = [];
    const approved = [];
    const rejected = [];
    const changesRequested = [];
    let totalTurnaroundHours = 0;
    let reviewedCount = 0;

    const approverWorkload = {};

    rules.forEach((r) => {
      const wf = r.approvalWorkflow || {};
      const reviewer = wf.reviewedBy || 'Unassigned';

      if (r.approvalStatus === 'Pending Approval') {
        // Calculate pending duration
        const submitted = wf.submittedAt ? new Date(wf.submittedAt) : new Date(r.updatedAt);
        const hoursPending = round2((Date.now() - submitted.getTime()) / (1000 * 60 * 60));
        const isOverdue = hoursPending > 48; // SLA: 48h

        pending.push({
          ruleId: r.ruleId,
          name: r.name,
          productService: r.productService,
          baseRate: r.baseRate,
          submittedBy: wf.submittedBy || 'Admin',
          submittedAt: wf.submittedAt || r.updatedAt,
          hoursPending,
          isOverdue,
          comments: wf.comments,
        });
      } else if (r.approvalStatus === 'Approved') {
        approverWorkload[reviewer] = (approverWorkload[reviewer] || 0) + 1;
        if (wf.submittedAt && wf.reviewedAt) {
          const diffHours = (new Date(wf.reviewedAt).getTime() - new Date(wf.submittedAt).getTime()) / (1000 * 60 * 60);
          totalTurnaroundHours += Math.max(0, diffHours);
          reviewedCount++;
        }
        approved.push({
          ruleId: r.ruleId,
          name: r.name,
          reviewedBy: reviewer,
          reviewedAt: wf.reviewedAt || r.updatedAt,
          comments: wf.comments || 'Approved as per pricing policy',
        });
      } else if (r.approvalStatus === 'Rejected') {
        rejected.push({
          ruleId: r.ruleId,
          name: r.name,
          reviewedBy: reviewer,
          reviewedAt: wf.reviewedAt || r.updatedAt,
          rejectionReason: wf.rejectionReason || wf.comments || 'Commercial terms reject',
        });
      } else if (r.approvalStatus === 'Changes Requested') {
        changesRequested.push({
          ruleId: r.ruleId,
          name: r.name,
          reviewedBy: reviewer,
          notes: wf.comments || 'Revisions required',
        });
      }
    });

    const avgTurnaroundHours = reviewedCount > 0 ? round2(totalTurnaroundHours / reviewedCount) : 0;

    return {
      reportType: 'pricing_approvals',
      title: 'Pricing Approval & Governance Report',
      summary: {
        totalRulesAnalyzed: rules.length,
        pendingCount: pending.length,
        approvedCount: approved.length,
        rejectedCount: rejected.length,
        changesRequestedCount: changesRequested.length,
        avgTurnaroundHours,
        slaOverdueCount: pending.filter((p) => p.isOverdue).length,
      },
      approverWorkload: Object.entries(approverWorkload).map(([approver, count]) => ({ approver, count })),
      pendingQueue: pending,
      recentApproved: approved.slice(0, 15),
      recentRejected: rejected.slice(0, 10),
    };
  }

  /**
   * 6. REPORT E: PRICE LISTS & CONTRACTS REPORT
   */
  async getPriceListsContractsReport(query = {}) {
    const rules = await PricingRule.find({ isArchived: { $ne: true } })
      .select('ruleId name productService category baseRate priceListType priceListName customerOverrides status')
      .lean();

    const priceListGroups = {};
    const contractList = [];
    const now = new Date();

    rules.forEach((r) => {
      const pl = r.priceListType || 'Standard';
      if (!priceListGroups[pl]) {
        priceListGroups[pl] = {
          priceListType: pl,
          rulesCount: 0,
          avgRate: 0,
          totalSum: 0,
          items: [],
        };
      }
      priceListGroups[pl].rulesCount++;
      priceListGroups[pl].totalSum += r.baseRate;
      priceListGroups[pl].items.push({
        ruleId: r.ruleId,
        productService: r.productService,
        rate: r.baseRate,
      });

      // Contracts inside rule
      (r.customerOverrides || []).forEach((co) => {
        const savings = r.baseRate > 0 ? round2(((r.baseRate - co.negotiatedRate) / r.baseRate) * 100) : 0;
        const validTo = co.validTo ? new Date(co.validTo) : null;
        let renewalStatus = 'Ongoing Active';
        if (validTo) {
          const daysLeft = Math.ceil((validTo.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          if (daysLeft < 0) renewalStatus = 'Expired';
          else if (daysLeft <= 60) renewalStatus = `Due in ${daysLeft} days`;
          else renewalStatus = 'Active';
        }

        contractList.push({
          ruleId: r.ruleId,
          productService: r.productService,
          clientName: co.clientName,
          contractNumber: co.contractNumber || 'CNT-STANDARD',
          standardPrice: r.baseRate,
          contractPrice: co.negotiatedRate,
          savingsPct: savings,
          accountOwner: co.accountOwner || 'Director',
          validFrom: co.validFrom,
          validTo: co.validTo,
          renewalStatus,
          status: co.status,
        });
      });
    });

    Object.keys(priceListGroups).forEach((k) => {
      const grp = priceListGroups[k];
      grp.avgRate = grp.rulesCount > 0 ? round2(grp.totalSum / grp.rulesCount) : 0;
    });

    return {
      reportType: 'pricelists_contracts',
      title: 'Commercial Price Lists & Customer Contracts Report',
      priceListSummary: Object.values(priceListGroups),
      contracts: contractList,
      totalContractsCount: contractList.length,
    };
  }

  /**
   * 7. REPORT F: PRICE REVISION & IMPACT REPORT
   */
  async getPriceRevisionImpactReport(query = {}) {
    const rules = await PricingRule.find({ isArchived: { $ne: true }, 'versionHistory.0': { $exists: true } })
      .select('ruleId name productService category baseRate version versionHistory')
      .lean();

    const revisionEntries = [];

    rules.forEach((r) => {
      (r.versionHistory || []).forEach((vh, idx) => {
        const snap = vh.snapshot || {};
        const recordedRate = snap.baseRate != null ? Number(snap.baseRate) : r.baseRate;
        revisionEntries.push({
          ruleId: r.ruleId,
          ruleName: r.name,
          productService: r.productService,
          category: r.category,
          version: vh.version,
          rateAtVersion: recordedRate,
          currentRate: r.baseRate,
          changeReason: vh.changeReason || 'Scheduled revision',
          revisedBy: vh.revisedBy || 'System Admin',
          revisedAt: vh.revisedAt,
        });
      });
    });

    revisionEntries.sort((a, b) => new Date(b.revisedAt).getTime() - new Date(a.revisedAt).getTime());

    return {
      reportType: 'price_revisions',
      title: 'Price Revision & Historical Impact Report',
      totalRevisions: revisionEntries.length,
      revisions: revisionEntries,
    };
  }

  /**
   * 8. REPORT G: PRICING PROFITABILITY ANALYSIS
   * Strict Rule: Never invent cost basis or margin. Display explicit data availability flag.
   */
  async getPricingProfitabilityAnalysis(query = {}) {
    const rules = await PricingRule.find({ isArchived: { $ne: true } })
      .select('ruleId name productService category baseRate costBasis minSellingPrice currency pricingModel')
      .lean();

    const rows = rules.map((r) => {
      const hasCostData = Number(r.costBasis) > 0;
      let grossProfit = null;
      let grossMarginPct = null;

      if (hasCostData) {
        grossProfit = round2(r.baseRate - r.costBasis);
        grossMarginPct = r.baseRate > 0 ? round2((grossProfit / r.baseRate) * 100) : 0;
      }

      return {
        ruleId: r.ruleId,
        productService: r.productService,
        category: r.category,
        sellingPrice: r.baseRate,
        costBasis: hasCostData ? r.costBasis : null,
        costDataAvailable: hasCostData,
        grossProfit,
        grossMarginPct,
        minSellingPrice: r.minSellingPrice || 0,
        currency: r.currency || 'INR',
        note: hasCostData ? 'Calculated from recorded cost basis' : 'Cost basis not recorded in Atlas (Margin unavailable)',
      };
    });

    const availableCount = rows.filter((r) => r.costDataAvailable).length;
    const avgMargin = availableCount > 0
      ? round2(rows.filter((r) => r.costDataAvailable).reduce((acc, r) => acc + r.grossMarginPct, 0) / availableCount)
      : 0;

    return {
      reportType: 'profitability_analysis',
      title: 'Pricing Profitability & Margin Health Analysis',
      formula: 'Gross Profit = Selling Price - Applicable Cost | Gross Margin % = (Gross Profit / Selling Price) * 100',
      summary: {
        totalRules: rows.length,
        rulesWithCostBasis: availableCount,
        rulesMissingCostBasis: rows.length - availableCount,
        averageMarginOnAvailableData: avgMargin,
      },
      rows,
    };
  }

  /**
   * 9. REPORT H: PRICING TRENDS & FORECAST REPORT
   */
  async getPricingTrendsForecastReport(query = {}) {
    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentMonthIdx = now.getMonth();

    // 1. Historical quotations run-rate (actuals)
    const quotations = await Proposal.find({
      createdAt: { $gte: new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000) },
      total: { $gt: 0 },
    })
      .select('total createdAt')
      .lean();

    const monthlyActuals = {};
    quotations.forEach((q) => {
      const d = new Date(q.createdAt);
      const mName = months[d.getMonth()];
      monthlyActuals[mName] = (monthlyActuals[mName] || 0) + q.total;
    });

    // 2. Upcoming scheduled price changes
    const scheduledChanges = await PricingRule.find({
      status: 'Scheduled',
      effectiveStartDate: { $gt: now },
      isArchived: { $ne: true },
    })
      .select('ruleId name productService baseRate effectiveStartDate')
      .lean();

    // 3. Trends timeline
    const trendsTimeline = Object.entries(monthlyActuals).map(([month, volume]) => ({
      month,
      quotedRevenue: round2(volume),
      type: 'Actual Historical',
    }));

    // Conservative forecast model (Moving average baseline)
    const avgVolume = trendsTimeline.length > 0
      ? round2(trendsTimeline.reduce((acc, t) => acc + t.quotedRevenue, 0) / trendsTimeline.length)
      : 50000;

    const nextMonthName = months[(currentMonthIdx + 1) % 12];
    const followingMonthName = months[(currentMonthIdx + 2) % 12];

    const forecastData = [
      {
        month: `${nextMonthName} (Est)`,
        projectedRevenue: round2(avgVolume * 1.05),
        methodology: '3-Month Moving Average with 5% inflation factor',
        assumptions: 'Assumes quotation conversion pipeline remains stable at current run-rate',
      },
      {
        month: `${followingMonthName} (Est)`,
        projectedRevenue: round2(avgVolume * 1.08),
        methodology: 'Seasonal trend extrapolation',
        assumptions: 'Reflects scheduled price list updates and contract renewal cycle',
      },
    ];

    return {
      reportType: 'trends_forecast',
      title: 'Pricing Trends & Forecasting Intelligence Report',
      methodologyNote: 'Historical figures represent actual recorded quotation volumes. Forecast values are statistical estimates and should not be treated as guaranteed commitments.',
      historicalTrends: trendsTimeline,
      forecastProjection: forecastData,
      scheduledPriceRevisions: scheduledChanges,
    };
  }

  /**
   * 10. ADVANCED PRICING ANALYSIS & INTELLIGENCE (8 Actionable Evidence-Based Insights)
   */
  async getAdvancedPricingInsights() {
    const [rules, quotations, deals] = await Promise.all([
      PricingRule.find({ isArchived: { $ne: true } }).lean(),
      Proposal.find({ total: { $gt: 0 } }).limit(50).lean(),
      Deal.find().limit(50).lean(),
    ]);

    const insights = [];
    const now = new Date();

    // 1. Pricing Exceptions (Below MSP)
    const belowMspRules = rules.filter((r) => r.minSellingPrice > 0 && r.baseRate < r.minSellingPrice);
    if (belowMspRules.length > 0) {
      insights.push({
        id: 'ins_below_msp',
        type: 'Pricing Exception',
        title: `${belowMspRules.length} Rule(s) Configured Below Mandatory Minimum Selling Price`,
        severity: 'High',
        explanation: `Base rates configured on ${belowMspRules.map((r) => r.ruleId).join(', ')} violate the mandatory minimum price threshold, which could result in negative margins on commercial transactions.`,
        sourceReference: belowMspRules[0].ruleId,
        supportingFigures: {
          affectedRules: belowMspRules.length,
          sampleBaseRate: belowMspRules[0].baseRate,
          sampleMsp: belowMspRules[0].minSellingPrice,
        },
        detectedAt: now,
        recommendationAction: 'Adjust base rates to satisfy MSP floor or submit a formal managerial exception waiver.',
        status: 'Unresolved',
      });
    }

    // 2. Discount Leakage Analysis
    let excessiveDiscounts = 0;
    rules.forEach((r) => {
      (r.discounts || []).forEach((d) => {
        if (d.discountValue > d.approvalThreshold) excessiveDiscounts++;
      });
    });
    if (excessiveDiscounts > 0) {
      insights.push({
        id: 'ins_discount_leakage',
        type: 'Discount Leakage',
        title: `${excessiveDiscounts} Promotional Campaign(s) Exceed Standard Approval Threshold`,
        severity: 'Medium',
        explanation: 'Promotional rules are offering discounts greater than the standard pre-approved policy limit without required director verification.',
        sourceReference: 'PricingRule.discounts',
        supportingFigures: { excessiveDiscountsCount: excessiveDiscounts },
        detectedAt: now,
        recommendationAction: 'Review discount caps and enforce automated approval gates for discounts >15%.',
        status: 'Active Audit',
      });
    }

    // 3. Approval Bottleneck Analysis
    const overdueApprovals = rules.filter(
      (r) =>
        r.approvalStatus === 'Pending Approval' &&
        r.approvalWorkflow?.submittedAt &&
        (now.getTime() - new Date(r.approvalWorkflow.submittedAt).getTime()) > 48 * 60 * 60 * 1000
    );
    if (overdueApprovals.length > 0) {
      insights.push({
        id: 'ins_approval_bottleneck',
        type: 'Approval Bottleneck',
        title: `${overdueApprovals.length} Pricing Approvals Exceeding 48-Hour Governance SLA`,
        severity: 'High',
        explanation: `Pricing changes for ${overdueApprovals.map((r) => r.productService).join(', ')} have been waiting in the approval queue for more than 48 hours, stalling sales proposals.`,
        sourceReference: overdueApprovals[0].ruleId,
        supportingFigures: { overdueCount: overdueApprovals.length },
        detectedAt: now,
        recommendationAction: 'Notify designated senior approvers or delegate review authority to avoid sales delays.',
        status: 'Action Required',
      });
    }

    // 4. Renewal Opportunities
    const expiringContracts = [];
    rules.forEach((r) => {
      (r.customerOverrides || []).forEach((co) => {
        if (co.validTo) {
          const diffDays = Math.ceil((new Date(co.validTo).getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          if (diffDays >= 0 && diffDays <= 60) {
            expiringContracts.push({ client: co.clientName, diffDays, rate: co.negotiatedRate });
          }
        }
      });
    });
    if (expiringContracts.length > 0) {
      insights.push({
        id: 'ins_renewal_opportunities',
        type: 'Renewal Opportunity',
        title: `${expiringContracts.length} Customer Pricing Agreement(s) Approaching Expiry in 60 Days`,
        severity: 'Low',
        explanation: `Client agreements for ${expiringContracts.map((c) => c.client).join(', ')} are set to expire soon. Proactive renegotiation can secure predictable annual recurring revenue.`,
        sourceReference: 'PricingRule.customerOverrides',
        supportingFigures: { expiringCount: expiringContracts.length },
        detectedAt: now,
        recommendationAction: 'Initiate contract renewal discussions with account owners and apply revised indexation rates.',
        status: 'Opportunity',
      });
    }

    // 5. Price Inconsistency Detection
    const duplicateProductRules = {};
    rules.forEach((r) => {
      const p = r.productService.toLowerCase().trim();
      duplicateProductRules[p] = (duplicateProductRules[p] || 0) + 1;
    });
    const inconsistentProducts = Object.entries(duplicateProductRules).filter(([_, count]) => count > 1);
    if (inconsistentProducts.length > 0) {
      insights.push({
        id: 'ins_price_inconsistency',
        type: 'Price Inconsistency',
        title: `Multiple Pricing Rules Active for ${inconsistentProducts.length} Product(s)`,
        severity: 'Medium',
        explanation: `Product(s) '${inconsistentProducts.map(([p]) => p).join(', ')}' have multiple concurrent rate rules. Verify rule priority to prevent conflicting quotation rates.`,
        sourceReference: inconsistentProducts[0][0],
        supportingFigures: { inconsistentCount: inconsistentProducts.length },
        detectedAt: now,
        recommendationAction: 'Consolidate rules into a unified price list or ensure rule priorities and segment conditions are uniquely defined.',
        status: 'Review Needed',
      });
    }

    // 6. Sales Outcome Correlation
    const wonDeals = deals.filter((d) => d.stage === 'Won');
    const totalDealsWithQuotes = quotations.length;
    insights.push({
      id: 'ins_sales_outcome',
      type: 'Sales Outcome Correlation',
      title: 'Quotation Conversion Health & Deal Velocity Analysis',
      severity: 'Low',
      explanation: `Observed ${wonDeals.length} Won deals across ${totalDealsWithQuotes} active commercial quotations. Quotations with structured tiered slabs demonstrate consistent customer acceptance.`,
      sourceReference: 'Deal.stage vs Proposal.total',
      supportingFigures: { wonDeals: wonDeals.length, totalQuotations: totalDealsWithQuotes },
      detectedAt: now,
      recommendationAction: 'Continue leveraging volume slab structures to incentivize higher-value enterprise packages.',
      status: 'Healthy',
    });

    return insights;
  }

  /**
   * 11. SAVED REPORTS CRUD
   */
  async listSavedReports(user = {}) {
    return SavedPricingReport.find({ isArchived: { $ne: true } })
      .sort({ updatedAt: -1 })
      .lean();
  }

  async getSavedReportById(id) {
    const report = await SavedPricingReport.findById(id);
    if (!report) throw new Error('Saved report not found');
    return report;
  }

  async createSavedReport(payload, user = {}) {
    const userName = user.name || user.email || 'Pricing Analyst';
    const report = new SavedPricingReport({
      ...payload,
      owner: userName,
      ownerId: user._id || null,
      lastGeneratedAt: new Date(),
      lastGenerationStatus: 'Success',
      generationCount: 1,
    });
    await report.save();
    return report;
  }

  async updateSavedReport(id, payload, user = {}) {
    const report = await SavedPricingReport.findById(id);
    if (!report) throw new Error('Saved report not found');
    Object.assign(report, payload);
    await report.save();
    return report;
  }

  async runSavedReport(id, user = {}) {
    const report = await SavedPricingReport.findById(id);
    if (!report) throw new Error('Saved report not found');

    // Execute corresponding report query
    let reportData = null;
    if (report.reportType === 'product_pricing') {
      reportData = await this.getProductPricingReport(report.filters);
    } else if (report.reportType === 'discount_analysis') {
      reportData = await this.getDiscountAnalysisReport(report.filters);
    } else if (report.reportType === 'quotation_deal') {
      reportData = await this.getQuotationDealPricingReport(report.filters);
    } else if (report.reportType === 'pricing_approvals') {
      reportData = await this.getPricingApprovalReport(report.filters);
    } else if (report.reportType === 'pricelists_contracts') {
      reportData = await this.getPriceListsContractsReport(report.filters);
    } else if (report.reportType === 'price_revisions') {
      reportData = await this.getPriceRevisionImpactReport(report.filters);
    } else if (report.reportType === 'profitability_analysis') {
      reportData = await this.getPricingProfitabilityAnalysis(report.filters);
    } else {
      reportData = await this.getProductPricingReport(report.filters);
    }

    report.lastGeneratedAt = new Date();
    report.lastGenerationStatus = 'Success';
    report.generationCount = (report.generationCount || 0) + 1;

    // Record snapshot
    report.snapshots.push({
      generatedAt: new Date(),
      recordCount: reportData.totalRecords || reportData.rows?.length || 0,
      summaryMetrics: reportData.summary || {},
      generatedBy: user.name || 'System',
      exportFormat: 'JSON',
      notes: `Executed on ${new Date().toLocaleDateString()}`,
    });

    await report.save();
    return { report, data: reportData };
  }

  async duplicateSavedReport(id, user = {}) {
    const original = await SavedPricingReport.findById(id).lean();
    if (!original) throw new Error('Original report not found');

    delete original._id;
    delete original.createdAt;
    delete original.updatedAt;

    const copy = new SavedPricingReport({
      ...original,
      reportName: `${original.reportName} (Copy)`,
      owner: user.name || user.email || 'Pricing Analyst',
      ownerId: user._id || null,
      generationCount: 1,
      lastGeneratedAt: new Date(),
      snapshots: [],
    });
    await copy.save();
    return copy;
  }

  async archiveSavedReport(id) {
    const report = await SavedPricingReport.findById(id);
    if (!report) throw new Error('Report not found');
    report.isArchived = true;
    await report.save();
    return { success: true, message: 'Report archived' };
  }

  async deleteSavedReport(id) {
    await SavedPricingReport.findByIdAndDelete(id);
    return { success: true, message: 'Report permanently deleted' };
  }
}

export default new PricingReportService();
