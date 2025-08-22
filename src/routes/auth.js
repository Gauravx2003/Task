const express = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');

const router = express.Router();

const loginSchema = z.object({
  username: z.string().min(3),
  password: z.string().min(1),
  email: z.string().email().optional(),
});

// POST /auth/login - Mock authentication accepting any username/password
router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { username, email } = parsed.data;
  const prisma = req.app.get('prisma');

  try {
    // Mock authentication - create user if not exists, or find existing user
    let user = await prisma.user.findUnique({ where: { username } });
    if (!user) {
      user = await prisma.user.create({ data: { username, email } });
    } else if (email && !user.email) {
      // Update existing user with email if provided
      user = await prisma.user.update({ 
        where: { id: user.id }, 
        data: { email } 
      });
    }

    const token = jwt.sign(
      { sub: user.id, username },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.json({ token });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed', detail: String(error) });
  }
});

module.exports = router;
