import SuperAdminLayout from '../components/SuperAdminLayout';
import UserLeaveRequests from '../../UserDashboard/users/LeaveRequests/LeaveRequests';

export default function LeaveRequests({ Layout = SuperAdminLayout }) {
  return <UserLeaveRequests Layout={Layout} />;
}
