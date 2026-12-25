import React from 'react';
import UserLayout from '../components/UserLayout';
import Tasks from './Tasks';

export default function HRTaskAllocation({ Layout = UserLayout }) {
  return (
    <Tasks
      Layout={Layout}
      pageTitle="Task Management & Allocation"
      pageSubtitle="Allocate tasks across departments and employees, track lifecycle progress, reviews, escalations, and workload analytics."
    />
  );
}
