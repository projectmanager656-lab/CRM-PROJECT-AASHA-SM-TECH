import React from 'react';
import UserLayout from '../components/UserLayout';
import Projects from './Projects';

export default function HRProjectAllocation({ Layout = UserLayout }) {
  return (
    <Projects
      Layout={Layout}
      pageTitle="Project Management & Allocation"
      pageSubtitle="Plan projects, allocate employees across departments, monitor workloads, budgets, risks, approvals, and performance."
    />
  );
}
