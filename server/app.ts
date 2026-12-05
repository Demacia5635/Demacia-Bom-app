import { randomUUID } from "crypto";
import express, { Request, Response, ErrorRequestHandler, Express, NextFunction } from "express";
import cors from "cors";
import apiRoutes from './routes';
import { checkAuth, isPrivateAddress } from "./middleware/auth";
import morgan from "morgan";
import { TRUST_PROXY_HOPS, allowedOrigins, isAllowedOrigin } from "./config";
import { recordRequestTimes } from "./services/records/requestStats";
import { attachSession } from "./services/auth/session";
import { requireAccess } from "./middleware/access";
import { chargeJsonBody, limitWrites } from "./services/limits/writeLimiter";
import { limitReads } from "./services/limits/readLimiter";
import { refuseWhileStopping, requireDatabase } from "./services/lifecycle";

const app: Express = express();
// Render's proxies in front of the server (TRUST_PROXY_HOPS, 3: Render's
// internal hops and Cloudflare): trust exactly those, so req.ip is the client
// address Cloudflare saw, not whatever X-Forwarded-For a client sends, and
// not a Render-internal address shared by everyone (security review L1).
app.set("trust proxy", TRUST_PROXY_HOPS);

// If a proxied request's req.ip is still private, the hop count is wrong
// (e.g. Render changed its proxies) and every client shares one key in the
// per-IP limits and the admin lock: say so in the log, at most every 10 minutes.
let lastProxyWarning = 0;
app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.headers["x-forwarded-for"] && isPrivateAddress(req.ip ?? "") && Date.now() - lastProxyWarning > 10 * 60 * 1000) {
        lastProxyWarning = Date.now();
        console.warn(`>>> [PROXY WARNING] req.ip is a private address (${req.ip}) with TRUST_PROXY_HOPS=${TRUST_PROXY_HOPS}: every client may share one per-IP limit. X-Forwarded-For has ${String(req.headers["x-forwarded-for"]).split(",").length} entries.`);
    }
    next();
});

// A request ID on every request (X-Request-Id, also in the log line and in
// error replies), so a user's error can be found in Render's logs. A caller's
// own well-formed ID is kept.
const REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;
app.use((req: Request, res: Response, next: NextFunction) => {
    const given = req.get("X-Request-Id");
    const requestId = given && REQUEST_ID.test(given) ? given : randomUUID();
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    next();
});
morgan.token("id", (req, res) => (res as Response).locals.requestId);

/** Error codes by HTTP status, for the `code` field of error replies. */
const ERROR_CODES: Record<number, string> = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    413: "TOO_LARGE",
    415: "UNSUPPORTED_TYPE",
    429: "TOO_MANY_REQUESTS",
    500: "INTERNAL",
    503: "UNAVAILABLE",
};

// One error shape everywhere: { message, code, requestId, fields? }. Routes
// answer errors with { message } (plus fields where they know them); the
// rest is filled in here, so no route can forget it.
app.use((req: Request, res: Response, next: NextFunction) => {
    const json = res.json.bind(res);
    res.json = (body?: unknown) => {
        if (res.statusCode >= 400 && body && typeof body === "object" && !Array.isArray(body)
            && typeof (body as { message?: unknown }).message === "string") {
            body = {
                code: ERROR_CODES[res.statusCode] ?? (res.statusCode >= 500 ? "INTERNAL" : "BAD_REQUEST"),
                ...body,
                requestId: res.locals.requestId,
            };
        }
        return json(body);
    };
    next();
});

