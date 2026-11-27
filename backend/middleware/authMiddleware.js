import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { getJwtSecret } from '../utils/generateToken.js';

/**
 * Authenticates requests via an `Authorization: Bearer <token>` header
 * and attaches the sanitized user document to `req.user`.
 */
export default async function authMiddleware(req, res, next) {
  const authorization = req.headers.authorization;
  const match = typeof authorization === 'string'
    ? authorization.match(/^Bearer\s+(\S+)$/i)
    : null;

  if (!match) {
    return res.status(401).json({ message: 'Authentication is required.' });
  }

  try {
    // Restrict verification to HS256 to prevent algorithm-confusion attacks.
    const payload = jwt.verify(match[1], getJwtSecret(), { algorithms: ['HS256'] });
    if (!payload || typeof payload !== 'object' || !mongoose.isValidObjectId(payload.sub)) {
      return res.status(401).json({ message: 'The authentication token is invalid or expired.' });
    }

    const user = await User.findById(payload.sub).select('_id name email role');

    if (!user) {
      return res.status(401).json({ message: 'The account for this token no longer exists.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError'
      || error.name === 'TokenExpiredError'
      || error.name === 'NotBeforeError'
    ) {
      return res.status(401).json({ message: 'The authentication token is invalid or expired.' });
    }
    return next(error);
  }
}
