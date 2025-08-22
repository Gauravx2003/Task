const express = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const auth = require('../middleware/auth');

const router = express.Router();

const loginSchema = z.object({
  username: z.string().min(3),
  password: z.string().min(1),
  email: z.string().email().optional(),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { username, email } = parsed.data;
  const prisma = req.app.get('prisma');

  try {
    // Check if email is already used by another user
    if (email) {
      const existingUserWithEmail = await prisma.user.findUnique({ 
        where: { email } 
      });
      
      if (existingUserWithEmail && existingUserWithEmail.username !== username) {
        return res.status(409).json({ 
          error: 'Email is already registered with another account' 
        });
      }
    }

    // Create user if not exists (mock auth)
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
    
    // Handle Prisma unique constraint violations
    if (error.code === 'P2002') {
      if (error.meta?.target?.includes('email')) {
        return res.status(409).json({ 
          error: 'Email is already registered with another account' 
        });
      }
      if (error.meta?.target?.includes('username')) {
        return res.status(409).json({ 
          error: 'Username is already taken' 
        });
      }
    }
    
    res.status(500).json({ error: 'Login failed', detail: String(error) });
  }
});

// POST /auth/update-email
router.post('/update-email', auth, async (req, res) => {
  const { email } = req.body;
  const userId = req.user?.sub;
  
  if (!userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }
  
  try {
    const prisma = req.app.get('prisma');
    
    // Check if email is already used by another user
    const existingUserWithEmail = await prisma.user.findUnique({ 
      where: { email } 
    });
    
    if (existingUserWithEmail && existingUserWithEmail.id !== userId) {
      return res.status(409).json({ 
        error: 'Email is already registered with another account' 
      });
    }
    
    const user = await prisma.user.update({
      where: { id: userId },
      data: { email }
    });
    
    res.json({ success: true, email: user.email });
  } catch (error) {
    console.error('Failed to update email:', error);
    
    // Handle Prisma unique constraint violations
    if (error.code === 'P2002' && error.meta?.target?.includes('email')) {
      return res.status(409).json({ 
        error: 'Email is already registered with another account' 
      });
    }
    
    res.status(500).json({ error: 'Failed to update email' });
  }
});

module.exports = router;
