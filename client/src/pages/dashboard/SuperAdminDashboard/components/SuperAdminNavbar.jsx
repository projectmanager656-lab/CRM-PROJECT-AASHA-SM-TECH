import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../../../../context/AppContext';
import {
  getBaseRouteForRole,
  getUserAvatar,
  getUserFullName,
  getUserInitials,
  getUserRoleLabel,
} from '../../../../utils/profileUtils';
import NotificationDropdown from './NotificationDropdown';
import MessageDropdown from '../../../../components/messaging/MessageDropdown';

export default function SuperAdminNavbar({ user: propUser, title, onLogout }) {
  const { user: ctxUser, logout } = useContext(AppContext);
  const navigate = useNavigate();
  const [searchValue, setSearchValue] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const user = propUser || ctxUser;
  const fullName = getUserFullName(user);
  const initials = getUserInitials(fullName);
  const roleLabel = getUserRoleLabel(user);
  const email = user?.email || '';
  const avatarUrl = getUserAvatar(user);
  const baseRoute = getBaseRouteForRole(user?.role);

  useEffect(() => {
    const handleOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleLogoutClick = () => {
    setProfileOpen(false);
    if (onLogout) {
      onLogout();
    } else if (logout) {
      logout();
      navigate('/login');
    }
  };

  return (
    <header className="superadmin-header">
      <div className="superadmin-header-main">
        <button type="button" className="mobile-menu-button" aria-label="Toggle menu">☰</button>
        <div className="superadmin-title-group">
          <span className="eyebrow">System overview</span>
          <h1>{title}</h1>
        </div>
      </div>

      <div className="superadmin-header-actions">
        <label className="superadmin-search" aria-label="Search system">
          <svg className="crm-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search employees, projects, settings..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchValue('');
            }}
          />
          {searchValue && (
            <button
              type="button"
              className="crm-search-clear"
              onClick={() => setSearchValue('')}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </label>

        <div className="topbar-icon-cluster">
          <NotificationDropdown />
          <MessageDropdown />

          <button
            type="button"
            className="header-icon-button topbar-settings-btn"
            onClick={() => navigate(`${baseRoute}/settings`)}
            aria-label="Settings"
            title="Settings"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>

        <div className="superadmin-profile-wrap" ref={profileRef}>
          <button
            type="button"
            className={`superadmin-profile-chip ${profileOpen ? 'open' : ''}`}
            onClick={() => setProfileOpen((prev) => !prev)}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            title={email ? `${fullName} (${email})` : fullName}
          >
            <div className="profile-avatar">
              {avatarUrl ? <img src={avatarUrl} alt={fullName} /> : initials}
              <span className="profile-online-dot" aria-hidden="true" />
            </div>
            <div className="profile-copy">
              <strong>{fullName}</strong>
              <span>{roleLabel}{email ? ` • ${email}` : ''}</span>
            </div>
            <svg className={`chip-caret ${profileOpen ? 'rotated' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {profileOpen && (
            <div className="superadmin-topbar-dropdown" role="menu">
              <div className="topbar-dropdown-header">
                <div className="profile-avatar profile-avatar-lg">
                  {avatarUrl ? <img src={avatarUrl} alt={fullName} /> : initials}
                </div>
                <div className="topbar-dropdown-identity">
                  <strong>{fullName}</strong>
                  {email && <span className="dropdown-email">{email}</span>}
                  <span className="dropdown-role-pill">{roleLabel}</span>
                </div>
              </div>

              <div className="dropdown-divider" />

              <button
                type="button"
                role="menuitem"
                className="topbar-dropdown-item"
                onClick={() => { setProfileOpen(false); navigate(`${baseRoute}/profile`); }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                <span>View Profile</span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="topbar-dropdown-item"
                onClick={() => { setProfileOpen(false); navigate(`${baseRoute}/profile/edit`); }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                <span>Edit Profile</span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="topbar-dropdown-item"
                onClick={() => { setProfileOpen(false); navigate(`${baseRoute}/settings`); }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
                <span>Account Settings</span>
              </button>

              <div className="dropdown-divider" />

              <button
                type="button"
                role="menuitem"
                className="topbar-dropdown-item dropdown-logout-btn"
                onClick={handleLogoutClick}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
