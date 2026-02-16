require('dotenv').config();

const express = require('express');
const compression = require('compression');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { query, healthCheck } = require('./src/lib/database');
const storage = require('./src/lib/storage');

// ---- Env ----
const {
  NODE_ENV = 'development',
  CORS_ORIGIN = 'http://localhost:3000',
  DATABASE_URL,
} = process.env;

if (!DATABASE_URL) {
  // eslint-disable-next-line no-console
  console.warn('⚠️  Missing DATABASE_URL in backend .env');
}

// ---- App ----
const app = express();

// Security & perf
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Compression with Brotli support (prefers Brotli, falls back to gzip)
app.use(
  compression({
    filter: (req, res) => {
      // Don't compress if client doesn't support it
      if (req.headers['x-no-compression']) {
        return false;
      }
      // Use compression middleware's default filter
      return compression.filter(req, res);
    },
    // Level 6 is a good balance between speed and compression ratio
    level: 6,
    // Threshold: only compress responses larger than 1KB
    threshold: 1024,
    // Compression algorithms (compression package supports gzip, deflate by default)
    // Note: Brotli requires Node.js 10.16.0+ and additional setup
  })
);

// CORS
const corsOrigins = CORS_ORIGIN.split(',').map((s) => s.trim());
app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204, // Some legacy browsers (IE11, various SmartTVs) choke on 204
  })
);

