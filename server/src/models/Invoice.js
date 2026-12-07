import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  invoiceNumber: { type: String, required: true, unique: true },
  clientName: { type: String, required: true, trim: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
  proposal: { type: mongoose.Schema.Types.ObjectId, ref: 'Proposal', default: null, index: true },
  mobileNo: { type: String, default: '' },
  email: { type: String, default: '' },
  gstin: { type: String, default: '' },
  address: { type: String, default: '' },
  issueDate: { type: Date, required: true },
  dueDate: { type: Date },
  amount: { type: Number, required: true, min: 0 }, // Subtotal (Taxable value)
  subtotal: { type: Number, default: 0, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  taxType: { type: String, enum: ['GST', 'IGST'], default: 'GST' },
  cgst: { type: Number, default: 0, min: 0 },
  sgst: { type: Number, default: 0, min: 0 },
  igst: { type: Number, default: 0, min: 0 },
  totalTax: { type: Number, default: 0, min: 0 },
  total: { type: Number, default: 0, min: 0 },
  qty: { type: Number, default: 1, min: 1 },
  currency: { type: String, default: 'INR' },
  status: { 
    type: String, 
    enum: ['Draft', 'Pending Approval', 'Approved', 'Issued', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled', 'Credited'], 
    default: 'Sent',
    index: true
  },
  paidAmount: { type: Number, default: 0, min: 0 },
  balance: { type: Number, default: 0, min: 0 },
  description: { type: String, default: '' },
  paymentTerms: { type: String, default: 'Net 30' },
  paymentInstructions: { type: String, default: '' },
  clientNotes: { type: String, default: '' },
  internalNotes: { type: String, default: '' }, // Strictly excluded from client-facing documents
  sentAt: { type: Date, default: null },

  // Line items
  items: [
    {
      name: { type: String, default: '' },
      description: { type: String, default: '' },
      qty: { type: Number, default: 1, min: 0 },
      unit: { type: String, default: 'Unit' },
      rate: { type: Number, default: 0, min: 0 },
      discount: { type: Number, default: 0, min: 0 },
      taxRate: { type: Number, default: 18, min: 0 },
      taxAmount: { type: Number, default: 0, min: 0 },
      amount: { type: Number, default: 0, min: 0 }
    }
  ],

  // Milestones
  milestones: [
    {
      name: { type: String, default: '' },
      percentage: { type: Number, default: 0 },
      amount: { type: Number, default: 0 },
      dueDate: { type: Date, default: null },
      status: { type: String, enum: ['Pending', 'Invoiced', 'Paid'], default: 'Pending' }
    }
  ],

  // Governance Approval
  approval: {
    status: {
      type: String,
      enum: ['Not Required', 'Pending', 'Approved', 'Rejected'],
      default: 'Not Required'
    },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    submittedByName: { type: String, default: '' },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: '' },
    approvedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: '' }
  },

  // Payment History
  paymentHistory: [
    {
      payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
      paymentNumber: { type: String, default: '' },
      receiptNumber: { type: String, default: '' },
      amount: { type: Number, default: 0 },
      paymentDate: { type: Date, default: Date.now },
      paymentMethod: { type: String, default: 'Bank Transfer' },
      transactionReference: { type: String, default: '' },
      bankAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'BankAccount', default: null },
      recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
    }
  ],

  // Credit Notes
  creditNotes: [
    {
      creditNoteNumber: { type: String, required: true },
      date: { type: Date, default: Date.now },
      amount: { type: Number, required: true, min: 0 },
      taxAdjusted: { type: Number, default: 0 },
      reason: { type: String, default: '' },
      notes: { type: String, default: '' },
      issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      issuedByName: { type: String, default: '' }
    }
  ],

  // Payment Recovery
  recovery: {
    status: {
      type: String,
      enum: [
        'Not Started',
        'Follow-up Required',
        'Contacted',
        'Promise to Pay',
        'Partially Recovered',
        'Disputed / On Hold',
        'Recovered',
        'Closed',
        'In Progress',
        'Promised',
        'Escalated'
      ],
      default: 'Not Started',
      index: true
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium'
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    ownerName: { type: String, default: '' },
    lastFollowUp: { type: Date, default: null },
    nextFollowUp: { type: Date, default: null },
    promiseToPayDate: { type: Date, default: null },
    notes: [
      {
        date: { type: Date, default: Date.now },
        note: { type: String, required: true },
        followUpBy: { type: String, default: '' }
      }
    ],
    followUps: [
      {
        date: { type: Date, default: Date.now },
        contactMethod: {
          type: String,
          enum: ['Call', 'Email', 'WhatsApp', 'Meeting', 'Other'],
          default: 'Call'
        },
        contactedPerson: { type: String, default: '' },
        outcome: {
          type: String,
          enum: [
            'No response',
            'Connected',
            'Promise to pay',
            'Payment received',
            'Dispute raised',
            'Follow-up required',
            'Other'
          ],
          default: 'Connected'
        },
        clientResponse: { type: String, default: '' },
        note: { type: String, default: '' },
        promisedAmount: { type: Number, default: 0 },
        promisedDate: { type: Date, default: null },
        nextFollowUpDate: { type: Date, default: null },
        followUpBy: { type: String, default: '' },
        followUpById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
      }
    ],
    promiseToPay: {
      amount: { type: Number, default: 0 },
      promisedDate: { type: Date, default: null },
      commitment: { type: String, default: '' },
      status: {
        type: String,
        enum: ['Active', 'Fulfilled', 'Partially Fulfilled', 'Missed', 'Cancelled', 'Revised', 'None'],
        default: 'None'
      },
      recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      recordedByName: { type: String, default: '' },
      recordedAt: { type: Date, default: null },
      notes: { type: String, default: '' },
      history: { type: [mongoose.Schema.Types.Mixed], default: [] }
    },
    dispute: {
      isDisputed: { type: Boolean, default: false },
      category: { type: String, default: '' },
      reason: { type: String, default: '' },
      dateRaised: { type: Date, default: null },
      assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      assignedToName: { type: String, default: '' },
      status: {
        type: String,
        enum: ['Open', 'Under Investigation', 'Resolved', 'Escalated'],
        default: 'Open'
      },
      resolutionNotes: { type: String, default: '' },
      resolvedDate: { type: Date, default: null },
      resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      resolvedByName: { type: String, default: '' }
    },
    caseClosure: {
      isClosed: { type: Boolean, default: false },
      closedAt: { type: Date, default: null },
      closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      closedByName: { type: String, default: '' },
      closureReason: { type: String, default: '' }
    },
    assignmentHistory: [
      {
        owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        ownerName: { type: String, default: '' },
        assignedAt: { type: Date, default: Date.now },
        assignedBy: { type: String, default: '' },
        notes: { type: String, default: '' }
      }
    ]
  }
}, { timestamps: true });

