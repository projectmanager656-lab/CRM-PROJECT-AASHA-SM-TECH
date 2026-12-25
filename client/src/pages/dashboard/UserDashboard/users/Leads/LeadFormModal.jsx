import React, { useState, useEffect, useContext } from 'react';
import apiClient from '../../../../../services/apiClient';
import { AppContext } from '../../../../../context/AppContext';

export default function LeadFormModal({ isOpen, onClose, onSaved, initialData = null }) {
  const { user } = useContext(AppContext) || {};
  const canUnassign = ['admin', 'super_admin'].includes(String(user?.role || '').toLowerCase()) ||
    ['head', 'lead', 'manager', 'director', 'vp'].some((k) =>
      String(user?.designation || '').toLowerCase().includes(k) || String(user?.rbacRoleKey || '').toLowerCase().includes(k)
    );
  const [form, setForm] = useState({
    name: '',
    company: '',
    contactPerson: '',
    designation: '',
    email: '',
    phone: '',
    whatsApp: '',
    linkedIn: '',
    source: 'Website',
    industry: '',
    location: '',
    website: '',
    companySize: '',
    priority: 'Medium',
    status: 'New',
    interestedService: '',
    requirement: '',
    leadScore: '',
    estimatedValue: '',
    expectedClosingDate: '',
    nextFollowUpDate: '',
    nextFollowUpTime: '10:00 AM',
    followUpNotes: '',
    notes: '',
    owner: '',
  });

  const [employees, setEmployees] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [checkingDup, setCheckingDup] = useState(false);

  useEffect(() => {
    setDuplicates([]);
    if (initialData) {
      setForm({
        name: initialData.contactPerson || initialData.name || '',
        company: initialData.company || '',
        contactPerson: initialData.contactPerson || initialData.name || '',
        designation: initialData.designation || '',
        email: initialData.email || '',
        phone: initialData.phone || '',
        whatsApp: initialData.whatsApp || initialData.phone || '',
        linkedIn: initialData.linkedIn || '',
        source: initialData.source || 'Website',
        industry: initialData.industry || '',
        location: initialData.location || '',
        website: initialData.website || '',
        companySize: initialData.companySize || '',
        priority: initialData.priority || 'Medium',
        status: initialData.status || 'New',
        interestedService: initialData.interestedService || '',
        requirement: initialData.requirement || '',
        leadScore: initialData.leadScore || '',
        estimatedValue: initialData.estimatedValue || '',
        expectedClosingDate: initialData.expectedClosingDate ? String(initialData.expectedClosingDate).slice(0, 10) : '',
        nextFollowUpDate: (initialData.nextFollowUp || initialData.nextFollowUpDate) ? String(initialData.nextFollowUp || initialData.nextFollowUpDate).slice(0, 10) : '',
        nextFollowUpTime: initialData.nextFollowUpTime || '10:00 AM',
        followUpNotes: initialData.followUpNotes || '',
        notes: initialData.notes || '',
        owner: initialData.owner?._id || initialData.owner || (initialData.owner === null ? 'unassigned' : ''),
      });
    } else {
      setForm({
        name: '',
        company: '',
        contactPerson: '',
        designation: '',
        email: '',
        phone: '',
        whatsApp: '',
        linkedIn: '',
        source: 'Website',
        industry: '',
        location: '',
        website: '',
        companySize: '',
        priority: 'Medium',
        status: 'New',
        interestedService: '',
        requirement: '',
        leadScore: '',
        estimatedValue: '',
        expectedClosingDate: '',
        nextFollowUpDate: '',
        nextFollowUpTime: '10:00 AM',
        followUpNotes: '',
        notes: '',
        owner: '',
      });
    }

    apiClient
      .get('/bd/employees')
      .then((res) => {
        setEmployees(res.data.data || []);
      })
      .catch(() => { });
  }, [initialData, isOpen]);

  // Live duplicate check against MongoDB Leads collection
  useEffect(() => {
    if (!isOpen) return;
    const email = String(form.email || '').trim();
    const phone = String(form.phone || '').trim();
    const company = String(form.company || '').trim();
    if (!email && phone.replace(/\D/g, '').length < 6 && company.length < 3) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(async () => {
      setCheckingDup(true);
      try {
        const res = await apiClient.post('/bd/leads/check-duplicate', {
          email,
          phone,
          company,
          excludeId: initialData?._id || '',
        });
        setDuplicates(res.data?.data?.matches || []);
      } catch {
        setDuplicates([]);
      } finally {
        setCheckingDup(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [isOpen, form.email, form.phone, form.company, initialData?._id]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!initialData?._id && duplicates.length > 0) {
      const proceed = window.confirm(
        `Potential duplicate lead(s) found (${duplicates.map((d) => `${d.leadCode}: ${d.company || d.name || d.status}`).join(', ')}). Continue creating anyway?`
      );
      if (!proceed) return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        contactPerson: form.contactPerson || form.name,
        name: form.name || form.contactPerson,
        whatsApp: form.whatsApp || form.phone,
        owner: form.owner === 'unassigned' ? null : form.owner,
      };

      if (initialData?._id) {
        await apiClient.put(`/bd/leads/${initialData._id}`, payload);
      } else {
        await apiClient.post('/bd/leads', payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save lead');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bd-modal-overlay" onClick={onClose}>
      <div className="bd-modal-box" style={{ maxWidth: '850px', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="bd-modal-header" style={{ position: 'sticky', top: 0, background: '#fff', zIndex: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem' }}>{initialData ? 'Edit Lead' : '+ Create New Lead'}</h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Record organizational, contact, and business requirements into MongoDB Atlas
            </p>
          </div>
          <button type="button" className="bd-modal-close" onClick={onClose}>
            &times;
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="bd-modal-body" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {duplicates.length > 0 && (
              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '10px', padding: '0.85rem 1rem', color: '#92400e', fontSize: '0.82rem' }}>
                <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                  Duplicate Lead Warning ({duplicates.length} matching record{duplicates.length > 1 ? 's' : ''} in Atlas)
                </div>
                {duplicates.map((d) => (
                  <div key={d._id}>
                    <strong>{d.leadCode}</strong> {d.company || d.name || ''} • Status: {d.status} • Owner: {d.ownerName} (matched on {(d.matchedOn || []).join(', ')})
                  </div>
                ))}
              </div>
            )}
            {checkingDup && (
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Checking for existing duplicate leads...</div>
            )}

            {/* SECTION 1: COMPANY */}
            <div style={{ background: '#f8fafc', padding: '1.2rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>🏢</span> COMPANY INFORMATION
              </div>
              <div className="bd-form-grid">
                <div className="bd-form-group">
                  <label>Company Name *</label>
                  <input
                    type="text"
                    required
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    placeholder="e.g. Acme Innovations Ltd."
                  />
                </div>
                <div className="bd-form-group">
                  <label>Industry</label>
                  <input
                    type="text"
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                    placeholder="e.g. Information Technology, Healthcare"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Website</label>
                  <input
                    type="url"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    placeholder="https://company.example"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Location (City / State)</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. Pune, Maharashtra"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Company Size</label>
                  <select
                    value={form.companySize}
                    onChange={(e) => setForm({ ...form, companySize: e.target.value })}
                  >
                    <option value="">Select Company Size</option>
                    <option value="1-10">1-10 Employees (Startup)</option>
                    <option value="11-50">11-50 Employees (Small)</option>
                    <option value="51-200">51-200 Employees (Mid-market)</option>
                    <option value="201-500">201-500 Employees (Upper Mid)</option>
                    <option value="500+">500+ Employees (Enterprise)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* SECTION 2: CONTACT */}
            <div style={{ background: '#f8fafc', padding: '1.2rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>👤</span> CONTACT PERSON DETAILS
              </div>
              <div className="bd-form-grid">
                <div className="bd-form-group">
                  <label>Contact Person Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value, contactPerson: e.target.value })}
                    placeholder="e.g. Rahul Deshmukh"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Designation / Title</label>
                  <input
                    type="text"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    placeholder="e.g. VP Operations / CTO"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value, whatsApp: form.whatsApp ? form.whatsApp : e.target.value })}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="bd-form-group">
                  <label>WhatsApp Number</label>
                  <input
                    type="text"
                    value={form.whatsApp}
                    onChange={(e) => setForm({ ...form, whatsApp: e.target.value })}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="name@company.com"
                  />
                </div>
                <div className="bd-form-group">
                  <label>LinkedIn Profile URL</label>
                  <input
                    type="url"
                    value={form.linkedIn}
                    onChange={(e) => setForm({ ...form, linkedIn: e.target.value })}
                    placeholder="https://linkedin.com/in/username"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 3: LEAD SPECIFICATIONS */}
            <div style={{ background: '#f8fafc', padding: '1.2rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>💼</span> LEAD &amp; COMMERCIAL INFORMATION
              </div>
              <div className="bd-form-grid">
                <div className="bd-form-group">
                  <label>Lead Source</label>
                  <select
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                  >
                    <option value="Website">Website Inbound</option>
                    <option value="Referral">Client Referral</option>
                    <option value="LinkedIn">LinkedIn Outreach</option>
                    <option value="Cold Call">Cold Outreach</option>
                    <option value="Google">Google / Organic</option>
                    <option value="Direct">Direct Contact</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="bd-form-group">
                  <label>Interested Service</label>
                  <input
                    type="text"
                    value={form.interestedService}
                    onChange={(e) => setForm({ ...form, interestedService: e.target.value })}
                    placeholder="e.g. ERP Development, Digital Marketing, Cloud"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <div className="bd-form-group">
                  <label>Estimated Deal Value (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.estimatedValue}
                    onChange={(e) => setForm({ ...form, estimatedValue: e.target.value })}
                    placeholder="e.g. 250000"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Lead Score (0-100)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.leadScore}
                    onChange={(e) => setForm({ ...form, leadScore: e.target.value })}
                    placeholder="e.g. 80"
                  />
                </div>
                <div className="bd-form-group">
                  <label>Expected Closing Date</label>
                  <input
                    type="date"
                    value={form.expectedClosingDate}
                    onChange={(e) => setForm({ ...form, expectedClosingDate: e.target.value })}
                  />
                </div>
                <div className="bd-form-group bd-form-full">
                  <label>Assigned BD Owner (Employee)</label>
                  <select
                    value={form.owner}
                    onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  >
                    <option value="">-- Assign to Me (Default) --</option>
                    {canUnassign && <option value="unassigned">Unassigned (Hold in Admin Queue)</option>}
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.firstName} {emp.lastName} ({emp.department} - {emp.designation || 'Staff'})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="bd-form-group bd-form-full">
                  <label>Requirement &amp; Scope Overview</label>
                  <textarea
                    rows="2"
                    value={form.requirement}
                    onChange={(e) => setForm({ ...form, requirement: e.target.value })}
                    placeholder="Describe specific technical deliverables, business challenges, or user needs..."
                  />
                </div>
                <div className="bd-form-group bd-form-full">
                  <label>Internal Notes &amp; Observations</label>
                  <textarea
                    rows="2"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Conversational context, objections, or background..."
                  />
                </div>
              </div>
            </div>

            {/* SECTION 4: FOLLOW-UP PLANNING */}
            <div style={{ background: '#f8fafc', padding: '1.2rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>📅</span> FOLLOW-UP PLANNING
              </div>
              <div className="bd-form-grid">
                <div className="bd-form-group">
                  <label>Next Follow-Up Date</label>
                  <input
                    type="date"
                    value={form.nextFollowUpDate}
                    onChange={(e) => setForm({ ...form, nextFollowUpDate: e.target.value })}
                  />
                </div>
                <div className="bd-form-group">
                  <label>Next Follow-Up Time</label>
                  <input
                    type="text"
                    value={form.nextFollowUpTime}
                    onChange={(e) => setForm({ ...form, nextFollowUpTime: e.target.value })}
                    placeholder="e.g. 11:30 AM"
                  />
                </div>
                <div className="bd-form-group bd-form-full">
                  <label>Follow-Up Action Notes</label>
                  <input
                    type="text"
                    value={form.followUpNotes}
                    onChange={(e) => setForm({ ...form, followUpNotes: e.target.value })}
                    placeholder="e.g. Call client regarding proposal feedback, demonstrate prototype"
                  />
                </div>
              </div>
            </div>

          </div>
          <div className="bd-modal-footer" style={{ position: 'sticky', bottom: 0, background: '#fff', zIndex: 10 }}>
            <button type="button" className="bd-btn bd-btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="bd-btn bd-btn-primary" disabled={submitting}>
              {submitting ? 'Saving to Database...' : initialData ? 'Update Lead' : 'Create Lead & Add to Pipeline'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

