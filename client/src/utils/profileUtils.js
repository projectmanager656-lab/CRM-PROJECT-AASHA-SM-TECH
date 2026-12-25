/**
 * Utilities for formatting authenticated CRM user profile data consistently
 * across Super Admin, Admin, and Employee layouts.
 */

export function getUserFullName(user) {
  if (!user) return 'User';
  if (user.personalInfo?.fullName) return user.personalInfo.fullName.trim();
  const first = user.firstName?.trim() || '';
  const last = user.lastName?.trim() || '';
  if (first && last) return `${first} ${last}`;
  if (first) return first;
  if (user.name?.trim()) return user.name.trim();
  if (user.email) return user.email.split('@')[0];
  return 'User';
}

export function getUserInitials(name) {
  if (!name) return 'U';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

export function getUserRoleLabel(user) {
  const raw =
    user?.jobDetails?.designation ||
    user?.designation ||
    user?.role ||
    '';
  if (!raw) return 'Member';
  return String(raw)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getUserAvatar(user) {
  return (
    user?.personalInfo?.profilePhoto ||
    user?.profilePhoto ||
    user?.avatar ||
    user?.photo ||
    ''
  );
}

export function getBaseRouteForRole(role) {
  if (role === 'super_admin') return '/super-admin';
  if (role === 'admin') return '/admin';
  return '/user';
}