// Body parsing
app.use(express.json({ limit: '1mb' }));
// Multer for multipart (must be before routes that use it)
const multer = require('multer');
const uploadMulter = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Rate limit (basic)
app.use(
  '/api/',
  rateLimit({
    windowMs: 60 * 1000,
    max: 120, // 120 req/min per IP
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// ---- Database pool and storage available on every request ----
app.use((req, _res, next) => {
  req.db = { query };
  req.admin = {
    storage: {
      from: (bucket) => ({
        remove: (paths) => storage.remove(bucket, paths),
        createSignedUrl: (storagePath, expiresIn) => storage.createSignedUrl(bucket, storagePath, expiresIn),
      }),
    },
  };
  next();
});

// ---- Health ----
app.get('/healthz', async (_req, res) => {
  const dbOk = await healthCheck();
  res.json({ ok: dbOk, env: NODE_ENV, database: dbOk ? 'connected' : 'disconnected' });
});

// ---- Routes ----
const me = require('./src/routes/me');
const timeLogs = require('./src/routes/timeLogs');
const tasks = require('./src/routes/tasks');
const leave = require('./src/routes/leave');
const people = require('./src/routes/people');
const checkins = require('./src/routes/checkins');
const attendanceRoutes = require('./src/routes/attendance');
const timesheet = require('./src/routes/timesheet');
const reimbursements = require('./src/routes/reimbursements');
const organization = require('./src/routes/organization');
const announcements = require('./src/routes/announcements');
const projects = require('./src/routes/projects');
const bugReports = require('./src/routes/bugReports');
const clients = require('./src/routes/clients');
const notifications = require('./src/routes/notifications');
const billables = require('./src/routes/billables');
const expenses = require('./src/routes/expenses');
const aura = require('./src/routes/aura');
const auraAdmin = require('./src/routes/auraAdmin');
const adSpend = require('./src/routes/adSpend');
const authRoutes = require('./src/routes/auth');
// Mount
app.use('/api/auth', authRoutes);
app.use('/api/me', me);
app.use('/api/time-logs', timeLogs);
app.use('/api/tasks', tasks);
app.use('/api/projects', projects);
app.use('/api/leave', leave);
app.use('/api/people', people);
app.use('/api/checkins', checkins);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/timesheet', timesheet);
app.use('/api/reimbursements', reimbursements);
app.use('/api/organization', organization);
app.use('/api/announcements', announcements);
app.use('/api/bug-reports', bugReports);
app.use('/api/notifications', notifications);
app.use('/api/clients', clients);
app.use('/api/billables', billables);
app.use('/api/expenses', expenses);
app.use('/api/aura', aura);
app.use('/api/aura', auraAdmin);
app.use('/api/ad-spend', adSpend);

// Storage upload (authenticated)
const auth = require('./src/middleware/auth');
app.post('/api/storage/upload', auth, uploadMulter.single('file'), async (req, res) => {
  try {
    const bucket = (req.body?.bucket || req.query?.bucket || '').trim();
    const pathParam = (req.body?.path || req.query?.path || '').trim();
    const file = req.file;
    if (!bucket || !pathParam || !file) {
      return res.status(400).json({ error: 'bucket, path, and file are required' });
    }
    const allowed = ['avatars', 'announcements', 'bug-reports', 'expenses', 'clients', 'ad-spend', 'reimbursements', 'client-assets'];
    if (!allowed.includes(bucket)) {
      return res.status(400).json({ error: 'Invalid bucket' });
    }
    const { upload } = require('./src/lib/storage');
    const result = await upload(bucket, pathParam, file.buffer);
    if (result.error) return res.status(500).json({ error: result.error.message });
    res.json({ path: pathParam, url: result.data?.signedUrl || null });
  } catch (e) {
    console.error('Storage upload error:', e);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// Storage download (signed URL - token validates access)
app.get('/api/storage/download', (req, res) => {
  const token = req.query.token;
  if (!token) return res.status(400).json({ error: 'Missing token' });
  const parsed = storage.verifyToken(token);
  if (!parsed) return res.status(403).json({ error: 'Invalid or expired token' });
  const fullPath = storage.getLocalPath(parsed.bucket, parsed.storagePath);
  const pathModule = require('path');
  const fsModule = require('fs');
  if (!fsModule.existsSync(fullPath)) return res.status(404).json({ error: 'File not found' });
  res.sendFile(pathModule.resolve(fullPath), { headers: { 'Content-Disposition': 'attachment' } }, (err) => {
    if (err && !res.headersSent) res.status(500).json({ error: 'Download failed' });
  });
});

// Health check endpoint for ALB/CloudFront (before 404 handler)
app.get('/api/healthz', async (_req, res) => {
  const dbOk = await healthCheck();
  res.json({ ok: dbOk, env: NODE_ENV, database: dbOk ? 'connected' : 'disconnected' });
});

// 404 for unknown api routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler (last)
app.use((err, _req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Server error' });
});

// ---- Auto-logout at midnight ----
async function autoLogoutAtMidnight() {
  try {
    const now = new Date();
    const today = new Date(now);
    today.setUTCHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

    const todayISO = today.toISOString();
    const tomorrowISO = tomorrow.toISOString();

    const openResult = await query(
      `SELECT id, clock_in, user_id FROM time_logs
       WHERE clock_out IS NULL AND project_id IS NULL
       AND clock_in >= $1 AND clock_in < $2`,
      [todayISO, tomorrowISO]
    );
    const openShifts = openResult.rows;

    if (!openShifts || openShifts.length === 0) {
      return;
    }

    const endOfDay = new Date(today);
    endOfDay.setUTCHours(23, 59, 59, 999);
    const endOfDayISO = endOfDay.toISOString();

    let closedCount = 0;
    for (const shift of openShifts) {
      const clockIn = new Date(shift.clock_in);
      const diffMs = endOfDay.getTime() - clockIn.getTime();
      const totalHours = Math.max(0, diffMs / (1000 * 60 * 60));

      try {
        await query(
          'UPDATE time_logs SET clock_out = $1, total_hours = $2 WHERE id = $3',
          [endOfDayISO, totalHours, shift.id]
        );
        closedCount++;
      } catch (updateErr) {
        console.error(`Error auto-logging out shift ${shift.id}:`, updateErr);
      }
    }

    if (closedCount > 0) {
      console.log(`✅ Auto-logged out ${closedCount} shift(s) at midnight`);
    }
  } catch (err) {
    console.error('Error in auto-logout at midnight:', err);
  }
}

// Check every minute if it's midnight (UTC)
let lastCheckedDate = new Date().toISOString().slice(0, 10);
setInterval(() => {
  const now = new Date();
  const currentDate = now.toISOString().slice(0, 10);
  const currentHour = now.getUTCHours();
  const currentMinute = now.getUTCMinutes();

  // Run at 00:00 UTC (midnight)
  if (currentDate !== lastCheckedDate && currentHour === 0 && currentMinute === 0) {
    lastCheckedDate = currentDate;
    autoLogoutAtMidnight();
  }
}, 60000); // Check every minute

// Also create a route for external cron services
app.post('/api/cron/auto-logout', async (req, res) => {
  // Optional: Add a secret token check for security
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers['x-cron-secret'] !== cronSecret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  await autoLogoutAtMidnight();
  res.json({ ok: true, message: 'Auto-logout check completed' });
});

// ---- Start ----
const HOST = '0.0.0.0';
const PORT = process.env.PORT || 5000; // Render injects PORT

app.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`✅ API listening on http://${HOST}:${PORT} (${NODE_ENV})`);
});
