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
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";

type Problem = "failed" | "not-on-team" | null;

export default function GoogleSignInGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<GoogleSession | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  useLanguage();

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
        <p className="text-sm text-zinc-500">{tApp("checkingSignIn")}</p>
      ) : (
        <>
          <p className="text-sm mb-3">{tApp("googleIntro")}</p>
          {problem === "failed" && <p className="text-sm text-red-500 mb-3">{tApp("signInFailed")}</p>}
          {problem === "not-on-team" && (
            <p className="text-sm text-red-500 mb-3">{tApp("notOnTeam", { admin: adminName() })}</p>
          )}
          <button
            type="button"
            onClick={signIn}
            disabled={busy}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white"
          >
            {busy ? tApp("signingIn") : problem === "failed" ? tApp("tryAgain") : problem === "not-on-team" ? tApp("useAnotherAccount") : tApp("signInWithGoogle")}
          </button>
        </>
      )}
    </div>
  );
}
