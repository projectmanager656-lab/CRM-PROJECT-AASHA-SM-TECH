import { Router } from 'express';
import GlobalEmployeeController from '../controllers/GlobalEmployeeController.js';
import { authenticateToken, authorizeHrOrAdmin } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticateToken);
router.use(authorizeHrOrAdmin);

// Dashboard Analytics
router.get('/dashboard-analytics', GlobalEmployeeController.getDashboardAnalytics);

// Recommendation Letters
router.get('/recommendation-letters', GlobalEmployeeController.listRecommendationLetters);
router.post('/recommendation-letters', GlobalEmployeeController.createRecommendationLetter);
router.put('/recommendation-letters/:id', GlobalEmployeeController.updateRecommendationLetter);
router.post('/recommendation-letters/:id/issue', GlobalEmployeeController.issueRecommendationLetter);
router.delete('/recommendation-letters/:id', GlobalEmployeeController.deleteRecommendationLetter);

// Corporate ID Cards Management
router.get('/id-cards/dashboard', GlobalEmployeeController.getIdCardDashboard);
router.get('/id-cards', GlobalEmployeeController.listIdCards);
router.post('/id-cards', GlobalEmployeeController.generateIdCard);
router.get('/id-cards/:id', GlobalEmployeeController.getIdCardById);
router.put('/id-cards/:id', GlobalEmployeeController.updateIdCard);
router.post('/id-cards/:id/reissue', GlobalEmployeeController.reissueIdCard);
router.post('/id-cards/:id/deactivate', GlobalEmployeeController.deactivateIdCard);
router.get('/id-cards/:id/history', GlobalEmployeeController.getIdCardHistory);

// Individual Employee 360 & Operations
router.get('/:id/360', GlobalEmployeeController.getEmployee360);
router.post('/:id/transfer', GlobalEmployeeController.transferDepartment);
router.post('/:id/exit', GlobalEmployeeController.initiateExit);
router.patch('/:id/exit-clearance', GlobalEmployeeController.updateExitClearance);
router.get('/:id/id-card', GlobalEmployeeController.generateIdCardPayload);
router.post('/:id/documents', GlobalEmployeeController.uploadEmployeeDocument);

export default router;
