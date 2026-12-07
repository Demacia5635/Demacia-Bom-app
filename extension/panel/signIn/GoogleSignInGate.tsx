/**
 * The panel's first screen (6.0.0, Chrome and Firefox): sign in with Google.
 * The user's rule: no sign-in = no communication with Onshape. Until there's
 * a session, nothing else runs (no Onshape, no team check, no server calls,
 * no usage statistics); the Chrome shell enforces it too. Wording approved
 * by the user (2026-12-01).
 * The team's shared Google account (sharedAccount.ts): until a member types
 * their name, the name prompt shows instead of the panel; then a line says
 * who it is, with "Switch person".
 */
import { useEffect, useState, type ReactNode } from "react";
import type { GoogleSession } from "../../common/googleSession";
import { adminName } from "../../../shared/util/api/friendlyError";
import { GoogleSignInError, loadGoogleSession, onGoogleSession, onNameRequired, signInWithGoogle, signOutOfGoogle } from "./googleAuth";
import { GoogleUserContext, isNamePending, type PanelUser } from "./googleUser";
import SharedNamePrompt from "./SharedNamePrompt";
import { recordPage } from "../../../shared/util/debug/trail";
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";

type Problem = "failed" | "not-on-team" | null;

export default function GoogleSignInGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<GoogleSession | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  /** The name prompt over the panel: "Switch person", or the server asked for a name. */
  const [asking, setAsking] = useState(false);
  useLanguage();

  useEffect(() => {
    const stop = onGoogleSession(setSession);
    const stopName = onNameRequired(() => setAsking(true));
    loadGoogleSession().then(setSession, () => setSession(null));
    return () => {
      stop();
      stopName();
    };
  }, []);

  const signIn = () => {
    setBusy(true);
    setProblem(null);
    signInWithGoogle().then(
      (s) => setSession(s),
      (err: unknown) => setProblem(err instanceof GoogleSignInError && err.reason === "not-on-team" ? "not-on-team" : "failed")
    ).finally(() => setBusy(false));
  };

  // The screen, for an error's Details.
  const screen = session === undefined ? null : !session ? "sign-in" : isNamePending(session.user) ? "team-name" : null;
  useEffect(() => {
    if (screen) recordPage(`#/panel/${screen}`);
  }, [screen]);

  if (session) {
    const user: PanelUser = session.user;
    // Nothing else runs until the team member is known (no server call would work).
    if (isNamePending(user)) return <SharedNamePrompt />;
    return (
      <GoogleUserContext.Provider value={{ user, signOut: () => void signOutOfGoogle() }}>
        {user.actedVia && <SharedAccountBar name={user.name || user.email} onSwitch={() => setAsking(true)} />}
        {children}
        {asking && <SharedNamePrompt switching onDone={() => setAsking(false)} />}
      </GoogleUserContext.Provider>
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

/** "Hello, Dana (team account) · Not Dana? Switch person" (the shared account, after a member was picked). */
function SharedAccountBar({ name, onSwitch }: { name: string; onSwitch: () => void }) {
  return (
    <div data-trail="off" className="shared-account-bar flex flex-wrap items-center gap-x-2 px-4 py-1.5 text-xs text-zinc-400 border-b border-zinc-800">
      <span>{tApp("sharedHello", { name })}</span>
      <span aria-hidden="true">·</span>
      <span>{tApp("sharedNotYou", { name })}</span>
      <button type="button" onClick={onSwitch} className="underline font-semibold text-zinc-200 hover:text-white">
        {tApp("sharedSwitch")}
      </button>
    </div>
  );
}
