import express from 'express';
import * as telemetryController from '../controllers/admin/telemetryController';
import { checkAdmin } from '../middleware/auth';

const router = express.Router();

// Onshape footprint of the Chrome extension (shown on the website's /tele page).
// The /tele page is admin only.
router.get('/events', checkAdmin, telemetryController.listEvents);
router.post('/events', telemetryController.addEvents);
// Per day, per kind and per user, aggregated in MongoDB (the /tele charts).
router.get('/stats', checkAdmin, telemetryController.getStats);

export default router;
