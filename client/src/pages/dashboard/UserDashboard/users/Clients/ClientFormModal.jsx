import React, { useState, useEffect, useRef } from 'react';
import apiClient from '../../../../../services/apiClient';

const INDUSTRY_OPTIONS = [
  'Technology & IT',
  'Software & SaaS',
  'Healthcare & Life Sciences',
  'Banking & Financial Services',
  'Retail & E-commerce',
  'Manufacturing & Industrial',
  'Education & EdTech',
  'Real Estate & Construction',
  'Logistics & Supply Chain',
  'Media, Marketing & Entertainment',
  'Hospitality & Tourism',
  'Consulting & Professional Services',
  'Government & Public Sector',
  'Other',
];

const COMPANY_TYPES = [
  'Private Limited',
  'Public Limited',
  'LLP',
  'Sole Proprietorship',
  'Partnership',
  'Startup / Early Stage',
  'Enterprise',
  'Government / PSU',
  'NGO / Non-Profit',
];

const COMPANY_SIZES = [
  '1–10 employees',
  '11–50 employees',
  '51–200 employees',
  '201–500 employees',
  '500+ enterprise',
];

const SOURCE_OPTIONS = [
  'Direct',
  'Website',
  'Referral',
  'LinkedIn',
  'Cold Outreach',
  'Inbound Lead',
  'Event / Conference',
  'Partner Channel',
  'Other',
];

const CLIENT_TYPES = [
  'Standard',
  'Enterprise',
  'Strategic Partner',
  'SMB',
  'Converted Lead',
  'Government',
];

const CLIENT_STATUSES = [
  'New',
  'Onboarding',
  'Active',
  'Follow-up Required',
  'At Risk',
  'Completed',
  'Inactive',
];

const PRIORITY_OPTIONS = ['Low', 'Medium', 'High', 'Urgent'];

const SERVICE_PRESETS = [
  'Website Development',
  'Custom Web Application',
  'Mobile App Development',
  'SEO & Growth Marketing',
  'Meta & Google Ads Campaigns',
  'Google Business Profile (GMB)',
  'Social Media Management',
  'Business Process Automation',
  'Cloud Infrastructure & DevOps',
  'UI/UX Design & Prototyping',
  'Annual Maintenance Contract (AMC)',
  'AI / LLM Integration',
];

