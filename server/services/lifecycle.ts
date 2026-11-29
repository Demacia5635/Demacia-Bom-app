/**
 * Where the server is in its life, for the website's "being updated" screen:
 * starting (MongoDB not connected yet), ready, or stopping (SIGTERM received,
 * e.g. a Render redeploy). While stopping or without a database, requests
 * get a quick 503 with a code and Retry-After instead of a reset connection
 * or a ~10 s hang.
 */
import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { isConnected } from "../db/connection";

export type ServerState = "starting" | "ready" | "stopping";

let stopping = false;
let everConnected = false;
mongoose.connection.on("connected", () => { everConnected = true; });

/** Called on SIGTERM / SIGINT. */
export function markStopping() {
    stopping = true;
}

function databaseUp(): boolean {
    if (isConnected()) everConnected = true;
    return isConnected();
}

export function serverState(): ServerState {
    if (stopping) return "stopping";
    return databaseUp() || everConnected ? "ready" : "starting";
}

/**
 * While stopping, every new request but GET /api (which reports the state)
 * answers 503 DEPLOYING. Runs after CORS, so the website can read it.
 * Requests already running aren't affected.
 */
export function refuseWhileStopping(req: Request, res: Response, next: NextFunction) {
    if (!stopping || (req.method === "GET" && /^\/api\/?$/.test(req.path))) return next();
    res.setHeader("Retry-After", "15");
    // Make the browser open a new connection, which reaches the new instance.
    res.setHeader("Connection", "close");
    return res.status(503).json({ code: "DEPLOYING", message: "The server is being updated, try again in a few seconds." });
}

/**
 * Routes that need MongoDB: without a connection, answer 503 right away
 * (STARTING before the first connection, DB_UNAVAILABLE after losing it)
 * instead of letting mongoose hold the request about 10 s and then fail.
 * GET /api/db itself still answers { connected: false }.
 */
export function requireDatabase(req: Request, res: Response, next: NextFunction) {
    if (databaseUp() || (req.baseUrl === "/api/db" && (req.path === "/" || req.path === ""))) return next();
    const starting = !everConnected;
    res.setHeader("Retry-After", starting ? "5" : "10");
    return res.status(503).json(starting
        ? { code: "STARTING", message: "The server is starting up, try again in a few seconds." }
        : { code: "DB_UNAVAILABLE", message: "The database isn't reachable right now, try again in a few seconds." });
}
