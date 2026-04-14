import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { connectDB } from './db';
import { authMiddleware } from './middleware';
import { User } from './models/User';
import { QuestProgress } from './models/QuestProgress';
import authRouter from './routes/auth';
import classroomsRouter from './routes/classrooms';
import progressRouter from './routes/progress';

const app = express();

app.use(morgan('dev'));
app.use(
  cors({
    origin: (origin, cb) => cb(null, origin || '*'),
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  })
);
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────────────────────

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'XRPL Visualizer API', version: '2.0.0' });
});

app.use('/api/auth', authRouter);
app.use('/api/classrooms', classroomsRouter);
app.use('/api/progress', progressRouter);

/** Get current authenticated user profile + progress summary */
app.get('/api/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user!.sub, 'username createdAt').lean();
    if (!user) return res.status(404).json({ error: 'User not found' });
    const progressRows = await QuestProgress.find({ userId: req.user!.sub }).lean();
    const completed = progressRows.filter((r) => r.completed).length;
    return res.json({ ...user, completed_quests: completed, progress: progressRows });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT || '3001');

connectDB()
  .then(() => {
    app.listen(PORT, () =>
      console.log(`🚀 XRPL Visualizer API running on http://localhost:${PORT}`)
    );
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
  });
