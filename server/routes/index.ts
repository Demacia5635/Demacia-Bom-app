import express from 'express';
import dbRoutes from './dbRoutes';
import driveRoutes from './driveRoutes';
import telemetryRoutes from './telemetryRoutes';
import { ADMIN_NAME, ISSUES_FOLDER_URL, SERVER_VERSION, STARTED_AT } from '../config';
import { isConnected } from '../db/connection';
import { serverState } from '../services/lifecycle';
import adminRoutes from './adminRoutes';
import authRoutes from './authRoutes';

const router = express.Router();

// Public API health check (auth already ran in app.ts and lets "/" through).
// Shows which version runs, since when, and whether MongoDB is reachable,
// e.g. after a Render redeploy, and the state (starting / ready / stopping)
// for the website's "being updated" screen. Always 200 while the process is up.
// adminName (ADMIN_NAME, left out when unset): who the clients' unexpected-error
// message says to send a screenshot to. issuesFolderUrl (ISSUES_FOLDER_URL,
// left out when unset or ignored): the Drive folder to put such screenshots in.
router.get('/', (req, res) => {
    res.status(200).json({
        status: 'online',
        state: serverState(),
        version: SERVER_VERSION,
        startedAt: STARTED_AT,
        database: isConnected() ? 'connected' : 'disconnected',
        ...(ADMIN_NAME ? { adminName: ADMIN_NAME } : {}),
        ...(ISSUES_FOLDER_URL ? { issuesFolderUrl: ISSUES_FOLDER_URL } : {}),
    });
});

// The website's admin pages (x-admin-secret on every route).
router.use('/admin', adminRoutes);
// Google sign-in for the website.
router.use('/auth', authRoutes);

router.use('/db', dbRoutes);
router.use('/drive', driveRoutes);
router.use('/telemetry', telemetryRoutes);

export default router;
