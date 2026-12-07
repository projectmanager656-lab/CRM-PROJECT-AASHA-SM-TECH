import React from 'react';
import AdminLayout from '../components/AdminLayout';
import GlobalEmployeeManagement from '../../GlobalEmployeeManagement/GlobalEmployeeManagement';

/**
 * Admin Employee Management Module
 * Matches Super Admin Employee Management UI & core lifecycle functionality,
 * wrapped within AdminLayout and governed by Admin RBAC access controls.
 */
export default function AdminEmployees({ Layout = AdminLayout }) {
  return <GlobalEmployeeManagement Layout={Layout} />;
}
