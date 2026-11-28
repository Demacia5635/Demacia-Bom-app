// Google sign-in for the website (controllers/authController.ts).
import express from 'express';
import { getMe, signInWithGoogle } from '../controllers/authController';

const router = express.Router();

router.post('/google', signInWithGoogle);
router.get('/me', getMe);

export default router;