schema.pre('validate', function (next) {
  let calculatedSubtotal = 0;
  let calculatedTaxTotal = 0;

  if (this.items && this.items.length > 0) {
    this.items.forEach((item) => {
      const q = Math.max(0, Number(item.qty) || 1);
      const r = Math.max(0, Number(item.rate) || 0);
      const d = Math.max(0, Math.min(100, Number(item.discount) || 0));
      const lineBase = q * r;
      const lineDiscAmt = Math.round((lineBase * (d / 100)) * 100) / 100;
      const taxableLine = lineBase - lineDiscAmt;
      const tRate = Math.max(0, Number(item.taxRate) || 0);
      const lineTax = Math.round((taxableLine * (tRate / 100)) * 100) / 100;
      const lineTotal = Math.round((taxableLine + lineTax) * 100) / 100;

      item.amount = lineTotal;
      item.taxAmount = lineTax;

      calculatedSubtotal += taxableLine;
      calculatedTaxTotal += lineTax;
    });

    this.subtotal = Math.round(calculatedSubtotal * 100) / 100;
    this.amount = this.subtotal;
    this.totalTax = Math.round(calculatedTaxTotal * 100) / 100;

    const isInterState = this.taxType === 'IGST' || this.taxType === 'INTER_STATE';
    if (isInterState) {
      this.igst = this.totalTax;
      this.cgst = 0;
      this.sgst = 0;
    } else {
      this.cgst = Math.round((this.totalTax / 2) * 100) / 100;
      this.sgst = Math.round((this.totalTax / 2) * 100) / 100;
      this.igst = 0;
    }
  }

  const sub = Number(this.amount) || Number(this.subtotal) || 0;
  const cgst = Number(this.cgst) || 0;
  const sgst = Number(this.sgst) || 0;
  const igst = Number(this.igst) || 0;
  const disc = Math.max(0, Number(this.discount) || 0);
  const totalTax = cgst + sgst + igst;
  const totalInvoice = Math.max(0, Math.round((sub + totalTax - disc) * 100) / 100);

  this.total = totalInvoice;
  this.totalTax = totalTax;

  const creditTotal = (this.creditNotes || []).reduce((acc, cn) => acc + (Number(cn.amount) || 0), 0);
  const paid = Number(this.paidAmount) || 0;
  this.balance = Math.max(0, Math.round((totalInvoice - paid - creditTotal) * 100) / 100);

  // Status transitions based on payment / overdue / credit
  if (this.status !== 'Cancelled' && this.status !== 'Draft' && this.status !== 'Pending Approval' && this.status !== 'Approved') {
    if (this.balance === 0 && (paid > 0 || creditTotal > 0)) {
      this.status = creditTotal >= totalInvoice && paid === 0 ? 'Credited' : 'Paid';
    } else if (paid > 0 && this.balance > 0) {
      this.status = 'Partially Paid';
    } else if (this.dueDate && new Date(this.dueDate) < new Date() && this.balance > 0 && (this.status === 'Issued' || this.status === 'Sent')) {
      this.status = 'Overdue';
    }
  }
  next();
});

export default mongoose.models.Invoice || mongoose.model('Invoice', schema, 'invoices');
