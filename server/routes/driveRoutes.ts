import express from "express";
import * as driveController from "../controllers/drive/driveController";
import { drive } from "../services/drive/driveClient";
import { checkAdmin } from "../middleware/auth";
import { getJob, listJobs, startOrganize } from "../services/drive/driveOrganizer";
import { CAD_MAX_BYTES, IMAGE_MAX_BYTES, chargeUploadBody, isImageUpload, uploadGate } from "../services/limits/uploadLimiter";

const router = express.Router();

router.get(
  "/",
  async (req, res) => await driveController.checkConnection(drive, req, res),
);

router.get(
  "/file/id/:fileID",
  async (req, res, next) =>
    await driveController.getFileFromId(drive, req, res, next),
);
// Upload limits (security review H5): size by type, bytes per IP, and at
// most a few uploads read at once (services/limits/uploadLimiter.ts).
const imageBody = express.raw({ type: "*/*", limit: IMAGE_MAX_BYTES, verify: chargeUploadBody });
const cadBody = express.raw({ type: "*/*", limit: CAD_MAX_BYTES, verify: chargeUploadBody });
router.post(
  "/file/name/:fileName/mime/:mimeType",
  driveController.checkUploadType,
  uploadGate,
  (req, res, next) => (isImageUpload(req.params.fileName) ? imageBody : cadBody)(req, res, next),
  async (req, res, next) =>
    await driveController.uploadFile(drive, req, res, next),
);
router.delete(
  "/file/id/:fileID",
  async (req, res, next) =>
    await driveController.deleteFile(drive, req, res, next),
);

// Stoppable publish: stop (trash what was staged) or finish (move it out of staging).
router.delete("/staging/:publishId", driveController.abortPublish);
router.post("/staging/:publishId/finish", driveController.finishPublish);

// Admin: sort the parts' and assemblies' files into assembly folders
// (services/drive/driveOrganizer.ts). Needs x-admin-secret as well.
router.post("/organize", checkAdmin, (req, res) => {
  const dryRun = req.body?.dryRun === true || req.query.dryRun === "true" || req.query.dryRun === "1";
  const job = startOrganize(dryRun);
  if (!job) return res.status(409).json({ message: "A sort is already running. Check GET /api/drive/organize." });
  return res.status(202).json({ jobId: job.id, dryRun: job.dryRun, status: job.status });
});
router.get("/organize", checkAdmin, (req, res) => res.status(200).json(listJobs()));
router.get("/organize/:jobId", checkAdmin, (req, res) => {
  const jobId = String(req.params.jobId);
  const job = getJob(jobId);
  if (!job) return res.status(404).json({ message: `No sort job ${jobId} (only the last 10 since the server started are kept)` });
  return res.status(200).json(job);
});

export default router;
