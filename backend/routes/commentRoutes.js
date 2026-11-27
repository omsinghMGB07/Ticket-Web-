import { Router } from 'express';
import { addComment, listComments } from '../controllers/commentController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { validateCommentBody, validateObjectIdParam } from '../middleware/validationMiddleware.js';

// Merge parent `:ticketId` param from `/api/tickets/:ticketId/comments`
const router = Router({ mergeParams: true });
const validateTicketId = validateObjectIdParam('ticketId');

router.use(authMiddleware, validateTicketId);
router.route('/')
  .get(listComments)
  .post(validateCommentBody, addComment);

export default router;
