import React, { useState, useEffect, useMemo, useCallback, useRef, useContext } from 'react';
import jsPDF from 'jspdf';
import apiClient from '../../../services/apiClient';
import { AppContext } from '../../../context/AppContext';
import SuperAdminLayout from '../SuperAdminDashboard/components/SuperAdminLayout';
import AdminLayout from '../AdminDashboard/components/AdminLayout';
import './GlobalEmployeeManagement.css';

// ── Helpers ──
const formatDate = (val) => {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(val);
  }
};

const formatCurrency = (amt, curr = 'INR') => {
  const num = Number(amt || 0);
  return `${curr === 'INR' ? '₹' : curr + ' '}${num.toLocaleString('en-IN')}`;
};

const getInitials = (firstName, lastName, email) => {
  if (firstName && lastName) return `${firstName[0]}${lastName[0]}`.toUpperCase();
  if (firstName) return firstName.slice(0, 2).toUpperCase();
  if (email) return email.slice(0, 2).toUpperCase();
  return 'EM';
};

const generateEmpId = () => `EMP-${Math.floor(10000 + Math.random() * 90000)}`;

export default function GlobalEmployeeManagement({ Layout }) {
  const { user, can } = useContext(AppContext);
  const isSuperAdmin = user?.role === 'super_admin';
  const isAdmin = user?.role === 'admin' || isSuperAdmin;
  const ResolvedLayout = Layout || (isSuperAdmin ? SuperAdminLayout : AdminLayout);

  // ── Navigation Tabs (10 Sections - Department-wise removed) ──
  const [activeTab, setActiveTab] = useState('overview');

  // ── Global State ──
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [docUploading, setDocUploading] = useState(false);
  const [docDragActive, setDocDragActive] = useState(false);
  const docFileInputRef = useRef(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [analytics, setAnalytics] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [onboardings, setOnboardings] = useState([]);
  const [offerLetters, setOfferLetters] = useState([]);
  const [experienceLetters, setExperienceLetters] = useState([]);
  const [recommendationLetters, setRecommendationLetters] = useState([]);
  const [documents, setDocuments] = useState([]);

  // ── Corporate ID Cards State ──
  const [idCards, setIdCards] = useState([]);
  const [idCardStats, setIdCardStats] = useState({
    totalCards: 0,
    activeCards: 0,
    pendingCards: 0,
    reissuedCards: 0,
    deactivatedCards: 0,
    expiredCards: 0,
  });
  const [idCardSearch, setIdCardSearch] = useState('');
  const [idCardFilterDept, setIdCardFilterDept] = useState('All');
  const [idCardFilterStatus, setIdCardFilterStatus] = useState('All');
  const [idCardFilterYear, setIdCardFilterYear] = useState('All');

  // ── All Employees Search & Multi-Filters ──
  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState('All');
  const [filterDesig, setFilterDesig] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterType, setFilterType] = useState('All');
  const [filterYear, setFilterYear] = useState('All');

  // ── Modals State ──
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [showClearanceModal, setShowClearanceModal] = useState(false);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [showOfferPreview, setShowOfferPreview] = useState(false);
  const [showExpModal, setShowExpModal] = useState(false);
  const [showExpPreview, setShowExpPreview] = useState(false);
  const [showRecModal, setShowRecModal] = useState(false);
  const [showRecPreview, setShowRecPreview] = useState(false);
  const [showDocModal, setShowDocModal] = useState(false);

  // Corporate ID Card Modals
  const [showGenerateIdModal, setShowGenerateIdModal] = useState(false);
  const [showEditIdModal, setShowEditIdModal] = useState(false);
  const [showReissueIdModal, setShowReissueIdModal] = useState(false);
  const [showDeactivateIdModal, setShowDeactivateIdModal] = useState(false);
  const [showCardHistoryModal, setShowCardHistoryModal] = useState(false);
  const [showCardPreviewModal, setShowCardPreviewModal] = useState(false);
  const [showNoCardModal, setShowNoCardModal] = useState(false);
  const [noCardEmpInfo, setNoCardEmpInfo] = useState({ name: '', code: '' });

  // Selected Entities
  const [selectedEmp, setSelectedEmp] = useState(null);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [selectedExpLetter, setSelectedExpLetter] = useState(null);
  const [selectedRecLetter, setSelectedRecLetter] = useState(null);
  const [selectedCard, setSelectedCard] = useState(null);
  const [cardHistoryData, setCardHistoryData] = useState(null);

  // ── Employee 360° Profile State (Strictly Preserved) ──
  const [showProfile360, setShowProfile360] = useState(false);
  const [profile360Data, setProfile360Data] = useState(null);
  const [profile360Loading, setProfile360Loading] = useState(false);
  const [active360Tab, setActive360Tab] = useState('personal');

  // ── ID Card Forms ──
  const [generateIdForm, setGenerateIdForm] = useState({
    employeeId: '',
    cardNumber: '',
    bloodGroup: 'O+',
    emergencyContact: '',
    validUntil: new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    cardTheme: 'classic-blue',
    notes: '',
  });

  const [editIdForm, setEditIdForm] = useState({
    bloodGroup: 'O+',
    emergencyContact: '',
    validUntil: '',
    cardTheme: 'classic-blue',
    cardStatus: 'Active',
    notes: '',
    editReason: '',
  });

  const [reissueIdForm, setReissueIdForm] = useState({
    reason: 'Lost Card',
    notes: '',
    newCardTheme: 'classic-blue',
  });

  const [deactivateIdForm, setDeactivateIdForm] = useState({
    deactivationReason: 'Employee Resignation / Exit',
  });

  // ── Add Employee Form State ──
  const [addForm, setAddForm] = useState({
    personalInfo: {
      fullName: '',
      email: '',
      phoneNumber: '',
      dateOfBirth: '',
      gender: 'Male',
      address: '',
    },
    jobDetails: {
      employeeId: generateEmpId(),
      department: '',
      designation: '',
      joiningDate: new Date().toISOString().slice(0, 10),
      employmentType: 'Full Time',
      reportingManager: '',
      workLocation: 'Headquarters',
      employmentStatus: 'Active',
    },
    bankDetails: {
      accountHolderName: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      branchName: '',
    },
  });

  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    department: '',
    designation: '',
    employmentType: 'Full Time',
    employmentStatus: 'Active',
    workLocation: '',
  });

  const [transferForm, setTransferForm] = useState({
    department: '',
    designation: '',
    reportingManager: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    reason: '',
    remarks: '',
  });

  const [exitForm, setExitForm] = useState({
    relievingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    reason: 'Resignation',
    handoverTo: '',
    handoverNotes: '',
    remarks: '',
  });

  const [clearanceForm, setClearanceForm] = useState({
    itClearance: false,
    financeClearance: false,
    hrClearance: false,
    adminClearance: false,
    finalizeExit: false,
    remarks: '',
  });

  const [recForm, setRecForm] = useState({
    employeeId: '',
    employeeName: '',
    designation: '',
    department: '',
    employmentDuration: '1 Year 6 Months',
    skillsAndStrengths: 'Leadership, Full-Stack Architecture, Diligence',
    performanceHighlights: 'Delivered CRM core upgrades ahead of schedule with 99.9% uptime.',
    recommendationPurpose: 'Higher Education / Senior Career Opportunity',
    recommendingManager: 'Operations Director',
    authorizedSignatory: 'Head of Human Resources',
    signatoryDesignation: 'VP of People & Culture',
    content: '',
  });

  const [expForm, setExpForm] = useState({
    employeeName: '',
    employeeId: '',
    designation: '',
    department: '',
    joiningDate: '',
    relievingDate: new Date().toISOString().slice(0, 10),
    conduct: 'Exemplary',
    reasonForLeaving: 'Personal Career Growth',
    authorizedSignatory: 'Director of Human Resources',
    authorizedSignatoryTitle: 'Head of People Operations',
  });

  const [offerForm, setOfferForm] = useState({
    candidateName: '',
    candidateEmail: '',
    candidatePhone: '',
    department: '',
    designation: '',
    joiningDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    employmentType: 'Full Time',
    salaryOffered: 600000,
    validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  });

  const [docUploadForm, setDocUploadForm] = useState({
    owner: '',
    title: '',
    category: 'Identity Proof',
    documentType: '',
    description: '',
    file: null,
  });

  // Auto-dismiss alerts
  useEffect(() => {
    if (success || error) {
      const t = setTimeout(() => {
        setSuccess('');
        setError('');
      }, 5000);
      return () => clearTimeout(t);
    }
  }, [success, error]);

  // ── Load All Datasets (Real MongoDB Atlas) ──
  const fetchAllData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
      setError('');
      setSuccess('');
    } else {
      setLoading(true);
    }
    try {
      const cacheBust = isManualRefresh ? { _t: Date.now() } : undefined;
      const results = await Promise.allSettled([
        apiClient.get('/global-employees/dashboard-analytics', { params: cacheBust }),
        apiClient.get('/users', { params: cacheBust }),
        apiClient.get('/departments', { params: cacheBust }).catch(() => apiClient.get('/admin/departments', { params: cacheBust })),
        apiClient.get('/onboarding', { params: cacheBust }),
        apiClient.get('/recruitment/offer-letters', { params: cacheBust }),
        apiClient.get('/recruitment/experience-letters', { params: cacheBust }),
        apiClient.get('/global-employees/recommendation-letters', { params: cacheBust }),
        apiClient.get('/documents', { params: { ...(cacheBust || {}), limit: 100 } }),
        apiClient.get('/global-employees/id-cards', { params: cacheBust }),
        apiClient.get('/global-employees/id-cards/dashboard', { params: cacheBust }),
      ]);

      const [
        analyticsRes,
        usersRes,
        deptsRes,
        onboardingRes,
        offersRes,
        expRes,
        recRes,
        docsRes,
        cardsRes,
        cardStatsRes,
      ] = results;

      if (analyticsRes.status === 'fulfilled' && analyticsRes.value?.data?.data) {
        setAnalytics(analyticsRes.value.data.data);
      }
      if (usersRes.status === 'fulfilled' && usersRes.value?.data?.data) {
        setEmployees(usersRes.value.data.data);
      }
      if (deptsRes.status === 'fulfilled' && deptsRes.value?.data?.data) {
        setDepartments(deptsRes.value.data.data);
      }
      if (onboardingRes.status === 'fulfilled' && onboardingRes.value?.data?.data) {
        setOnboardings(onboardingRes.value.data.data);
      }
      if (offersRes.status === 'fulfilled' && offersRes.value?.data?.data) {
        setOfferLetters(offersRes.value.data.data);
      }
      if (expRes.status === 'fulfilled' && expRes.value?.data?.data) {
        setExperienceLetters(expRes.value.data.data);
      }
      if (recRes.status === 'fulfilled' && recRes.value?.data?.data) {
        setRecommendationLetters(recRes.value.data.data);
      }
      if (docsRes.status === 'fulfilled' && docsRes.value?.data?.data) {
        const rawDocs = docsRes.value.data.data;
        const parsedDocs = Array.isArray(rawDocs)
          ? rawDocs
          : Array.isArray(rawDocs?.documents)
          ? rawDocs.documents
          : [];
        setDocuments(parsedDocs);
      }
      if (cardsRes.status === 'fulfilled' && cardsRes.value?.data?.data) {
        setIdCards(cardsRes.value.data.data);
      }
      if (cardStatsRes.status === 'fulfilled' && cardStatsRes.value?.data?.data) {
        setIdCardStats(cardStatsRes.value.data.data);
      }

      if (isManualRefresh) {
        const fulfilledCount = results.filter((r) => r.status === 'fulfilled').length;
        if (fulfilledCount === 0) {
          setError('Unable to refresh employee datasets. Please check server connection.');
        } else {
          setSuccess('All employee datasets refreshed successfully.');
        }
      }
    } catch (err) {
      console.error('Data load error:', err);
      setError('Unable to load complete employee records.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData(false);
  }, [fetchAllData]);

  // ── Derived Department & Designation Options ──
  const departmentList = useMemo(() => {
    const fromMaster = departments.map((d) => d.name).filter(Boolean);
    const fromUsers = employees.map((e) => e.jobDetails?.department || e.department).filter(Boolean);
    return Array.from(new Set([...fromMaster, ...fromUsers])).sort();
  }, [departments, employees]);

  const designationList = useMemo(() => {
    const desigs = employees.map((e) => e.jobDetails?.designation || e.designation).filter(Boolean);
    return Array.from(new Set(desigs)).sort();
  }, [employees]);

  const joiningYears = useMemo(() => {
    const years = employees
      .map((e) => {
        const d = e.jobDetails?.joiningDate || e.joiningDate || e.createdAt;
        return d ? new Date(d).getFullYear() : null;
      })
      .filter(Boolean);
    return Array.from(new Set(years)).sort((a, b) => b - a);
  }, [employees]);

  // ── Filtered Employees Directory ──
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const q = search.toLowerCase().trim();
      const name = (
        emp.personalInfo?.fullName || `${emp.firstName || ''} ${emp.lastName || ''}`
      ).toLowerCase();
      const email = (emp.email || '').toLowerCase();
      const code = (emp.jobDetails?.employeeId || emp.employeeId || '').toLowerCase();
      const matchesSearch = !q || name.includes(q) || email.includes(q) || code.includes(q);

      const dept = emp.jobDetails?.department || emp.department || '';
      const matchesDept = filterDept === 'All' || dept === filterDept;

      const desig = emp.jobDetails?.designation || emp.designation || '';
      const matchesDesig = filterDesig === 'All' || desig === filterDesig;

      const st = emp.employmentStatus || (emp.isActive ? 'Active' : 'Inactive');
      const matchesStatus = filterStatus === 'All' || st === filterStatus;

      const type = emp.jobDetails?.employmentType || emp.employmentType || 'Full Time';
      const matchesType = filterType === 'All' || type === filterType;

      const jDate = emp.jobDetails?.joiningDate || emp.joiningDate || emp.createdAt;
      const jYear = jDate ? String(new Date(jDate).getFullYear()) : '';
      const matchesYear = filterYear === 'All' || jYear === filterYear;

      return matchesSearch && matchesDept && matchesDesig && matchesStatus && matchesType && matchesYear;
    });
  }, [employees, search, filterDept, filterDesig, filterStatus, filterType, filterYear]);

  // ── Filtered ID Cards Directory ──
  const filteredIdCards = useMemo(() => {
    return idCards.filter((c) => {
      const q = idCardSearch.toLowerCase().trim();
      const name = (c.employeeName || '').toLowerCase();
      const code = (c.employeeId || '').toLowerCase();
      const cardNum = (c.cardNumber || '').toLowerCase();
      const matchesSearch = !q || name.includes(q) || code.includes(q) || cardNum.includes(q);

      const matchesDept = idCardFilterDept === 'All' || c.department === idCardFilterDept;
      const matchesStatus = idCardFilterStatus === 'All' || c.cardStatus === idCardFilterStatus;

      const issueYear = c.issueDate ? String(new Date(c.issueDate).getFullYear()) : '';
      const matchesYear = idCardFilterYear === 'All' || issueYear === idCardFilterYear;

      return matchesSearch && matchesDept && matchesStatus && matchesYear;
    });
  }, [idCards, idCardSearch, idCardFilterDept, idCardFilterStatus, idCardFilterYear]);

  // ── Strict Employee 360° Profile Opening Mechanism ──
  const handleOpen360 = async (emp) => {
    if (!emp) return;
    setSelectedEmp(emp);
    setShowProfile360(true);
    setProfile360Loading(true);
    setActive360Tab('personal');
    try {
      const res = await apiClient.get(`/global-employees/${emp._id}/360`);
      setProfile360Data(res.data?.data || null);
    } catch (err) {
      console.error('Error fetching 360 profile:', err);
      setError('Could not load complete 360 profile.');
    } finally {
      setProfile360Loading(false);
    }
  };

  // ── Modals with Context ──
  const handleOpenEdit = (emp) => {
    if (!isSuperAdmin && emp.role === 'super_admin') {
      setError('Administrative access policy does not permit modifying Super Admin accounts.');
      return;
    }
    setSelectedEmp(emp);
    setEditForm({
      firstName: emp.firstName || emp.personalInfo?.fullName?.split(' ')[0] || '',
      lastName: emp.lastName || emp.personalInfo?.fullName?.split(' ').slice(1).join(' ') || '',
      email: emp.email || '',
      phone: emp.phone || emp.personalInfo?.phoneNumber || '',
      department: emp.jobDetails?.department || emp.department || '',
      designation: emp.jobDetails?.designation || emp.designation || '',
      employmentType: emp.jobDetails?.employmentType || emp.employmentType || 'Full Time',
      employmentStatus: emp.employmentStatus || (emp.isActive ? 'Active' : 'Inactive'),
      workLocation: emp.jobDetails?.workLocation || 'Headquarters',
    });
    setShowEditModal(true);
  };

  const handleOpenTransfer = (emp) => {
    if (!isSuperAdmin && emp.role === 'super_admin') {
      setError('Administrative access policy does not permit transferring Super Admin accounts.');
      return;
    }
    setSelectedEmp(emp);
    setTransferForm({
      department: emp.jobDetails?.department || emp.department || '',
      designation: emp.jobDetails?.designation || emp.designation || '',
      reportingManager: emp.jobDetails?.reportingManager || '',
      effectiveDate: new Date().toISOString().slice(0, 10),
      reason: 'Cross-functional Department Relocation',
      remarks: '',
    });
    setShowTransferModal(true);
  };

  const handleOpenExit = (emp) => {
    if (!isSuperAdmin && emp.role === 'super_admin') {
      setError('Administrative access policy does not permit initiating termination for Super Admin accounts.');
      return;
    }
    setSelectedEmp(emp);
    setExitForm({
      relievingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      reason: 'Resignation',
      handoverTo: '',
      handoverNotes: 'All project code repositories and administrative access handed over.',
      remarks: '',
    });
    setShowExitModal(true);
  };

  const handleOpenClearance = (emp) => {
    if (!isSuperAdmin && emp.role === 'super_admin') {
      setError('Administrative access policy does not permit modifying exit clearance for Super Admin accounts.');
      return;
    }
    const matchingResignation = (analytics?.pendingClearances || []).find(
      (r) => String(r.user?._id || r.user) === String(emp._id)
    );
    const checklist = matchingResignation?.clearanceChecklist || {};
    setSelectedEmp(emp);
    setClearanceForm({
      itClearance: checklist.companyAssets?.status === 'Completed',
      financeClearance: checklist.finance?.status === 'Completed',
      hrClearance: checklist.documents?.status === 'Completed',
      adminClearance: checklist.idCard?.status === 'Completed',
      finalizeExit: false,
      remarks: matchingResignation?.hrRemarks || '',
    });
    setShowClearanceModal(true);
  };

  // ── ID Card Operations ──
  const handleOpenGenerateId = (emp = null) => {
    const targetEmp = emp || employees[0];
    if (targetEmp) {
      setGenerateIdForm({
        employeeId: targetEmp._id,
        cardNumber: `AST-IDC-${Math.floor(10000 + Math.random() * 90000)}`,
        bloodGroup: targetEmp.personalInfo?.bloodGroup || '',
        emergencyContact: targetEmp.personalInfo?.emergencyContactNumber || targetEmp.phone || '',
        validUntil: new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        cardTheme: 'classic-blue',
        notes: '',
      });
      setSelectedEmp(targetEmp);
    }
    setShowGenerateIdModal(true);
  };

  const handleOpenEditCard = (card) => {
    setSelectedCard(card);
    setEditIdForm({
      bloodGroup: card.bloodGroup || 'O+',
      emergencyContact: card.emergencyContact || '',
      validUntil: card.validUntil ? new Date(card.validUntil).toISOString().slice(0, 10) : '',
      cardTheme: card.cardTheme || 'classic-blue',
      cardStatus: card.cardStatus || 'Active',
      notes: card.notes || '',
      editReason: 'Standard card update',
    });
    setShowEditIdModal(true);
  };

  const handleOpenReissueCard = (card) => {
    setSelectedCard(card);
    setReissueIdForm({
      reason: 'Lost Card',
      notes: '',
      newCardTheme: card.cardTheme || 'classic-blue',
    });
    setShowReissueIdModal(true);
  };

  const handleOpenDeactivateCard = (card) => {
    setSelectedCard(card);
    setDeactivateIdForm({
      deactivationReason: 'Employee Resignation / Exit',
    });
    setShowDeactivateIdModal(true);
  };

  const handleOpenCardHistory = async (card) => {
    setSelectedCard(card);
    setShowCardHistoryModal(true);
    try {
      const res = await apiClient.get(`/global-employees/id-cards/${card._id}/history`);
      setCardHistoryData(res.data?.data || null);
    } catch (err) {
      console.error('History fetch error:', err);
      setCardHistoryData({ history: card.history || [] });
    }
  };

  const handleOpenCardPreview = (card) => {
    setSelectedCard(card);
    setShowCardPreviewModal(true);
  };

  // ── View specific employee's Corporate ID Card (Front & Back Preview ONLY - Read Only) ──
  const handleViewEmployeeIdCard = async (emp) => {
    if (!emp) return;
    const name = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.name || 'Employee';
    const code = emp.jobDetails?.employeeId || emp.employeeId || `EMP-${emp._id.toString().slice(-5).toUpperCase()}`;
    const empIdStr = emp._id ? emp._id.toString() : '';

    // Search in loaded idCards state first
    let matchedCard = idCards.find((c) => {
      if (!c || c.isDeleted) return false;
      const cEmpId = (c.employee?._id || c.employee)?.toString();
      if (cEmpId && empIdStr && cEmpId === empIdStr) return true;
      if (code && c.employeeId && c.employeeId.trim().toLowerCase() === code.trim().toLowerCase()) return true;
      return false;
    });

    // If not found in memory, query backend to ensure latest DB record
    if (!matchedCard) {
      try {
        const queryTerm = code || emp.email || empIdStr;
        if (queryTerm) {
          const res = await apiClient.get(`/global-employees/id-cards?search=${encodeURIComponent(queryTerm)}`);
          const fetchedCards = res.data?.data || [];
          matchedCard = fetchedCards.find((c) => {
            if (!c || c.isDeleted) return false;
            const cEmpId = (c.employee?._id || c.employee)?.toString();
            if (cEmpId && empIdStr && cEmpId === empIdStr) return true;
            if (code && c.employeeId && c.employeeId.trim().toLowerCase() === code.trim().toLowerCase()) return true;
            return false;
          });
        }
      } catch (err) {
        console.error('Error fetching employee ID card:', err);
      }
    }

    if (matchedCard) {
      // Display ONLY that specific employee's existing Corporate ID Card (Front and Back Preview)
      setSelectedCard(matchedCard);
      setShowCardPreviewModal(true);
    } else {
      // If employee has no generated ID card, show "ID Card Not Generated"
      setNoCardEmpInfo({ name, code });
      setShowNoCardModal(true);
      setError(`ID Card Not Generated: No corporate ID card has been issued for ${name} (${code}).`);
    }
  };

  // ── ID Card PDF Generation (jsPDF) ──
  const handleDownloadIdCardPDF = (card) => {
    if (!card) return;
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const name = card.employeeName || 'Employee';
      const code = card.employeeId || 'ID-000';
      const dept = card.department || 'Operations';
      const desig = card.designation || 'Staff';
      const blood = card.bloodGroup || 'O+';
      const cardNum = card.cardNumber || 'AST-IDC-000';
      const jDate = formatDate(card.joiningDate);
      const vUntil = formatDate(card.validUntil);

      // Page Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text('AASHA SM TECHNOLOGIES', 105, 20, { align: 'center' });
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text('CORPORATE EMPLOYEE IDENTIFICATION BADGE', 105, 26, { align: 'center' });

      // ── FRONT CARD BOX (CR-80: 54mm x 86mm, scaled x1.2) ──
      const cardW = 75;
      const cardH = 115;
      const frontX = 25;
      const frontY = 40;

      // Card Outline & Background
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(frontX, frontY, cardW, cardH, 4, 4, 'FD');

      // Front Header Banner
      doc.setFillColor(30, 58, 138); // Navy/Blue
      doc.roundedRect(frontX, frontY, cardW, 25, 4, 4, 'F');
      doc.rect(frontX, frontY + 20, cardW, 5, 'F');

      // Try embedding dashboard logo if available in DOM
      try {
        const logoImg = document.querySelector('.gem-idcard-logo');
        if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(frontX + (cardW - 30) / 2, frontY + 2.5, 30, 7.5, 1, 1, 'F');
          doc.addImage(logoImg, 'JPEG', frontX + (cardW - 28) / 2, frontY + 3, 28, 6.5);
        }
      } catch (e) {
        // Fallback gracefully
      }

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('AASHA SM TECH', frontX + cardW / 2, frontY + 15, { align: 'center' });
      doc.setFontSize(6);
      doc.setFont('helvetica', 'normal');
      doc.text('ENTERPRISE ID BADGE', frontX + cardW / 2, frontY + 20, { align: 'center' });

      // Avatar Circle
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(1);
      doc.circle(frontX + cardW / 2, frontY + 36, 12, 'FD');
      doc.setTextColor(37, 99, 235);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(name.slice(0, 2).toUpperCase(), frontX + cardW / 2, frontY + 40, { align: 'center' });

      // Name & Designation
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(name, frontX + cardW / 2, frontY + 56, { align: 'center' });

      doc.setTextColor(37, 99, 235);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text(desig, frontX + cardW / 2, frontY + 62, { align: 'center' });

      // Details Block
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(frontX + 6, frontY + 68, cardW - 12, 36, 2, 2, 'F');

      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.text('Emp ID:', frontX + 9, frontY + 75);
      doc.text('Dept:', frontX + 9, frontY + 82);
      doc.text('Blood:', frontX + 9, frontY + 89);
      doc.text('Valid Thru:', frontX + 9, frontY + 96);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(code, frontX + cardW - 9, frontY + 75, { align: 'right' });
      doc.text(dept, frontX + cardW - 9, frontY + 82, { align: 'right' });
      doc.text(blood, frontX + cardW - 9, frontY + 89, { align: 'right' });
      doc.text(vUntil, frontX + cardW - 9, frontY + 96, { align: 'right' });

      // Card Number Footer
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.text(`Card #: ${cardNum}`, frontX + cardW / 2, frontY + 110, { align: 'center' });

      // ── BACK CARD BOX ──
      const backX = 110;
      const backY = 40;

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(backX, backY, cardW, cardH, 4, 4, 'FD');

      // Back Header Banner
      doc.setFillColor(15, 23, 42);
      doc.roundedRect(backX, backY, cardW, 20, 4, 4, 'F');
      doc.rect(backX, backY + 15, cardW, 5, 'F');

      try {
        const logoImg = document.querySelector('.gem-idcard-logo');
        if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(backX + (cardW - 24) / 2, backY + 2, 24, 6, 1, 1, 'F');
          doc.addImage(logoImg, 'JPEG', backX + (cardW - 22) / 2, backY + 2.5, 22, 5);
        }
      } catch (e) {}

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('TERMS & INSTRUCTIONS', backX + cardW / 2, backY + 14, { align: 'center' });

      // Instructions text
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      const terms = [
        '1. Property of AASHA SM Technologies.',
        '2. Non-transferable; must be worn on premises.',
        '3. If found, please return to Admin Office:',
        '   Corporate Horizon, Sector 62, Pune.',
        '4. Report lost/damaged badges immediately.',
      ];
      terms.forEach((t, i) => {
        doc.text(t, backX + 6, backY + 30 + i * 6);
      });

      // Contact info box
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(backX + 6, backY + 68, cardW - 12, 34, 2, 2, 'F');

      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text('Emergency Contact:', backX + 9, backY + 76);
      doc.text('Official Portal:', backX + 9, backY + 84);
      doc.text('Security Verification:', backX + 9, backY + 92);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(card.emergencyContact || '+91 98765 43210', backX + 9, backY + 80);
      doc.text('aashasmtech.com', backX + 9, backY + 88);
      doc.setFont('courier', 'bold');
      doc.setFontSize(6.5);
      doc.text(card.verificationHash ? card.verificationHash.slice(0, 20) : 'AST-AUTHENTICATED', backX + 9, backY + 96);

      // Back Footer
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.text(`Authorized by: ${card.issuedByName || 'Administration'}`, backX + cardW / 2, backY + 110, { align: 'center' });

      // Save PDF
      doc.save(`Corporate-ID-${code}-${cardNum}.pdf`);
      setSuccess(`ID Card PDF for ${name} downloaded successfully!`);
    } catch (err) {
      console.error('PDF error:', err);
      setError('Could not generate PDF. Please try again.');
    }
  };

  const handlePrintCardDirect = (card) => {
    setSelectedCard(card);
    setShowCardPreviewModal(true);
    setTimeout(() => {
      window.print();
    }, 400);
  };

  // ── ID Card Form Submissions (MongoDB Atlas Persistence) ──
  const handleGenerateIdSubmit = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/global-employees/id-cards', generateIdForm);
      setSuccess('Corporate ID Card generated and saved to MongoDB Atlas.');
      setShowGenerateIdModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate ID card.');
    }
  };

  const handleEditIdSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCard) return;
    try {
      await apiClient.put(`/global-employees/id-cards/${selectedCard._id}`, editIdForm);
      setSuccess('Corporate ID Card updated successfully.');
      setShowEditIdModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update ID card.');
    }
  };

  const handleReissueIdSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCard) return;
    try {
      await apiClient.post(`/global-employees/id-cards/${selectedCard._id}/reissue`, reissueIdForm);
      setSuccess('ID Card successfully reissued with new card number and version.');
      setShowReissueIdModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reissue ID card.');
    }
  };

  const handleDeactivateIdSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCard) return;
    try {
      await apiClient.post(`/global-employees/id-cards/${selectedCard._id}/deactivate`, deactivateIdForm);
      setSuccess('ID Card deactivated. Audit history preserved.');
      setShowDeactivateIdModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to deactivate ID card.');
    }
  };

  // ── General Employee CRUD ──
  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        firstName: addForm.personalInfo.fullName.split(' ')[0] || 'Employee',
        lastName: addForm.personalInfo.fullName.split(' ').slice(1).join(' ') || '',
        email: addForm.personalInfo.email,
        phone: addForm.personalInfo.phoneNumber,
        department: addForm.jobDetails.department,
        designation: addForm.jobDetails.designation,
        employmentType: addForm.jobDetails.employmentType,
        employmentStatus: addForm.jobDetails.employmentStatus,
        jobDetails: addForm.jobDetails,
        personalInfo: addForm.personalInfo,
        bankDetails: addForm.bankDetails,
        role: 'employee',
      };
      await apiClient.post('/users', payload);
      setSuccess('Employee created successfully with unique ID.');
      setShowAddModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create employee.');
    }
  };

  const handleUpdateEmployee = async (e) => {
    e.preventDefault();
    if (!selectedEmp) return;
    try {
      await apiClient.put(`/users/${selectedEmp._id}`, editForm);
      setSuccess('Employee details updated successfully.');
      setShowEditModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update employee.');
    }
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmp) return;
    try {
      await apiClient.post(`/global-employees/${selectedEmp._id}/transfer`, transferForm);
      setSuccess(`Employee transferred to ${transferForm.department} successfully.`);
      setShowTransferModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to transfer employee.');
    }
  };

  const handleExitSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmp) return;
    try {
      await apiClient.post(`/global-employees/${selectedEmp._id}/exit`, {
        exitType: exitForm.exitType || 'Resignation',
        reason: exitForm.reason,
        lastWorkingDay: exitForm.relievingDate,
        remarks: exitForm.handoverNotes || exitForm.remarks || '',
      });
      setSuccess('Exit process initiated. Notice period status recorded.');
      setShowExitModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to initiate exit.');
    }
  };

  const handleClearanceSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmp) return;
    try {
      await apiClient.patch(`/global-employees/${selectedEmp._id}/exit-clearance`, clearanceForm);
      setSuccess('Exit clearance updated and employee finalized.');
      setShowClearanceModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update exit clearance.');
    }
  };

  const handleCreateRecommendation = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/global-employees/recommendation-letters', recForm);
      setSuccess('Recommendation letter created successfully.');
      setShowRecModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create recommendation letter.');
    }
  };

  const handleIssueRecommendation = async (id) => {
    try {
      await apiClient.post(`/global-employees/recommendation-letters/${id}/issue`);
      setSuccess('Recommendation letter issued formally.');
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to issue letter.');
    }
  };

  const handleCreateOffer = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/recruitment/offer-letters', offerForm);
      setSuccess('Offer letter created successfully.');
      setShowOfferModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create offer letter.');
    }
  };

  const handleCreateExperience = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/recruitment/experience-letters', expForm);
      setSuccess('Experience letter generated successfully.');
      setShowExpModal(false);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate experience letter.');
    }
  };

  const handleOpenDocModal = () => {
    const defaultEmp = selectedEmp || employees[0] || null;
    if (defaultEmp) setSelectedEmp(defaultEmp);
    setDocUploadForm({
      owner: defaultEmp?._id || '',
      title: '',
      category: 'Identity Proof',
      documentType: '',
      description: '',
      file: null,
    });
    setDocDragActive(false);
    if (docFileInputRef.current) docFileInputRef.current.value = '';
    setShowDocModal(true);
  };

  const handleSelectedDocFile = (file) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('File size exceeds 15 MB limit. Please select a smaller file.');
      return;
    }
    const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    setDocUploadForm((prev) => ({
      ...prev,
      file,
      title: prev.title.trim() ? prev.title : baseName,
    }));
  };

  const handleUploadDocument = async (e) => {
    e.preventDefault();
    const targetOwnerId = docUploadForm.owner || selectedEmp?._id;
    if (!targetOwnerId) {
      setError('Please select an associated employee.');
      return;
    }
    if (!docUploadForm.title.trim()) {
      setError('Please enter a document title.');
      return;
    }
    if (!docUploadForm.file) {
      setError('Please choose a document file from your computer.');
      return;
    }

    setDocUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('owner', targetOwnerId);
      formData.append('name', docUploadForm.title.trim());
      formData.append('category', docUploadForm.category || 'Other HR');
      if (docUploadForm.documentType?.trim()) {
        formData.append('documentType', docUploadForm.documentType.trim());
      }
      if (docUploadForm.description?.trim()) {
        formData.append('description', docUploadForm.description.trim());
      }
      formData.append('file', docUploadForm.file);

      await apiClient.post('/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setSuccess('Document uploaded successfully and linked to employee profile.');
      setShowDocModal(false);
      setDocUploadForm({
        owner: targetOwnerId,
        title: '',
        category: 'Identity Proof',
        documentType: '',
        description: '',
        file: null,
      });
      if (docFileInputRef.current) docFileInputRef.current.value = '';
      await fetchAllData(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload document.');
    } finally {
      setDocUploading(false);
    }
  };

  const handleDownloadOrViewDoc = async (doc, asDownload = false) => {
    if (!doc) return;
    if (!doc.storedName && doc.fileUrl) {
      window.open(doc.fileUrl, '_blank', 'noreferrer');
      return;
    }
    try {
      const res = await apiClient.get(`/documents/${doc._id}/content`, {
        params: asDownload ? { download: '1' } : {},
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      if (asDownload) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = doc.name || doc.title || 'document';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        window.open(blobUrl, '_blank');
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to access the document file.');
    }
  };

  return (
    <ResolvedLayout
      pageTitle="Global Employee Management"
      pageSubtitle="Company-Wide Workforce Administration & Control Center"
    >
      <div className="gem-container">
        {/* ── Top Header ── */}
        <div className="gem-header gem-no-print">
          <div className="gem-title-area">
            <h1>
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#2563eb" strokeWidth="2.2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              Global Employee Management System
            </h1>
            <p>
              Centralized organization-wide governance across all departments, corporate ID cards, letters, and employee lifecycle.
            </p>
          </div>
          <div className="gem-header-actions">
            <button
              type="button"
              className="gem-btn-secondary"
              onClick={() => fetchAllData(true)}
              disabled={refreshing}
              title="Refresh all datasets"
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className={refreshing ? 'gem-spin' : ''}
              >
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
              {refreshing ? 'Refreshing...' : 'Refresh Data'}
            </button>
            <button type="button" className="gem-btn-primary" onClick={() => setShowAddModal(true)}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Add New Employee
            </button>
          </div>
        </div>

        {/* ── Global Alerts ── */}
        {error && <div className="dept-alert dept-alert-error gem-no-print" style={{ margin: 0 }}>{error}</div>}
        {success && <div className="dept-alert dept-alert-success gem-no-print" style={{ margin: 0 }}>{success}</div>}

        {/* ── 10 Navigation Tabs Bar (Department-wise Removed) ── */}
        <div className="gem-tabs-bar gem-no-print">
          <button className={`gem-tab-btn ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
            📊 Overview Dashboard
          </button>
          <button className={`gem-tab-btn ${activeTab === 'directory' ? 'active' : ''}`} onClick={() => setActiveTab('directory')}>
            👥 All Employees <span className="gem-tab-badge">{employees.length}</span>
          </button>
          <button className={`gem-tab-btn ${activeTab === 'onboarding' ? 'active' : ''}`} onClick={() => setActiveTab('onboarding')}>
            🚀 Onboarding <span className="gem-tab-badge">{onboardings.length}</span>
          </button>
          <button className={`gem-tab-btn ${activeTab === 'idcards' ? 'active' : ''}`} onClick={() => setActiveTab('idcards')}>
            🪪 Corporate ID Cards <span className="gem-tab-badge">{idCards.length}</span>
          </button>
          <button className={`gem-tab-btn ${activeTab === 'offerletters' ? 'active' : ''}`} onClick={() => setActiveTab('offerletters')}>
            📜 Offer Letters <span className="gem-tab-badge">{offerLetters.length}</span>
          </button>
          <button className={`gem-tab-btn ${activeTab === 'experienceletters' ? 'active' : ''}`} onClick={() => setActiveTab('experienceletters')}>
            🎓 Experience Letters <span className="gem-tab-badge">{experienceLetters.length}</span>
          </button>
          <button className={`gem-tab-btn ${activeTab === 'recommendationletters' ? 'active' : ''}`} onClick={() => setActiveTab('recommendationletters')}>
            🌟 Recommendation Letters <span className="gem-tab-badge">{recommendationLetters.length}</span>
          </button>
          <button className={`gem-tab-btn ${activeTab === 'termination' ? 'active' : ''}`} onClick={() => setActiveTab('termination')}>
            🚪 Termination & Exit Management
          </button>
          <button className={`gem-tab-btn ${activeTab === 'documents' ? 'active' : ''}`} onClick={() => setActiveTab('documents')}>
            📁 Employee Documents
          </button>
          <button className={`gem-tab-btn ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}>
            ⏱️ Activity History
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════
            TAB 1: OVERVIEW DASHBOARD (Cleaned - No Dept Breakdown)
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Company-Wide Workforce Analytics</h3>
                <p>Real-time metrics calculated from MongoDB Atlas across all company departments</p>
              </div>
            </div>

            {/* 8 Primary KPI Cards */}
            <div className="gem-kpi-grid">
              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Total Employees</span>
                  <span className="gem-kpi-value">{analytics?.kpis?.totalEmployees ?? employees.length}</span>
                  <span className="gem-kpi-sub">Across organization</span>
                </div>
                <div className="gem-kpi-icon gem-icon-blue">👥</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Active Workforce</span>
                  <span className="gem-kpi-value">{analytics?.kpis?.activeEmployees ?? employees.filter((e) => e.isActive !== false).length}</span>
                  <span className="gem-kpi-sub">Fully operational</span>
                </div>
                <div className="gem-kpi-icon gem-icon-green">🟢</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">On Probation</span>
                  <span className="gem-kpi-value">{analytics?.kpis?.probationCount ?? 0}</span>
                  <span className="gem-kpi-sub">Under evaluation</span>
                </div>
                <div className="gem-kpi-icon gem-icon-amber">⏳</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">New Joiners (60d)</span>
                  <span className="gem-kpi-value">{analytics?.kpis?.newJoinersCount ?? 0}</span>
                  <span className="gem-kpi-sub">Recent additions</span>
                </div>
                <div className="gem-kpi-icon gem-icon-purple">✨</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Notice Period</span>
                  <span className="gem-kpi-value">{analytics?.kpis?.noticePeriodCount ?? 0}</span>
                  <span className="gem-kpi-sub">Exit initiated</span>
                </div>
                <div className="gem-kpi-icon gem-icon-rose">🚪</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Pending Onboarding</span>
                  <span className="gem-kpi-value">{analytics?.kpis?.pendingOnboardingCount ?? 0}</span>
                  <span className="gem-kpi-sub">In pipeline</span>
                </div>
                <div className="gem-kpi-icon gem-icon-indigo">📋</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Upcoming Birthdays</span>
                  <span className="gem-kpi-value">{analytics?.upcomingBirthdays?.length ?? 0}</span>
                  <span className="gem-kpi-sub">Next 30 days</span>
                </div>
                <div className="gem-kpi-icon gem-icon-cyan">🎂</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Pending Clearances</span>
                  <span className="gem-kpi-value">{analytics?.pendingClearances?.length ?? 0}</span>
                  <span className="gem-kpi-sub">Requires action</span>
                </div>
                <div className="gem-kpi-icon gem-icon-amber">⚠️</div>
              </div>
            </div>

            {/* Upcoming Celebrations & Quick Metrics */}
            <div className="gem-overview-row">
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                <h4 style={{ margin: '0 0 1rem 0', color: '#0f172a' }}>Upcoming Birthdays & Milestones</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {analytics?.upcomingBirthdays && analytics.upcomingBirthdays.length > 0 ? (
                    analytics.upcomingBirthdays.map((b, idx) => (
                      <div key={b.id || b._id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        <div>
                          <strong style={{ fontSize: '0.85rem', color: '#0f172a' }}>{b.name || b.personalInfo?.fullName || `${b.firstName || ''} ${b.lastName || ''}`.trim()}</strong>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{b.department || b.jobDetails?.department || '—'}{typeof b.daysLeft === 'number' ? ` • In ${b.daysLeft}d` : ''}</div>
                        </div>
                        <span className="gem-badge gem-badge-code">🎂 {formatDate(b.date || b.personalInfo?.dateOfBirth)}</span>
                      </div>
                    ))
                  ) : (
                    <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No upcoming employee celebrations within 30 days.</p>
                  )}
                </div>
              </div>

              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                <h4 style={{ margin: '0 0 1rem 0', color: '#0f172a' }}>Active Corporate ID Badges</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.82rem', color: '#334155' }}>Total Issued ID Cards</span>
                    <strong>{idCardStats.totalCards}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.6rem 0.8rem', background: '#ecfdf5', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                    <span style={{ fontSize: '0.82rem', color: '#065f46' }}>Active &amp; Verified Badges</span>
                    <strong style={{ color: '#059669' }}>{idCardStats.activeCards}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.6rem 0.8rem', background: '#faf5ff', borderRadius: '6px', border: '1px solid #e9d5ff' }}>
                    <span style={{ fontSize: '0.82rem', color: '#6b21a8' }}>Reissued Replacements</span>
                    <strong style={{ color: '#7e22ce' }}>{idCardStats.reissuedCards}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Activities Timeline */}
            <div style={{ marginTop: '1.25rem', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
              <h4 style={{ margin: '0 0 1.25rem 0', color: '#0f172a' }}>Recent Company-Wide Employee Lifecycle Events</h4>
              {analytics?.recentActivities && analytics.recentActivities.length > 0 ? (
                <div className="gem-timeline">
                  {analytics.recentActivities.map((act) => (
                    <div key={act._id} className="gem-timeline-item">
                      <div className="gem-timeline-dot"></div>
                      <span className="gem-timeline-time">{formatDate(act.createdAt)}</span>
                      <span className="gem-timeline-text">
                        <strong>{act.employeeName || `${act.employee?.firstName || ''} ${act.employee?.lastName || ''}`.trim() || 'Employee'}</strong> — {act.action || act.changeType}
                        {act.fromDepartment && act.toDepartment && ` from ${act.fromDepartment} to ${act.toDepartment}`}
                      </span>
                      <span className="gem-timeline-sub">{act.reason || 'Lifecycle status update'} • Effective: {formatDate(act.effectiveDate)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No recent activity records logged.</p>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 2: ALL EMPLOYEES DIRECTORY (Clickable IDs + Filters)
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'directory' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Centralized Company Directory</h3>
                <p>Showing {filteredEmployees.length} of {employees.length} employees &bull; Click any Employee ID to view 360° Profile</p>
              </div>
            </div>

            {/* Multi-Filters Toolbar */}
            <div className="gem-filter-bar">
              <input
                type="text"
                placeholder="Search by name, email, or employee ID..."
                className="gem-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select className="gem-select" value={filterDept} onChange={(e) => setFilterDept(e.target.value)}>
                <option value="All">All Departments</option>
                {departmentList.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select className="gem-select" value={filterDesig} onChange={(e) => setFilterDesig(e.target.value)}>
                <option value="All">All Designations</option>
                {designationList.map((dg) => (
                  <option key={dg} value={dg}>{dg}</option>
                ))}
              </select>
              <select className="gem-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Probation">Probation</option>
                <option value="Notice Period">Notice Period</option>
                <option value="On Leave">On Leave</option>
                <option value="Terminated">Terminated / Exited</option>
              </select>
              <select className="gem-select" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                <option value="All">All Employment Types</option>
                <option value="Full Time">Full Time</option>
                <option value="Part Time">Part Time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
              <select className="gem-select" value={filterYear} onChange={(e) => setFilterYear(e.target.value)}>
                <option value="All">All Joining Years</option>
                {joiningYears.map((yr) => (
                  <option key={yr} value={String(yr)}>{yr}</option>
                ))}
              </select>
            </div>

            {/* Employee Table */}
            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Photo</th>
                      <th>Employee Name</th>
                      <th>Employee ID</th>
                      <th>Official Email</th>
                      <th>Contact Number</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Joining Date</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Reporting Manager</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.length > 0 ? (
                      filteredEmployees.map((emp) => {
                        const name = emp.personalInfo?.fullName || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email;
                        const code = emp.jobDetails?.employeeId || emp.employeeId || `EMP-${emp._id.toString().slice(-5).toUpperCase()}`;
                        const email = emp.email || '—';
                        const phone = emp.personalInfo?.phoneNumber || emp.phone || '—';
                        const dept = emp.jobDetails?.department || emp.department || 'General';
                        const desig = emp.jobDetails?.designation || emp.designation || 'Staff';
                        const type = emp.jobDetails?.employmentType || emp.employmentType || 'Full Time';
                        const st = emp.employmentStatus || (emp.isActive !== false ? 'Active' : 'Inactive');
                        const joinDate = emp.jobDetails?.joiningDate || emp.joiningDate || emp.createdAt;
                        const manager = emp.jobDetails?.reportingManager || 'Management';

                        return (
                          <tr key={emp._id}>
                            <td>
                              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#2563eb', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem', flexShrink: 0, boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                                {getInitials(emp.firstName, emp.lastName, emp.email)}
                              </div>
                            </td>
                            <td>
                              <strong style={{ color: '#0f172a' }}>{name}</strong>
                            </td>
                            <td>
                              {/* Non-clickable Employee ID Plain Text Badge */}
                              <span className="gem-id-badge">
                                <span>🪪</span>
                                <span>{code}</span>
                              </span>
                            </td>
                            <td><span style={{ color: '#475569' }}>{email}</span></td>
                            <td><span style={{ color: '#475569' }}>{phone}</span></td>
                            <td><strong>{dept}</strong></td>
                            <td>{desig}</td>
                            <td>{formatDate(joinDate)}</td>
                            <td><span className="gem-badge" style={{ background: '#f1f5f9', color: '#334155' }}>{type}</span></td>
                            <td>
                              <span className={`gem-badge ${st === 'Active' ? 'gem-badge-active' : st === 'Probation' ? 'gem-badge-probation' : st === 'Notice Period' ? 'gem-badge-notice' : 'gem-badge-terminated'}`}>
                                {st}
                              </span>
                            </td>
                            <td><span style={{ color: '#64748b', fontSize: '0.78rem' }}>{manager}</span></td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.3rem', justifyContent: 'center', flexWrap: 'nowrap' }}>
                                <button className="gem-action-btn" title="View 360° Profile" onClick={() => handleOpen360(emp)}>
                                  👁️ 360 View
                                </button>
                                <button className="gem-action-btn" title="View Corporate ID Card" onClick={() => handleViewEmployeeIdCard(emp)}>
                                  🪪 ID Card
                                </button>
                                {(isSuperAdmin || emp.role !== 'super_admin') && (
                                  <button className="gem-action-btn" title="Edit Employee" onClick={() => handleOpenEdit(emp)}>
                                    ✏️ Edit
                                  </button>
                                )}
                                {(isSuperAdmin || emp.role !== 'super_admin') && (
                                  <button className="gem-action-btn" title="Transfer Department" onClick={() => handleOpenTransfer(emp)}>
                                    🔄 Transfer
                                  </button>
                                )}
                                {(isSuperAdmin || emp.role !== 'super_admin') && (
                                  <button className="gem-action-btn" title="Exit / Termination" onClick={() => handleOpenExit(emp)}>
                                    🚪 Exit
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={12}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">👥</span>
                            <strong style={{ color: '#0f172a' }}>No matching employees found</strong>
                            <span>Try adjusting your search criteria or filters.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 3: EMPLOYEE ONBOARDING PIPELINE
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'onboarding' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Employee Onboarding Pipeline</h3>
                <p>Track candidate conversion, documentation verification, and orientation progress</p>
              </div>
            </div>

            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Employee / Candidate</th>
                      <th>Department</th>
                      <th>Joining Date</th>
                      <th>Checklist Progress</th>
                      <th>Stage</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {onboardings.length > 0 ? (
                      onboardings.map((ob) => {
                        const totalItems = ob.checklist?.length || 0;
                        const completedItems = ob.checklist?.filter((c) => c.status === 'Completed' || c.isCompleted).length || 0;
                        const pct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

                        return (
                          <tr key={ob._id}>
                            <td>
                              <strong>{ob.employee?.firstName} {ob.employee?.lastName || ob.candidateName || 'Candidate'}</strong>
                              <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{ob.employee?.email || ob.candidateEmail}</div>
                            </td>
                            <td>{ob.department || 'HR'}</td>
                            <td>{formatDate(ob.joiningDate)}</td>
                            <td>
                              <div style={{ minWidth: '140px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                                  <span>{completedItems}/{totalItems} items</span>
                                  <strong>{pct}%</strong>
                                </div>
                                <div className="gem-progress-track">
                                  <div className="gem-progress-fill" style={{ width: `${pct}%` }}></div>
                                </div>
                              </div>
                            </td>
                            <td><span className="gem-badge gem-badge-code">{ob.currentStage || 'Orientation'}</span></td>
                            <td>
                              <span className={`gem-badge ${ob.status === 'Completed' ? 'gem-badge-active' : 'gem-badge-probation'}`}>
                                {ob.status || 'In Progress'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                className="gem-action-btn"
                                onClick={async () => {
                                  try {
                                    await apiClient.post(`/onboarding/${ob._id}/complete`);
                                    setSuccess('Onboarding completed and candidate formally active.');
                                    fetchAllData();
                                  } catch (err) {
                                    setError('Failed to mark onboarding complete.');
                                  }
                                }}
                              >
                                Mark Complete
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">🚀</span>
                            <strong style={{ color: '#0f172a' }}>No onboarding records currently pending</strong>
                            <span>New joiners will appear here automatically when created or offered.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 4: CORPORATE ID CARDS MANAGEMENT (Complete System)
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'idcards' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Corporate Employee ID Card Management Center</h3>
                <p>Generate, customize, edit, reissue, print, and download official company identification badges</p>
              </div>
              <button className="gem-btn-primary" onClick={() => handleOpenGenerateId()}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                + Generate New ID Card
              </button>
            </div>

            {/* A. ID Card Dashboard (Compact KPIs backed by real MongoDB CorporateIdCards) */}
            <div className="gem-kpi-grid">
              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Total Generated Cards</span>
                  <span className="gem-kpi-value">{idCardStats.totalCards}</span>
                  <span className="gem-kpi-sub">Total issued records</span>
                </div>
                <div className="gem-kpi-icon gem-icon-blue">🪪</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Active ID Cards</span>
                  <span className="gem-kpi-value" style={{ color: '#059669' }}>{idCardStats.activeCards}</span>
                  <span className="gem-kpi-sub">In active circulation</span>
                </div>
                <div className="gem-kpi-icon gem-icon-green">🟢</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Pending Cards</span>
                  <span className="gem-kpi-value" style={{ color: '#d97706' }}>{idCardStats.pendingCards}</span>
                  <span className="gem-kpi-sub">Drafted / awaiting print</span>
                </div>
                <div className="gem-kpi-icon gem-icon-amber">⏳</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Reissued Cards</span>
                  <span className="gem-kpi-value" style={{ color: '#7e22ce' }}>{idCardStats.reissuedCards}</span>
                  <span className="gem-kpi-sub">Replacements issued</span>
                </div>
                <div className="gem-kpi-icon gem-icon-purple">🔄</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Deactivated Cards</span>
                  <span className="gem-kpi-value" style={{ color: '#64748b' }}>{idCardStats.deactivatedCards}</span>
                  <span className="gem-kpi-sub">Exited / revoked</span>
                </div>
                <div className="gem-kpi-icon gem-icon-rose">🚫</div>
              </div>

              <div className="gem-kpi-card">
                <div className="gem-kpi-info">
                  <span className="gem-kpi-label">Expired Badges</span>
                  <span className="gem-kpi-value" style={{ color: '#b91c1c' }}>{idCardStats.expiredCards}</span>
                  <span className="gem-kpi-sub">Past validity period</span>
                </div>
                <div className="gem-kpi-icon gem-icon-rose">⚠️</div>
              </div>
            </div>

            {/* B. ID Card Directory Filters Toolbar */}
            <div className="gem-filter-bar">
              <input
                type="text"
                placeholder="Search by Employee Name, ID, or Card #..."
                className="gem-search-input"
                value={idCardSearch}
                onChange={(e) => setIdCardSearch(e.target.value)}
              />
              <select className="gem-select" value={idCardFilterDept} onChange={(e) => setIdCardFilterDept(e.target.value)}>
                <option value="All">All Departments</option>
                {departmentList.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select className="gem-select" value={idCardFilterStatus} onChange={(e) => setIdCardFilterStatus(e.target.value)}>
                <option value="All">All Card Statuses</option>
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Reissued">Reissued</option>
                <option value="Deactivated">Deactivated</option>
                <option value="Expired">Expired</option>
              </select>
              <select className="gem-select" value={idCardFilterYear} onChange={(e) => setIdCardFilterYear(e.target.value)}>
                <option value="All">All Issue Years</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
              </select>
            </div>

            {/* C. ID Card Directory Table */}
            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Photo</th>
                      <th>Employee Name</th>
                      <th>Employee ID</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Card Number</th>
                      <th>Issue Date</th>
                      <th>Card Status</th>
                      <th>Last Updated</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIdCards.length > 0 ? (
                      filteredIdCards.map((c) => {
                        const empObj = employees.find((e) => e._id === (c.employee?._id || c.employee)) || c.employee;
                        return (
                          <tr key={c._id}>
                            <td>
                              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#2563eb', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem', flexShrink: 0 }}>
                                {getInitials(c.employeeName?.split(' ')[0], c.employeeName?.split(' ')[1], c.employeeEmail)}
                              </div>
                            </td>
                            <td>
                              <strong style={{ color: '#0f172a' }}>{c.employeeName}</strong>
                              <div style={{ fontSize: '0.74rem', color: '#64748b' }}>v{c.version || 1} &bull; {c.cardTheme || 'classic'}</div>
                            </td>
                            <td>
                              {/* Clickable Employee ID -> Opens 360° Profile */}
                              <button
                                type="button"
                                className="gem-clickable-id"
                                title="Click to view 360° Employee Profile"
                                onClick={() => empObj && handleOpen360(empObj)}
                              >
                                <span>🪪</span>
                                <span>{c.employeeId}</span>
                              </button>
                            </td>
                            <td><strong>{c.department}</strong></td>
                            <td>{c.designation}</td>
                            <td>
                              <span className="gem-badge gem-badge-code" style={{ fontWeight: 700 }}>
                                {c.cardNumber}
                              </span>
                            </td>
                            <td>{formatDate(c.issueDate)}</td>
                            <td>
                              <span className={`gem-badge ${c.cardStatus === 'Active' ? 'gem-badge-card-active' : c.cardStatus === 'Reissued' ? 'gem-badge-card-reissued' : c.cardStatus === 'Pending' ? 'gem-badge-card-pending' : c.cardStatus === 'Expired' ? 'gem-badge-card-expired' : 'gem-badge-card-deactivated'}`}>
                                {c.cardStatus}
                              </span>
                            </td>
                            <td>{formatDate(c.updatedAt || c.issueDate)}</td>
                            <td>
                              <div className="gem-idcard-actions-cell">
                                <button className="gem-action-btn" title="Live Preview" onClick={() => handleOpenCardPreview(c)}>
                                  👁️ Preview
                                </button>
                                <button className="gem-action-btn" title="Edit Card" onClick={() => handleOpenEditCard(c)}>
                                  ✏️ Edit
                                </button>
                                <button className="gem-action-btn" title="Download PDF" onClick={() => handleDownloadIdCardPDF(c)}>
                                  📥 PDF
                                </button>
                                <button className="gem-action-btn" title="Print Badge" onClick={() => handlePrintCardDirect(c)}>
                                  🖨️ Print
                                </button>
                                {c.cardStatus !== 'Deactivated' && (
                                  <>
                                    <button className="gem-action-btn" title="Reissue Card" onClick={() => handleOpenReissueCard(c)}>
                                      🔄 Reissue
                                    </button>
                                    <button className="gem-action-btn" title="Deactivate Card" style={{ color: '#b91c1c' }} onClick={() => handleOpenDeactivateCard(c)}>
                                      🚫 Deactivate
                                    </button>
                                  </>
                                )}
                                <button className="gem-action-btn" title="View Audit History" onClick={() => handleOpenCardHistory(c)}>
                                  ⏱️ History
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={10}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">🪪</span>
                            <strong style={{ color: '#0f172a' }}>No corporate ID cards found</strong>
                            <span>Click "+ Generate New ID Card" above to issue employee badges to your team.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 5: OFFER LETTERS MANAGEMENT
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'offerletters' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Corporate Offer Letters Management</h3>
                <p>Generate, issue, and convert offer letters for upcoming employees</p>
              </div>
              <button className="gem-btn-primary" onClick={() => setShowOfferModal(true)}>
                + Create New Offer Letter
              </button>
            </div>

            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Offer #</th>
                      <th>Candidate</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Salary Offered</th>
                      <th>Joining Date</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offerLetters.length > 0 ? (
                      offerLetters.map((off) => (
                        <tr key={off._id}>
                          <td><span className="gem-badge gem-badge-code">{off.offerNumber || 'OFF-DRAFT'}</span></td>
                          <td>
                            <strong>{off.candidateName}</strong>
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{off.candidateEmail}</div>
                          </td>
                          <td>{off.department}</td>
                          <td>{off.designation}</td>
                          <td><strong>{formatCurrency(off.salaryOffered || off.ctc)}</strong></td>
                          <td>{formatDate(off.joiningDate)}</td>
                          <td>
                            <span className={`gem-badge ${off.status === 'Accepted' ? 'gem-badge-active' : off.status === 'Sent' ? 'gem-badge-probation' : 'gem-badge-code'}`}>
                              {off.status || 'Draft'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center' }}>
                              <button
                                className="gem-action-btn"
                                onClick={() => {
                                  setSelectedOffer(off);
                                  setShowOfferPreview(true);
                                }}
                              >
                                👁️ Preview &amp; Print
                              </button>
                              {off.status === 'Draft' && (
                                <button
                                  className="gem-action-btn"
                                  onClick={async () => {
                                    try {
                                      await apiClient.post(`/recruitment/offer-letters/${off._id}/send`);
                                      setSuccess('Offer letter marked as sent.');
                                      fetchAllData();
                                    } catch {
                                      setError('Failed to send offer.');
                                    }
                                  }}
                                >
                                  📤 Send
                                </button>
                              )}
                              {off.status === 'Accepted' && (
                                <button
                                  className="gem-action-btn"
                                  style={{ background: '#ecfdf5', color: '#059669', borderColor: '#a7f3d0' }}
                                  onClick={async () => {
                                    try {
                                      await apiClient.post(`/recruitment/offer-letters/${off._id}/convert-employee`);
                                      setSuccess('Candidate converted to full employee!');
                                      fetchAllData();
                                    } catch {
                                      setError('Conversion failed.');
                                    }
                                  }}
                                >
                                  ✨ Convert to Employee
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">📜</span>
                            <strong style={{ color: '#0f172a' }}>No offer letters found</strong>
                            <span>Click "+ Create New Offer Letter" to issue formal candidate proposals.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 6: EXPERIENCE LETTERS MANAGEMENT
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'experienceletters' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Corporate Experience &amp; Relieving Letters</h3>
                <p>Generate formal experience certificates with verified employment duration</p>
              </div>
              <button className="gem-btn-primary" onClick={() => setShowExpModal(true)}>
                + Generate Experience Letter
              </button>
            </div>

            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Letter #</th>
                      <th>Employee Name</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Tenure Duration</th>
                      <th>Relieving Date</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {experienceLetters.length > 0 ? (
                      experienceLetters.map((exp) => (
                        <tr key={exp._id}>
                          <td><span className="gem-badge gem-badge-code">{exp.letterNumber || 'EXP-1001'}</span></td>
                          <td><strong>{exp.employeeName}</strong></td>
                          <td>{exp.department}</td>
                          <td>{exp.designation}</td>
                          <td>{exp.employmentDuration || 'Verified Tenure'}</td>
                          <td>{formatDate(exp.relievingDate)}</td>
                          <td>
                            <span className={`gem-badge ${exp.status === 'Issued' ? 'gem-badge-active' : 'gem-badge-code'}`}>
                              {exp.status || 'Issued'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              className="gem-action-btn"
                              onClick={() => {
                                setSelectedExpLetter(exp);
                                setShowExpPreview(true);
                              }}
                            >
                              👁️ View &amp; Print Letterhead
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">🎓</span>
                            <strong style={{ color: '#0f172a' }}>No experience letters recorded</strong>
                            <span>Issue verified tenure certificates for past and relieved employees.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 7: RECOMMENDATION LETTERS MANAGEMENT
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'recommendationletters' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Executive Recommendation Letters</h3>
                <p>Issue high-trust endorsement letters highlighting employee achievements and strengths</p>
              </div>
              <button className="gem-btn-primary" onClick={() => setShowRecModal(true)}>
                + Draft Recommendation Letter
              </button>
            </div>

            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Letter #</th>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Purpose</th>
                      <th>Signatory</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recommendationLetters.length > 0 ? (
                      recommendationLetters.map((rec) => (
                        <tr key={rec._id}>
                          <td><span className="gem-badge gem-badge-code">{rec.letterNumber || 'REC-1001'}</span></td>
                          <td><strong>{rec.employeeName}</strong></td>
                          <td>{rec.department}</td>
                          <td>{rec.designation}</td>
                          <td>{rec.recommendationPurpose || 'Career Advancement'}</td>
                          <td>{rec.authorizedSignatory}</td>
                          <td>
                            <span className={`gem-badge ${rec.status === 'Issued' ? 'gem-badge-active' : 'gem-badge-probation'}`}>
                              {rec.status || 'Draft'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center' }}>
                              <button
                                className="gem-action-btn"
                                onClick={() => {
                                  setSelectedRecLetter(rec);
                                  setShowRecPreview(true);
                                }}
                              >
                                👁️ View &amp; Print
                              </button>
                              {rec.status === 'Draft' && (
                                <button className="gem-action-btn" onClick={() => handleIssueRecommendation(rec._id)}>
                                  🎖️ Formally Issue
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">🌟</span>
                            <strong style={{ color: '#0f172a' }}>No recommendation letters issued</strong>
                            <span>Create high-impact letters for distinguished team members.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 8: TERMINATION & EXIT MANAGEMENT
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'termination' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Termination &amp; Offboarding Control Center</h3>
                <p>Governed clearance checklists and audit-safe resignation handling (Zero hard delete)</p>
              </div>
            </div>

            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Relieving Date</th>
                      <th>IT Clearance</th>
                      <th>Finance Clearance</th>
                      <th>HR Clearance</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.filter((e) => ['Notice Period', 'Terminated', 'Exited'].includes(e.employmentStatus)).length > 0 ? (
                      employees
                        .filter((e) => ['Notice Period', 'Terminated', 'Exited'].includes(e.employmentStatus))
                        .map((emp) => {
                          const clearanceRec = (analytics?.pendingClearances || []).find(
                            (r) => String(r.user?._id || r.user) === String(emp._id)
                          );
                          const checklist = clearanceRec?.clearanceChecklist || {};
                          const itStatus = checklist.companyAssets?.status || (emp.employmentStatus === 'Terminated' || emp.employmentStatus === 'Exited' ? 'Cleared' : 'Pending');
                          const finStatus = checklist.finance?.status || (emp.employmentStatus === 'Terminated' || emp.employmentStatus === 'Exited' ? 'Cleared' : 'Pending');
                          const hrStatus = checklist.documents?.status || (emp.employmentStatus === 'Terminated' || emp.employmentStatus === 'Exited' ? 'Cleared' : 'Pending');
                          const badgeCls = (st) => (st === 'Completed' || st === 'Cleared' ? 'gem-badge-active' : 'gem-badge-notice');
                          return (
                            <tr key={emp._id}>
                              <td>
                                <strong>{emp.personalInfo?.fullName || `${emp.firstName} ${emp.lastName}`}</strong>
                                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{emp.email}</div>
                              </td>
                              <td>{emp.jobDetails?.department || emp.department}</td>
                              <td>{formatDate(clearanceRec?.approvedLastWorkingDay || clearanceRec?.proposedLastWorkingDay || emp.exitDate || emp.terminationDate || emp.jobDetails?.relievingDate)}</td>
                              <td><span className={`gem-badge ${badgeCls(itStatus)}`}>{itStatus}</span></td>
                              <td><span className={`gem-badge ${badgeCls(finStatus)}`}>{finStatus}</span></td>
                              <td><span className={`gem-badge ${badgeCls(hrStatus)}`}>{hrStatus}</span></td>
                              <td>
                                <span className={`gem-badge ${emp.employmentStatus === 'Notice Period' ? 'gem-badge-notice' : 'gem-badge-terminated'}`}>
                                  {emp.employmentStatus}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button className="gem-action-btn" onClick={() => handleOpenClearance(emp)}>
                                  📋 Update Clearances
                                </button>
                              </td>
                            </tr>
                          );
                        })
                    ) : (
                      <tr>
                        <td colSpan={8}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">🚪</span>
                            <strong style={{ color: '#0f172a' }}>No employees currently in notice or exit stage</strong>
                            <span>Initiate exit workflows safely from the All Employees directory.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 9: EMPLOYEE DOCUMENTS REPOSITORY
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'documents' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Centralized Company Employee Documents</h3>
                <p>Secure repository for contracts, identification proofs, certifications, and compliance</p>
              </div>
              <button
                type="button"
                className="gem-btn-primary"
                onClick={handleOpenDocModal}
              >
                + Upload Document
              </button>
            </div>

            <div className="gem-table-container">
              <div className="gem-table-scroll">
                <table className="gem-table">
                  <thead>
                    <tr>
                      <th>Document Title</th>
                      <th>Category</th>
                      <th>Associated Employee</th>
                      <th>Upload Date</th>
                      <th>File Format</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.length > 0 ? (
                      documents.map((doc) => {
                        const empOwner = doc.owner || doc.employee;
                        const ownerLabel = empOwner?.firstName
                          ? `${empOwner.firstName} ${empOwner.lastName || ''}`.trim()
                          : empOwner?.email || 'Company Wide';
                        const formatExt = doc.mimeType?.includes('/')
                          ? doc.mimeType.split('/')[1].toUpperCase().replace('VND.OPENXMLFORMATS-OFFICEDOCUMENT.WORDPROCESSINGML.DOCUMENT', 'DOCX')
                          : 'FILE';
                        const sizeLabel = doc.size
                          ? doc.size < 1024 * 1024
                            ? `${Math.max(1, Math.round(doc.size / 1024))} KB`
                            : `${(doc.size / (1024 * 1024)).toFixed(1)} MB`
                          : '';

                        return (
                          <tr key={doc._id}>
                            <td>
                              <strong>{doc.name || doc.title}</strong>
                              {doc.documentType && (
                                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{doc.documentType}</div>
                              )}
                            </td>
                            <td><span className="gem-badge gem-badge-code">{doc.category || doc.documentType || 'Corporate Document'}</span></td>
                            <td>{ownerLabel}</td>
                            <td>{formatDate(doc.createdAt)}</td>
                            <td>
                              <span className="gem-badge" style={{ background: '#f1f5f9', color: '#334155' }}>
                                {formatExt}{sizeLabel ? ` • ${sizeLabel}` : ''}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <div style={{ display: 'inline-flex', gap: '0.35rem', justifyContent: 'center' }}>
                                <button
                                  type="button"
                                  className="gem-action-btn"
                                  onClick={() => handleDownloadOrViewDoc(doc, false)}
                                  title="Preview Document"
                                >
                                  👁️ View
                                </button>
                                <button
                                  type="button"
                                  className="gem-action-btn"
                                  onClick={() => handleDownloadOrViewDoc(doc, true)}
                                  title="Download Document"
                                >
                                  📥 Download
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6}>
                          <div className="gem-empty-state">
                            <span className="gem-empty-icon">📁</span>
                            <strong style={{ color: '#0f172a' }}>No employee documents uploaded yet</strong>
                            <span>Upload identity proofs, contracts, and educational certificates securely.</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 10: ACTIVITY & AUDIT HISTORY
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'activity' && (
          <div className="gem-pane">
            <div className="gem-pane-header">
              <div>
                <h3>Workforce Audit Trail &amp; Activity History</h3>
                <p>Complete historical log of department transfers, designations, and lifecycle changes</p>
              </div>
            </div>

            {analytics?.recentActivities && analytics.recentActivities.length > 0 ? (
              <div className="gem-timeline" style={{ padding: '1rem 0 1rem 2rem' }}>
                {analytics.recentActivities.map((act) => (
                  <div key={act._id} className="gem-timeline-item">
                    <div className="gem-timeline-dot"></div>
                    <span className="gem-timeline-time">{formatDate(act.createdAt)}</span>
                    <span className="gem-timeline-text">
                      <strong>{act.employee?.firstName} {act.employee?.lastName}</strong> — {act.changeType}
                      {act.fromDepartment && act.toDepartment && ` from ${act.fromDepartment} to ${act.toDepartment}`}
                      {act.fromDesignation && act.toDesignation && ` (${act.fromDesignation} → ${act.toDesignation})`}
                    </span>
                    <span className="gem-timeline-sub">
                      Reason: {act.reason || 'Management approval'} &bull; Effective: {formatDate(act.effectiveDate)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="gem-empty-state">
                <span className="gem-empty-icon">⏱️</span>
                <strong style={{ color: '#0f172a' }}>No activity logs recorded</strong>
                <span>All future department transfers and designation updates will be audited here.</span>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: GENERATE NEW CORPORATE ID CARD
            ══════════════════════════════════════════════════════════ */}
        {showGenerateIdModal && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card gem-modal-card-lg">
              <div className="gem-modal-header">
                <h3>Generate Official Corporate ID Card</h3>
                <button className="gem-modal-close" onClick={() => setShowGenerateIdModal(false)}>✕</button>
              </div>
              <form onSubmit={handleGenerateIdSubmit}>
                <div className="gem-modal-body">
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Select Employee *</label>
                      <select
                        required
                        className="gem-form-select"
                        value={generateIdForm.employeeId}
                        onChange={(e) => {
                          const emp = employees.find((x) => x._id === e.target.value);
                          if (emp) {
                            setSelectedEmp(emp);
                            setGenerateIdForm({
                              ...generateIdForm,
                              employeeId: emp._id,
                              bloodGroup: emp.personalInfo?.bloodGroup || 'O+',
                              emergencyContact: emp.personalInfo?.emergencyContactNumber || emp.phone || '',
                            });
                          }
                        }}
                      >
                        <option value="">Select Employee...</option>
                        {employees.map((e) => (
                          <option key={e._id} value={e._id}>
                            {e.personalInfo?.fullName || `${e.firstName} ${e.lastName}`} ({e.jobDetails?.employeeId || 'ID'}) - {e.jobDetails?.department || e.department}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="gem-form-group">
                      <label>Card Number (Auto-Generated or Custom) *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={generateIdForm.cardNumber}
                        onChange={(e) => setGenerateIdForm({ ...generateIdForm, cardNumber: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Blood Group</label>
                      <select
                        className="gem-form-select"
                        value={generateIdForm.bloodGroup}
                        onChange={(e) => setGenerateIdForm({ ...generateIdForm, bloodGroup: e.target.value })}
                      >
                        <option value="O+">O+</option>
                        <option value="A+">A+</option>
                        <option value="B+">B+</option>
                        <option value="AB+">AB+</option>
                        <option value="O-">O-</option>
                        <option value="A-">A-</option>
                        <option value="B-">B-</option>
                        <option value="AB-">AB-</option>
                      </select>
                    </div>

                    <div className="gem-form-group">
                      <label>Emergency Contact Number</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={generateIdForm.emergencyContact}
                        onChange={(e) => setGenerateIdForm({ ...generateIdForm, emergencyContact: e.target.value })}
                        placeholder="+91 98765 43210"
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Card Theme Style</label>
                      <select
                        className="gem-form-select"
                        value={generateIdForm.cardTheme}
                        onChange={(e) => setGenerateIdForm({ ...generateIdForm, cardTheme: e.target.value })}
                      >
                        <option value="classic-blue">Classic Corporate Blue</option>
                        <option value="executive-dark">Executive Dark Navy</option>
                        <option value="modern-emerald">Modern Emerald Green</option>
                      </select>
                    </div>

                    <div className="gem-form-group">
                      <label>Card Validity Expiration</label>
                      <input
                        type="date"
                        className="gem-form-input"
                        value={generateIdForm.validUntil}
                        onChange={(e) => setGenerateIdForm({ ...generateIdForm, validUntil: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-group">
                    <label>Administrative Notes</label>
                    <input
                      type="text"
                      className="gem-form-input"
                      value={generateIdForm.notes}
                      onChange={(e) => setGenerateIdForm({ ...generateIdForm, notes: e.target.value })}
                      placeholder="e.g. Standard issue badge on confirmation"
                    />
                  </div>

                  {/* Live Card Preview Box */}
                  {selectedEmp && (
                    <div style={{ marginTop: '1rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a', fontSize: '0.88rem' }}>Live Card Preview:</h4>
                      <div className={`gem-idcard-wrap ${generateIdForm.cardTheme === 'executive-dark' ? 'gem-idcard-theme-dark' : generateIdForm.cardTheme === 'modern-emerald' ? 'gem-idcard-theme-emerald' : 'gem-idcard-theme-classic'}`} style={{ padding: '0.5rem 0' }}>
                        <div className="gem-idcard-box" style={{ width: '280px', height: '420px' }}>
                          <div className="gem-idcard-header">
                            <div className="gem-idcard-logo-container">
                              <img
                                src="/aasha-logo-new.jpg"
                                alt="AASHA SM TECHNOLOGIES"
                                className="gem-idcard-logo"
                                onError={(e) => { e.target.src = '/aasha-logo-admin.jpg'; }}
                              />
                            </div>
                            <h4>AASHA SM TECHNOLOGIES</h4>
                            <p>ENTERPRISE ID BADGE</p>
                          </div>
                          <div className="gem-idcard-avatar-wrap">
                            <div className="gem-idcard-avatar">
                              {getInitials(selectedEmp.firstName, selectedEmp.lastName, selectedEmp.email)}
                            </div>
                          </div>
                          <div className="gem-idcard-body">
                            <div className="gem-idcard-empname" style={{ fontSize: '1rem' }}>
                              {selectedEmp.personalInfo?.fullName || `${selectedEmp.firstName} ${selectedEmp.lastName}`}
                            </div>
                            <div className="gem-idcard-empdesig" style={{ fontSize: '0.75rem' }}>
                              {selectedEmp.jobDetails?.designation || selectedEmp.designation}
                            </div>
                            <div className="gem-idcard-details" style={{ fontSize: '0.72rem', marginTop: '0.5rem' }}>
                              <div className="gem-idcard-details-row"><span>ID:</span><strong>{selectedEmp.jobDetails?.employeeId || 'ID'}</strong></div>
                              <div className="gem-idcard-details-row"><span>Dept:</span><strong>{selectedEmp.jobDetails?.department || selectedEmp.department}</strong></div>
                              <div className="gem-idcard-details-row"><span>Blood:</span><strong>{generateIdForm.bloodGroup}</strong></div>
                              <div className="gem-idcard-details-row"><span>Card #:</span><strong>{generateIdForm.cardNumber}</strong></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowGenerateIdModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Generate &amp; Save ID Card</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: EDIT CORPORATE ID CARD
            ══════════════════════════════════════════════════════════ */}
        {showEditIdModal && selectedCard && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Edit Corporate ID Card: {selectedCard.cardNumber}</h3>
                <button className="gem-modal-close" onClick={() => setShowEditIdModal(false)}>✕</button>
              </div>
              <form onSubmit={handleEditIdSubmit}>
                <div className="gem-modal-body">
                  <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0 }}>
                    Editing card presentation for <strong>{selectedCard.employeeName}</strong> ({selectedCard.employeeId}). Permanent Employee ID is locked and preserved.
                  </p>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Blood Group</label>
                      <select
                        className="gem-form-select"
                        value={editIdForm.bloodGroup}
                        onChange={(e) => setEditIdForm({ ...editIdForm, bloodGroup: e.target.value })}
                      >
                        <option value="O+">O+</option>
                        <option value="A+">A+</option>
                        <option value="B+">B+</option>
                        <option value="AB+">AB+</option>
                        <option value="O-">O-</option>
                        <option value="A-">A-</option>
                        <option value="B-">B-</option>
                        <option value="AB-">AB-</option>
                      </select>
                    </div>

                    <div className="gem-form-group">
                      <label>Emergency Contact</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={editIdForm.emergencyContact}
                        onChange={(e) => setEditIdForm({ ...editIdForm, emergencyContact: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Card Theme</label>
                      <select
                        className="gem-form-select"
                        value={editIdForm.cardTheme}
                        onChange={(e) => setEditIdForm({ ...editIdForm, cardTheme: e.target.value })}
                      >
                        <option value="classic-blue">Classic Corporate Blue</option>
                        <option value="executive-dark">Executive Dark Navy</option>
                        <option value="modern-emerald">Modern Emerald Green</option>
                      </select>
                    </div>

                    <div className="gem-form-group">
                      <label>Status</label>
                      <select
                        className="gem-form-select"
                        value={editIdForm.cardStatus}
                        onChange={(e) => setEditIdForm({ ...editIdForm, cardStatus: e.target.value })}
                      >
                        <option value="Active">Active</option>
                        <option value="Pending">Pending</option>
                        <option value="Reissued">Reissued</option>
                        <option value="Deactivated">Deactivated</option>
                        <option value="Expired">Expired</option>
                      </select>
                    </div>
                  </div>

                  <div className="gem-form-group">
                    <label>Valid Until Date</label>
                    <input
                      type="date"
                      className="gem-form-input"
                      value={editIdForm.validUntil}
                      onChange={(e) => setEditIdForm({ ...editIdForm, validUntil: e.target.value })}
                    />
                  </div>

                  <div className="gem-form-group">
                    <label>Reason for Modification</label>
                    <input
                      type="text"
                      className="gem-form-input"
                      value={editIdForm.editReason}
                      onChange={(e) => setEditIdForm({ ...editIdForm, editReason: e.target.value })}
                      placeholder="e.g. Updated emergency contact information"
                    />
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowEditIdModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Save Card Updates</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: REISSUE CORPORATE ID CARD
            ══════════════════════════════════════════════════════════ */}
        {showReissueIdModal && selectedCard && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Reissue ID Card &bull; {selectedCard.employeeName}</h3>
                <button className="gem-modal-close" onClick={() => setShowReissueIdModal(false)}>✕</button>
              </div>
              <form onSubmit={handleReissueIdSubmit}>
                <div className="gem-modal-body">
                  <div className="dept-alert dept-alert-warning" style={{ margin: 0 }}>
                    Notice: Reissuing will generate a new card number, advance the version counter (currently v{selectedCard.version || 1}), and record the full audit trail.
                  </div>

                  <div className="gem-form-group">
                    <label>Reissue Reason *</label>
                    <select
                      required
                      className="gem-form-select"
                      value={reissueIdForm.reason}
                      onChange={(e) => setReissueIdForm({ ...reissueIdForm, reason: e.target.value })}
                    >
                      <option value="Lost Card">Lost / Stolen Card</option>
                      <option value="Damaged Card">Damaged / Defaced Card</option>
                      <option value="Photo Update">Photo / Appearance Update</option>
                      <option value="Role Promotion">Promotion / Title Change</option>
                      <option value="Card Expired">Card Validity Expired</option>
                      <option value="Administrative Reissue">Administrative Reissue</option>
                    </select>
                  </div>

                  <div className="gem-form-group">
                    <label>Card Theme</label>
                    <select
                      className="gem-form-select"
                      value={reissueIdForm.newCardTheme}
                      onChange={(e) => setReissueIdForm({ ...reissueIdForm, newCardTheme: e.target.value })}
                    >
                      <option value="classic-blue">Classic Corporate Blue</option>
                      <option value="executive-dark">Executive Dark Navy</option>
                      <option value="modern-emerald">Modern Emerald Green</option>
                    </select>
                  </div>

                  <div className="gem-form-group">
                    <label>Reissue Notes &amp; Justification</label>
                    <textarea
                      rows={3}
                      className="gem-form-textarea"
                      value={reissueIdForm.notes}
                      onChange={(e) => setReissueIdForm({ ...reissueIdForm, notes: e.target.value })}
                      placeholder="e.g. Employee reported badge lost during transit. Fee deducted."
                    />
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowReissueIdModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Confirm Reissue</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: DEACTIVATE CORPORATE ID CARD
            ══════════════════════════════════════════════════════════ */}
        {showDeactivateIdModal && selectedCard && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Deactivate ID Card &bull; {selectedCard.cardNumber}</h3>
                <button className="gem-modal-close" onClick={() => setShowDeactivateIdModal(false)}>✕</button>
              </div>
              <form onSubmit={handleDeactivateIdSubmit}>
                <div className="gem-modal-body">
                  <div className="dept-alert dept-alert-error" style={{ margin: 0 }}>
                    Caution: Deactivating will mark this card inactive. The record will be preserved for organizational compliance and audit trails.
                  </div>

                  <div className="gem-form-group">
                    <label>Deactivation Reason *</label>
                    <select
                      required
                      className="gem-form-select"
                      value={deactivateIdForm.deactivationReason}
                      onChange={(e) => setDeactivateIdForm({ ...deactivateIdForm, deactivationReason: e.target.value })}
                    >
                      <option value="Employee Resignation / Exit">Employee Resignation / Exit</option>
                      <option value="Employee Terminated">Employee Terminated</option>
                      <option value="Card Reported Lost">Card Reported Lost / Stolen</option>
                      <option value="Security Revocation">Administrative Security Revocation</option>
                      <option value="Replaced by New Version">Replaced by New Version</option>
                    </select>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowDeactivateIdModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-danger">Deactivate Card</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: VIEW ID CARD AUDIT HISTORY
            ══════════════════════════════════════════════════════════ */}
        {showCardHistoryModal && selectedCard && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>ID Card Audit History &bull; {selectedCard.cardNumber}</h3>
                <button className="gem-modal-close" onClick={() => setShowCardHistoryModal(false)}>✕</button>
              </div>
              <div className="gem-modal-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0', marginBottom: '0.75rem' }}>
                  <div>
                    <strong>{selectedCard.employeeName}</strong> &bull; {selectedCard.employeeId}
                  </div>
                  <span className="gem-badge gem-badge-code">Version {cardHistoryData?.version || selectedCard.version || 1}</span>
                </div>

                <div className="gem-card-history-list">
                  {(cardHistoryData?.history || selectedCard.history || []).length > 0 ? (
                    (cardHistoryData?.history || selectedCard.history || []).map((h, i) => (
                      <div key={h._id || i} className="gem-card-history-item">
                        <div className="gem-card-history-header">
                          <span className="gem-card-history-title">
                            {h.action === 'GENERATED' ? '✨ Card Generated' : h.action === 'REISSUED' ? '🔄 Card Reissued' : h.action === 'DEACTIVATED' ? '🚫 Card Deactivated' : '✏️ Card Updated'}
                          </span>
                          <span className="gem-card-history-time">{formatDate(h.changedAt)}</span>
                        </div>
                        <div className="gem-card-history-body">
                          <div><strong>Reason:</strong> {h.reason || 'Administrative action'}</div>
                          {h.previousStatus && h.newStatus && (
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                              Status: {h.previousStatus} → <strong>{h.newStatus}</strong>
                            </div>
                          )}
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            Authorized by: {h.changedByName || 'Administration'}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No historical events recorded for this card.</p>
                  )}
                </div>
              </div>
              <div className="gem-modal-footer">
                <button type="button" className="gem-btn-primary" onClick={() => setShowCardHistoryModal(false)}>Close History</button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: DEDICATED ID CARD PREVIEW (Front & Back + Print + PDF)
            ══════════════════════════════════════════════════════════ */}
        {showCardPreviewModal && selectedCard && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card gem-modal-card-lg">
              <div className="gem-modal-header gem-no-print">
                <h3>Corporate ID Card Preview &bull; {selectedCard.cardNumber}</h3>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="gem-btn-secondary" onClick={() => handleDownloadIdCardPDF(selectedCard)}>
                    📥 Download PDF
                  </button>
                  <button className="gem-btn-primary" onClick={() => window.print()}>
                    🖨️ Print Badge
                  </button>
                  <button className="gem-modal-close" onClick={() => setShowCardPreviewModal(false)}>✕</button>
                </div>
              </div>
              <div className="gem-modal-body gem-idcard-print-area">
                <div className={`gem-idcard-wrap ${selectedCard.cardTheme === 'executive-dark' ? 'gem-idcard-theme-dark' : selectedCard.cardTheme === 'modern-emerald' ? 'gem-idcard-theme-emerald' : 'gem-idcard-theme-classic'}`}>
                  {/* Front Side */}
                  <div className="gem-idcard-box">
                    <div className="gem-idcard-header">
                      <div className="gem-idcard-logo-container">
                        <img
                          src="/aasha-logo-new.jpg"
                          alt="AASHA SM TECHNOLOGIES"
                          className="gem-idcard-logo"
                          onError={(e) => { e.target.src = '/aasha-logo-admin.jpg'; }}
                        />
                      </div>
                      <h4>AASHA SM TECHNOLOGIES</h4>
                      <p>ENTERPRISE IDENTIFICATION BADGE</p>
                    </div>
                    <div className="gem-idcard-avatar-wrap">
                      <div className="gem-idcard-avatar">
                        {getInitials(selectedCard.employeeName?.split(' ')[0], selectedCard.employeeName?.split(' ')[1], selectedCard.employeeEmail)}
                      </div>
                    </div>
                    <div className="gem-idcard-body">
                      <div className="gem-idcard-empname">{selectedCard.employeeName}</div>
                      <div className="gem-idcard-empdesig">{selectedCard.designation}</div>
                      <div className="gem-idcard-details">
                        <div className="gem-idcard-details-row"><span>Employee ID:</span><strong>{selectedCard.employeeId}</strong></div>
                        <div className="gem-idcard-details-row"><span>Department:</span><strong>{selectedCard.department}</strong></div>
                        <div className="gem-idcard-details-row"><span>Blood Group:</span><strong>{selectedCard.bloodGroup || 'O+'}</strong></div>
                        <div className="gem-idcard-details-row"><span>Valid Thru:</span><strong>{formatDate(selectedCard.validUntil)}</strong></div>
                      </div>
                      <div className="gem-idcard-footer">
                        <span className="gem-idcard-qr">{selectedCard.cardNumber}</span>
                        <span style={{ fontSize: '0.68rem', color: '#64748b' }}>Authorized Signatory</span>
                      </div>
                    </div>
                  </div>

                  {/* Back Side */}
                  <div className="gem-idcard-box">
                    <div className="gem-idcard-header" style={{ background: '#0f172a' }}>
                      <div className="gem-idcard-logo-container">
                        <img
                          src="/aasha-logo-new.jpg"
                          alt="AASHA SM TECHNOLOGIES"
                          className="gem-idcard-logo"
                          onError={(e) => { e.target.src = '/aasha-logo-admin.jpg'; }}
                        />
                      </div>
                      <h4>TERMS &amp; INSTRUCTIONS</h4>
                      <p>PROPERTY OF AASHA SM TECHNOLOGIES PVT LTD</p>
                    </div>
                    <div className="gem-idcard-body" style={{ marginTop: '0.75rem' }}>
                      <div style={{ fontSize: '0.74rem', color: '#475569', lineHeight: 1.5, textAlign: 'left' }}>
                        <p>1. This card is non-transferable and remains company property.</p>
                        <p>2. If found, please return to: <strong>AASHA SM TECHNOLOGIES, Corporate Horizon, Sector 62, Pune</strong>.</p>
                        <p>3. Always wear this badge prominently on company premises.</p>
                      </div>
                      <div className="gem-idcard-details" style={{ marginTop: 'auto' }}>
                        <div className="gem-idcard-details-row"><span>Emergency:</span><strong>{selectedCard.emergencyContact || '+91 98765 43210'}</strong></div>
                        <div className="gem-idcard-details-row"><span>Email:</span><strong>{selectedCard.employeeEmail}</strong></div>
                        <div className="gem-idcard-details-row"><span>Portal:</span><strong>aashasmtech.com</strong></div>
                      </div>
                      <div className="gem-idcard-footer" style={{ marginTop: '0.75rem' }}>
                        <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Security Verification</span>
                        <span className="gem-badge gem-badge-code">v{selectedCard.version || 1} &bull; {selectedCard.cardStatus}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: ID CARD NOT GENERATED NOTICE
            ══════════════════════════════════════════════════════════ */}
        {showNoCardModal && (
          <div className="gem-modal-overlay" onClick={() => setShowNoCardModal(false)}>
            <div className="gem-modal-card" style={{ maxWidth: '440px', textAlign: 'center', padding: '2rem' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ fontSize: '3rem', marginBottom: '0.75rem', lineHeight: 1 }}>🪪</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem 0' }}>
                ID Card Not Generated
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.88rem', lineHeight: 1.5, margin: '0 0 1.25rem 0' }}>
                No corporate ID card has been generated yet for <strong>{noCardEmpInfo.name || 'this employee'}</strong> ({noCardEmpInfo.code || 'N/A'}).
              </p>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem', fontSize: '0.8rem', color: '#64748b', marginBottom: '1.5rem', textAlign: 'left', lineHeight: 1.4 }}>
                ℹ️ Corporate ID cards must be generated exclusively from the <strong>Corporate ID Cards</strong> tab by authorized administrators.
              </div>
              <button
                type="button"
                className="gem-btn-secondary"
                style={{ minWidth: '120px', margin: '0 auto', display: 'inline-block' }}
                onClick={() => setShowNoCardModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: ADD NEW EMPLOYEE
            ══════════════════════════════════════════════════════════ */}
        {showAddModal && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Add New Global Employee</h3>
                <button className="gem-modal-close" onClick={() => setShowAddModal(false)}>✕</button>
              </div>
              <form onSubmit={handleCreateEmployee}>
                <div className="gem-modal-body">
                  <h4 style={{ margin: '0 0 0.5rem 0', color: '#2563eb', fontSize: '0.9rem' }}>1. Personal Information</h4>
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Full Name *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={addForm.personalInfo.fullName}
                        onChange={(e) => setAddForm({ ...addForm, personalInfo: { ...addForm.personalInfo, fullName: e.target.value } })}
                        placeholder="e.g. John Doe"
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Corporate Email *</label>
                      <input
                        type="email"
                        required
                        className="gem-form-input"
                        value={addForm.personalInfo.email}
                        onChange={(e) => setAddForm({ ...addForm, personalInfo: { ...addForm.personalInfo, email: e.target.value } })}
                        placeholder="john.doe@aashasmtech.com"
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Phone Number *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={addForm.personalInfo.phoneNumber}
                        onChange={(e) => setAddForm({ ...addForm, personalInfo: { ...addForm.personalInfo, phoneNumber: e.target.value } })}
                        placeholder="+91 98765 43210"
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Date of Birth</label>
                      <input
                        type="date"
                        className="gem-form-input"
                        value={addForm.personalInfo.dateOfBirth}
                        onChange={(e) => setAddForm({ ...addForm, personalInfo: { ...addForm.personalInfo, dateOfBirth: e.target.value } })}
                      />
                    </div>
                  </div>

                  <h4 style={{ margin: '1rem 0 0.5rem 0', color: '#2563eb', fontSize: '0.9rem' }}>2. Employment &amp; Job Details</h4>
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Employee ID (Generated)</label>
                      <input type="text" readOnly className="gem-form-input" value={addForm.jobDetails.employeeId} style={{ background: '#f8fafc' }} />
                    </div>
                    <div className="gem-form-group">
                      <label>Department *</label>
                      <select
                        required
                        className="gem-form-select"
                        value={addForm.jobDetails.department}
                        onChange={(e) => setAddForm({ ...addForm, jobDetails: { ...addForm.jobDetails, department: e.target.value } })}
                      >
                        <option value="">Select Department...</option>
                        {departmentList.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Designation *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={addForm.jobDetails.designation}
                        onChange={(e) => setAddForm({ ...addForm, jobDetails: { ...addForm.jobDetails, designation: e.target.value } })}
                        placeholder="e.g. Senior Software Engineer"
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Employment Type</label>
                      <select
                        className="gem-form-select"
                        value={addForm.jobDetails.employmentType}
                        onChange={(e) => setAddForm({ ...addForm, jobDetails: { ...addForm.jobDetails, employmentType: e.target.value } })}
                      >
                        <option value="Full Time">Full Time</option>
                        <option value="Part Time">Part Time</option>
                        <option value="Contract">Contract</option>
                        <option value="Internship">Internship</option>
                      </select>
                    </div>
                  </div>

                  <h4 style={{ margin: '1rem 0 0.5rem 0', color: '#2563eb', fontSize: '0.9rem' }}>3. Banking Information</h4>
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Bank Name</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={addForm.bankDetails.bankName}
                        onChange={(e) => setAddForm({ ...addForm, bankDetails: { ...addForm.bankDetails, bankName: e.target.value } })}
                        placeholder="e.g. HDFC Bank"
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Account Number</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={addForm.bankDetails.accountNumber}
                        onChange={(e) => setAddForm({ ...addForm, bankDetails: { ...addForm.bankDetails, accountNumber: e.target.value } })}
                        placeholder="501002349120"
                      />
                    </div>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Create Employee Record</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: EDIT EMPLOYEE
            ══════════════════════════════════════════════════════════ */}
        {showEditModal && selectedEmp && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Edit Employee Record</h3>
                <button className="gem-modal-close" onClick={() => setShowEditModal(false)}>✕</button>
              </div>
              <form onSubmit={handleUpdateEmployee}>
                <div className="gem-modal-body">
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>First Name</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={editForm.firstName}
                        onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Last Name</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={editForm.lastName}
                        onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Department</label>
                      <select
                        className="gem-form-select"
                        value={editForm.department}
                        onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                      >
                        {departmentList.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div className="gem-form-group">
                      <label>Designation</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={editForm.designation}
                        onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Status</label>
                      <select
                        className="gem-form-select"
                        value={editForm.employmentStatus}
                        onChange={(e) => setEditForm({ ...editForm, employmentStatus: e.target.value })}
                      >
                        <option value="Active">Active</option>
                        <option value="Probation">Probation</option>
                        <option value="Notice Period">Notice Period</option>
                        <option value="On Leave">On Leave</option>
                        <option value="Terminated">Terminated</option>
                      </select>
                    </div>
                    <div className="gem-form-group">
                      <label>Work Location</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={editForm.workLocation}
                        onChange={(e) => setEditForm({ ...editForm, workLocation: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowEditModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Save Changes</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: TRANSFER DEPARTMENT
            ══════════════════════════════════════════════════════════ */}
        {showTransferModal && selectedEmp && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Cross-Department Transfer Workflow</h3>
                <button className="gem-modal-close" onClick={() => setShowTransferModal(false)}>✕</button>
              </div>
              <form onSubmit={handleTransferSubmit}>
                <div className="gem-modal-body">
                  <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                    Relocate <strong>{selectedEmp.personalInfo?.fullName || selectedEmp.firstName}</strong> to a new department with automatic EmployeeHistory audit logging.
                  </p>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Target Department *</label>
                      <select
                        required
                        className="gem-form-select"
                        value={transferForm.department}
                        onChange={(e) => setTransferForm({ ...transferForm, department: e.target.value })}
                      >
                        <option value="">Select Destination...</option>
                        {departmentList.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div className="gem-form-group">
                      <label>New Designation</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={transferForm.designation}
                        onChange={(e) => setTransferForm({ ...transferForm, designation: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Effective Date *</label>
                      <input
                        type="date"
                        required
                        className="gem-form-input"
                        value={transferForm.effectiveDate}
                        onChange={(e) => setTransferForm({ ...transferForm, effectiveDate: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Reason for Transfer</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={transferForm.reason}
                        onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowTransferModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Confirm Transfer</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: INITIATE EXIT
            ══════════════════════════════════════════════════════════ */}
        {showExitModal && selectedEmp && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Initiate Employee Exit &amp; Notice Period</h3>
                <button className="gem-modal-close" onClick={() => setShowExitModal(false)}>✕</button>
              </div>
              <form onSubmit={handleExitSubmit}>
                <div className="gem-modal-body">
                  <div className="dept-alert dept-alert-warning" style={{ margin: 0 }}>
                    Notice: This action puts the employee into Notice Period status and preserves all historical records. Zero records will be deleted.
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Relieving Date *</label>
                      <input
                        type="date"
                        required
                        className="gem-form-input"
                        value={exitForm.relievingDate}
                        onChange={(e) => setExitForm({ ...exitForm, relievingDate: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Reason for Separation</label>
                      <select
                        className="gem-form-select"
                        value={exitForm.reason}
                        onChange={(e) => setExitForm({ ...exitForm, reason: e.target.value })}
                      >
                        <option value="Resignation">Voluntary Resignation</option>
                        <option value="Higher Studies">Higher Studies</option>
                        <option value="Contract End">End of Contract</option>
                        <option value="Performance">Performance Separation</option>
                        <option value="Mutual Agreement">Mutual Agreement</option>
                      </select>
                    </div>
                  </div>

                  <div className="gem-form-group">
                    <label>Handover &amp; Clearance Notes</label>
                    <textarea
                      rows={3}
                      className="gem-form-textarea"
                      value={exitForm.handoverNotes}
                      onChange={(e) => setExitForm({ ...exitForm, handoverNotes: e.target.value })}
                    />
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowExitModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-danger">Initiate Exit Workflow</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: CLEARANCE CHECKLIST
            ══════════════════════════════════════════════════════════ */}
        {showClearanceModal && selectedEmp && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Department Clearance Verification</h3>
                <button className="gem-modal-close" onClick={() => setShowClearanceModal(false)}>✕</button>
              </div>
              <form onSubmit={handleClearanceSubmit}>
                <div className="gem-modal-body">
                  <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                    Verify multi-department clearances before issuing final relieving documents for <strong>{selectedEmp.personalInfo?.fullName || selectedEmp.firstName}</strong>.
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem' }}>
                      <input
                        type="checkbox"
                        checked={clearanceForm.itClearance}
                        onChange={(e) => setClearanceForm({ ...clearanceForm, itClearance: e.target.checked })}
                      />
                      <span><strong>IT Department Clearance</strong> (Laptop, VPN, credentials revoked)</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem' }}>
                      <input
                        type="checkbox"
                        checked={clearanceForm.financeClearance}
                        onChange={(e) => setClearanceForm({ ...clearanceForm, financeClearance: e.target.checked })}
                      />
                      <span><strong>Finance Department Clearance</strong> (Loans, advances, dues settled)</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem' }}>
                      <input
                        type="checkbox"
                        checked={clearanceForm.hrClearance}
                        onChange={(e) => setClearanceForm({ ...clearanceForm, hrClearance: e.target.checked })}
                      />
                      <span><strong>HR Clearance</strong> (Exit interview, insurance de-linked)</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem' }}>
                      <input
                        type="checkbox"
                        checked={clearanceForm.adminClearance}
                        onChange={(e) => setClearanceForm({ ...clearanceForm, adminClearance: e.target.checked })}
                      />
                      <span><strong>Administration Clearance</strong> (Access card, parking pass returned)</span>
                    </label>
                  </div>

                  <div style={{ marginTop: '1rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem', color: '#b91c1c', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={clearanceForm.finalizeExit}
                        onChange={(e) => setClearanceForm({ ...clearanceForm, finalizeExit: e.target.checked })}
                      />
                      <span>Mark Employee as Formally Exited / Terminated (Preserves full audit trail)</span>
                    </label>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowClearanceModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Save Clearances</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: CREATE RECOMMENDATION LETTER
            ══════════════════════════════════════════════════════════ */}
        {showRecModal && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Draft Executive Recommendation Letter</h3>
                <button className="gem-modal-close" onClick={() => setShowRecModal(false)}>✕</button>
              </div>
              <form onSubmit={handleCreateRecommendation}>
                <div className="gem-modal-body">
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Employee Name *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={recForm.employeeName}
                        onChange={(e) => setRecForm({ ...recForm, employeeName: e.target.value })}
                        placeholder="e.g. John Doe"
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Department *</label>
                      <select
                        required
                        className="gem-form-select"
                        value={recForm.department}
                        onChange={(e) => setRecForm({ ...recForm, department: e.target.value })}
                      >
                        <option value="">Select Department...</option>
                        {departmentList.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Designation *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={recForm.designation}
                        onChange={(e) => setRecForm({ ...recForm, designation: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Tenure / Duration</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={recForm.employmentDuration}
                        onChange={(e) => setRecForm({ ...recForm, employmentDuration: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-group">
                    <label>Skills &amp; Strengths Endorsed</label>
                    <input
                      type="text"
                      className="gem-form-input"
                      value={recForm.skillsAndStrengths}
                      onChange={(e) => setRecForm({ ...recForm, skillsAndStrengths: e.target.value })}
                    />
                  </div>

                  <div className="gem-form-group">
                    <label>Key Performance Highlights &amp; Achievements</label>
                    <textarea
                      rows={3}
                      className="gem-form-textarea"
                      value={recForm.performanceHighlights}
                      onChange={(e) => setRecForm({ ...recForm, performanceHighlights: e.target.value })}
                    />
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Authorized Signatory</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={recForm.authorizedSignatory}
                        onChange={(e) => setRecForm({ ...recForm, authorizedSignatory: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Signatory Designation</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={recForm.signatoryDesignation}
                        onChange={(e) => setRecForm({ ...recForm, signatoryDesignation: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowRecModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Generate Letter</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: CREATE OFFER LETTER
            ══════════════════════════════════════════════════════════ */}
        {showOfferModal && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Draft New Offer Letter</h3>
                <button className="gem-modal-close" onClick={() => setShowOfferModal(false)}>✕</button>
              </div>
              <form onSubmit={handleCreateOffer}>
                <div className="gem-modal-body">
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Candidate Name *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={offerForm.candidateName}
                        onChange={(e) => setOfferForm({ ...offerForm, candidateName: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Candidate Email *</label>
                      <input
                        type="email"
                        required
                        className="gem-form-input"
                        value={offerForm.candidateEmail}
                        onChange={(e) => setOfferForm({ ...offerForm, candidateEmail: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Department *</label>
                      <select
                        required
                        className="gem-form-select"
                        value={offerForm.department}
                        onChange={(e) => setOfferForm({ ...offerForm, department: e.target.value })}
                      >
                        <option value="">Select Department...</option>
                        {departmentList.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div className="gem-form-group">
                      <label>Designation *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={offerForm.designation}
                        onChange={(e) => setOfferForm({ ...offerForm, designation: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Annual Salary (CTC) *</label>
                      <input
                        type="number"
                        required
                        className="gem-form-input"
                        value={offerForm.salaryOffered}
                        onChange={(e) => setOfferForm({ ...offerForm, salaryOffered: Number(e.target.value) })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Proposed Joining Date</label>
                      <input
                        type="date"
                        className="gem-form-input"
                        value={offerForm.joiningDate}
                        onChange={(e) => setOfferForm({ ...offerForm, joiningDate: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowOfferModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Save Offer Letter</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: CREATE EXPERIENCE LETTER
            ══════════════════════════════════════════════════════════ */}
        {showExpModal && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Draft Experience Letter</h3>
                <button className="gem-modal-close" onClick={() => setShowExpModal(false)}>✕</button>
              </div>
              <form onSubmit={handleCreateExperience}>
                <div className="gem-modal-body">
                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Employee Name *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={expForm.employeeName}
                        onChange={(e) => setExpForm({ ...expForm, employeeName: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Employee ID</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={expForm.employeeId}
                        onChange={(e) => setExpForm({ ...expForm, employeeId: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Department</label>
                      <select
                        className="gem-form-select"
                        value={expForm.department}
                        onChange={(e) => setExpForm({ ...expForm, department: e.target.value })}
                      >
                        <option value="">Select Department...</option>
                        {departmentList.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div className="gem-form-group">
                      <label>Designation</label>
                      <input
                        type="text"
                        className="gem-form-input"
                        value={expForm.designation}
                        onChange={(e) => setExpForm({ ...expForm, designation: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Joining Date</label>
                      <input
                        type="date"
                        className="gem-form-input"
                        value={expForm.joiningDate}
                        onChange={(e) => setExpForm({ ...expForm, joiningDate: e.target.value })}
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Relieving Date</label>
                      <input
                        type="date"
                        className="gem-form-input"
                        value={expForm.relievingDate}
                        onChange={(e) => setExpForm({ ...expForm, relievingDate: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowExpModal(false)}>Cancel</button>
                  <button type="submit" className="gem-btn-primary">Generate Experience Letter</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: UPLOAD EMPLOYEE DOCUMENT (DIRECT FILE EXPLORER)
            ══════════════════════════════════════════════════════════ */}
        {showDocModal && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card">
              <div className="gem-modal-header">
                <h3>Upload Employee Document</h3>
                <button type="button" className="gem-modal-close" onClick={() => setShowDocModal(false)}>✕</button>
              </div>
              <form onSubmit={handleUploadDocument}>
                <div className="gem-modal-body">
                  <div className="gem-form-group">
                    <label>Associated Employee *</label>
                    <select
                      required
                      className="gem-form-select"
                      value={docUploadForm.owner || selectedEmp?._id || ''}
                      onChange={(e) => {
                        const emp = employees.find((x) => x._id === e.target.value);
                        if (emp) setSelectedEmp(emp);
                        setDocUploadForm((prev) => ({ ...prev, owner: e.target.value }));
                      }}
                    >
                      <option value="">Select Employee...</option>
                      {employees.map((e) => (
                        <option key={e._id} value={e._id}>
                          {e.personalInfo?.fullName || `${e.firstName} ${e.lastName}`} ({e.jobDetails?.department || e.department})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="gem-form-row">
                    <div className="gem-form-group">
                      <label>Document Title *</label>
                      <input
                        type="text"
                        required
                        className="gem-form-input"
                        value={docUploadForm.title}
                        onChange={(e) => setDocUploadForm((prev) => ({ ...prev, title: e.target.value }))}
                        placeholder="e.g. Signed Employment Agreement"
                      />
                    </div>
                    <div className="gem-form-group">
                      <label>Document Category *</label>
                      <select
                        required
                        className="gem-form-select"
                        value={docUploadForm.category}
                        onChange={(e) => setDocUploadForm((prev) => ({ ...prev, category: e.target.value }))}
                      >
                        <option value="Identity Proof">Identity Proof (Aadhaar / PAN / Passport)</option>
                        <option value="Education Certificate">Education Certificate (Degree / Transcript)</option>
                        <option value="Employment">Employment (Offer / Contract / NDA)</option>
                        <option value="Payroll / Financial">Payroll / Financial (Payslip / Bank Proof)</option>
                        <option value="Other HR">Other HR Document</option>
                      </select>
                    </div>
                  </div>

                  <div className="gem-form-group">
                    <label>Document Sub-Type / Description (Optional)</label>
                    <input
                      type="text"
                      className="gem-form-input"
                      value={docUploadForm.documentType}
                      onChange={(e) => setDocUploadForm((prev) => ({ ...prev, documentType: e.target.value }))}
                      placeholder="e.g. Aadhaar Card, Signed NDA, Offer Letter"
                    />
                  </div>

                  <div className="gem-form-group">
                    <label>Select Document File (From Computer / File Explorer) *</label>
                    <input
                      ref={docFileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.rtf,.png,.jpg,.jpeg,.webp"
                      style={{ display: 'none' }}
                      onChange={(e) => handleSelectedDocFile(e.target.files?.[0])}
                    />
                    <div
                      className={`gem-file-dropzone ${docDragActive ? 'drag-active' : ''} ${docUploadForm.file ? 'has-file' : ''}`}
                      onClick={() => docFileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDocDragActive(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        setDocDragActive(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDocDragActive(false);
                        handleSelectedDocFile(e.dataTransfer?.files?.[0]);
                      }}
                    >
                      {docUploadForm.file ? (
                        <div className="gem-file-selected">
                          <div className="gem-file-selected-meta">
                            <span className="gem-file-icon">📄</span>
                            <div>
                              <strong>{docUploadForm.file.name}</strong>
                              <span>
                                {docUploadForm.file.size < 1024 * 1024
                                  ? `${Math.max(1, Math.round(docUploadForm.file.size / 1024))} KB`
                                  : `${(docUploadForm.file.size / (1024 * 1024)).toFixed(2)} MB`}
                              </span>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button
                              type="button"
                              className="gem-action-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                docFileInputRef.current?.click();
                              }}
                            >
                              Change File
                            </button>
                            <button
                              type="button"
                              className="gem-action-btn"
                              style={{ color: '#b91c1c' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDocUploadForm((prev) => ({ ...prev, file: null }));
                                if (docFileInputRef.current) docFileInputRef.current.value = '';
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="gem-file-placeholder">
                          <span style={{ fontSize: '1.75rem', lineHeight: 1 }}>📂</span>
                          <strong>Click here to browse File Explorer or drag &amp; drop</strong>
                          <span>Supports PDF, DOC/DOCX, XLS/XLSX, PNG, JPG, TXT (Max 15 MB)</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="gem-modal-footer">
                  <button type="button" className="gem-btn-secondary" onClick={() => setShowDocModal(false)} disabled={docUploading}>
                    Cancel
                  </button>
                  <button type="submit" className="gem-btn-primary" disabled={docUploading}>
                    {docUploading ? 'Uploading File...' : 'Upload & Link Document'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            MODAL: CORPORATE LETTERHEAD PREVIEW (Printable)
            ══════════════════════════════════════════════════════════ */}
        {(showOfferPreview || showExpPreview || showRecPreview) && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card gem-modal-card-lg">
              <div className="gem-modal-header gem-no-print">
                <h3>Official Corporate Letterhead Preview</h3>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="gem-btn-primary" onClick={() => window.print()}>🖨️ Print / Save as PDF</button>
                  <button
                    className="gem-modal-close"
                    onClick={() => {
                      setShowOfferPreview(false);
                      setShowExpPreview(false);
                      setShowRecPreview(false);
                    }}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="gem-modal-body gem-print-target">
                <div className="gem-letter-paper">
                  {/* Formal Header */}
                  <div className="gem-letterhead-header">
                    <div className="gem-letterhead-logo">
                      <h2>AASHA SM TECHNOLOGIES</h2>
                      <p>INNOVATION &bull; INTEGRITY &bull; EXCELLENCE</p>
                    </div>
                    <div className="gem-letterhead-company-info">
                      <div>AASHA SM TECHNOLOGIES PRIVATE LIMITED</div>
                      <div>CIN: U72900PN2021PTC198421</div>
                      <div>Level 5, Corporate Horizon, Tech Park, Pune - 411057</div>
                      <div>contact@aashasmtech.com | +91 20 4912 3000</div>
                    </div>
                  </div>

                  {/* Recommendation Letter Content */}
                  {showRecPreview && selectedRecLetter && (
                    <>
                      <div className="gem-letter-meta">
                        <span>Ref No: {selectedRecLetter.letterNumber || 'AST/REC/2026/019'}</span>
                        <span>Date: {formatDate(selectedRecLetter.issueDate || new Date())}</span>
                      </div>
                      <div className="gem-letter-title">LETTER OF RECOMMENDATION</div>
                      <div className="gem-letter-body">
                        <p><strong>TO WHOMSOEVER IT MAY CONCERN,</strong></p>
                        <p>
                          It is with immense pleasure and highest confidence that I provide this formal letter of recommendation for <strong>{selectedRecLetter.employeeName}</strong>, who has served in our organization as <strong>{selectedRecLetter.designation}</strong> in the <strong>{selectedRecLetter.department}</strong> department for an aggregate tenure of <strong>{selectedRecLetter.employmentDuration || 'over 2 years'}</strong>.
                        </p>
                        <p>
                          During their tenure with AASHA SM Technologies, <strong>{selectedRecLetter.employeeName}</strong> has consistently demonstrated outstanding technical competence, exceptional problem-solving acumen, and commendable work ethics. Specifically, their core strengths include <em>{selectedRecLetter.skillsAndStrengths || 'architecture, cross-functional collaboration, and strategic execution'}</em>.
                        </p>
                        <p>
                          {selectedRecLetter.performanceHighlights ||
                            'They played an instrumental role in architecting high-reliability systems, mentoring junior personnel, and ensuring uninterrupted delivery across critical organizational objectives.'}
                        </p>
                        <p>
                          We consider them an invaluable asset to any high-performing team or institution and wish them continued success in all their future endeavors.
                        </p>
                      </div>
                      <div className="gem-letter-signoff">
                        <div className="gem-letter-sign-box">
                          <div style={{ height: '40px', borderBottom: '1px solid #94a3b8', width: '180px', marginBottom: '0.3rem' }}></div>
                          <strong>{selectedRecLetter.authorizedSignatory || 'Executive Director'}</strong>
                          <span>{selectedRecLetter.signatoryDesignation || 'Head of People & Operations'}</span>
                          <span>AASHA SM Technologies Pvt. Ltd.</span>
                        </div>
                        <div style={{ textAlign: 'right', fontSize: '0.75rem', color: '#64748b' }}>
                          [Corporate Seal]
                        </div>
                      </div>
                    </>
                  )}

                  {/* Experience Letter Content */}
                  {showExpPreview && selectedExpLetter && (
                    <>
                      <div className="gem-letter-meta">
                        <span>Ref No: {selectedExpLetter.letterNumber || 'AST/EXP/2026/084'}</span>
                        <span>Date: {formatDate(selectedExpLetter.letterDate || new Date())}</span>
                      </div>
                      <div className="gem-letter-title">EXPERIENCE &amp; RELIEVING CERTIFICATE</div>
                      <div className="gem-letter-body">
                        <p><strong>TO WHOM IT MAY CONCERN,</strong></p>
                        <p>
                          This is to formally certify that <strong>{selectedExpLetter.employeeName}</strong> was in full-time employment with <strong>AASHA SM TECHNOLOGIES PRIVATE LIMITED</strong> from <strong>{formatDate(selectedExpLetter.joiningDate || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000))}</strong> to <strong>{formatDate(selectedExpLetter.relievingDate || new Date())}</strong>.
                        </p>
                        <p>
                          At the time of relieving, they were holding the designation of <strong>{selectedExpLetter.designation || 'Specialist'}</strong> within the <strong>{selectedExpLetter.department || 'Operations'}</strong> department.
                        </p>
                        <p>
                          Throughout their tenure, their performance and conduct were found to be <strong>{selectedExpLetter.conduct || 'Exemplary'}</strong>. They have been formally relieved of all duties upon completion of notice period, and all company dues and clearances have been settled in full.
                        </p>
                        <p>We thank them for their contributions and wish them the very best in their future career pursuits.</p>
                      </div>
                      <div className="gem-letter-signoff">
                        <div className="gem-letter-sign-box">
                          <div style={{ height: '40px', borderBottom: '1px solid #94a3b8', width: '180px', marginBottom: '0.3rem' }}></div>
                          <strong>{selectedExpLetter.authorizedSignatory || 'Head of Human Resources'}</strong>
                          <span>Authorized Signatory</span>
                          <span>AASHA SM Technologies Pvt. Ltd.</span>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Offer Letter Content */}
                  {showOfferPreview && selectedOffer && (
                    <>
                      <div className="gem-letter-meta">
                        <span>Offer Ref: {selectedOffer.offerNumber || 'AST/OFF/2026/112'}</span>
                        <span>Date: {formatDate(selectedOffer.issueDate || new Date())}</span>
                      </div>
                      <div className="gem-letter-title">EMPLOYMENT OFFER LETTER</div>
                      <div className="gem-letter-body">
                        <p>Dear <strong>{selectedOffer.candidateName}</strong>,</p>
                        <p>
                          Following our recent discussions and interview process, the management of <strong>AASHA SM TECHNOLOGIES PRIVATE LIMITED</strong> is pleased to offer you the position of <strong>{selectedOffer.designation}</strong> in our <strong>{selectedOffer.department}</strong> department.
                        </p>
                        <p>
                          Your annual Cost to Company (CTC) will be <strong>{formatCurrency(selectedOffer.salaryOffered || 600000)}</strong> per annum, subject to statutory deductions as per Indian taxation norms.
                        </p>
                        <p>
                          Your proposed date of joining is <strong>{formatDate(selectedOffer.joiningDate || new Date())}</strong>. Please sign and return a copy of this offer letter within 7 days to signify your acceptance.
                        </p>
                        <p>We warmly welcome you to the AASHA SM Technologies family.</p>
                      </div>
                      <div className="gem-letter-signoff">
                        <div className="gem-letter-sign-box">
                          <div style={{ height: '40px', borderBottom: '1px solid #94a3b8', width: '180px', marginBottom: '0.3rem' }}></div>
                          <strong>Talent Acquisition Group</strong>
                          <span>AASHA SM Technologies Pvt. Ltd.</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            EMPLOYEE 360° PROFILE VIEW MODAL (14 Comprehensive Tabs)
            STRICTLY PRESERVED WITHOUT MODIFICATION
            ══════════════════════════════════════════════════════════ */}
        {showProfile360 && selectedEmp && (
          <div className="gem-modal-overlay">
            <div className="gem-modal-card gem-modal-card-lg">
              {/* Profile Header */}
              <div className="gem-360-header">
                <div className="gem-360-avatar">
                  {getInitials(selectedEmp.firstName, selectedEmp.lastName, selectedEmp.email)}
                </div>
                <div className="gem-360-meta">
                  <div className="gem-360-name-row">
                    <h2>{selectedEmp.personalInfo?.fullName || `${selectedEmp.firstName} ${selectedEmp.lastName}`}</h2>
                    <span className="gem-badge gem-badge-code">
                      {selectedEmp.jobDetails?.employeeId || selectedEmp.employeeId || 'EMP-10021'}
                    </span>
                    <span className="gem-badge gem-badge-active">
                      {selectedEmp.employmentStatus || 'Active'}
                    </span>
                  </div>
                  <div className="gem-360-sub">
                    <span>🏢 {selectedEmp.jobDetails?.department || selectedEmp.department}</span>
                    <span>•</span>
                    <span>💼 {selectedEmp.jobDetails?.designation || selectedEmp.designation}</span>
                    <span>•</span>
                    <span>✉️ {selectedEmp.email}</span>
                  </div>
                </div>
                <button className="gem-modal-close" onClick={() => setShowProfile360(false)}>✕</button>
              </div>

              {/* 14 Tabs Bar */}
              <div className="gem-360-tabs">
                <button className={`gem-360-tab-btn ${active360Tab === 'personal' ? 'active' : ''}`} onClick={() => setActive360Tab('personal')}>
                  👤 Personal
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'employment' ? 'active' : ''}`} onClick={() => setActive360Tab('employment')}>
                  💼 Employment
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'department_history' ? 'active' : ''}`} onClick={() => setActive360Tab('department_history')}>
                  🔄 Transfers
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'documents' ? 'active' : ''}`} onClick={() => setActive360Tab('documents')}>
                  📁 Documents ({profile360Data?.documents?.length || 0})
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'offer_letter' ? 'active' : ''}`} onClick={() => setActive360Tab('offer_letter')}>
                  📜 Offer Letter
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'id_card' ? 'active' : ''}`} onClick={() => setActive360Tab('id_card')}>
                  🪪 ID Card
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'attendance' ? 'active' : ''}`} onClick={() => setActive360Tab('attendance')}>
                  ⏱️ Attendance ({profile360Data?.attendance?.length || 0})
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'leaves' ? 'active' : ''}`} onClick={() => setActive360Tab('leaves')}>
                  🏖️ Leaves ({profile360Data?.leaves?.length || 0})
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'projects' ? 'active' : ''}`} onClick={() => setActive360Tab('projects')}>
                  📂 Projects ({profile360Data?.projects?.length || 0})
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'tasks' ? 'active' : ''}`} onClick={() => setActive360Tab('tasks')}>
                  ✅ Tasks ({profile360Data?.tasks?.length || 0})
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'performance' ? 'active' : ''}`} onClick={() => setActive360Tab('performance')}>
                  🎯 Performance
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'experience_letter' ? 'active' : ''}`} onClick={() => setActive360Tab('experience_letter')}>
                  🎓 Experience Letter
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'recommendation_letter' ? 'active' : ''}`} onClick={() => setActive360Tab('recommendation_letter')}>
                  🌟 Recommendation
                </button>
                <button className={`gem-360-tab-btn ${active360Tab === 'exit_history' ? 'active' : ''}`} onClick={() => setActive360Tab('exit_history')}>
                  🚪 Exit History
                </button>
              </div>

              {/* Tab Contents */}
              <div className="gem-modal-body" style={{ minHeight: '320px', maxHeight: '55vh', overflowY: 'auto' }}>
                {profile360Loading ? (
                  <div style={{ textAlign: 'center', padding: '3rem' }}>Loading 360 profile data...</div>
                ) : (
                  <>
                    {/* Tab: Personal */}
                    {active360Tab === 'personal' && (
                      <div className="gem-details-grid">
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Full Name</span>
                          <span className="gem-detail-val">{selectedEmp.personalInfo?.fullName || `${selectedEmp.firstName} ${selectedEmp.lastName}`}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Email Address</span>
                          <span className="gem-detail-val">{selectedEmp.email}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Phone Number</span>
                          <span className="gem-detail-val">{selectedEmp.personalInfo?.phoneNumber || selectedEmp.phone || '—'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Date of Birth</span>
                          <span className="gem-detail-val">{formatDate(selectedEmp.personalInfo?.dateOfBirth)}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Gender</span>
                          <span className="gem-detail-val">{selectedEmp.personalInfo?.gender || 'Not specified'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Blood Group</span>
                          <span className="gem-detail-val">{selectedEmp.personalInfo?.bloodGroup || '—'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Bank Name</span>
                          <span className="gem-detail-val">{selectedEmp.bankDetails?.bankName || '—'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Account Number</span>
                          <span className="gem-detail-val">{selectedEmp.bankDetails?.accountNumber || '—'}</span>
                        </div>
                      </div>
                    )}

                    {/* Tab: Employment */}
                    {active360Tab === 'employment' && (
                      <div className="gem-details-grid">
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Employee ID</span>
                          <span className="gem-detail-val">{selectedEmp.jobDetails?.employeeId || selectedEmp.employeeId || '—'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Department</span>
                          <span className="gem-detail-val">{selectedEmp.jobDetails?.department || selectedEmp.department}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Designation</span>
                          <span className="gem-detail-val">{selectedEmp.jobDetails?.designation || selectedEmp.designation}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Employment Type</span>
                          <span className="gem-detail-val">{selectedEmp.jobDetails?.employmentType || 'Full Time'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Date of Joining</span>
                          <span className="gem-detail-val">{formatDate(selectedEmp.jobDetails?.joiningDate || selectedEmp.createdAt)}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Work Location</span>
                          <span className="gem-detail-val">{selectedEmp.jobDetails?.workLocation || 'Headquarters'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Reporting Manager</span>
                          <span className="gem-detail-val">{selectedEmp.jobDetails?.reportingManager || 'Department Head'}</span>
                        </div>
                        <div className="gem-detail-box">
                          <span className="gem-detail-lbl">Role Level</span>
                          <span className="gem-detail-val">{selectedEmp.role?.toUpperCase()}</span>
                        </div>
                      </div>
                    )}

                    {/* Tab: Department History */}
                    {active360Tab === 'department_history' && (
                      <div>
                        {profile360Data?.history && profile360Data.history.length > 0 ? (
                          <div className="gem-timeline">
                            {profile360Data.history.map((h) => (
                              <div key={h._id} className="gem-timeline-item">
                                <div className="gem-timeline-dot"></div>
                                <span className="gem-timeline-time">{formatDate(h.effectiveDate || h.createdAt)}</span>
                                <span className="gem-timeline-text">
                                  <strong>{h.changeType}</strong>: {h.fromDepartment || 'Initial'} → {h.toDepartment}
                                </span>
                                <span className="gem-timeline-sub">Reason: {h.reason}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ color: '#64748b' }}>No departmental transfers recorded. Original assignment preserved.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Documents */}
                    {active360Tab === 'documents' && (
                      <div>
                        {profile360Data?.documents && profile360Data.documents.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {profile360Data.documents.map((d) => (
                              <div key={d._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                                <div>
                                  <strong>{d.title || d.name}</strong>
                                  <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{d.documentType || 'General'} • {formatDate(d.createdAt)}</div>
                                </div>
                                <a href={d.fileUrl || '#'} target="_blank" rel="noreferrer" className="gem-action-btn">
                                  Download
                                </a>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ color: '#64748b' }}>No documents uploaded for this employee yet.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: ID Card */}
                    {active360Tab === 'id_card' && (
                      <div style={{ textAlign: 'center' }}>
                        <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Front ID Badge Preview</p>
                        <div className="gem-idcard-wrap" style={{ padding: 0 }}>
                          <div className="gem-idcard-box" style={{ margin: '0 auto' }}>
                            <div className="gem-idcard-header">
                              <div className="gem-idcard-logo-container">
                                <img
                                  src="/aasha-logo-new.jpg"
                                  alt="AASHA SM TECHNOLOGIES"
                                  className="gem-idcard-logo"
                                  onError={(e) => { e.target.src = '/aasha-logo-admin.jpg'; }}
                                />
                              </div>
                              <h4>AASHA SM TECHNOLOGIES</h4>
                              <p>EMPLOYEE IDENTIFICATION</p>
                            </div>
                            <div className="gem-idcard-avatar-wrap">
                              <div className="gem-idcard-avatar">
                                {getInitials(selectedEmp.firstName, selectedEmp.lastName, selectedEmp.email)}
                              </div>
                            </div>
                            <div className="gem-idcard-body">
                              <div className="gem-idcard-empname">{selectedEmp.personalInfo?.fullName || `${selectedEmp.firstName} ${selectedEmp.lastName}`}</div>
                              <div className="gem-idcard-empdesig">{selectedEmp.jobDetails?.designation || selectedEmp.designation}</div>
                              <div className="gem-idcard-details">
                                <div className="gem-idcard-details-row"><span>Emp ID:</span><strong>{selectedEmp.jobDetails?.employeeId || 'EMP-10021'}</strong></div>
                                <div className="gem-idcard-details-row"><span>Dept:</span><strong>{selectedEmp.jobDetails?.department || selectedEmp.department}</strong></div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tab: Offer Letter */}
                    {active360Tab === 'offer_letter' && (
                      <div>
                        {profile360Data?.offerLetter ? (
                          <div className="gem-detail-box">
                            <span className="gem-detail-lbl">Offer Reference</span>
                            <span className="gem-detail-val">{profile360Data.offerLetter.offerNumber}</span>
                            <span className="gem-detail-lbl" style={{ marginTop: '0.5rem' }}>Offered Salary</span>
                            <span className="gem-detail-val">{formatCurrency(profile360Data.offerLetter.salaryOffered)}</span>
                            <span className="gem-detail-lbl" style={{ marginTop: '0.5rem' }}>Status</span>
                            <span className="gem-badge gem-badge-active">{profile360Data.offerLetter.status}</span>
                          </div>
                        ) : (
                          <p style={{ color: '#64748b' }}>No offer letter linked to this profile.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Attendance */}
                    {active360Tab === 'attendance' && (
                      <div>
                        {profile360Data?.attendance && profile360Data.attendance.length > 0 ? (
                          <table className="gem-table">
                            <thead>
                              <tr><th>Date</th><th>Check In</th><th>Check Out</th><th>Status</th></tr>
                            </thead>
                            <tbody>
                              {profile360Data.attendance.slice(0, 10).map((att) => (
                                <tr key={att._id}>
                                  <td>{formatDate(att.date)}</td>
                                  <td>{att.checkIn ? new Date(att.checkIn).toLocaleTimeString() : '—'}</td>
                                  <td>{att.checkOut ? new Date(att.checkOut).toLocaleTimeString() : '—'}</td>
                                  <td><span className="gem-badge gem-badge-active">{att.status || 'Present'}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <p style={{ color: '#64748b' }}>No recent attendance logs recorded.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Leaves */}
                    {active360Tab === 'leaves' && (
                      <div>
                        {profile360Data?.leaves && profile360Data.leaves.length > 0 ? (
                          <table className="gem-table">
                            <thead>
                              <tr><th>Type</th><th>From</th><th>To</th><th>Reason</th><th>Status</th></tr>
                            </thead>
                            <tbody>
                              {profile360Data.leaves.map((l) => (
                                <tr key={l._id}>
                                  <td>{l.leaveType}</td>
                                  <td>{formatDate(l.startDate)}</td>
                                  <td>{formatDate(l.endDate)}</td>
                                  <td>{l.reason}</td>
                                  <td><span className="gem-badge gem-badge-active">{l.status}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <p style={{ color: '#64748b' }}>No leave requests on file.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Projects */}
                    {active360Tab === 'projects' && (
                      <div>
                        {profile360Data?.projects && profile360Data.projects.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {profile360Data.projects.map((p) => (
                              <div key={p._id} style={{ padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                                <strong>{p.name || p.title}</strong>
                                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Status: {p.status || 'Active'} • Priority: {p.priority || 'Normal'}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ color: '#64748b' }}>No projects assigned currently.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Tasks */}
                    {active360Tab === 'tasks' && (
                      <div>
                        {profile360Data?.tasks && profile360Data.tasks.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {profile360Data.tasks.map((t) => (
                              <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                                <span>{t.title}</span>
                                <span className="gem-badge gem-badge-code">{t.status || 'Pending'}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ color: '#64748b' }}>No assigned tasks pending.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Performance */}
                    {active360Tab === 'performance' && (
                      <div>
                        {profile360Data?.performance && profile360Data.performance.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {profile360Data.performance.map((pf) => (
                              <div key={pf._id} style={{ padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                                <strong>Review Cycle: {pf.reviewPeriod || 'Quarterly Review'}</strong>
                                <div style={{ fontSize: '0.8rem', color: '#059669', fontWeight: 700 }}>Rating: {pf.rating || '5.0 / 5.0'}</div>
                                <p style={{ fontSize: '0.76rem', color: '#475569', margin: '0.3rem 0 0' }}>{pf.feedback || 'Consistently outstanding delivery.'}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ color: '#64748b' }}>No formal performance evaluations recorded yet.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Experience Letter */}
                    {active360Tab === 'experience_letter' && (
                      <div>
                        {profile360Data?.experienceLetters && profile360Data.experienceLetters.length > 0 ? (
                          profile360Data.experienceLetters.map((el) => (
                            <div key={el._id} className="gem-detail-box">
                              <span className="gem-detail-lbl">Letter Number</span>
                              <span className="gem-detail-val">{el.letterNumber}</span>
                              <span className="gem-detail-lbl" style={{ marginTop: '0.5rem' }}>Issued Date</span>
                              <span className="gem-detail-val">{formatDate(el.letterDate)}</span>
                              <button className="gem-action-btn" style={{ marginTop: '0.5rem' }} onClick={() => { setSelectedExpLetter(el); setShowExpPreview(true); }}>
                                View Full Letterhead
                              </button>
                            </div>
                          ))
                        ) : (
                          <p style={{ color: '#64748b' }}>No experience letter generated yet.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Recommendation Letter */}
                    {active360Tab === 'recommendation_letter' && (
                      <div>
                        {profile360Data?.recommendationLetters && profile360Data.recommendationLetters.length > 0 ? (
                          profile360Data.recommendationLetters.map((rl) => (
                            <div key={rl._id} className="gem-detail-box">
                              <span className="gem-detail-lbl">Letter Number</span>
                              <span className="gem-detail-val">{rl.letterNumber}</span>
                              <span className="gem-detail-lbl" style={{ marginTop: '0.5rem' }}>Signatory</span>
                              <span className="gem-detail-val">{rl.authorizedSignatory}</span>
                              <button className="gem-action-btn" style={{ marginTop: '0.5rem' }} onClick={() => { setSelectedRecLetter(rl); setShowRecPreview(true); }}>
                                View Full Letterhead
                              </button>
                            </div>
                          ))
                        ) : (
                          <p style={{ color: '#64748b' }}>No recommendation letters issued for this employee.</p>
                        )}
                      </div>
                    )}

                    {/* Tab: Exit History */}
                    {active360Tab === 'exit_history' && (
                      <div>
                        {profile360Data?.resignation ? (
                          <div className="gem-detail-box">
                            <span className="gem-detail-lbl">Resignation / Exit Status</span>
                            <span className="gem-detail-val">{profile360Data.resignation.status}</span>
                            <span className="gem-detail-lbl" style={{ marginTop: '0.5rem' }}>Relieving Date</span>
                            <span className="gem-detail-val">{formatDate(profile360Data.resignation.relievingDate)}</span>
                            <span className="gem-detail-lbl" style={{ marginTop: '0.5rem' }}>Reason</span>
                            <span className="gem-detail-val">{profile360Data.resignation.reason}</span>
                          </div>
                        ) : (
                          <p style={{ color: '#059669', fontWeight: 600 }}>Active employee. No exit or resignation history on file.</p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="gem-modal-footer">
                <button className="gem-btn-primary" onClick={() => setShowProfile360(false)}>Close Profile</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ResolvedLayout>
  );
}
