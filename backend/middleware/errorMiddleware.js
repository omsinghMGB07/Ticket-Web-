/**
 * Forwards unmatched API routes to the centralized error handler with HTTP 404.
 */
export function notFoundMiddleware(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

/**
 * Centralized Express error-handling middleware.
 * Normalizes Mongoose validation, duplicate-key, and cast errors into clean JSON responses.
 */
export function errorMiddleware(error, req, res, next) {
  if (res.headersSent) return next(error);

  let statusCode = error.statusCode || error.status || 500;
  let message = error.message || 'An unexpected server error occurred.';

  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(error.errors).map((item) => item.message).join(' ');
  } else if (error.code === 11000) {
    statusCode = 409;
    const field = Object.keys(error.keyPattern ?? {})[0] || 'value';
    message = `A record with that ${field} already exists.`;
  } else if (error.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${error.path}.`;
  }

  if (statusCode >= 500) {
    console.error(error);
    message = 'An unexpected server error occurred.';
  }

  res.status(statusCode).json({
    message,
    ...(process.env.NODE_ENV === 'development' && statusCode >= 500
      ? { stack: error.stack }
      : {})
  });
}
