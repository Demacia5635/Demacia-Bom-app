import dns from 'node:dns';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import { ADMIN_EMAIL, ADMIN_NAME, ADMIN_SECRET, ISSUES_FOLDER_URL, ISSUES_FOLDER_URL_PROBLEM, SHARED_SESSIONS_SINCE, TEAM_SHARED_EMAIL, EXTENSION_SIGNIN, TRUST_PROXY_HOPS, GOOGLE_SIGNIN_CLIENT_IDS, PORT, SERVER_VERSION, SESSION_SECRET, allowedOrigins, google } from './config';
import { allowedCount } from './services/auth/allowedEmails';
import app from './app';
import { markStopping } from './services/lifecycle';
import { startStagingSweep } from './services/drive/publishStaging';
import { connect } from './db/connection';
import { TELEMETRY_TTL_SECONDS } from './models/TelemetryEvent';

/** One line with the settings in use, for Render's logs. Never secrets. */
function settingsSummary(): string {
  const set = (value: string | undefined) => (value ? "set" : "MISSING");
  return [
    `[settings] v${SERVER_VERSION}`,
    `port ${PORT}`,
    `NODE_ENV ${process.env.NODE_ENV || "(not set)"}`,
    `origins ${allowedOrigins.join(", ") || "(none)"}`,
    `Drive folders: image ${set(google.imageFolderId)}, STL ${set(google.stlFolderId)}, Parasolid ${set(google.parasolidFolderId)}, CNC files ${set(google.cncFolderId)}, drawings ${set(google.drawingsFolderId)}`,
    `telemetry kept ${Math.round(TELEMETRY_TTL_SECONDS / 86_400)} days`,
    `admin routes ${ADMIN_SECRET ? "on" : "off (ADMIN_SECRET not set)"}`,
    `sign-in ${GOOGLE_SIGNIN_CLIENT_IDS.length && SESSION_SECRET ? `on (${allowedCount()} allowed emails, admin email ${ADMIN_EMAIL ? "set" : "MISSING"})` : "off (GOOGLE_SIGNIN_CLIENT_ID or SESSION_SECRET not set)"}`,
    `extension sign-in ${EXTENSION_SIGNIN}`,
    `shared account ${TEAM_SHARED_EMAIL ? `on${SHARED_SESSIONS_SINCE ? ` (sessions since ${new Date(SHARED_SESSIONS_SINCE).toISOString()})` : ""}` : "off"}`,
    `admin name ${ADMIN_NAME ? "set" : "not set"}`,
    `issues folder ${ISSUES_FOLDER_URL ? "set" : ISSUES_FOLDER_URL_PROBLEM ? "ignored (see the warning)" : "not set"}`,
    `trust proxy ${TRUST_PROXY_HOPS} hops`,
  ].join(" | ");
}

dns.setDefaultResultOrder("ipv4first");

/** Longest wait for running requests on shutdown (Render allows 30 s). */
const SHUTDOWN_TIMEOUT_MS = 20_000;

let server: Server | undefined;
let shuttingDown = false;

/**
 * On SIGTERM (a Render redeploy) or SIGINT (Ctrl+C): stop taking requests,
 * let the running ones finish, then close the database connection.
 */
function shutDown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  markStopping();
  console.log(`${signal} received: finishing running requests, then shutting down`);

  const force = setTimeout(() => {
    console.error(`Requests still running after ${SHUTDOWN_TIMEOUT_MS / 1000} s; shutting down anyway`);
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  force.unref();

  const closeDatabase = () => {
    mongoose.disconnect()
      .catch((err) => console.error("Closing the database connection failed:", err))
      .finally(() => process.exit(0));
  };

  if (!server) return closeDatabase();
  server.close(closeDatabase);
  // Idle keep-alive connections would otherwise hold close() open.
  server.closeIdleConnections();
}

process.on("SIGTERM", () => shutDown("SIGTERM"));
process.on("SIGINT", () => shutDown("SIGINT"));

async function startServer(): Promise<void> {
  try {
    server = app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
      console.log(settingsSummary());
      // Security review L10: a short admin secret could be guessed despite the lock.
      if (ADMIN_SECRET && ADMIN_SECRET.length < 32) {
        console.warn(`>>> [SETTINGS WARNING] ADMIN_SECRET is only ${ADMIN_SECRET.length} characters: use at least 32 random characters (e.g. openssl rand -hex 24).`);
      }
      if (ISSUES_FOLDER_URL_PROBLEM) console.warn(`>>> [SETTINGS WARNING] ${ISSUES_FOLDER_URL_PROBLEM}`);
    });
    await connect();
    // Abandoned publishes' staged files (services/drive/publishStaging.ts).
    startStagingSweep();
  } catch (error) {
    // Shut down while still connecting: that's not a failed start.
    if (shuttingDown) return;
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer();
