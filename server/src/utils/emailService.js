// Email Service — SMTP-based OTP delivery
// Provider-independent: works with Gmail, Outlook, Zoho, SendGrid SMTP, etc.
import nodemailer from 'nodemailer';
import { config } from '../config/environment.js';
import { logger } from './logger.js';

/**
 * Creates a new Nodemailer transporter from environment SMTP config.
 * Provider-independent — any SMTP server is supported.
 */
const createTransporter = () => {
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass,
    },
  });
};

/**
 * Sends a professional password-reset OTP email.
 * The plaintext OTP is used only inside this function and is never logged or stored.
 *
 * @param {string} to        - Recipient email address
 * @param {string} otp       - 6-digit OTP (plaintext, never logged)
 * @param {string} [name]    - Recipient's first name for personalisation
 */
export const sendOtpEmail = async (to, otp, name = '') => {
  const transporter = createTransporter();
  const greeting = name ? `Hello ${name},` : 'Hello,';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Password Reset OTP</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 32px rgba(0,0,0,0.10);">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#e75914 0%,#bd420c 100%);padding:36px 40px;text-align:center;">
              <p style="margin:0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">Aasha SM Tech CRM</p>
              <p style="margin:8px 0 0 0;font-size:13px;color:rgba(255,255,255,0.82);">Password Reset Request</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              <p style="margin:0 0 8px 0;font-size:15px;color:#374151;">${greeting}</p>
              <p style="margin:0 0 28px 0;font-size:15px;color:#374151;line-height:1.6;">
                We received a request to reset the password for your Aasha SM Tech CRM account.
                Use the verification code below to proceed.
              </p>

              <!-- OTP Box -->
              <div style="background:#f9fafb;border:1.5px solid #e5e7eb;border-radius:12px;padding:28px;text-align:center;margin-bottom:28px;">
                <p style="margin:0 0 10px 0;font-size:12px;font-weight:600;color:#6b7280;letter-spacing:0.08em;text-transform:uppercase;">Your Verification Code</p>
                <p style="margin:0;font-size:44px;font-weight:800;letter-spacing:0.18em;color:#e75914;font-variant-numeric:tabular-nums;">${otp}</p>
                <p style="margin:12px 0 0 0;font-size:12px;color:#9ca3af;">This code expires in <strong>10 minutes</strong></p>
              </div>

              <p style="margin:0 0 16px 0;font-size:14px;color:#6b7280;line-height:1.6;">
                If you did not request a password reset, please ignore this email.
                Your password will remain unchanged and no action is needed.
              </p>

              <p style="margin:0;font-size:14px;color:#9ca3af;">
                For your security, never share this code with anyone.
                Aasha SM Tech will never ask for your verification code.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:20px 40px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">
                &copy; ${new Date().getFullYear()} Aasha SM Tech &mdash; CRM System<br/>
                This is an automated email. Please do not reply.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `${greeting}

PASSWORD RESET — AASHA SM TECH CRM

Your verification code is: ${otp}

This code will expire in 10 minutes.

If you did not request a password reset, please ignore this email.
Your password will remain unchanged.

For your security, never share this code with anyone.

— Aasha SM Tech CRM Team`;

  try {
    await transporter.sendMail({
      from: config.smtp.from,
      to,
      subject: 'Your Password Reset Code — Aasha SM Tech CRM',
      html,
      text,
    });
    // Log that an email was sent (without including the OTP)
    logger.info(`Password-reset OTP email dispatched`, { to });
  } catch (err) {
    logger.error('Failed to dispatch OTP email', { to, error: err.message });
    throw new Error('Unable to send the verification code right now. Please try again later.');
  }
};

/**
 * Sends a professional Offer Letter email to the candidate.
 *
 * @param {string} to               - Candidate email address
 * @param {object} offerData        - OfferLetter document fields
 * @param {string} candidateName    - Candidate full name
 * @param {string} companyName      - Company name from CompanySetting
 * @param {string} [companyAddress] - Company address
 */
