import { Router } from 'express';
import { QuestProgress } from '../models/QuestProgress';
import { authMiddleware } from '../middleware';

const router = Router();

router.use(authMiddleware);

/** Get current user's full quest progress */
router.get('/', async (req, res) => {
  try {
    const rows = await QuestProgress.find({ userId: req.user!.sub }).lean();
    return res.json(
      rows.map((r) => ({
        quest_index: r.questIndex,
        completed: r.completed,
        completed_at: r.completedAt ?? null,
      }))
    );
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/** Bulk-sync quest progress (array of { questIndex, completed }) */
router.post('/sync', async (req, res) => {
  try {
    const items = req.body;
    if (!Array.isArray(items)) return res.status(400).json({ error: 'Expected array' });

    for (const item of items) {
      const { questIndex, completed } = item;
      if (typeof questIndex !== 'number') continue;

      const existing = await QuestProgress.findOne({ userId: req.user!.sub, questIndex });
      if (existing) {
        existing.completed = !!completed;
        // Preserve completedAt if already set (mirrors SQLite COALESCE logic)
        if (completed && !existing.completedAt) existing.completedAt = new Date();
        await existing.save();
      } else {
        await QuestProgress.create({
          userId: req.user!.sub,
          questIndex,
          completed: !!completed,
          completedAt: completed ? new Date() : undefined,
        });
      }
    }

    return res.json({ ok: true, synced: items.length });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/** Mark a single quest completed */
router.put('/:questIndex', async (req, res) => {
  try {
    const questIndex = parseInt(req.params.questIndex);
    if (isNaN(questIndex)) return res.status(400).json({ error: 'Invalid quest index' });

    const existing = await QuestProgress.findOne({ userId: req.user!.sub, questIndex });
    if (existing) {
      existing.completed = true;
      if (!existing.completedAt) existing.completedAt = new Date();
      await existing.save();
    } else {
      await QuestProgress.create({
        userId: req.user!.sub,
        questIndex,
        completed: true,
        completedAt: new Date(),
      });
    }

    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
