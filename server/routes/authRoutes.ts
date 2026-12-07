// Google sign-in for the website and the extension (controllers/auth/authController.ts).
import express from 'express';
import { getMe, pickSharedName, refreshSession, signInWithGoogle } from '../controllers/auth/authController';

const router = express.Router();

router.post('/google', signInWithGoogle);
router.get('/me', getMe);
// A fresh token for a valid one (the extension renews quietly).
router.post('/refresh', refreshSession);
// The team's shared account: the member's name, after Google or to switch person.
router.post('/shared/name', pickSharedName);

export default router;