export const sendOfferEmail = async (to, offerData, candidateName, companyName = 'Aasha SM Technologies', companyAddress = '') => {
  const transporter = createTransporter();

  const fmtDate = (d) => {
    if (!d) return 'To be confirmed';
    try { return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }); } catch { return String(d); }
  };

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Offer Letter — ${companyName}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 32px rgba(0,0,0,0.10);">
          <tr>
            <td style="background:linear-gradient(135deg,#e75914 0%,#bd420c 100%);padding:36px 40px;text-align:center;">
              <p style="margin:0;font-size:24px;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">${companyName}</p>
              <p style="margin:8px 0 0 0;font-size:13px;color:rgba(255,255,255,0.82);">${companyAddress}</p>
              <p style="margin:16px 0 0 0;font-size:16px;font-weight:600;color:#fff;background:rgba(0,0,0,0.2);display:inline-block;padding:6px 20px;border-radius:20px;">OFFER LETTER</p>
            </td>
          </tr>
          <tr>
            <td style="padding:36px 40px;">
              <p style="margin:0 0 6px 0;font-size:13px;color:#6b7280;">Offer No: <strong>${offerData.offerNumber || ''}</strong> &nbsp;|&nbsp; Date: <strong>${fmtDate(offerData.offerDate)}</strong></p>
              <p style="margin:0 0 24px 0;font-size:15px;color:#374151;">Dear <strong>${candidateName}</strong>,</p>
              <p style="margin:0 0 16px 0;font-size:15px;color:#374151;line-height:1.7;">
                We are delighted to extend an offer of employment to you at <strong>${companyName}</strong>. After careful consideration, we are pleased to offer you the position of:
              </p>
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#fff7ed;border:1.5px solid #fed7aa;border-radius:12px;padding:0;margin-bottom:24px;">
                <tr><td style="padding:20px 24px;">
                  <table width="100%" cellpadding="6" cellspacing="0">
                    <tr><td style="font-size:13px;color:#6b7280;width:50%;">Designation</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.offeredDesignation || ''}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">Department</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.department || ''}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">Employment Type</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.employmentType || 'Full Time'}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">CTC / Salary</td><td style="font-size:14px;font-weight:700;color:#e75914;">${offerData.salary || 'As discussed'}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">Joining Date</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${fmtDate(offerData.joiningDate)}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">Work Location</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.workLocation || 'Office / As agreed'}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">Probation Period</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.probationPeriod || '6 Months'}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">Working Hours</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.workingHours || '9:00 AM – 6:00 PM'}</td></tr>
                    <tr><td style="font-size:13px;color:#6b7280;">Notice Period</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.noticePeriod || '30 Days'}</td></tr>
                    ${offerData.reportingManager ? `<tr><td style="font-size:13px;color:#6b7280;">Reporting Manager</td><td style="font-size:14px;font-weight:700;color:#0f172a;">${offerData.reportingManager}</td></tr>` : ''}
                  </table>
                </td></tr>
              </table>
              ${offerData.termsAndConditions ? `<p style="font-size:14px;color:#374151;line-height:1.7;margin-bottom:16px;"><strong>Terms &amp; Conditions:</strong><br/>${offerData.termsAndConditions}</p>` : ''}
              <p style="font-size:14px;color:#374151;line-height:1.7;margin-bottom:16px;">
                Please confirm your acceptance of this offer by replying to this email or contacting your HR representative before <strong>${fmtDate(offerData.expiresAt)}</strong>.
              </p>
              ${offerData.additionalNotes ? `<p style="font-size:13px;color:#6b7280;line-height:1.6;">${offerData.additionalNotes}</p>` : ''}
              <p style="font-size:14px;color:#374151;margin-top:24px;">We look forward to welcoming you to our team!</p>
              <p style="font-size:14px;color:#374151;margin-top:8px;">Warm regards,<br/><strong>Human Resources</strong><br/>${companyName}</p>
            </td>
          </tr>
          <tr>
            <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:20px 40px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">&copy; ${new Date().getFullYear()} ${companyName} &mdash; HR Management System<br/>This is an automated offer letter. Please do not reply directly to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `Dear ${candidateName},

OFFER LETTER — ${companyName}
Offer No: ${offerData.offerNumber || ''}
Date: ${fmtDate(offerData.offerDate)}

We are pleased to offer you the position of ${offerData.offeredDesignation} in the ${offerData.department} department.

Salary / CTC: ${offerData.salary || 'As discussed'}
Joining Date: ${fmtDate(offerData.joiningDate)}
Employment Type: ${offerData.employmentType || 'Full Time'}
Work Location: ${offerData.workLocation || 'Office'}
Probation Period: ${offerData.probationPeriod || '6 Months'}

Please confirm your acceptance before ${fmtDate(offerData.expiresAt)}.

