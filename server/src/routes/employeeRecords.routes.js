import { Router } from 'express';
import { AttendanceController, LeaveController } from '../controllers/EmployeeRecordController.js';
import { AttendanceSuiteController } from '../controllers/AttendanceSuiteController.js';
import { authenticateToken, requirePermission } from '../middleware/auth.middleware.js';

export const attendanceRouter = Router();
attendanceRouter.use(authenticateToken);

// Static & module routes (must precede /:id)
attendanceRouter.get('/summary', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.summary);
attendanceRouter.get('/roster', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.roster);
attendanceRouter.get('/calendar', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.calendar);
attendanceRouter.get('/missing-punches', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.missingPunches);
attendanceRouter.get('/overtime', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.listOvertime);
attendanceRouter.get('/audit-history', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.auditHistory);
attendanceRouter.get('/export', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.exportCsv);

attendanceRouter
  .route('/regularizations')
  .get(requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.listRegularizations)
  .post(requirePermission('hrms', 'attendance', 'create'), AttendanceSuiteController.createRegularization);
attendanceRouter.patch('/regularizations/:id/review', requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.reviewRegularization);
attendanceRouter.delete('/regularizations/:id', requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.deleteRegularization);

attendanceRouter
  .route('/shifts')
  .get(requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.listShifts)
  .post(requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.createShift);
attendanceRouter
  .route('/shifts/:id')
  .put(requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.updateShift)
  .delete(requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.deleteShift);
attendanceRouter.post('/shifts/:id/assign', requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.assignShift);

attendanceRouter
  .route('/policies')
  .get(requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.getPolicies)
  .put(requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.updatePolicies);

attendanceRouter
  .route('/holidays')
  .get(requirePermission('hrms', 'attendance', 'view'), AttendanceSuiteController.listHolidays)
  .post(requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.createHoliday);
attendanceRouter
  .route('/holidays/:id')
  .put(requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.updateHoliday)
  .delete(requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.deleteHoliday);

attendanceRouter
  .route('/')
  .get(requirePermission('hrms', 'attendance', 'view'), AttendanceController.list)
  .post(requirePermission('hrms', 'attendance', 'create'), AttendanceController.mark);

attendanceRouter.get('/:id', requirePermission('hrms', 'attendance', 'view'), AttendanceController.get);
attendanceRouter.patch('/:id/checkout', requirePermission('hrms', 'attendance', 'edit'), AttendanceController.checkout);
attendanceRouter.patch('/:id/overtime', requirePermission('hrms', 'attendance', 'edit'), AttendanceSuiteController.reviewOvertime);
attendanceRouter.put('/:id', requirePermission('hrms', 'attendance', 'edit'), AttendanceController.update);
attendanceRouter.delete('/:id', requirePermission('hrms', 'attendance', 'edit'), AttendanceController.delete);
export const leaveRouter=Router();leaveRouter.use(authenticateToken);leaveRouter.route('/').get(requirePermission('hrms','leave_requests','view'),LeaveController.list).post(requirePermission('hrms','leave_requests','create'),LeaveController.create);leaveRouter.get('/:id',requirePermission('hrms','leave_requests','view'),LeaveController.get);leaveRouter.put('/:id',requirePermission('hrms','leave_requests','edit'),LeaveController.update);leaveRouter.patch('/:id',requirePermission('hrms','leave_requests','edit'),LeaveController.update);leaveRouter.delete('/:id',requirePermission('hrms','leave_requests','delete'),LeaveController.delete);leaveRouter.patch('/:id/status',requirePermission('hrms','leave_requests','approve'),LeaveController.review);

