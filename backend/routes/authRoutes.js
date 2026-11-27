import { Router } from 'express';
import { getCurrentUser, login, register } from '../controllers/authController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = Router();

// Public authentication endpoints and JWT-protected profile endpoint
router.post('/register', register);
router.post('/login', login);
router.get('/me', authMiddleware, getCurrentUser);

export default router;