export default function ClientFormModal({ clientToEdit = null, onClose, onCreated, onUpdated }) {
  const isEditMode = Boolean(clientToEdit?._id);

  const [formData, setFormData] = useState({
    // Section 1: Company Information
    name: clientToEdit?.name || '',
    company: clientToEdit?.company || '',
    industry: clientToEdit?.industry || 'Technology & IT',
    website: clientToEdit?.website || '',
    companyType: clientToEdit?.companyType || 'Private Limited',
    companySize: clientToEdit?.companySize || '11–50 employees',
    gstin: clientToEdit?.gstin || '',
    pan: clientToEdit?.pan || '',
    address: clientToEdit?.address || '',
    city: clientToEdit?.city || '',
    state: clientToEdit?.state || '',
    country: clientToEdit?.country || 'India',
    pincode: clientToEdit?.pincode || '',
    billingAddress: clientToEdit?.billingAddress || '',

    // Section 2: Primary Contact
    contactPerson: clientToEdit?.contactPerson || '',
    designation: clientToEdit?.designation || '',
    phone: clientToEdit?.phone || '',
    whatsApp: clientToEdit?.whatsApp || clientToEdit?.phone || '',
    email: clientToEdit?.email || '',

    // Section 3: CRM Information
    source: clientToEdit?.source || 'Direct',
    owner: clientToEdit?.owner?._id || clientToEdit?.owner || (clientToEdit?.owner === null ? 'unassigned' : ''),
    clientType: clientToEdit?.clientType || 'Standard',
    status: clientToEdit?.status || 'Active',
    priority: clientToEdit?.priority || 'Medium',
    services: Array.isArray(clientToEdit?.services) ? clientToEdit.services : [],
    dealValue: clientToEdit?.dealValue || '',
    paymentTerms: clientToEdit?.paymentTerms || 30,

    // Section 4: Relationship Information
    convertedFrom: clientToEdit?.convertedFrom || '',
    initialRequirement: clientToEdit?.initialRequirement || '',
    previousDiscussion: clientToEdit?.previousDiscussion || '',
    nextFollowUp: clientToEdit?.nextFollowUp ? clientToEdit.nextFollowUp.split('T')[0] : '',
    notes: clientToEdit?.notes || '',
  });

  const [employees, setEmployees] = useState([]);
  const [activeSection, setActiveSection] = useState('company');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Duplicate warning state
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const dupCheckTimer = useRef(null);

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await apiClient.get('/bd/employees');
      if (res.data?.success) {
        setEmployees(res.data.data || []);
      }
    } catch (e) {
      // Ignore
    }
  };

  // Run duplicate check on input change
  const triggerDuplicateCheck = (updatedData) => {
    if (isEditMode) return;
    if (dupCheckTimer.current) clearTimeout(dupCheckTimer.current);

    dupCheckTimer.current = setTimeout(async () => {
      const email = updatedData.email?.trim();
      const phone = updatedData.phone?.trim();
      const company = updatedData.company?.trim();

      if (!email && !phone && !company) {
        setDuplicateWarning(null);
        return;
      }

      try {
        const res = await apiClient.post('/bd/clients/check-duplicate', { email, phone, company });
        if (res.data?.success && res.data.data?.isDuplicate) {
          setDuplicateWarning(res.data.data.matches[0]);
        } else {
          setDuplicateWarning(null);
        }
      } catch (err) {
        // Non-fatal duplicate check error
      }
    }, 600);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const updated = { ...formData, [name]: value };
    setFormData(updated);

    if (['email', 'phone', 'company'].includes(name)) {
      triggerDuplicateCheck(updated);
    }
  };

  const handleToggleService = (service) => {
    setFormData((prev) => {
      const exists = prev.services.includes(service);
      const updated = exists
        ? prev.services.filter((s) => s !== service)
        : [...prev.services, service];
      return { ...prev, services: updated };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.company.trim() && !formData.name.trim()) {
      setError('Company name is required.');
      setActiveSection('company');
      return;
    }

    if (!formData.email.trim()) {
      setError('Primary contact email is required.');
      setActiveSection('contact');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email.trim())) {
      setError('Please provide a valid email format.');
      setActiveSection('contact');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...formData,
        name: formData.name.trim() || formData.company.trim(),
        company: formData.company.trim() || formData.name.trim(),
        contactPerson: formData.contactPerson.trim() || formData.company.trim(),
        email: formData.email.trim().toLowerCase(),
        owner: formData.owner === 'unassigned' ? null : formData.owner,
        dealValue: Number(formData.dealValue) || 0,
        paymentTerms: Number(formData.paymentTerms) || 30,
      };

      if (isEditMode) {
        const res = await apiClient.put(`/bd/clients/${clientToEdit._id}`, payload);
        if (res.data?.success) {
          if (onUpdated) onUpdated(res.data.data);
          onClose();
        } else {
          setError(res.data?.message || 'Failed to update client.');
        }
      } else {
        const res = await apiClient.post('/bd/clients', payload);
        if (res.data?.success) {
          if (onCreated) onCreated(res.data.data);
          onClose();
        } else {
          setError(res.data?.message || 'Failed to onboard client.');
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save client. Please check fields.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bd-modal-overlay" onClick={onClose}>
      <div
        className="bd-modal-box client-modal-expanded"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '820px', width: '95%', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <div className="bd-modal-head" style={{ borderBottom: '1px solid #e2e8f0', padding: '1.1rem 1.5rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 700 }}>
              {isEditMode ? `Edit Client: ${clientToEdit.company || clientToEdit.name}` : '+ Add Client to CRM'}
            </h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.825rem', color: '#64748b' }}>
              Complete Business Development relationship record with MongoDB persistence.
            </p>
          </div>
          <button
            onClick={onClose}
            type="button"
            style={{
              border: 'none',
              background: '#f1f5f9',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              color: '#64748b',
              fontSize: '1.1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ✕
          </button>
        </div>

        {/* Duplicate Warning Banner */}
        {duplicateWarning && (
          <div
            style={{
              background: '#fffbeb',
              borderBottom: '1px solid #fef3c7',
              color: '#92400e',
              padding: '0.75rem 1.5rem',
              fontSize: '0.825rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '1.1rem' }}>⚠️</span>
              <div>
                <strong>Possible existing client found:</strong> {duplicateWarning.clientCode} — {duplicateWarning.company || duplicateWarning.name} ({duplicateWarning.email})
                <span style={{ marginLeft: '0.5rem', opacity: 0.85 }}>• Owner: {duplicateWarning.owner?.firstName || 'BD Team'}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDuplicateWarning(null)}
              style={{
                border: '1px solid #d97706',
                background: '#ffffff',
                color: '#b45309',
                borderRadius: '6px',
                padding: '0.25rem 0.6rem',
                fontSize: '0.75rem',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Section Tabs (4 Structured Sections per CRM Standard) */}
        <div
          style={{
            display: 'flex',
            gap: '0.5rem',
            padding: '0.75rem 1.5rem',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            overflowX: 'auto',
          }}
        >
          {[
            { id: 'company', label: '1. Company Information' },
            { id: 'contact', label: '2. Primary Contact' },
            { id: 'crm', label: '3. CRM Information' },
            { id: 'relationship', label: '4. Relationship Information' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              style={{
                border: 'none',
                background: activeSection === tab.id ? '#2563eb' : 'transparent',
                color: activeSection === tab.id ? '#ffffff' : '#64748b',
                padding: '0.45rem 0.95rem',
                borderRadius: '7px',
                fontSize: '0.825rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div className="bd-modal-body" style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
            {error && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  marginBottom: '1.25rem',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {/* SECTION 1: COMPANY INFORMATION */}
            {activeSection === 'company' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Company Name *</label>
                    <input
                      type="text"
                      name="company"
                      className="client-field-input"
                      placeholder="e.g. Acme Innovations Pvt Ltd"
                      value={formData.company}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Industry</label>
                    <select
                      name="industry"
                      className="client-field-input"
                      value={formData.industry}
                      onChange={handleChange}
                    >
                      {INDUSTRY_OPTIONS.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Website</label>
                    <input
                      type="text"
                      name="website"
                      className="client-field-input"
                      placeholder="https://acme.com"
                      value={formData.website}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Company Type</label>
                    <select
                      name="companyType"
                      className="client-field-input"
                      value={formData.companyType}
                      onChange={handleChange}
                    >
                      {COMPANY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Company Size</label>
                    <select
                      name="companySize"
                      className="client-field-input"
                      value={formData.companySize}
                      onChange={handleChange}
                    >
                      {COMPANY_SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">GSTIN (Optional)</label>
                    <input
                      type="text"
                      name="gstin"
                      className="client-field-input"
                      placeholder="27AAAAA0000A1Z5"
                      value={formData.gstin}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">PAN (Optional)</label>
                    <input
                      type="text"
                      name="pan"
                      className="client-field-input"
                      placeholder="AAAAA0000A"
                      value={formData.pan}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div className="client-field-group">
                  <label className="client-field-label">Office Address / Location</label>
                  <input
                    type="text"
                    name="address"
                    className="client-field-input"
                    placeholder="Suite / Floor, Building Name, Street"
                    value={formData.address}
                    onChange={handleChange}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.75rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">City</label>
                    <input
                      type="text"
                      name="city"
                      className="client-field-input"
                      placeholder="Mumbai"
                      value={formData.city}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">State</label>
                    <input
                      type="text"
                      name="state"
                      className="client-field-input"
                      placeholder="Maharashtra"
                      value={formData.state}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Country</label>
                    <input
                      type="text"
                      name="country"
                      className="client-field-input"
                      value={formData.country}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Pincode</label>
                    <input
                      type="text"
                      name="pincode"
                      className="client-field-input"
                      placeholder="400001"
                      value={formData.pincode}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: PRIMARY CONTACT */}
            {activeSection === 'contact' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Contact Person Name *</label>
                    <input
                      type="text"
                      name="contactPerson"
                      className="client-field-input"
                      placeholder="e.g. Rahul Sharma"
                      value={formData.contactPerson}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Designation / Role</label>
                    <input
                      type="text"
                      name="designation"
                      className="client-field-input"
                      placeholder="e.g. VP Operations, CTO, Founder"
                      value={formData.designation}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Phone Number</label>
                    <input
                      type="text"
                      name="phone"
                      className="client-field-input"
                      placeholder="+91 98765 43210"
                      value={formData.phone}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">WhatsApp Number</label>
                    <input
                      type="text"
                      name="whatsApp"
                      className="client-field-input"
                      placeholder="+91 98765 43210"
                      value={formData.whatsApp}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      className="client-field-input"
                      placeholder="rahul@acme.com"
                      value={formData.email}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: CRM INFORMATION */}
            {activeSection === 'crm' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Client Source</label>
                    <select
                      name="source"
                      className="client-field-input"
                      value={formData.source}
                      onChange={handleChange}
                    >
                      {SOURCE_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Assigned Business Developer</label>
                    <select
                      name="owner"
                      className="client-field-input"
                      value={formData.owner}
                      onChange={handleChange}
                    >
                      <option value="">Select BD Representative...</option>
                      <option value="unassigned">Unassigned (Admin Queue)</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName} ({emp.department || 'BD'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Client Type</label>
                    <select
                      name="clientType"
                      className="client-field-input"
                      value={formData.clientType}
                      onChange={handleChange}
                    >
                      {CLIENT_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Client Status</label>
                    <select
                      name="status"
                      className="client-field-input"
                      value={formData.status}
                      onChange={handleChange}
                    >
                      {CLIENT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Priority</label>
                    <select
                      name="priority"
                      className="client-field-input"
                      value={formData.priority}
                      onChange={handleChange}
                    >
                      {PRIORITY_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Expected Business Value (₹)</label>
                    <input
                      type="number"
                      name="dealValue"
                      className="client-field-input"
                      placeholder="e.g. 500000"
                      value={formData.dealValue}
                      onChange={handleChange}
                      min="0"
                    />
                  </div>
                </div>

                <div className="client-field-group">
                  <label className="client-field-label">Services Interested In / Contracted</label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                      gap: '0.45rem',
                      padding: '0.75rem',
                      background: '#f8fafc',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    {SERVICE_PRESETS.map((svc) => {
                      const checked = formData.services.includes(svc);
                      return (
                        <label
                          key={svc}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            color: checked ? '#1e40af' : '#475569',
                            fontWeight: checked ? 600 : 400,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleService(svc)}
                          />
                          <span>{svc}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 4: RELATIONSHIP INFORMATION */}
            {activeSection === 'relationship' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Original Lead / Converted From</label>
                    <input
                      type="text"
                      name="convertedFrom"
                      className="client-field-input"
                      placeholder="e.g. LD-1042 / Converted via Lead Won"
                      value={formData.convertedFrom}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Next Follow-up Date</label>
                    <input
                      type="date"
                      name="nextFollowUp"
                      className="client-field-input"
                      value={formData.nextFollowUp}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div className="client-field-group">
                  <label className="client-field-label">Initial Business Requirement</label>
                  <textarea
                    name="initialRequirement"
                    className="client-field-input"
                    rows={2}
                    placeholder="Core problem statement, requirement scope, tech stack preferences discussed with client..."
                    value={formData.initialRequirement}
                    onChange={handleChange}
                  />
                </div>

                <div className="client-field-group">
                  <label className="client-field-label">Previous Discussion &amp; Strategy Context</label>
                  <textarea
                    name="previousDiscussion"
                    className="client-field-input"
                    rows={2}
                    placeholder="Key objections resolved, decision makers met, timeline expectations..."
                    value={formData.previousDiscussion}
                    onChange={handleChange}
                  />
                </div>

                <div className="client-field-group">
                  <label className="client-field-label">General CRM Notes</label>
                  <textarea
                    name="notes"
                    className="client-field-input"
                    rows={2}
                    placeholder="Account relationship history, special billing terms, executive priorities..."
                    value={formData.notes}
                    onChange={handleChange}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div
            className="bd-modal-foot"
            style={{
              padding: '1rem 1.5rem',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f8fafc',
            }}
          >
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              {activeSection !== 'company' && (
                <button
                  type="button"
                  className="client-btn client-btn-secondary"
                  onClick={() => {
                    const tabs = ['company', 'contact', 'crm', 'relationship'];
                    const idx = tabs.indexOf(activeSection);
                    if (idx > 0) setActiveSection(tabs[idx - 1]);
                  }}
                >
                  ← Previous
                </button>
              )}
              {activeSection !== 'relationship' && (
                <button
                  type="button"
                  className="client-btn client-btn-secondary"
                  onClick={() => {
                    const tabs = ['company', 'contact', 'crm', 'relationship'];
                    const idx = tabs.indexOf(activeSection);
                    if (idx < tabs.length - 1) setActiveSection(tabs[idx + 1]);
                  }}
                >
                  Next →
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={onClose}
                className="client-btn client-btn-secondary"
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="client-btn client-btn-primary"
                disabled={submitting}
              >
                {submitting ? 'Saving...' : isEditMode ? 'Update Client' : 'Create Client'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
