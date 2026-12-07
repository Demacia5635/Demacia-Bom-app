import { afterEach, describe, expect, it, vi } from "vitest";
import {
  closePrompt,
  finishPick,
  openSwitchPrompt,
  pendingToken,
  pickMessage,
  pickResult,
  promptMode,
  reopenPendingPick,
  startPendingPick,
  subscribePrompt,
} from "../../../web/auth/sharedAccount";

const session = { token: "t", expiresAt: "2026-12-08T22:00:00Z", user: { email: "demo@example.invalid", name: "Demo user", role: "member", actedVia: "shared account" } };

describe("pickResult (POST /auth/shared/name's answers)", () => {
  it("one member: their session", () => {
    expect(pickResult(200, session)).toEqual({ kind: "picked", session });
  });

  it("several: their full names, once each", () => {
    expect(pickResult(409, { code: "NAME_AMBIGUOUS", matches: ["Demo One", "Demo Two", "Demo One", 3, ""] })).toEqual({ kind: "ambiguous", matches: ["Demo One", "Demo Two"] });
    expect(pickResult(409, { code: "NAME_AMBIGUOUS", matches: [] })).toEqual({ kind: "not-found" });
  });

  it("the refusals", () => {
    expect(pickResult(400, { code: "NAME_NOT_FOUND" }).kind).toBe("not-found");
    expect(pickResult(400, { code: "BAD_NAME" }).kind).toBe("bad-name");
    expect(pickResult(429, { code: "TOO_MANY_TRIES" }).kind).toBe("too-many");
    expect(pickResult(401, { code: "SIGN_IN_REQUIRED" }).kind).toBe("sign-in");
    expect(pickResult(403, { code: "NOT_SHARED_ACCOUNT" }).kind).toBe("sign-in");
    expect(pickResult(503, { code: "SHARED_ACCOUNT_OFF" }).kind).toBe("not-set-up");
    // The server starting or being updated is "try again", not "not set up".
    expect(pickResult(503, { code: "DEPLOYING" }).kind).toBe("failed");
    expect(pickResult(500, null).kind).toBe("failed");
    // A 200 without a session isn't one.
    expect(pickResult(200, { token: "t" }).kind).toBe("failed");
  });
});

describe("the pending pick and the prompt", () => {
  afterEach(() => {
    finishPick();
    vi.useRealTimers();
  });

  it("a shared sign-in opens the prompt with its token; Cancel forgets it", () => {
    const seen = vi.fn();
    const stop = subscribePrompt(seen);
    startPendingPick("pending-1", new Date(Date.now() + 600_000).toISOString());
    expect(promptMode()).toBe("pick");
    expect(pendingToken()).toBe("pending-1");
    closePrompt();
    expect(promptMode()).toBeNull();
    expect(pendingToken()).toBeNull();
    expect(reopenPendingPick()).toBe(false);
    expect(seen).toHaveBeenCalledTimes(2);
    stop();
  });

  it("the token runs out after its expiry", () => {
    vi.useFakeTimers();
    startPendingPick("pending-2", new Date(Date.now() + 1000).toISOString());
    expect(pendingToken()).toBe("pending-2");
    vi.advanceTimersByTime(1001);
    expect(pendingToken()).toBeNull();
  });

  it("a 401 NAME_REQUIRED re-opens a pending pick", () => {
    startPendingPick("pending-3", undefined);
    finishPick();
    expect(reopenPendingPick()).toBe(false);
    startPendingPick("pending-4", undefined);
    closePrompt();
    startPendingPick("pending-5", undefined);
    // Closed some other way (e.g. a page change), still pending:
    expect(reopenPendingPick()).toBe(true);
    expect(promptMode()).toBe("pick");
  });

  it("closing a switch keeps nothing pending", () => {
    openSwitchPrompt();
    expect(promptMode()).toBe("switch");
    closePrompt();
    expect(promptMode()).toBeNull();
  });
});

describe("pickMessage", () => {
  it("says each refusal in plain words", () => {
    expect(pickMessage({ kind: "not-found" })).toMatch(/^That name isn't on the team list\. Check the spelling, or ask .+ to add you\.$/);
    expect(pickMessage({ kind: "bad-name" })).toBe("Type just your name (up to 60 letters).");
    expect(pickMessage({ kind: "too-many" })).toBe("Too many tries. Wait a few minutes, then try again.");
    expect(pickMessage({ kind: "not-set-up" })).toMatch(/^The team account isn't set up yet\. Ask .+\.$/);
    expect(pickMessage({ kind: "sign-in" })).toBe("This sign-in has run out. Sign in with Google again.");
    expect(pickMessage({ kind: "failed" })).toBe("Couldn't check the name. Check your internet connection, then try again.");
    expect(pickMessage({ kind: "ambiguous", matches: ["A"] })).toBeNull();
    expect(pickMessage(null)).toBeNull();
  });
});
