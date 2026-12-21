/**
 * The bridge between the Chrome shell (the installed extension) and the
 * hosted panel (the website's /panel/ page in the shell's iframe). A1 design
 * v2, approved 2026-12-01.
 *
 * Handshake: the panel posts HELLO to its parent; the shell checks the
 * origin AND that it came from its own iframe, then posts WELCOME (to the
 * website's origin only) with a MessagePort. Everything else goes over that
 * private port: requests { id, type, ... } and replies { id, ok, ... }, plus
 * pushes from the shell (location, session) without an id.
 *
 * The shell is never reinstalled (the last manual install), so message types
 * are only ever added; FEATURES says which this shell has.
 */

import protocolFile from "./protocol.json";

/** The shell's version of the message set (in protocol.json: the website's build writes it into panel/version.json). */
export const PROTOCOL: number = protocolFile.protocol;

export const HELLO = "demacia-bom:hello";
export const WELCOME = "demacia-bom:welcome";

/** Every request type this shell understands. */
export const FEATURES = ["onshape", "image", "location", "notify", "openTab", "copy", "session", "shellOptions"] as const;

/**
 * THE RULE (6.0.0 is the last manual install): the shell installed in 6.0.0
 * speaks protocol 1 with exactly these features, and users never get another
 * shell. So the hosted panel must work with protocol 1 FOREVER:
 * - it only ever asks for these features (and the allow-list 6.0.0 has);
 * - anything newer is optional: used only if a later shell's welcome lists
 *   it, with a graceful fallback when it doesn't;
 * - client.ts's MIN_SHELL_PROTOCOL stays 1 and PANEL_NEEDS stays inside this
 *   list, or every user gets "Please update the extension" with nothing to
 *   update to. bridge/foreverCompatible.test.ts enforces it.
 */
export const PROTOCOL_1_FEATURES: readonly string[] = ["onshape", "image", "location", "notify", "openTab", "copy", "session", "shellOptions"];

/**
 * The Chrome shell's origin: its ID is fixed by the manifest's `key` (the same
 * for a dev build loaded unpacked). The hosted panel accepts a welcome only
 * from here: any website can frame the panel and could pretend to be a shell.
 */
const EXTENSION_ID = "ijejpoheiljnajdnanepbkhiegidelkl";
export const SHELL_ORIGIN = `chrome-extension://${EXTENSION_ID}`;

export interface Hello {
  type: typeof HELLO;
  protocol: number;
  /** The features this panel needs (the shell lacking one → "Please update the extension"). */
  needs: string[];
}

export interface Welcome {
  type: typeof WELCOME;
  protocol: number;
  features: string[];
  shellVersion: string;
  browser: "chrome" | "firefox";
  /** The Onshape tab this panel belongs to. */
  tabId: number | null;
}

/** Where the panel's tab is in Onshape (null: not an Onshape document tab). */
export interface PanelLocation {
  server: string;
  documentId: string;
  wvmType: "w" | "v" | "m";
  wvmId: string;
  elementId: string;
  /** The tab's ?configuration= (a configured part studio or assembly), null when none. */
  configuration?: string | null;
}

/** The Google sign-in the shell holds (Serv's /api/auth/google reply). */
export interface Session {
  token: string;
  expiresAt: string;
  user: { email: string; name?: string; role?: string; picture?: string };
}

export type ErrorCode =
  | "NOT_ALLOWED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "NETWORK"
  | "BAD_REQUEST"
  | "NO_SESSION"
  | "NO_GOOGLE_SESSION"
  | "SIGN_IN_FAILED"
  | "NOT_ON_TEAM";

/**
 * Protocol 1's messages, as a typed list: documentation of the permanent
 * contract with the installed 6.0.0 shell (shellMain.ts and client.ts don't
 * use these types; foreverCompatible.test.ts checks them against
 * PROTOCOL_1_FEATURES). Never change or remove a message; only add new ones.
 */

/** Requests the panel sends over the port (each with an `id`). */
export type BridgeRequest =
  | { type: "onshape"; method: "GET" | "POST"; path: string; body?: unknown; timeoutMs?: number; accept?: "json" | "binary" }
  | { type: "image"; path: string }
  | { type: "notify"; title: string; body: string }
  | { type: "openTab"; url: string }
  | { type: "copy"; text: string }
  | { type: "session.get" | "session.signIn" | "session.signOut" | "session.refresh" }
  | { type: "shellOptions.get" };

/** The reply to an onshape / image request. HTTP errors are ok, with their status. */
export interface FetchReply {
  status: number;
  contentType: string;
  retryAfter?: number;
  body: ArrayBuffer;
}

/** Pushed by the shell (no id). */
export type BridgePush =
  | { type: "location"; location: PanelLocation | null }
  | { type: "session"; session: Session | null };

/** Default and longest waits for a request (exports take longer). */
export const DEFAULT_TIMEOUT_MS = 30_000;
export const MAX_TIMEOUT_MS = 120_000;
