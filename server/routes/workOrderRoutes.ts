import express from 'express';
import * as workOrderController from '../controllers/workOrders/workOrderController';
import { getWorkOrderSummary } from '../controllers/workOrders/workOrderSummary';
import { deleteWorkOrderByID, refuseHiddenOrder } from '../controllers/workOrders/workOrderDeletes';
import { checkWorkOrderUpload, getProductionFileContent, listWorkOrderFiles, productionBody, uploadWorkOrderFile } from '../controllers/workOrders/workOrderFiles';
import { processWorkOrderFile } from '../controllers/workOrders/workOrderProcess';

const router = express.Router();

router.get('/all', workOrderController.getAllWorkOrders);
// Every work order with its progress, from its live BOM (the list's progress bars).
router.get('/summary', getWorkOrderSummary);

router.get('/id/:id', workOrderController.getWorkOrderByID);
// #50: by serial number (1-9 digits; 404 when none has it).
router.get('/serial/:serial', workOrderController.getWorkOrderBySerial);
router.post('/id/:id', workOrderController.upsertWorkOrderByID);
// One part's fields: { partID, changes } (partID in the body: part IDs can contain "/").
router.post('/id/:id/part', refuseHiddenOrder, workOrderController.updateWorkOrderPart);
router.post('/id/:id/cncGroup', refuseHiddenOrder, workOrderController.updateCncGroup);
// Soft delete (M4): a member's asks the admin; the admin's deletes (restorable for 30 days).
router.delete('/id/:id', deleteWorkOrderByID);
// #40: G-code and pictures on a line (the file is the body), the list, and downloads.
router.get('/id/:id/files', listWorkOrderFiles);
router.post('/id/:id/files', checkWorkOrderUpload, ...productionBody, uploadWorkOrderFile);
router.get('/files/:fileId/content', getProductionFileContent);
// #59: run a line's G-code through the processor; the result becomes its new version.
router.post('/id/:id/files/:fileId/process', processWorkOrderFile);

export default router;
