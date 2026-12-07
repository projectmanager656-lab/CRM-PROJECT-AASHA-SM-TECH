import AdminResourceManager from '../components/AdminResourceManager';
import apiClient from '../../../../services/apiClient';

const fields = [
  { name: 'user', label: 'Employee', type: 'user', required: true },
  { name: 'payPeriod', label: 'Pay Period', type: 'month', required: true },
  { name: 'effectiveDate', label: 'Effective Date', type: 'date', required: true },
  { name: 'basicSalary', label: 'Basic Salary', type: 'number', required: true },
  { name: 'allowances', label: 'Allowances', type: 'number', defaultValue: 0 },
  { name: 'bonus', label: 'Bonus', type: 'number', defaultValue: 0 },
  { name: 'incentive', label: 'Incentive', type: 'number', defaultValue: 0 },
  { name: 'overtime', label: 'Overtime', type: 'number', defaultValue: 0 },
  { name: 'deductions', label: 'Deductions', type: 'number', defaultValue: 0 },
  { name: 'salaryAdvance', label: 'Salary Advance', type: 'number', defaultValue: 0 },
  { name: 'status', label: 'Payment Status', type: 'select', options: ['Pending', 'Processing', 'Paid'], defaultValue: 'Pending' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

const formatCurrency = (val) =>
  val != null ? `₹${Number(val).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—';

const columns = [
  { key: 'user', label: 'Employee' },
  { key: 'payPeriod', label: 'Pay Period' },
  { key: 'gross', label: 'Gross Salary', format: formatCurrency },
  { key: 'totalDeduction', label: 'Deductions', format: formatCurrency },
  { key: 'net', label: 'Net Salary', format: (v) => <strong style={{ color: '#0f172a' }}>{formatCurrency(v)}</strong> },
  { key: 'status', label: 'Status' },
];

const transformSubmit = (form) =>
  Object.fromEntries(
    Object.entries(form).map(([key, value]) =>
      ['basicSalary', 'allowances', 'bonus', 'incentive', 'overtime', 'deductions', 'salaryAdvance'].includes(key)
        ? [key, Number(value) || 0]
        : [key, value]
    )
  );

const payslipAction = (item, _load, setError) => (
  <button
    type="button"
    className="admin-mgmt-action-btn pdf"
    title="Print / View Payslip"
    data-tooltip="View / Print Payslip"
    onClick={async () => {
      try {
        const response = await apiClient.get(`/payroll/${item._id}/payslip`, { responseType: 'text' });
        const popup = window.open('', '_blank');
        popup.document.write(response.data);
        popup.document.close();
      } catch (error) {
        setError(error.response?.data?.message || 'Unable to generate payslip');
      }
    }}
  >
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: '12px', height: '12px', marginRight: '3px' }}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
    Payslip
  </button>
);

const payrollKpis = (payrolls) => {
  const total = payrolls.length;
  const totalDisbursed = payrolls
    .filter((p) => p.status === 'Paid')
    .reduce((sum, p) => sum + (Number(p.net) || 0), 0);
  const pendingCount = payrolls.filter((p) => p.status === 'Pending' || p.status === 'Processing').length;
  const paidCount = payrolls.filter((p) => p.status === 'Paid').length;

  const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

  return [
    {
      label: 'TOTAL PAYROLL RECORDS',
      value: total,
      bg: '#eff6ff',
      color: '#1d4ed8',
      borderColor: '#bfdbfe',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      ),
    },
    {
      label: 'TOTAL DISBURSED (NET)',
      value: formatINR(totalDisbursed),
      bg: '#ecfdf5',
      color: '#047857',
      borderColor: '#a7f3d0',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="12" y1="1" x2="12" y2="23" />
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      ),
    },
    {
      label: 'PENDING PROCESSING',
      value: pendingCount,
      bg: '#fffbeb',
      color: '#b45309',
      borderColor: '#fde68a',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      ),
    },
    {
      label: 'PAID SETTLEMENTS',
      value: paidCount,
      bg: '#f0fdf4',
      color: '#16a34a',
      borderColor: '#bbf7d0',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
  ];
};

export default function Payroll({ Layout }) {
  return (
    <AdminResourceManager
      title="Payroll"
      singular="Payroll Record"
      endpoint="/payroll"
      fields={fields}
      columns={columns}
      transformSubmit={transformSubmit}
      extraActions={payslipAction}
      kpis={payrollKpis}
      pageHeading="Payroll Management"
      description="Manage employee salary structures, pay periods, and salary disbursal records."
      createBtnText="+ Add Payroll Record"
      searchPlaceholder="Search payroll by employee name, pay period, status..."
      Layout={Layout}
    />
  );
}