Warm regards,
Human Resources
${companyName}`;

  try {
    await transporter.sendMail({
      from: config.smtp.from,
      to,
      subject: `Offer Letter — ${offerData.offeredDesignation} at ${companyName}`,
      html,
      text,
    });
    logger.info('Offer letter email dispatched', { to, offerNumber: offerData.offerNumber });
  } catch (err) {
    logger.error('Failed to dispatch offer letter email', { to, error: err.message });
    throw new Error(`Unable to send offer letter email: ${err.message}`);
  }
};

/**
 * Sends a professional Proposal / Quotation email to a client.
 *
 * @param {string} to              - Recipient email address
 * @param {object} proposalData    - Proposal model document or object
 * @param {string} [clientName]    - Client contact person / business name
 * @param {string} [companyName]   - Company name
 * @param {string} [customMessage] - Optional custom message from finance head
 */
export const sendProposalEmail = async (
  to,
  proposalData,
  clientName = '',
  companyName = 'Aasha SM Technologies',
  customMessage = ''
) => {
  const transporter = createTransporter();
  const greeting = clientName ? `Dear ${clientName},` : 'Dear Valued Client,';
  const totalFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(proposalData.total || 0);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Quotation ${proposalData.proposalNumber || ''}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:580px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 4px 25px rgba(0,0,0,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#e75914 0%,#bd420c 100%);padding:32px;text-align:center;">
              <h1 style="margin:0;font-size:22px;font-weight:700;color:#ffffff;">${companyName}</h1>
              <p style="margin:6px 0 0;font-size:13px;color:rgba(255,255,255,0.85);">Commercial Proposal &amp; Quotation</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 12px;font-size:15px;color:#1e293b;">${greeting}</p>
              <p style="margin:0 0 20px;font-size:14px;color:#475569;line-height:1.5;">
                ${customMessage || `Please find below our formal quotation for <strong>${proposalData.title || 'your requested services'}</strong>.`}
              </p>
              <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin-bottom:24px;">
                <table width="100%" style="font-size:13px;color:#334155;">
                  <tr>
                    <td style="padding:4px 0;color:#64748b;">Proposal Number:</td>
                    <td style="padding:4px 0;text-align:right;font-weight:600;">${proposalData.proposalNumber || '—'}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;color:#64748b;">Quotation Date:</td>
                    <td style="padding:4px 0;text-align:right;font-weight:600;">${proposalData.proposalDate ? new Date(proposalData.proposalDate).toLocaleDateString('en-IN') : '—'}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;color:#64748b;">Valid Until:</td>
                    <td style="padding:4px 0;text-align:right;font-weight:600;color:#e11d48;">${proposalData.validUntil ? new Date(proposalData.validUntil).toLocaleDateString('en-IN') : '30 Days'}</td>
                  </tr>
                  <tr style="border-top:1px solid #cbd5e1;">
                    <td style="padding:8px 0 0;font-weight:700;font-size:15px;color:#0f172a;">Total Quoted Value:</td>
                    <td style="padding:8px 0 0;text-align:right;font-weight:700;font-size:16px;color:#ea580c;">${totalFmt}</td>
                  </tr>
                </table>
              </div>
              <p style="font-size:13px;color:#64748b;margin:0 0 8px;">
                To accept this proposal, request changes, or discuss commercial milestones, please get in touch with our accounts desk.
              </p>
              <p style="font-size:13px;color:#1e293b;margin:24px 0 0;">
                Warm regards,<br/>
                <strong>Finance &amp; Commercial Accounts</strong><br/>
                ${companyName}
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px;text-align:center;font-size:11px;color:#94a3b8;">
              &copy; ${new Date().getFullYear()} ${companyName}. Confidential commercial proposal.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `${greeting}

Please find below our formal quotation for ${proposalData.title || 'your requested services'}.

Proposal Number: ${proposalData.proposalNumber || '—'}
Total Quoted Value: ${totalFmt}
Valid Until: ${proposalData.validUntil ? new Date(proposalData.validUntil).toLocaleDateString('en-IN') : '30 Days'}

