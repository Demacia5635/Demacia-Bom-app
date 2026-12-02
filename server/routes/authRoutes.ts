// Google sign-in for the website and the extension (controllers/authController.ts).
import express from 'express';
import { getMe, refreshSession, signInWithGoogle } from '../controllers/authController';

const router = express.Router();

router.post('/google', signInWithGoogle);
router.get('/me', getMe);
// A fresh token for a valid one (the extension renews quietly).
router.post('/refresh', refreshSession);

export default router;
