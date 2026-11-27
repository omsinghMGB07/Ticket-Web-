import User from '../models/User.js';
import generateToken from '../utils/generateToken.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_BYTES = 72;

function isRequestBody(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body);
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

/**
 * Validates password presence, minimum length, and bcrypt's 72-byte UTF-8 ceiling.
 * Returns an error message string when invalid, or `null` when valid.
 */
function validatePassword(password, { requireMinLength = true } = {}) {
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required.';
  }
  if (requireMinLength && password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return 'Password cannot exceed 72 UTF-8 bytes.';
  }
  return null;
}

/**
 * Registers a new user account with the default `user` role and issues a JWT.
 */
export async function register(req, res, next) {
  try {
    if (!isRequestBody(req.body)) {
      return res.status(400).json({ message: 'Request body must be a JSON object.' });
    }

    const { name, password } = req.body;
    const email = normalizeEmail(req.body.email);
    const normalizedName = typeof name === 'string' ? name.trim() : '';

    if (!normalizedName) {
      return res.status(400).json({ message: 'Name is required.' });
    }
    if (normalizedName.length > 100) {
      return res.status(400).json({ message: 'Name cannot exceed 100 characters.' });
    }
    if (!email) {
      return res.status(400).json({ message: 'Email is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Enter a valid email address no longer than 254 characters.' });
    }

    const passwordError = validatePassword(password, { requireMinLength: true });
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    // Only allow public registration fields; role defaults to 'user' in the schema.
    const user = await User.create({ name: normalizedName, email, password });
    return res.status(201).json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      token: generateToken(user._id)
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Authenticates an existing user by email and password and issues a JWT.
 */
export async function login(req, res, next) {
  try {
    if (!isRequestBody(req.body)) {
      return res.status(400).json({ message: 'Request body must be a JSON object.' });
    }

    const { password } = req.body;
    const email = normalizeEmail(req.body.email);
    if (!email) {
      return res.status(400).json({ message: 'Email is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Enter a valid email address no longer than 254 characters.' });
    }

    const passwordError = validatePassword(password, { requireMinLength: false });
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    const user = await User.findOne({ email }).select('+password');
    const passwordMatches = user ? await user.comparePassword(password) : false;

    if (!user || !passwordMatches) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }

    return res.json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      token: generateToken(user._id)
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Returns the currently authenticated user profile from `req.user`.
 */
export function getCurrentUser(req, res) {
  const { _id, name, email, role } = req.user;
  return res.json({ user: { id: _id, name, email, role } });
}
