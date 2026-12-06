/**
 * Shows its children once the browser is signed in to Onshape AND that
 * Onshape user is in Demacia 5635's Onshape team (teamCheck.ts); otherwise a
 * short explanation and a "Try again" / "Check again" button, and no calls to
 * our server. Every Onshape call the panel makes uses that browser session
 * (/api/users/sessioninfo and /api/teams here are session-authenticated too,
 * so they don't count against the API limit).
 */
import { useEffect, useState, type ReactNode } from "react";
import { onshapeJson } from "../onshape/onshapeDirect";
import { setTelemetryAccess, setTelemetryUser } from "../telemetry/telemetry";
import { isDemaciaTeamMember } from "./teamCheck";
import { adminName } from "../../../shared/util/api/friendlyError";
import ErrorLines from "../errors/ErrorLines";
import { describePanelError, errorText } from "../errors/panelError";
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";

interface SessionInfo {
  id?: string;
  name?: string;
  email?: string;
}

export default function OnshapeSignInCheck({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "ok" | "error" | "teamError" | "notMember">("checking");
  const [error, setError] = useState<string | null>(null);
  const [userName, setUserName] = useState("");
  const [attempt, setAttempt] = useState(0);
  useLanguage();

  useEffect(() => {
    let cancelled = false;
    onshapeJson<SessionInfo>("/users/sessioninfo")
      .then((info) => {
        if (cancelled) return;
        if (!info?.id && !info?.name && !info?.email) throw new Error("Onshape didn't return a signed-in user.");
        // Who's using the extension, for the Onshape footprint page (/tele).
        setTelemetryUser(info.name || info.email || info.id || "");
        setUserName(info.name || info.email || "");
        // Only Demacia's Onshape team may use it.
        return isDemaciaTeamMember(info.id || "").then(
          (member) => {
            if (cancelled) return;
            setTelemetryAccess(member ? "member" : "blocked");
            setState(member ? "ok" : "notMember");
          },
          (err) => {
            if (cancelled) return;
            console.warn("[sign-in] team check failed:", err);
            setError(errorText(describePanelError(err, "Checking the Onshape team")));
            setState("teamError");
          }
        );
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn("[sign-in] Onshape sign-in check failed:", err);
        // Not signed in is what this screen says; only an unexpected failure adds its technical line.
        const d = describePanelError(err, "Checking the Onshape sign-in");
        setError(d.expected ? "" : errorText(d));
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === "ok") return <>{children}</>;

  const tryAgain = () => {
    setState("checking"); // starts as "checking"; a retry goes back to it
    setAttempt((n) => n + 1);
  };

  if (state === "notMember" || state === "teamError") {
    return (
      <div className="p-4">
        <h1 className="text-base font-bold mb-3">Demacia BOM</h1>
        {state === "notMember" ? (
          <>
            <p className="text-sm font-semibold mb-2">{tApp("notMemberTitle")}</p>
            <p className="text-xs text-zinc-500 mb-3">
              {userName ? <WithName text={tApp("notMemberNamed", { admin: adminName() })} name={userName} /> : tApp("notMember", { admin: adminName() })}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-red-500 mb-2">{tApp("teamCheckFailed")}</p>
            <p className="text-xs text-zinc-500 mb-3 break-words">
              <ErrorLines text={error} />
            </p>
          </>
        )}
        <button
          type="button"
          onClick={tryAgain}
          className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
        >
          {tApp("checkAgain")}
        </button>
      </div>
    );
  }

  return (
    <div className="p-4">
      <h1 className="text-base font-bold mb-3">Demacia BOM</h1>
      {state === "error" ? (
        <>
          <p className="text-sm text-red-500 mb-2">{tApp("notSignedIn")}</p>
          {error && (
            <p className="text-xs text-zinc-500 mb-3 break-words">
              <ErrorLines text={error} />
            </p>
          )}
          <p className="text-xs text-zinc-500 mb-3">{tApp("signInThenRetry")}</p>
          <button
            type="button"
            onClick={tryAgain}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
          >
            {tApp("tryAgain")}
          </button>
        </>
      ) : (
        <p className="text-sm text-zinc-500">{tApp("checkingOnshape")}</p>
      )}
    </div>
  );
}

/** The text with its {name} shown bold (and kept in its own direction). */
function WithName({ text, name }: { text: string; name: string }) {
  const [before, after = ""] = text.split("{name}");
  return (
    <>
      {before}
      <strong>
        <bdi>{name}</bdi>
      </strong>
      {after}
    </>
  );
}