app.use(cors({
    origin: (origin, callback) => {
        if (!origin) {
            return callback(null, true);
        }

        if (isAllowedOrigin(origin)) {
            return callback(null, true);
        } else {
            console.warn(`>>> [CORS BLOCKED] Origin rejected: "${origin}". Allowed:`, allowedOrigins);
            return callback(null, false);
        }
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    // x-admin-secret: the website's admin pages (e.g. /orphans' Delete) send it.
    allowedHeaders: ["Content-Type", "x-client-secret", "x-admin-secret", "Authorization", "X-Updated-By"],
    // Lets the website and extension read them: the request ID to show with an
    // error, Retry-After for the "being updated" screen (503s).
    exposedHeaders: ["X-Request-Id", "Retry-After"],
    // Browsers may reuse a preflight answer for 2 hours (Chrome's maximum)
    // instead of sending OPTIONS before every save.
    maxAge: 7200,
}));

// During a redeploy: new requests get 503 DEPLOYING (after CORS, so the
// website can read it); without MongoDB, its routes get 503 STARTING or
// DB_UNAVAILABLE right away. Both before the body is read.
app.use(refuseWhileStopping);
app.use(['/api/db', '/api/enum', '/api/telemetry'], requireDatabase);

// Writes per IP, counted before the body is read (security review H2).
app.use('/api', limitWrites);
// JSON bodies: 2 MB only where a whole BOM or a new work order with all its
// parts comes in (the default 100 KB is about 400 work-order parts); 256 KB
// everywhere else (security review H2).
// verify: the bytes actually read count against the write budget (H2).
const bigJson = express.json({ limit: "2mb", verify: chargeJsonBody });
const smallJson = express.json({ limit: "256kb", verify: chargeJsonBody });
const BIG_BODY = /^\/api\/db\/(bom\/(id|d)\/|workOrder\/id\/[^/]+\/?$)/;
app.use((req: Request, res: Response, next: NextFunction) =>
    (req.method === "POST" && BIG_BODY.test(req.path) ? bigJson : smallJson)(req, res, next));
// morgan's "dev" format plus the request ID.
app.use(morgan(":method :url :status :response-time ms - :res[content-length] [:id]"));
// Response times for the #/server admin page.
app.use(recordRequestTimes);

// Root route to handle Render health checks cleanly (fixes GET / 404)
app.get("/", (req: Request, res: Response) => {
    res.status(200).json({ status: "online", message: "Demacia BOM API is running" });
});

// Database reads: the browser may keep them but must revalidate each time.
// Express adds an ETag, so an unchanged list comes back as an empty 304.
app.use('/api/db', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "GET") res.setHeader("Cache-Control", "private, no-cache");
    next();
});

// Selective Auth Middleware: only *reading* a Drive file is public (images in
// <img> tags can't send the client secret). Deleting one still needs the secret.
// The website's Google sign-in: who is signed in (res.locals.user), if anyone.
app.use('/api', attachSession);
// Database reads without a session: a per-IP limit (security review L8).
app.use('/api/db', limitReads);

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "GET" && req.path.startsWith('/drive/file/id/')) {
        return next();
    }
    return checkAuth(req, res, next);
}, requireAccess, apiRoutes);

app.use((req, res) => {
    res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found`});
});

interface HttpError extends Error {
    status?: number;
}

const errorHandler: ErrorRequestHandler = (
    err: HttpError,
    req: Request,
    res: Response,
    next: NextFunction
) => {
    const requestId = res.locals.requestId;
    console.error(`[${requestId}]`, err.stack);

    // A reply was already (partly) sent: Express's default handler closes it.
    if (res.headersSent) return next(err);

    // Bad input the client can fix (e.g. a wrong field type): say which
    // fields, but not Mongoose's message, which repeats the bad value and
    // the model's internals (security review L6; the full error is logged above).
    if (err.name === "ValidationError") {
        const fields = Object.keys((err as { errors?: Record<string, unknown> }).errors ?? {});
        return res.status(400).json({ message: fields.length ? `Invalid value for ${fields.join(", ")}` : "Invalid values", ...(fields.length ? { fields } : {}) });
    }
    if (err.name === "CastError") {
        const path = (err as { path?: string }).path;
        return res.status(400).json({ message: path ? `Invalid value for ${path}` : "Invalid value", ...(path ? { fields: [path] } : {}) });
    }

    // Duplicate key (a record with this id was created at the same moment):
    // a conflict the client can retry, not an internal failure.
    if ((err as { code?: number }).code === 11000) {
        return res.status(409).json({ message: "A record with this id was just created by another request. Try again." });
    }

    // Errors with a 4xx status (e.g. malformed JSON from express.json) describe
    // the request, so their message is safe to return. Anything else is an
    // internal failure whose message may expose server details: keep it in the
    // log above and send a generic message.
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    res.status(status).json({
        message: status < 500 ? err.message : "Internal server error",
    });
}
app.use(errorHandler);

export default app;