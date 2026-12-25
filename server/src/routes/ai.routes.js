import { Router } from 'express';
import { authenticateToken, requirePermission } from '../middleware/auth.middleware.js';
import { AIAssistantController } from '../controllers/AIAssistantController.js';

const router = Router();

// Protect all AI assistant routes with authenticated session
router.use(authenticateToken);

router.get('/status', AIAssistantController.getStatus);
router.post('/chat', AIAssistantController.chat);
router.get('/search', AIAssistantController.search);
router.post('/confirm-create', AIAssistantController.confirmCreate);
router.get('/analyze/tasks', requirePermission('projects', 'tasks', 'view'), AIAssistantController.analyzeTasks);
router.get('/analyze/project/:id', requirePermission('projects', 'projects', 'view'), AIAssistantController.analyzeProject);

export default router;
