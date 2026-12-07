import AdminLayout from '../components/AdminLayout';
import HRTaskAllocation from '../../UserDashboard/users/Tasks/HRTaskAllocation';

export default function Tasks({ Layout = AdminLayout }) {
  return <HRTaskAllocation Layout={Layout} />;
}
