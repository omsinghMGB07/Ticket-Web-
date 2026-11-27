import jwt from 'jsonwebtoken';

/**
 * Reads and validates the symmetric HMAC secret used to sign and verify JWTs.
 */
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long.');
  }

  return secret;
}

/**
 * Issues a signed HS256 JWT containing the user's MongoDB ObjectId as `sub`.
 */
export default function generateToken(userId) {
  return jwt.sign({ sub: userId.toString() }, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d'
  });
}
