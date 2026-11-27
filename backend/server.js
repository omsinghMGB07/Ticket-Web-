import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { connectDB, disconnectDB } from './config/db.js';
import User from './models/User.js';
import { errorMiddleware, notFoundMiddleware } from './middleware/errorMiddleware.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import commentRoutes from './routes/commentRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import {
  flushTicketEvents,
  registerDefaultWorkflowSubscribers
} from './services/eventService.js';

const app = express();
const allowedOrigins = (
  process.env.CLIENT_ORIGIN
  || process.env.CLIENT_URL
  || 'http://localhost:5173'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Security, CORS, body parsing, and HTTP request logging middleware
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    const corsError = new Error('This origin is not allowed by the CORS policy.');
    corsError.statusCode = 403;
    return callback(corsError);
  }
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Register in-process event-driven workflow subscribers
registerDefaultWorkflowSubscribers();

// Health check & API route modules
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});
app.use('/api/auth', authRoutes);
app.use('/api/tickets/:ticketId/comments', commentRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/admin', adminRoutes);

// 404 fallback and centralized error handler
app.use(notFoundMiddleware);
app.use(errorMiddleware);

async function seedInMemoryAdminIfConfigured() {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || typeof password !== 'string' || password.length < 12) {
    return;
  }

  const existing = await User.findOne({ email }).select('_id');
  if (!existing) {
    await User.create({ name, email, password, role: 'admin' });
    console.log(`[DB] Seeded in-memory admin account: ${email}`);
  }
}

async function startServer() {
  const { isInMemory } = await connectDB();

  // In-memory MongoDB resets per process, so auto-seed the configured dev admin on startup.
  if (isInMemory) {
    await seedInMemoryAdminIfConfigured();
  }

  const port = Number(process.env.PORT) || 5000;
  const server = app.listen(port, () => {
    console.log(`API server listening on port ${port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received; closing the HTTP server.`);
    server.close(async () => {
      await flushTicketEvents();
      await disconnectDB();
      process.exit(0);
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

// Skip automatic DB connection and port binding when imported by tests.
if (process.env.NODE_ENV !== 'test') {
  startServer().catch((error) => {
    console.error('Failed to start API server:', error);
    process.exitCode = 1;
  });
}

export default app;
