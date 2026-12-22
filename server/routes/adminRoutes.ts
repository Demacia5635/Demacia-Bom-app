// Admin routes for the website's admin pages: every one needs x-admin-secret
// (checkAdmin: 404 when it's wrong, 429 when locked) on top of the client secret.
import express from 'express';
import { adminCheck, checkAdmin } from '../middleware/auth';
import { getAudit, getEvents, getRevisions, getServerStatus } from '../controllers/admin/adminController';
import { getProduction, getStale } from '../controllers/workOrders/workOrderSummary';
import { deleteUnusedFiles, getFilesOverview } from '../controllers/drive/driveFiles';
import { repairFinished } from '../controllers/workOrders/workOrderRepair';
import { numberWorkOrders } from '../controllers/workOrders/workOrderSerialsAdmin';
import { backfillPreviews, restoreProductionFile, trashProductionFile } from '../controllers/admin/productionFilesAdmin';
import { mergeConfigTwins } from '../controllers/admin/mergeConfigTwins';
import { acceptDelete, denyDelete, listDeletes } from '../controllers/workOrders/workOrderDeletes';

const router = express.Router();
router.use(checkAdmin);

// The website's admin unlock: 204 when x-admin-secret is right.
router.get('/check', adminCheck);
// #/server: version, uptime, DB and Drive, recent sort runs, lockouts, response times.
router.get('/status', getServerStatus);
// #/production: work orders' progress, open orders, what blocks them.
router.get('/production', getProduction);
// #/files: the team's Drive files (sizes, largest, unused, missing), and deleting unused ones.
router.get('/files', getFilesOverview);
router.post('/files/delete', deleteUnusedFiles);
// #/activity: what happened (the events collection), newest first.
router.get('/events', getEvents);
// #/revisions: revision bumps with the open work orders that contain each part.
router.get('/revisions', getRevisions);
// #/stale: work orders whose parts changed since they were created.
router.get('/stale', getStale);
// The audit log: every write, who, how, before -> after.
router.get('/audit', getAudit);
// One-off repair: lines with Priority "Finished" but a status that isn't (dry run first).
router.post('/workorders/repair-finished', repairFinished);
// One-off (#50): numbers the existing work orders by creation date (dry run unless { apply: true }); new ones wait for it.
router.post('/workorders/serials', numberWorkOrders);
// #40: a work-order file or drawing to Drive's trash (members only replace).
router.post('/production-files/:fileId/trash', trashProductionFile);
router.post('/production-files/:fileId/restore', restoreProductionFile);
// #40 drawing previews: renders the missing ones in the background (answers at once with counts).
router.post('/production-files/previews', backfillPreviews);
// One-off migration (panel 6.1.8): old records of configured sub-assemblies into their tagged twins (dry run unless { apply: true }).
router.post('/boms/merge-config-twins', mergeConfigTwins);
// #/deletes: work orders members asked to delete (accept / deny), and deleted ones (restore).
router.get('/deletes', listDeletes);
router.post('/deletes/:id/accept', acceptDelete);
router.post('/deletes/:id/deny', denyDelete);

export default router;
