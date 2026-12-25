import { useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import apiClient from '../../../../../services/apiClient';
import { AppContext } from '../../../../../context/AppContext';
import UserLayout from '../components/UserLayout';
import AdminLayout from '../../../AdminDashboard/components/AdminLayout';
import '../components/ResourceModule.css';

const fields = [['firstName', 'First Name'], ['lastName', 'Last Name'], ['phone', 'Phone'], ['designation', 'Designation'], ['department', 'Department'], ['location', 'Location'], ['emergencyContact', 'Emergency Contact']];

export default function Profile({ CustomLayout }) {
  const { user, updateCurrentUser } = useContext(AppContext);
  const location = useLocation();
  const navigate = useNavigate();
  const editing = location.pathname.endsWith('/edit');
  const isSuperAdmin = user?.role === 'super_admin';
  const isAdmin = user?.role === 'admin';
  const deptNorm = String(user?.department || user?.jobDetails?.department || '').trim().toLowerCase();
  const canEditDeptOrDesig = isSuperAdmin || isAdmin || ['hr', 'human resources', 'human resource', 'hr department', 'hr & admin', 'people & hr'].includes(deptNorm);
  const Layout = CustomLayout || (isAdmin ? AdminLayout : UserLayout);
  const profilePath = isSuperAdmin ? '/super-admin/profile' : (isAdmin ? '/admin/profile' : '/user/profile');
  const [profile, setProfile] = useState(user || {});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // The app context is populated from the registration/login response and is the
  // same authenticated user record used by the dashboard sidebar.
  useEffect(() => {
    setProfile(user || {});
  }, [user]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { ...profile };
      if (!canEditDeptOrDesig) {
        delete payload.department;
        delete payload.designation;
      }
      const response = await apiClient.patch('/profile', payload);
      const updatedUser = response.data.data;
      setProfile(updatedUser);
      updateCurrentUser(updatedUser);
      setSuccess('Profile updated');
      navigate(profilePath);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update profile');
    } finally {
      setSaving(false);
    }
  };

  return <Layout pageTitle="My Profile"><section className="resource-module"><div className="resource-toolbar"><div><span className="page-kicker">{isAdmin ? 'Admin Account' : (isSuperAdmin ? 'Superadmin Account' : 'Employee Account')}</span><h2>{editing ? 'Edit Profile' : 'Profile'}</h2></div><div className="resource-actions">{editing ? <button className="ghost-btn" onClick={() => navigate(profilePath)}>Cancel</button> : <button className="primary-btn" onClick={() => navigate(`${profilePath}/edit`)}>Edit Profile</button>}</div></div>{error && <div className="resource-message error">{error}</div>}{success && <div className="resource-message success">{success}</div>}{editing ? <form className="resource-form" onSubmit={submit}>{(isSuperAdmin ? [['firstName', 'First Name'], ['lastName', 'Last Name'], ['email', 'Email'], ['phone', 'Phone']] : fields).map(([key, label]) => { const isLocked = !canEditDeptOrDesig && (key === 'department' || key === 'designation'); return <label key={key}><span>{label}{['firstName', 'lastName', 'email'].includes(key) ? ' *' : ''}{isLocked ? ' (HR Managed)' : ''}</span><input required={['firstName', 'lastName', 'email'].includes(key)} type={key === 'email' ? 'email' : 'text'} disabled={isLocked} readOnly={isLocked} title={isLocked ? 'Contact HR to update this field' : undefined} style={isLocked ? { backgroundColor: '#f1f5f9', color: '#64748b', cursor: 'not-allowed' } : undefined} value={profile[key] || ''} onChange={(event) => { if (!isLocked) setProfile({ ...profile, [key]: event.target.value }); }} /></label>; })}<div className="resource-form-actions"><button className="primary-btn" disabled={saving}>{saving ? 'Saving...' : 'Save Profile'}</button></div></form> : <div className="resource-details"><div><span>Name</span><strong>{profile.firstName} {profile.lastName}</strong></div><div><span>Email</span><strong>{profile.email}</strong></div>{(isSuperAdmin ? [['phone', 'Phone']] : fields.slice(2)).map(([key, label]) => <div key={key}><span>{label}</span><strong>{profile[key] || '-'}</strong></div>)}</div>}</section></Layout>;
}
