import AdminLayout from '../components/AdminLayout';
import HRDocuments from '../../UserDashboard/users/Documents/Documents';

export default function Documents({ Layout = AdminLayout }) {
  return <HRDocuments Layout={Layout} />;
}
