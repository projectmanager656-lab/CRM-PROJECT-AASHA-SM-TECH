import AdminLayout from '../components/AdminLayout';
import UserLeaveRequests from '../../UserDashboard/users/LeaveRequests/LeaveRequests';

export default function LeaveRequests({ Layout = AdminLayout }) {
  return <UserLeaveRequests Layout={Layout} />;
}
