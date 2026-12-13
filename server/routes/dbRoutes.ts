import express from 'express';
import * as healthController from '../controllers/shared/healthController';
import partRoutes from './partRoutes';
import bomRoutes from './bomRoutes';
import workOrderRoutes from './workOrderRoutes';
import { getDataHealth } from '../controllers/admin/dataHealth';
import { getSuppressedParts, setSuppressedPart } from '../controllers/parts/suppressedParts';
import { getMirrorAnswers, setMirrorAnswer } from '../controllers/parts/mirrorAnswers';

const router = express.Router();

router.get('/', healthController.checkDBConnection);
// Every problem in the parts and BOMs (the website's data health page). Read-only.
router.get('/health', getDataHealth);

router.use('/part', partRoutes);
router.use('/bom', bomRoutes);
router.use('/workOrder', workOrderRoutes);
// Suppressed Part Studio parts (extension 6.1.1), shared team-wide. Members only.
router.get('/suppressed', getSuppressedParts);
router.post('/suppressed', setSuppressedPart);
router.get('/mirror-answers', getMirrorAnswers);
router.post('/mirror-answers', setMirrorAnswer);

export default router;
