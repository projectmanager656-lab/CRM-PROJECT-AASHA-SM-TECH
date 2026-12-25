import mongoose from 'mongoose';
import PricingRule from '../models/PricingRule.js';
import ServiceCatalog from '../models/ServiceCatalog.js';
import Deal from '../models/Deal.js';
import Proposal from '../models/Proposal.js';
import Client from '../models/Client.js';
import { createForbiddenError } from '../utils/apiError.js';

const assertPricingManager = (user = {}) => {
  const role = String(user.role || '').toLowerCase();
  if (['admin', 'super_admin'].includes(role)) return;
  const rbac = String(user.rbacRoleKey || '').toLowerCase();
  const desig = String(user.designation || '').toLowerCase();
  const isMgr = /head|lead|manager|director|admin/i.test(desig) || /head|lead|manager|admin/i.test(rbac);
  if (!isMgr) {
    throw createForbiddenError('Only BD Managers or Admins can create, modify, approve, archive, or delete pricing rules');
  }
};

// Decimal-safe rounding utility (2 decimal places)
const round2 = (val) => {
  const num = Number(val);
  if (isNaN(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

// Generate sequential or timestamped Rule ID: PRC-2026-XXXX
const generateRuleId = async () => {
  const year = new Date().getFullYear();
  const count = await PricingRule.countDocuments();
  const seq = String(count + 1).padStart(4, '0');
  let candidate = `PRC-${year}-${seq}`;
  const exists = await PricingRule.findOne({ ruleId: candidate });
  if (exists) {
    candidate = `PRC-${year}-${String(count + 101).padStart(4, '0')}`;
  }
  return candidate;
};

class PricingService {
  /**
   * 1. GET PRICING OVERVIEW DASHBOARD METRICS
   * Real database queries across pricing rules, contracts, proposals, and service catalog
   */
  async getDashboardMetrics() {
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [
      totalRules,
      activeRules,
      draftRules,
      pendingApprovals,
      scheduledRules,
      expiringRules,
      contractsAgg,
      recentRevisionsAgg,
      proposalsAgg,
      recentActivitiesAgg,
    ] = await Promise.all([
      PricingRule.countDocuments({ isArchived: { $ne: true } }),
      PricingRule.countDocuments({ status: 'Active', isArchived: { $ne: true } }),
      PricingRule.countDocuments({ status: 'Draft', isArchived: { $ne: true } }),
      PricingRule.countDocuments({ approvalStatus: 'Pending Approval', isArchived: { $ne: true } }),
      PricingRule.countDocuments({
        status: 'Scheduled',
        effectiveStartDate: { $gt: now },
        isArchived: { $ne: true },
      }),
      PricingRule.countDocuments({
        effectiveEndDate: { $gte: now, $lte: in30Days },
        isArchived: { $ne: true },
      }),
      // Active customer contracts inside rules
      PricingRule.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $unwind: '$customerOverrides' },
        { $match: { 'customerOverrides.status': 'Active' } },
        { $count: 'total' },
      ]),
      // Recent revisions count
      PricingRule.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $unwind: '$versionHistory' },
        { $count: 'total' },
      ]),
      // Below MSP or exception proposals
      Proposal.find({
        status: { $in: ['Draft', 'Sent', 'In Review'] },
      }).select('proposalNumber total clientName items status createdAt').limit(50),
      // Audit activities
      PricingRule.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $unwind: '$auditTrail' },
        { $sort: { 'auditTrail.timestamp': -1 } },
        { $limit: 10 },
        {
          $project: {
            ruleId: 1,
            name: 1,
            action: '$auditTrail.action',
            performedBy: '$auditTrail.performedBy',
            timestamp: '$auditTrail.timestamp',
            details: '$auditTrail.details',
          },
        },
      ]),
    ]);

    // Check for potential rule conflicts
    const conflicts = await this.detectConflicts();

    // Count pending discount requests
    const pendingDiscountsCount = await PricingRule.aggregate([
      { $match: { isArchived: { $ne: true } } },
      { $unwind: '$discounts' },
      { $match: { 'discounts.requiresApproval': true, 'discounts.status': 'Active' } },
      { $count: 'total' },
    ]);

    // Exceptions count: rules where baseRate < minSellingPrice
    const belowMspCount = await PricingRule.countDocuments({
      isArchived: { $ne: true },
      $expr: {
        $and: [
          { $gt: ['$minSellingPrice', 0] },
          { $lt: ['$baseRate', '$minSellingPrice'] },
        ],
      },
    });

    return {
      totalRules,
      activeRules,
      draftRules,
      pendingApprovals,
      scheduledRules,
      expiringRules,
      activeCustomerContracts: contractsAgg[0]?.total || 0,
      pendingDiscounts: pendingDiscountsCount[0]?.total || 0,
      pricingConflicts: conflicts.length,
      belowMspExceptions: belowMspCount,
      recentRevisionsCount: recentRevisionsAgg[0]?.total || 0,
      recentActivities: recentActivitiesAgg || [],
      conflictsList: conflicts.slice(0, 5),
    };
  }

  /**
   * 2. DETECT CONFLICTING PRICING RULES
   * Rules that share the same product/service, overlapping effective dates, and same priceListType
   */
  async detectConflicts() {
    const rules = await PricingRule.find({
      status: { $in: ['Active', 'Scheduled'] },
      isArchived: { $ne: true },
    }).select('ruleId name productService category priceListType effectiveStartDate effectiveEndDate rulePriority baseRate');

    const conflicts = [];
    for (let i = 0; i < rules.length; i++) {
      for (let j = i + 1; j < rules.length; j++) {
        const r1 = rules[i];
        const r2 = rules[j];

        if (
          r1.productService.toLowerCase().trim() === r2.productService.toLowerCase().trim() &&
          r1.priceListType === r2.priceListType &&
          r1.rulePriority === r2.rulePriority
        ) {
          // Check date interval overlap
          const start1 = new Date(r1.effectiveStartDate).getTime();
          const end1 = r1.effectiveEndDate ? new Date(r1.effectiveEndDate).getTime() : Infinity;
          const start2 = new Date(r2.effectiveStartDate).getTime();
          const end2 = r2.effectiveEndDate ? new Date(r2.effectiveEndDate).getTime() : Infinity;

          if (start1 <= end2 && start2 <= end1) {
            conflicts.push({
              conflictId: `${r1.ruleId}_${r2.ruleId}`,
              productService: r1.productService,
              priceListType: r1.priceListType,
              ruleA: { id: r1._id, ruleId: r1.ruleId, name: r1.name, rate: r1.baseRate },
              ruleB: { id: r2._id, ruleId: r2.ruleId, name: r2.name, rate: r2.baseRate },
              reason: `Identical product and price list '${r1.priceListType}' with identical priority (${r1.rulePriority}) and overlapping validity period.`,
            });
          }
        }
      }
    }
    return conflicts;
  }

  /**
   * 3. LIST PRICING RULES WITH ADVANCED FILTERING, SORTING & PAGINATION
   */
  async listPricingRules(query = {}) {
    const {
      search,
      pricingModel,
      category,
      priceListType,
      status,
      approvalStatus,
      billingFrequency,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 20,
      includeArchived = false,
    } = query;

    const filter = {};
    if (!includeArchived || includeArchived === 'false') {
      filter.isArchived = { $ne: true };
    }

    if (search) {
      filter.$or = [
        { ruleId: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { productService: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
        { priceListName: { $regex: search, $options: 'i' } },
      ];
    }

    if (pricingModel && pricingModel !== 'all') filter.pricingModel = pricingModel;
    if (category && category !== 'all') filter.category = category;
    if (priceListType && priceListType !== 'all') filter.priceListType = priceListType;
    if (status && status !== 'all') filter.status = status;
    if (approvalStatus && approvalStatus !== 'all') filter.approvalStatus = approvalStatus;
    if (billingFrequency && billingFrequency !== 'all') filter.billingFrequency = billingFrequency;

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    const [rules, total] = await Promise.all([
      PricingRule.find(filter).sort(sortOptions).skip(skip).limit(limitNum).lean(),
      PricingRule.countDocuments(filter),
    ]);

    return {
      rules,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    };
  }

  /**
   * 4. GET A SINGLE PRICING RULE BY ID WITH POPULATED REFERENCES
   */
  async getRuleById(id) {
    const rule = await PricingRule.findById(id).populate('serviceId', 'name category tier basePrice billingUnit');
    if (!rule) {
      throw new Error('Pricing rule not found');
    }
    return rule;
  }

  /**
   * 5. VALIDATE SLABS AND PRICING BOUNDS
   */
  validateSlabs(slabs = []) {
    if (!Array.isArray(slabs) || slabs.length === 0) return;

    for (let i = 0; i < slabs.length; i++) {
      const slab = slabs[i];
      if (slab.minQty == null || isNaN(slab.minQty) || slab.minQty < 0) {
        throw new Error(`Slab #${i + 1}: Minimum quantity must be a non-negative number.`);
      }
      if (slab.rate == null || isNaN(slab.rate) || slab.rate < 0) {
        throw new Error(`Slab #${i + 1}: Rate per unit must be a non-negative number.`);
      }
      if (slab.maxQty != null && slab.maxQty <= slab.minQty) {
        throw new Error(`Slab #${i + 1}: Maximum quantity (${slab.maxQty}) must be greater than minimum quantity (${slab.minQty}).`);
      }

      // Check overlap with other slabs
      for (let j = i + 1; j < slabs.length; j++) {
        const other = slabs[j];
        const maxA = slab.maxQty != null ? slab.maxQty : Infinity;
        const maxB = other.maxQty != null ? other.maxQty : Infinity;

        if (slab.minQty < maxB && other.minQty < maxA) {
          throw new Error(`Overlapping slabs detected between Slab #${i + 1} (${slab.minQty}-${slab.maxQty ?? '∞'}) and Slab #${j + 1} (${other.minQty}-${other.maxQty ?? '∞'}).`);
        }
      }
    }
  }

  /**
   * 6. CREATE A NEW PRICING RULE
   */
  async createPricingRule(payload, user = {}) {
    assertPricingManager(user);
    const userName = user.name || user.email || 'Admin';

    // Validate slabs if present
    if (payload.quantitySlabs && payload.quantitySlabs.length > 0) {
      this.validateSlabs(payload.quantitySlabs);
    }

    const ruleId = payload.ruleId || (await generateRuleId());

    const initialAudit = {
      action: 'Created',
      performedBy: userName,
      timestamp: new Date(),
      details: `Created pricing rule ${payload.name || ruleId} with base rate ₹${payload.baseRate || 0}`,
    };

    const initialSnapshot = {
      version: 1,
      revisedBy: userName,
      revisedAt: new Date(),
      changeReason: 'Initial creation',
      snapshot: { ...payload },
    };

    const newRule = new PricingRule({
      ...payload,
      ruleId,
      createdBy: userName,
      updatedBy: userName,
      owner: payload.owner || userName,
      version: 1,
      auditTrail: [initialAudit],
      versionHistory: [initialSnapshot],
    });

    await newRule.save();
    return newRule;
  }

  /**
   * 7. UPDATE AN EXISTING PRICING RULE
   */
  async updatePricingRule(id, payload, user = {}) {
    assertPricingManager(user);
    const userName = user.name || user.email || 'Admin';
    const rule = await PricingRule.findById(id);
    if (!rule) throw new Error('Pricing rule not found');

    if (payload.quantitySlabs) {
      this.validateSlabs(payload.quantitySlabs);
    }

    // Capture old snapshot for version history if critical pricing fields changed
    const priceChanged =
      (payload.baseRate !== undefined && payload.baseRate !== rule.baseRate) ||
      (payload.minSellingPrice !== undefined && payload.minSellingPrice !== rule.minSellingPrice) ||
      (payload.quantitySlabs !== undefined && JSON.stringify(payload.quantitySlabs) !== JSON.stringify(rule.quantitySlabs));

    if (priceChanged) {
      rule.version = (rule.version || 1) + 1;
      rule.versionHistory.push({
        version: rule.version,
        revisedBy: userName,
        revisedAt: new Date(),
        changeReason: payload.changeReason || 'Pricing adjustments',
        snapshot: rule.toObject(),
      });
    }

    rule.auditTrail.push({
      action: 'Updated',
      performedBy: userName,
      timestamp: new Date(),
      details: payload.changeReason || `Updated rule configuration`,
    });

    // Merge changes
    Object.assign(rule, payload);
    rule.updatedBy = userName;

    await rule.save();
    return rule;
  }

  /**
   * 8. PRICING CALCULATION ENGINE (Deterministic, Decimal-Safe, Multi-Model)
   */
  async calculateAuthoritativePrice(params) {
    const {
      ruleId,
      ruleObj,
      productService,
      clientId,
      quantity = 1,
      customDiscountPercent = 0,
      customDiscountAmount = 0,
      customSetupFee = null,
      customRecurringFee = null,
      billingFrequency = null,
      priceListName = null,
      currency = 'INR',
    } = params;

    const qty = Math.max(1, Number(quantity) || 1);

    // Resolve Rule
    let rule = ruleObj;
    if (!rule && ruleId) {
      rule = await PricingRule.findById(ruleId).lean();
    }
    if (!rule && productService) {
      rule = await PricingRule.findOne({
        productService: { $regex: new RegExp(`^${productService.trim()}$`, 'i') },
        status: { $in: ['Active', 'Scheduled'] },
        isArchived: { $ne: true },
      })
        .sort({ rulePriority: -1, effectiveStartDate: -1 })
        .lean();
    }

    if (!rule) {
      // Fallback to ServiceCatalog if no custom PricingRule exists yet
      const catalogItem = await ServiceCatalog.findOne({
        name: { $regex: new RegExp(`^${(productService || '').trim()}$`, 'i') },
      }).lean();

      if (catalogItem) {
        rule = {
          name: catalogItem.name,
          productService: catalogItem.name,
          pricingModel: 'Fixed Price',
          baseRate: catalogItem.basePrice || 0,
          currency: catalogItem.currency || 'INR',
          billingFrequency: catalogItem.billingUnit === 'Month' ? 'Monthly' : 'One-time',
          minSellingPrice: round2((catalogItem.basePrice || 0) * 0.8),
          taxRate: 18,
          taxInclusive: false,
          setupFee: 0,
          recurringFee: catalogItem.billingUnit === 'Month' ? catalogItem.basePrice : 0,
          quantitySlabs: [],
          discounts: [],
          customerOverrides: [],
        };
      } else {
        throw new Error(`No active pricing rule or catalog item found for product: '${productService || ruleId}'.`);
      }
    }

    const warnings = [];

    // 1. Resolve Customer-Specific Contract Override
    let appliedRate = Number(rule.baseRate) || 0;
    let isContractRate = false;
    let appliedContractInfo = null;

    if (clientId && Array.isArray(rule.customerOverrides)) {
      const override = rule.customerOverrides.find(
        (co) =>
          co.status === 'Active' &&
          (String(co.clientId) === String(clientId) ||
            (co.clientName && co.clientName.toLowerCase() === String(params.clientName || '').toLowerCase()))
      );

      if (override) {
        appliedRate = Number(override.negotiatedRate) || appliedRate;
        isContractRate = true;
        appliedContractInfo = {
          contractNumber: override.contractNumber,
          clientName: override.clientName,
          negotiatedRate: override.negotiatedRate,
        };
      }
    }

    // 2. Slab Rate Calculation (Graduated vs Volume)
    let slabSubtotal = 0;
    let slabTypeApplied = 'none';

    if (Array.isArray(rule.quantitySlabs) && rule.quantitySlabs.length > 0) {
      const sortedSlabs = [...rule.quantitySlabs].sort((a, b) => a.minQty - b.minQty);
      const isGraduated = sortedSlabs[0].slabType === 'graduated';
      slabTypeApplied = sortedSlabs[0].slabType;

      if (isGraduated) {
        // Tier by tier calculation
        let remainingQty = qty;
        slabSubtotal = 0;

        for (const slab of sortedSlabs) {
          if (remainingQty <= 0) break;
          const min = slab.minQty;
          const max = slab.maxQty != null ? slab.maxQty : Infinity;
          const slabCapacity = max - min + 1;
          const qtyInThisSlab = Math.min(remainingQty, slabCapacity);

          slabSubtotal += qtyInThisSlab * slab.rate;
          remainingQty -= qtyInThisSlab;
        }

        if (remainingQty > 0) {
          // If excess quantity extends beyond configured slabs, use highest slab rate or base rate
          const lastRate = sortedSlabs[sortedSlabs.length - 1].rate;
          slabSubtotal += remainingQty * lastRate;
        }

        appliedRate = round2(slabSubtotal / qty);
      } else {
        // Volume pricing: entire quantity is billed at the matched tier rate
        const matchedSlab = sortedSlabs.find((s) => {
          const max = s.maxQty != null ? s.maxQty : Infinity;
          return qty >= s.minQty && qty <= max;
        });

        if (matchedSlab) {
          appliedRate = matchedSlab.rate;
          slabSubtotal = qty * appliedRate;
        } else {
          slabSubtotal = qty * appliedRate;
        }
      }
    } else {
      slabSubtotal = qty * appliedRate;
    }

    // 3. Setup and Recurring Charges
    const setupCharges = customSetupFee !== null && customSetupFee !== undefined
      ? Number(customSetupFee) || 0
      : Number(rule.setupFee) || 0;

    const recurringBase = customRecurringFee !== null && customRecurringFee !== undefined
      ? Number(customRecurringFee) || 0
      : Number(rule.recurringFee) || 0;

    // Billing Frequency multipliers
    const freq = billingFrequency || rule.billingFrequency || 'One-time';
    let monthlyRecurringTotal = 0;
    let annualRecurringTotal = 0;

    if (freq === 'Monthly') {
      monthlyRecurringTotal = recurringBase;
      annualRecurringTotal = round2(recurringBase * 12);
    } else if (freq === 'Annual') {
      annualRecurringTotal = recurringBase;
      monthlyRecurringTotal = round2(recurringBase / 12);
    } else if (freq === 'Quarterly') {
      monthlyRecurringTotal = round2(recurringBase / 3);
      annualRecurringTotal = round2(recurringBase * 4);
    }

    // 4. Discounts Application
    let discountAmount = 0;
    let appliedDiscountName = 'None';

    // Check custom discount first
    if (customDiscountPercent > 0) {
      discountAmount = round2(slabSubtotal * (Number(customDiscountPercent) / 100));
      appliedDiscountName = `Custom ${customDiscountPercent}% Discount`;
    } else if (customDiscountAmount > 0) {
      discountAmount = Math.min(slabSubtotal, Number(customDiscountAmount));
      appliedDiscountName = `Custom ₹${customDiscountAmount} Discount`;
    } else if (Array.isArray(rule.discounts) && rule.discounts.length > 0) {
      // Find active rule discount
      const activeDisc = rule.discounts.find((d) => d.status === 'Active');
      if (activeDisc) {
        appliedDiscountName = activeDisc.discountName;
        if (activeDisc.discountType === 'percentage') {
          discountAmount = round2(slabSubtotal * (activeDisc.discountValue / 100));
          if (activeDisc.maxDiscountLimit > 0) {
            discountAmount = Math.min(discountAmount, activeDisc.maxDiscountLimit);
          }
        } else {
          discountAmount = Math.min(slabSubtotal, activeDisc.discountValue);
        }
      }
    }

    const discountedSubtotal = Math.max(0, round2(slabSubtotal - discountAmount));
    const effectiveUnitPrice = round2(discountedSubtotal / qty);

    // 5. Minimum Selling Price (MSP) Validation
    const minSellingPrice = Number(rule.minSellingPrice) || 0;
    let mspPassed = true;
    let mspVariance = 0;

    if (minSellingPrice > 0 && effectiveUnitPrice < minSellingPrice) {
      mspPassed = false;
      mspVariance = round2(minSellingPrice - effectiveUnitPrice);
      warnings.push(
        `Below Minimum Selling Price Exception: Effective unit rate (₹${effectiveUnitPrice}) is below mandatory MSP (₹${minSellingPrice}) by ₹${mspVariance}/unit.`
      );
    }

    // 6. Tax Calculation
    const taxRate = Number(rule.taxRate) || 18;
    const isTaxInclusive = Boolean(rule.taxInclusive);

    let taxableAmount = 0;
    let taxAmount = 0;
    let totalLineAmount = 0;

    const baseForTax = discountedSubtotal + setupCharges;

    if (isTaxInclusive) {
      totalLineAmount = baseForTax;
      taxableAmount = round2(baseForTax / (1 + taxRate / 100));
      taxAmount = round2(baseForTax - taxableAmount);
    } else {
      taxableAmount = baseForTax;
      taxAmount = round2((taxableAmount * taxRate) / 100);
      totalLineAmount = round2(taxableAmount + taxAmount);
    }

    const discountPercentage = slabSubtotal > 0 ? round2((discountAmount / slabSubtotal) * 100) : 0;
    const totalOneTimeCharges = round2(setupCharges + (isTaxInclusive ? 0 : round2((setupCharges * taxRate) / 100)));

    return {
      ruleId: rule.ruleId || 'CUSTOM',
      ruleName: rule.name,
      productService: rule.productService,
      pricingModel: rule.pricingModel,
      billingFrequency: freq,
      currency: rule.currency || currency,
      unit: rule.unit || 'Unit',
      quantity: qty,
      baseRate: Number(rule.baseRate) || 0,
      appliedUnitPrice: appliedRate,
      effectiveUnitPrice,
      subtotal: round2(slabSubtotal),
      discountAmount: round2(discountAmount),
      discountPercentage,
      appliedDiscountName,
      setupCharges: round2(setupCharges),
      recurringCharges: round2(recurringBase),
      monthlyRecurringTotal,
      annualRecurringTotal,
      totalOneTimeCharges,
      taxableAmount,
      taxRate,
      taxAmount,
      isTaxInclusive,
      finalTotal: totalLineAmount,
      slabTypeApplied,
      isContractRate,
      contractInfo: appliedContractInfo,
      minimumPriceValidation: {
        passed: mspPassed,
        minSellingPrice,
        effectiveUnitPrice,
        variance: mspVariance,
      },
      warnings,
    };
  }

  /**
   * 9. SUBMIT RULE FOR APPROVAL
   */
  async submitForApproval(id, user = {}, notes = '') {
    const userName = user.name || user.email || 'Admin';
    const rule = await PricingRule.findById(id);
    if (!rule) throw new Error('Pricing rule not found');

    rule.approvalStatus = 'Pending Approval';
    rule.approvalWorkflow = {
      submittedBy: userName,
      submittedAt: new Date(),
      comments: notes,
      approvalLevel: 1,
    };

    rule.auditTrail.push({
      action: 'Submitted for Approval',
      performedBy: userName,
      timestamp: new Date(),
      details: notes || 'Submitted pricing rule for managerial approval',
    });

    await rule.save();
    return rule;
  }

  /**
   * 10. REVIEW RULE (Approve / Reject / Changes Requested)
   */
  async reviewRule(id, decisionData, user = {}) {
    assertPricingManager(user);
    const { decision, comments = '', rejectionReason = '' } = decisionData;
    const reviewerName = user.name || user.email || 'Manager';

    const rule = await PricingRule.findById(id);
    if (!rule) throw new Error('Pricing rule not found');

    if (decision === 'approve') {
      rule.approvalStatus = 'Approved';
      // If effective start date is past or today, activate immediately; otherwise schedule
      const now = new Date();
      if (!rule.effectiveStartDate || new Date(rule.effectiveStartDate) <= now) {
        rule.status = 'Active';
      } else {
        rule.status = 'Scheduled';
      }

      rule.approvalWorkflow.reviewedBy = reviewerName;
      rule.approvalWorkflow.reviewedAt = now;
      rule.approvalWorkflow.comments = comments;

      rule.auditTrail.push({
        action: 'Approved',
        performedBy: reviewerName,
        timestamp: now,
        details: `Approved pricing rule: ${comments || 'Commercial terms verified'}`,
      });
    } else if (decision === 'reject') {
      rule.approvalStatus = 'Rejected';
      rule.status = 'Draft';
      rule.approvalWorkflow.reviewedBy = reviewerName;
      rule.approvalWorkflow.reviewedAt = new Date();
      rule.approvalWorkflow.rejectionReason = rejectionReason || comments;

      rule.auditTrail.push({
        action: 'Rejected',
        performedBy: reviewerName,
        timestamp: new Date(),
        details: `Rejected with reason: ${rejectionReason || comments || 'Does not meet commercial guidelines'}`,
      });
    } else if (decision === 'changes_requested') {
      rule.approvalStatus = 'Changes Requested';
      rule.status = 'Draft';
      rule.approvalWorkflow.comments = comments;

      rule.auditTrail.push({
        action: 'Changes Requested',
        performedBy: reviewerName,
        timestamp: new Date(),
        details: comments || 'Revision required before final sign-off',
      });
    }

    await rule.save();
    return rule;
  }

  /**
   * 11. BULK UPDATE PRICING RULES (with change percentage, effective dates, status)
   */
  async bulkUpdateRules(ruleIds, updateData, user = {}) {
    assertPricingManager(user);
    if (!Array.isArray(ruleIds) || ruleIds.length === 0) {
      throw new Error('No pricing rules selected for bulk operation');
    }

    const userName = user.name || user.email || 'Admin';
    const { percentageChange, newStatus, priceListType, changeReason } = updateData;

    const results = { updated: 0, failed: 0, errors: [] };

    for (const id of ruleIds) {
      try {
        const rule = await PricingRule.findById(id);
        if (!rule) {
          results.failed++;
          results.errors.push({ id, error: 'Rule not found' });
          continue;
        }

        let updatedRate = rule.baseRate;
        if (percentageChange && !isNaN(Number(percentageChange))) {
          const factor = 1 + Number(percentageChange) / 100;
          updatedRate = round2(rule.baseRate * factor);
          rule.baseRate = updatedRate;
        }

        if (newStatus) rule.status = newStatus;
        if (priceListType) rule.priceListType = priceListType;

        rule.version = (rule.version || 1) + 1;
        rule.versionHistory.push({
          version: rule.version,
          revisedBy: userName,
          revisedAt: new Date(),
          changeReason: changeReason || `Bulk update applied (${percentageChange || 0}%)`,
          snapshot: rule.toObject(),
        });

        rule.auditTrail.push({
          action: 'Bulk Revised',
          performedBy: userName,
          timestamp: new Date(),
          details: changeReason || `Bulk updated base rate to ₹${updatedRate}`,
        });

        rule.updatedBy = userName;
        await rule.save();
        results.updated++;
      } catch (err) {
        results.failed++;
        results.errors.push({ id, error: err.message });
      }
    }

    return results;
  }

  /**
   * 12. APPLY PRICING TO DEAL OR CREATE QUOTATION DRAFT
   */
  async applyPricingToQuotation(payload, user = {}) {
    const {
      dealId,
      clientId,
      ruleId,
      productService,
      quantity = 1,
      customDiscount = 0,
      notes = '',
    } = payload;

    const calcResult = await this.calculateAuthoritativePrice({
      ruleId,
      productService,
      clientId,
      quantity,
      customDiscountPercent: customDiscount,
    });

    let clientDoc = null;
    if (clientId) {
      clientDoc = await Client.findById(clientId).lean();
    }

    let dealDoc = null;
    if (dealId) {
      dealDoc = await Deal.findById(dealId).lean();
      if (!clientDoc && dealDoc?.client) {
        clientDoc = await Client.findById(dealDoc.client).lean();
      }
    }

    const clientName = clientDoc?.name || dealDoc?.company || 'Prospective Client';
    const clientCompany = clientDoc?.company || dealDoc?.company || clientName;

    // Generate Proposal / Quotation number
    const count = await Proposal.countDocuments();
    const proposalNumber = `QT-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const lineItem = {
      name: calcResult.productService,
      description: `${calcResult.pricingModel} - ${calcResult.billingFrequency} (${calcResult.unit})`,
      qty: calcResult.quantity,
      unit: calcResult.unit,
      rate: calcResult.appliedUnitPrice,
      discount: calcResult.discountAmount,
      taxRate: calcResult.taxRate,
      taxAmount: calcResult.taxAmount,
      amount: calcResult.finalTotal,
    };

    const newQuotation = new Proposal({
      proposalNumber,
      version: 1,
      title: `Commercial Quotation - ${calcResult.productService}`,
      documentType: 'Quotation',
      deal: dealDoc?._id || null,
      client: clientDoc?._id || null,
      clientName,
      clientCompany,
      clientEmail: clientDoc?.email || '',
      clientPhone: clientDoc?.phone || '',
      items: [lineItem],
      subtotal: calcResult.subtotal,
      taxableAmount: calcResult.taxableAmount,
      tax: calcResult.taxAmount,
      total: calcResult.finalTotal,
      status: 'Draft',
      notes: notes || `Generated from Pricing Rule: ${calcResult.ruleName} (${calcResult.ruleId})`,
      revisions: [
        {
          version: 1,
          revisedAt: new Date(),
          revisedBy: user.name || 'Admin',
          reason: 'Initial quotation created from Pricing Matrix',
          total: calcResult.finalTotal,
          itemsCount: 1,
          snapshot: { ...calcResult },
        },
      ],
    });

    await newQuotation.save();

    // If dealId provided, update deal with link to this quotation
    if (dealDoc) {
      await Deal.findByIdAndUpdate(dealDoc._id, {
        value: calcResult.finalTotal,
        stage: 'Quotation',
        notes: `${dealDoc.notes || ''}\nQuotation ${proposalNumber} generated from Pricing Matrix.`.trim(),
      });
    }

    return {
      quotation: newQuotation,
      calculation: calcResult,
    };
  }

  /**
   * 13. GENERATE PRICING ANALYTICS & REPORTS
   */
  async getAnalyticsReports() {
    // 1. Category-wise average & count
    const categoryAgg = await PricingRule.aggregate([
      { $match: { isArchived: { $ne: true } } },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          avgRate: { $avg: '$baseRate' },
          minRate: { $min: '$baseRate' },
          maxRate: { $max: '$baseRate' },
        },
      },
    ]);

    // 2. Pricing Model distribution
    const modelAgg = await PricingRule.aggregate([
      { $match: { isArchived: { $ne: true } } },
      {
        $group: {
          _id: '$pricingModel',
          count: { $sum: 1 },
        },
      },
    ]);

    // 3. Price List segments
    const priceListAgg = await PricingRule.aggregate([
      { $match: { isArchived: { $ne: true } } },
      {
        $group: {
          _id: '$priceListType',
          count: { $sum: 1 },
          avgBaseRate: { $avg: '$baseRate' },
        },
      },
    ]);

    // 4. Quotations linked to pricing
    const quotations = await Proposal.find({ documentType: 'Quotation' })
      .select('proposalNumber title total status clientName createdAt items')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return {
      categorySummary: categoryAgg,
      modelSummary: modelAgg,
      priceListSummary: priceListAgg,
      recentQuotations: quotations,
    };
  }

  /**
   * 14. ARCHIVE / RESTORE / DELETE
   */
  async archiveRule(id, user = {}) {
    assertPricingManager(user);
    const userName = user.name || user.email || 'Admin';
    const rule = await PricingRule.findById(id);
    if (!rule) throw new Error('Rule not found');

    rule.isArchived = true;
    rule.status = 'Archived';
    rule.auditTrail.push({
      action: 'Archived',
      performedBy: userName,
      timestamp: new Date(),
      details: 'Pricing rule moved to archive',
    });

    await rule.save();
    return rule;
  }

  async restoreRule(id, user = {}) {
    assertPricingManager(user);
    const userName = user.name || user.email || 'Admin';
    const rule = await PricingRule.findById(id);
    if (!rule) throw new Error('Rule not found');

    rule.isArchived = false;
    rule.status = 'Draft';
    rule.auditTrail.push({
      action: 'Restored',
      performedBy: userName,
      timestamp: new Date(),
      details: 'Pricing rule restored from archive to Draft',
    });

    await rule.save();
    return rule;
  }

  async deleteRulePermanently(id, user = {}) {
    assertPricingManager(user);
    const rule = await PricingRule.findById(id);
    if (!rule) throw new Error('Rule not found');
    await PricingRule.findByIdAndDelete(id);
    return { success: true, message: `Rule ${rule.ruleId} permanently deleted` };
  }
}

export default new PricingService();