Warm regards,
Finance & Commercial Accounts
${companyName}`;

  try {
    await transporter.sendMail({
      from: config.smtp.from,
      to,
      subject: `Quotation ${proposalData.proposalNumber || ''} — ${proposalData.title || companyName}`,
      html,
      text,
    });
    logger.info('Proposal email dispatched', { to, proposalNumber: proposalData.proposalNumber });
  } catch (err) {
    logger.error('Failed to dispatch proposal email', { to, error: err.message });
    throw new Error(`Unable to send proposal email: ${err.message}`);
  }
};

/**
 * Sends a formal Tax Invoice email with line items, tax split, and payment instructions.
 */
export const sendInvoiceEmail = async (
  to,
  invoiceData,
  clientName = '',
  companyName = 'Aasha SM Technologies',
  companyAddress = 'Cyber City, Tower B, Level 8, Pune, Maharashtra - 411028'
) => {
  const transporter = createTransporter();
  const greeting = clientName ? `Dear ${clientName},` : 'Dear Valued Client,';
  const totalFmt = (Number(invoiceData.total) || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: invoiceData.currency || 'INR',
  });
  const balanceFmt = (Number(invoiceData.balance) || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: invoiceData.currency || 'INR',
  });

  const itemsRows = (invoiceData.items || [])
    .map(
      (item, idx) => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;">${idx + 1}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;font-weight:600;">
        ${item.name || item.description || 'Service'}
        ${item.description && item.name ? `<br><span style="font-size:11px;color:#64748b;font-weight:normal;">${item.description}</span>` : ''}
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;text-align:center;">${item.qty || 1} ${item.unit || ''}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;text-align:right;">₹${(item.rate || 0).toLocaleString('en-IN')}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;font-weight:700;text-align:right;">₹${(item.amount || (item.qty * item.rate) || 0).toLocaleString('en-IN')}</td>
    </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tax Invoice — ${invoiceData.invoiceNumber || ''}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);max-width:100%;">
          <!-- Header Strip -->
          <tr>
            <td style="background:#0f172a;padding:24px 32px;">
              <table width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <h1 style="color:#ffffff;font-size:20px;margin:0;font-weight:700;">${companyName}</h1>
                    <p style="color:#ea580c;font-size:12px;margin:3px 0 0 0;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;">Tax Invoice</p>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;background:rgba(234,88,12,0.15);border:1px solid rgba(234,88,12,0.4);color:#ea580c;font-size:12px;font-weight:700;padding:4px 10px;border-radius:6px;">
                      ${invoiceData.invoiceNumber || ''}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px 32px;">
              <p style="font-size:15px;color:#0f172a;margin:0 0 16px 0;font-weight:600;">${greeting}</p>
              <p style="font-size:14px;color:#475569;line-height:1.6;margin:0 0 20px 0;">
                Please find enclosed our formal tax invoice for services rendered. Kindly arrange payment according to the agreed terms below.
              </p>

              <!-- Meta Grid -->
              <table width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;margin-bottom:20px;">
                <tr>
                  <td width="50%" style="font-size:12px;color:#64748b;padding:4px 0;">Invoice Date: <strong style="color:#0f172a;">${invoiceData.issueDate ? new Date(invoiceData.issueDate).toLocaleDateString('en-IN') : '—'}</strong></td>
                  <td width="50%" style="font-size:12px;color:#64748b;padding:4px 0;text-align:right;">Due Date: <strong style="color:#ea580c;">${invoiceData.dueDate ? new Date(invoiceData.dueDate).toLocaleDateString('en-IN') : '—'}</strong></td>
                </tr>
                <tr>
                  <td width="50%" style="font-size:12px;color:#64748b;padding:4px 0;">Payment Terms: <strong style="color:#0f172a;">${invoiceData.paymentTerms || 'Net 30'}</strong></td>
                  <td width="50%" style="font-size:12px;color:#64748b;padding:4px 0;text-align:right;">Balance Due: <strong style="color:#ea580c;font-size:14px;">${balanceFmt}</strong></td>
                </tr>
              </table>

              <!-- Line Items Table -->
              <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;margin-bottom:20px;">
                <thead>
                  <tr style="background:#f8fafc;">
                    <th style="padding:8px 12px;font-size:11px;font-weight:700;color:#64748b;text-align:left;border-bottom:1px solid #e2e8f0;">#</th>
                    <th style="padding:8px 12px;font-size:11px;font-weight:700;color:#64748b;text-align:left;border-bottom:1px solid #e2e8f0;">Item & Description</th>
                    <th style="padding:8px 12px;font-size:11px;font-weight:700;color:#64748b;text-align:center;border-bottom:1px solid #e2e8f0;">Qty</th>
                    <th style="padding:8px 12px;font-size:11px;font-weight:700;color:#64748b;text-align:right;border-bottom:1px solid #e2e8f0;">Rate</th>
                    <th style="padding:8px 12px;font-size:11px;font-weight:700;color:#64748b;text-align:right;border-bottom:1px solid #e2e8f0;">Total</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsRows || '<tr><td colspan="5" style="padding:12px;text-align:center;color:#64748b;">Services As Detailed</td></tr>'}
                </tbody>
              </table>

              <!-- Financial Totals -->
              <table width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
                <tr>
                  <td width="60%"></td>
                  <td width="40%">
                    <table width="100%" cellspacing="0" cellpadding="4" style="font-size:13px;color:#475569;">
                      <tr>
                        <td>Subtotal:</td>
                        <td align="right" style="font-weight:600;color:#0f172a;">₹${(invoiceData.amount || invoiceData.subtotal || 0).toLocaleString('en-IN')}</td>
                      </tr>
                      ${invoiceData.discount ? `<tr><td>Discount:</td><td align="right" style="color:#16a34a;">-₹${(invoiceData.discount).toLocaleString('en-IN')}</td></tr>` : ''}
                      ${invoiceData.cgst ? `<tr><td>CGST (9%):</td><td align="right">₹${(invoiceData.cgst).toLocaleString('en-IN')}</td></tr>` : ''}
                      ${invoiceData.sgst ? `<tr><td>SGST (9%):</td><td align="right">₹${(invoiceData.sgst).toLocaleString('en-IN')}</td></tr>` : ''}
                      ${invoiceData.igst ? `<tr><td>IGST (18%):</td><td align="right">₹${(invoiceData.igst).toLocaleString('en-IN')}</td></tr>` : ''}
                      <tr style="border-top:2px solid #0f172a;color:#0f172a;font-weight:700;font-size:15px;">
                        <td style="padding-top:6px;">Total Amount:</td>
                        <td align="right" style="padding-top:6px;color:#0f172a;">${totalFmt}</td>
                      </tr>
                      ${invoiceData.paidAmount > 0 ? `<tr><td style="color:#16a34a;">Paid Amount:</td><td align="right" style="color:#16a34a;font-weight:600;">₹${(invoiceData.paidAmount).toLocaleString('en-IN')}</td></tr>` : ''}
                      <tr style="color:#ea580c;font-weight:700;font-size:14px;">
                        <td>Balance Due:</td>
                        <td align="right">${balanceFmt}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Remittance Instructions & Notes -->
              ${invoiceData.paymentInstructions || invoiceData.clientNotes ? `
              <div style="background:#f8fafc;border-left:3px solid #ea580c;padding:12px 16px;border-radius:4px;margin-bottom:20px;font-size:12px;color:#475569;line-height:1.5;">
                ${invoiceData.paymentInstructions ? `<strong>Payment Instructions:</strong><br>${invoiceData.paymentInstructions}<br><br>` : ''}
                ${invoiceData.clientNotes ? `<strong>Notes:</strong><br>${invoiceData.clientNotes}` : ''}
              </div>` : ''}

              <p style="font-size:13px;color:#64748b;line-height:1.5;margin:20px 0 0 0;">
                If you have any questions regarding this invoice, please reach out to our accounts department.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 32px;text-align:center;">
              <p style="font-size:11px;color:#94a3b8;margin:0;">
                ${companyName} • ${companyAddress}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `${greeting}

