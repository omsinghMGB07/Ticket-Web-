/**
 * Restricts route access to authenticated users with the `admin` role.
 * Must be mounted after `authMiddleware`.
 */
export default function adminMiddleware(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication is required.' });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Administrator access is required.' });
  }

  return next();
}
