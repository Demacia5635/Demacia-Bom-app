/**
 * Who is using the team's shared Google account (sharedAccount.ts): a first
 * name, checked against the team list by the server. Several members with
 * that name: their full names as buttons. Shown instead of the panel right
 * after signing in, and over it for "Switch person" (the page underneath
 * stays as it is, edits included).
 */
import { useState, type FormEvent } from "react";
import { adminName } from "../../../shared/util/api/friendlyError";
import { adoptPickedSession, signOutOfGoogle } from "./googleAuth";
import { pickSharedName, type PickResult } from "./sharedAccount";
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";
import { tCommon } from "../i18n/texts/common";

type Shown = Exclude<PickResult["kind"], "picked" | "ambiguous" | "sign-in"> | null;

const PROBLEM_TEXT: Record<Exclude<Shown, null>, () => string> = {
  "not-found": () => tApp("sharedNotFound", { admin: adminName() }),
  "bad-name": () => tApp("sharedBadName"),
  "too-many": () => tApp("sharedTooMany"),
  "not-set-up": () => tApp("sharedNotSetUp", { admin: adminName() }),
  "not-saved": () => tApp("sharedNotSaved"),
  failed: () => tApp("sharedFailed"),
};

export default function SharedNamePrompt({
  switching = false,
  onDone,
}: {
  /** "Switch person" (over the panel, with Cancel); else the first pick after signing in. */
  switching?: boolean;
  /** Picked, or (switching) cancelled. */
  onDone?: () => void;
}) {
  useLanguage();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Shown>(null);
  const [matches, setMatches] = useState<string[]>([]);

  const send = async (value: string) => {
    if (!value.trim() || busy) return;
    setBusy(true);
    setProblem(null);
    const result = await pickSharedName(value.trim());
    setBusy(false);
    if (result.kind === "picked") {
      setMatches([]);
      await adoptPickedSession(result.session);
      onDone?.();
    } else if (result.kind === "ambiguous") {
      setMatches(result.matches);
    } else if (result.kind === "sign-in") {
      // The sign-in is over: back to Google.
      void signOutOfGoogle({ sendUsage: false });
    } else {
      setMatches([]);
      setProblem(result.kind);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(name);
  };

  const form = (
    <div className="p-4 shared-name-prompt" role={switching ? "dialog" : undefined} aria-modal={switching || undefined} aria-label={tApp("sharedTitle")}>
      <h1 className="text-base font-bold mb-3">{switching ? tApp("sharedSwitch") : tApp("sharedTitle")}</h1>
      <p className="text-sm mb-3">{switching ? tApp("sharedSwitchIntro") : tApp("sharedIntro")}</p>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2 mb-3">
        <label className="text-sm" htmlFor="shared-name">
          {tApp("sharedNameLabel")}
        </label>
        <input
          id="shared-name"
          type="text"
          autoFocus
          autoComplete="given-name"
          maxLength={60}
          value={name}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          className="px-2 py-1 text-sm rounded-md bg-zinc-900 border border-zinc-700 text-zinc-100"
        />
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white"
        >
          {busy ? tApp("sharedChecking") : tApp("sharedContinue")}
        </button>
      </form>
      {problem && (
        <p className="text-sm text-red-500 mb-3" role="alert">
          {PROBLEM_TEXT[problem]()}
        </p>
      )}
      {matches.length > 0 && (
        <div className="mb-3" role="group" aria-label={tApp("sharedWhichOne")}>
          <p className="text-sm mb-2">{tApp("sharedWhichOne")}</p>
          <div className="flex flex-wrap gap-2">
            {matches.map((m) => (
              <button
                key={m}
                type="button"
                // A person's name: never in an error's Details.
                data-trail-label="Team member's name"
                disabled={busy}
                onClick={() => void send(m)}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-100"
              >
                <bdi>{m}</bdi>
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => (switching ? onDone?.() : void signOutOfGoogle({ sendUsage: false }))}
        disabled={busy}
        className="text-xs text-zinc-400 hover:text-zinc-100 underline"
      >
        {switching ? tCommon("cancel") : tApp("useAnotherAccount")}
      </button>
    </div>
  );

  if (!switching) return form;
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center bg-black/60 p-4" onKeyDown={(e) => e.key === "Escape" && !busy && onDone?.()}>
      <div className="w-full max-w-md rounded-lg bg-zinc-950 border border-zinc-700 shadow-lg">{form}</div>
    </div>
  );
}
