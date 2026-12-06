/**
 * The panel's first screen (6.0.0, Chrome and Firefox): sign in with Google.
 * The user's rule: no sign-in = no communication with Onshape. Until there's
 * a session, nothing else runs (no Onshape, no team check, no server calls,
 * no usage statistics); the Chrome shell enforces it too. Wording approved
 * by the user (2026-12-01).
 */
import { useEffect, useState, type ReactNode } from "react";
import type { GoogleSession } from "../../common/googleSession";
import { adminName } from "../../../shared/util/api/friendlyError";
import { GoogleSignInError, loadGoogleSession, onGoogleSession, signInWithGoogle, signOutOfGoogle } from "./googleAuth";
import { GoogleUserContext } from "./googleUser";

type Problem = "failed" | "not-on-team" | null;

export default function GoogleSignInGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<GoogleSession | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  useEffect(() => {
    const stop = onGoogleSession(setSession);
    loadGoogleSession().then(setSession, () => setSession(null));
    return stop;
  }, []);

  const signIn = () => {
    setBusy(true);
    setProblem(null);
    signInWithGoogle().then(
      (s) => setSession(s),
      (err: unknown) => setProblem(err instanceof GoogleSignInError && err.reason === "not-on-team" ? "not-on-team" : "failed")
    ).finally(() => setBusy(false));
  };

  if (session) {
    return (
      <GoogleUserContext.Provider value={{ user: session.user, signOut: () => void signOutOfGoogle() }}>{children}</GoogleUserContext.Provider>
    );
  }

  return (
    <div className="p-4">
      <h1 className="text-base font-bold mb-3">Demacia BOM</h1>
      {session === undefined ? (
        <p className="text-sm text-zinc-500">Checking your sign-in…</p>
      ) : (
        <>
          <p className="text-sm mb-3">
            Sign in with your Google account to use the extension. Only Demacia 5635 team members can use it.
          </p>
          {problem === "failed" && <p className="text-sm text-red-500 mb-3">Sign-in didn&apos;t finish.</p>}
          {problem === "not-on-team" && (
            <p className="text-sm text-red-500 mb-3">This Google account isn&apos;t on the team list. Ask {adminName()} to add it.</p>
          )}
          <button
            type="button"
            onClick={signIn}
            disabled={busy}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white"
          >
            {busy ? "Signing in…" : problem === "failed" ? "Try again" : problem === "not-on-team" ? "Use another account" : "Sign in with Google"}
          </button>
        </>
      )}
    </div>
  );
}
