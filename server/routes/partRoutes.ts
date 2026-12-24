import express from 'express';
import * as partController from '../controllers/parts/partController';
import { checkOnshapeParams } from '../lib/onshapeIds';
import { deleteOrphanParts, getOrphanParts } from '../controllers/parts/orphanParts';
import { checkAdmin } from '../middleware/auth';
import { backfillRevisionDates, initRevisions } from '../controllers/parts/partRevision';
import { resolveParts } from '../controllers/parts/partResolve';
import { getPartsUsedIn } from '../controllers/parts/partUsedIn';
import { checkDrawingUpload, lastDrawingExports, listPendingFiles, setFileStates, uploadDrawing } from '../controllers/parts/partFiles';
import { productionBody } from '../controllers/workOrders/workOrderFiles';

const router = express.Router();

// Parts by database ID
router.get('/all', partController.getAllParts);
// Read-only batch lookup: { ids: [...] } -> the parts that exist.
router.post('/ids', partController.getPartsByIds);
// Read-only: which saved part each Onshape part is, by catalog number, then key.
router.post('/resolve', resolveParts);
// Read-only, members only: { ids } -> the BOMs whose parts list has each part.
router.post('/usedIn', getPartsUsedIn);
// Parts no assembly uses (the website's /orphans page). Read-only.
router.get('/orphans', checkAdmin, getOrphanParts);
// Admin (x-admin-secret): deletes parts no BOM uses, re-checked one by one.
router.post('/orphans/delete', checkAdmin, deleteOrphanParts);
// Admin, one-time: revision 1 on every made part without one (dry run first).
router.post('/revisions/init', checkAdmin, initRevisions);
router.post('/revisions/dates', checkAdmin, backfillRevisionDates);
// #40, Publish BOM: work-order files waiting for a decision, the decisions, and drawings.
router.post('/files/pending', listPendingFiles);
router.post('/files/states', setFileStates);
router.post('/drawings/exports', lastDrawingExports);
router.post('/drawing', checkDrawingUpload, ...productionBody, uploadDrawing);
router.get('/id/:id', partController.getPartByID);
router.post('/id/:id', partController.upsertPartByID);
router.delete('/id/:id', partController.deletePartByID);

// Parts by Onshape identity (database only; the server never calls Onshape)
const onshapeKeyPath = '/d/:documentID/wvmT/:wvmType/wvmI/:wvmID/e/:elementID/p/:partID';

// Only well-formed Onshape IDs reach the handler (400 otherwise).
router.get(onshapeKeyPath, checkOnshapeParams('partID'), partController.findPartByOnshapeKey);
router.delete(onshapeKeyPath, partController.deletePartByOnshapeKey);

export default router;
