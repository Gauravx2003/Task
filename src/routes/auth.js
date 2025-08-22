const express = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');

const router = express.Router();

const loginSchema = z.object({
  username: z.string().min(3),
  password: z.string().min(1),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { username } = parsed.data;
  const prisma = req.app.get('prisma');

  // Create user if not exists (mock auth)
  let user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    user = await prisma.user.create({ data: { username } });
  }

  const token = jwt.sign(
    { sub: user.id, username },
    process.env.JWT_SECRET,
    { expiresIn: '2h' }
  );

  res.json({ token });
});

module.exports = router;