Please find below our formal tax invoice:
Invoice Number: ${invoiceData.invoiceNumber || '—'}
Invoice Date: ${invoiceData.issueDate ? new Date(invoiceData.issueDate).toLocaleDateString('en-IN') : '—'}
Due Date: ${invoiceData.dueDate ? new Date(invoiceData.dueDate).toLocaleDateString('en-IN') : '—'}
Total Amount: ${totalFmt}
Balance Due: ${balanceFmt}

Payment Terms: ${invoiceData.paymentTerms || 'Net 30'}
${invoiceData.paymentInstructions ? `Payment Instructions: ${invoiceData.paymentInstructions}\n` : ''}
${invoiceData.clientNotes ? `Notes: ${invoiceData.clientNotes}\n` : ''}

Warm regards,
Finance & Accounts Department
${companyName}`;

  try {
    await transporter.sendMail({
      from: config.smtp.from,
      to,
      subject: `Tax Invoice ${invoiceData.invoiceNumber || ''} — ${companyName}`,
      html,
      text,
    });
    logger.info('Invoice email dispatched', { to, invoiceNumber: invoiceData.invoiceNumber });
  } catch (err) {
    logger.error('Failed to dispatch invoice email', { to, error: err.message });
    throw new Error(`Unable to send invoice email: ${err.message}`);
  }
};

export default { sendOtpEmail, sendOfferEmail, sendProposalEmail, sendInvoiceEmail };

