import { Router } from 'express';
import {
  createTicket,
  deleteTicket,
  getTicket,
  getTicketActivity,
  getUserTicketStats,
  listTickets,
  updateTicket
} from '../controllers/ticketController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import {
  validateCreateTicket,
  validateObjectIdParam,
  validateTicketQuery,
  validateUpdateTicket
} from '../middleware/validationMiddleware.js';

const router = Router();
const validateTicketId = validateObjectIdParam('ticketId');

// All ticket routes require an authenticated user.
router.use(authMiddleware);

router.get('/stats', getUserTicketStats);
router.route('/')
  .get(validateTicketQuery, listTickets)
  .post(validateCreateTicket, createTicket);
router.get('/:ticketId/activity', validateTicketId, getTicketActivity);
router.route('/:ticketId')
  .get(validateTicketId, getTicket)
  .put(validateTicketId, validateUpdateTicket, updateTicket)
  .patch(validateTicketId, validateUpdateTicket, updateTicket)
  .delete(validateTicketId, deleteTicket);

export default router;
