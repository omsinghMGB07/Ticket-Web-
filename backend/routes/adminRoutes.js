import { Router } from 'express';
import {
  getDashboardStats,
  getTicketAsAdmin,
  listActivityLogs,
  listAllTickets,
  listUsers,
  updateTicketAsAdmin,
  updateTicketPriorityAsAdmin,
  updateTicketStatusAsAdmin
} from '../controllers/adminController.js';
import adminMiddleware from '../middleware/adminMiddleware.js';
import authMiddleware from '../middleware/authMiddleware.js';
import {
  validateActivityQuery,
  validateAdminPriorityUpdate,
  validateAdminStatusUpdate,
  validateAdminTicketUpdate,
  validateObjectIdParam,
  validateTicketQuery,
  validateUserListQuery
} from '../middleware/validationMiddleware.js';

const router = Router();
const validateTicketId = validateObjectIdParam('ticketId');

// Admin endpoints enforce both authentication and `admin` role authorization.
router.use(authMiddleware, adminMiddleware);

router.get('/tickets', validateTicketQuery, listAllTickets);
router.get('/tickets/:ticketId', validateTicketId, getTicketAsAdmin);
router.patch('/tickets/:ticketId', validateTicketId, validateAdminTicketUpdate, updateTicketAsAdmin);
router.patch('/tickets/:ticketId/status', validateTicketId, validateAdminStatusUpdate, updateTicketStatusAsAdmin);
router.patch('/tickets/:ticketId/priority', validateTicketId, validateAdminPriorityUpdate, updateTicketPriorityAsAdmin);
router.get('/stats', getDashboardStats);
router.get('/activity', validateActivityQuery, listActivityLogs);
router.get('/users', validateUserListQuery, listUsers);

export default router;
