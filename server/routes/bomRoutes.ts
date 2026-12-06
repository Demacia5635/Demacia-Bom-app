import express, { Request, Response } from 'express';
import * as bomController from '../controllers/boms/bomController';
import { checkOnshapeParams } from '../lib/onshapeIds';

const router = express.Router();

/**
 * Deleting BOMs is turned off (the user's decision, 2026-11-21): no BOM may
 * be deleted yet. The delete handlers were moved out of the repository to the
 * main folder's git-ignored unused/server/controllers/boms/bomController.ts;
 * unused/README.md says how to wire them back.
 */
function bomDeleteTurnedOff(req: Request, res: Response) {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ message: 'Deleting BOMs is turned off' });
}

router.get('/all', bomController.getAllBoms);
// Read-only batch lookup: { ids: [...] } -> the assemblies that exist.
router.post('/ids', bomController.getBomsByIds);

// The BOM with all its sub-assemblies and parts, in one request.
router.get('/tree/:id', bomController.getBomTree);
// The BOMs that use this one as a sub-assembly.
router.get('/usedIn/:id', bomController.getBomUsedIn);
// Is this Onshape assembly already saved from another workspace/version? (read-only)
router.get('/publishedElsewhere', bomController.getBomPublishedElsewhere);

router.get('/id/:id', bomController.getBomByID);
router.post('/id/:id', bomController.upsertBomByID);
router.delete('/id/:id', bomDeleteTurnedOff);

const onshapeKeyPath = '/d/:documentID/wvmT/:wvmType/wvmI/:wvmID/e/:elementID/b/:bomID';
// Only well-formed Onshape IDs reach the handlers (400 otherwise).
router.get(onshapeKeyPath, checkOnshapeParams('bomID'), bomController.getBomByOnshapeKey);
router.post(onshapeKeyPath, checkOnshapeParams('bomID'), bomController.upsertBomByOnshapeKey);
router.delete(onshapeKeyPath, bomDeleteTurnedOff);

export default router;
