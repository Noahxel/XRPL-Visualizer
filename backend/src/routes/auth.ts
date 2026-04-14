import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { signToken } from '../middleware';

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(password: string): string | null {
  if (password.length < 8)            return 'Password must be at least 8 characters';
  if (!/[A-Z]/.test(password))        return 'Password must contain at least one uppercase letter';
  if (!/[0-9]/.test(password))        return 'Password must contain at least one number';
  if (!/[!@#$%^&*\-_=+?.]/.test(password)) return 'Password must contain at least one special character (!@#$%^&*-_=+?.)';
  return null;
}

router.post('/register', async (req, res) => {
  try {
    const { email, username, password } = req.body;

    if (!email?.trim() || !username?.trim() || !password) {
      return res.status(400).json({ error: 'Email, username and password are required' });
    }
    if (!EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    if (username.trim().length < 3 || username.trim().length > 32) {
      return res.status(400).json({ error: 'Username must be 3–32 characters' });
    }

    const pwError = validatePassword(password);
    if (pwError) return res.status(400).json({ error: pwError });

    const existing = await User.findOne({ email: email.trim().toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({
      email: email.trim().toLowerCase(),
      username: username.trim(),
      password: hash,
    });
    const token = signToken({ sub: user._id.toString(), username: user.username });

    return res.status(201).json({ token, user: { id: user._id, username: user.username, email: user.email } });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email?.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken({ sub: user._id.toString(), username: user.username });
    return res.json({ token, user: { id: user._id, username: user.username, email: user.email } });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
