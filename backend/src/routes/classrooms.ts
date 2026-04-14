import { Router } from 'express';
import mongoose from 'mongoose';
import { Classroom } from '../models/Classroom';
import { User } from '../models/User';
import { QuestProgress } from '../models/QuestProgress';
import { authMiddleware } from '../middleware';

const router = Router();

function genCode(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function serializeClassroom(c: any) {
  return {
    ...c,
    id: c._id.toString(),
    owner_name: (c.ownerId as any)?.username,
    member_count: c.members.length,
  };
}

// ── Public routes ─────────────────────────────────────────────────────────────

/** List all classrooms with member count. Optional ?limit=N for latest N. */
router.get('/', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 0;
    let query = Classroom.find().populate('ownerId', 'username').sort({ createdAt: -1 });
    if (limit > 0) query = query.limit(limit) as typeof query;

    const classrooms = await query.lean();
    return res.json(classrooms.map(serializeClassroom));
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Protected routes (must come before /:id to avoid route conflict) ──────────

/** List only classrooms the authenticated user has joined */
router.get('/mine', authMiddleware, async (req, res) => {
  console.log('[/mine] req.user:', req.user);

  let userId: mongoose.Types.ObjectId;
  try {
    userId = new mongoose.Types.ObjectId(req.user!.sub);
    console.log('[/mine] parsed userId:', userId);
  } catch (err) {
    console.error('[/mine] invalid ObjectId from sub:', req.user!.sub, err);
    return res.status(400).json({ error: 'Invalid user id in token' });
  }

  try {
    const classrooms = await Classroom.find({ 'members.userId': userId })
      .populate('ownerId', 'username')
      .sort({ createdAt: -1 })
      .lean();

    console.log('[/mine] found', classrooms.length, 'classrooms for user', userId);
    return res.json(classrooms.map(serializeClassroom));
  } catch (err) {
    console.error('[/mine] DB query error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/** Get one classroom + scoreboard */
router.get('/:id', async (req, res) => {
  try {
    const classroom = await Classroom.findById(req.params.id)
      .populate('ownerId', 'username')
      .lean();
    if (!classroom) return res.status(404).json({ error: 'Not found' });

    const memberIds = classroom.members.map((m) => m.userId);
    const users = await User.find({ _id: { $in: memberIds } }, 'username').lean();

    const scoreboard = await Promise.all(
      users.map(async (u) => {
        const done = await QuestProgress.find({ userId: u._id, completed: true }).lean();
        const lastActivity = done.reduce<Date | null>((acc, r) => {
          if (!r.completedAt) return acc;
          return !acc || r.completedAt > acc ? r.completedAt : acc;
        }, null);
        return {
          id: u._id,
          username: u.username,
          completed_quests: done.length,
          last_activity: lastActivity,
        };
      })
    );

    scoreboard.sort((a, b) => {
      if (b.completed_quests !== a.completed_quests)
        return b.completed_quests - a.completed_quests;
      if (!a.last_activity) return 1;
      if (!b.last_activity) return -1;
      return a.last_activity.getTime() - b.last_activity.getTime();
    });

    return res.json({
      ...classroom,
      id: classroom._id.toString(),
      owner_name: (classroom.ownerId as any)?.username,
      scoreboard,
    });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Protected routes ──────────────────────────────────────────────────────────

/** Create a classroom */
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Classroom name is required' });
    if (name.length > 64) return res.status(400).json({ error: 'Name too long (max 64 chars)' });

    let code = '';
    let attempts = 0;
    do {
      code = genCode();
      attempts++;
    } while ((await Classroom.exists({ code })) && attempts < 10);

    const classroom = await Classroom.create({
      name: name.trim(),
      code,
      ownerId: req.user!.sub,
      members: [{ userId: req.user!.sub }],
    });

    return res.status(201).json(classroom);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/** Join a classroom by code */
router.post('/join', authMiddleware, async (req, res) => {
  try {
    const { code } = req.body;
    if (!code?.trim()) return res.status(400).json({ error: 'Join code is required' });

    const classroom = await Classroom.findOne({ code: code.trim().toUpperCase() });
    if (!classroom) return res.status(404).json({ error: 'Classroom not found' });

    const alreadyMember = classroom.members.some(
      (m) => m.userId.toString() === req.user!.sub
    );
    if (!alreadyMember) {
      classroom.members.push({ userId: req.user!.sub as any, joinedAt: new Date() });
      await classroom.save();
    }

    return res.json({ message: 'Joined!', classroom });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
