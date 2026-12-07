import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Users } from "lucide-react";
import { useThemeClasses } from "../hooks/useThemeClasses";
import { adoptSession, signOut } from "./auth";
import { strings } from "./auth.strings";
import { closePrompt, finishPick, pickMessage, promptMode, sendSharedName, subscribePrompt, type PickedSession, type PickResult, type PromptMode } from "./sharedAccount";

/**
 * "Who's using the team account?" over the page (sharedAccount.ts): after
 * signing in with the team's shared Google account, and for "Switch person".
 * In MainLayout; shown while a prompt is open.
 */
export default function SharedNamePrompt() {
  const mode = useSyncExternalStore(subscribePrompt, promptMode, promptMode);
  if (!mode) return null;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="shared-name-title" className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3">
      <SharedNameForm
        key={mode}
        mode={mode}
        send={(name) => sendSharedName(name, mode)}
        onPicked={(session) => {
          adoptSession(session);
          finishPick();
        }}
        onCancel={closePrompt}
        onSignInOver={() => {
          if (mode === "switch") signOut();
        }}
      />
    </div>
  );
}

/**
 * The prompt's card: the first name, "Continue", then the full names to
 * choose from when several match, or what went wrong. `send` asks the server
 * (a made-up answer in the development preview); `initial` starts it in a
 * given state (the preview). Names never go into the Details trail.
 */
export function SharedNameForm({ mode, send, onPicked, onCancel, onSignInOver, initial }: {
  mode: PromptMode;
  send: (name: string) => Promise<PickResult>;
  onPicked: (session: PickedSession) => void;
  onCancel: () => void;
  onSignInOver?: () => void;
  initial?: { name: string; result: PickResult | null };
}) {
  const t = strings.useT();
  const theme = useThemeClasses();
  const [name, setName] = useState(initial?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PickResult | null>(initial?.result ?? null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initial) input.current?.focus();
  }, [initial]);

  // Esc cancels (not while a request is out).
  useEffect(() => {
    if (initial) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel, initial]);

  const ask = async (value: string) => {
    const typed = value.trim();
    if (!typed || busy) return;
    setBusy(true);
    const r = await send(typed);
    setBusy(false);
    if (r.kind === "picked") return onPicked(r.session);
    setResult(r);
    if (r.kind === "sign-in") onSignInOver?.();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(name);
  };

  const message = pickMessage(result);
  const over = result?.kind === "sign-in";
  const primary = "px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold";
  const secondary = `px-4 py-2 rounded-lg border text-sm font-semibold ${theme.border} hover:bg-zinc-500/10`;

  return (
    <form onSubmit={submit} className={`w-full max-w-md border rounded-xl p-5 sm:p-6 space-y-4 shadow-2xl ${theme.cardWithText}`}>
      <h2 id="shared-name-title" className="text-lg font-bold flex items-center gap-2">
        <Users className="w-5 h-5 text-blue-500" aria-hidden="true" />
        {t("sharedTitle")}
      </h2>
      <p className="text-sm">{mode === "switch" ? t("sharedSwitchIntro") : t("sharedIntro")}</p>
      {!over && (
        <label className="block space-y-1">
          <span className={`text-sm font-medium ${theme.textLabel}`}>{t("sharedNameLabel")}</span>
          <input
            ref={input}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (result) setResult(null);
            }}
            maxLength={60}
            autoComplete="given-name"
            disabled={busy}
            aria-invalid={!!message}
            aria-describedby={message ? "shared-name-problem" : undefined}
            className={`w-full rounded-lg border px-3 py-2 text-sm ${theme.input}`}
          />
        </label>
      )}
      {result?.kind === "ambiguous" && (
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("sharedWhichOne")}</p>
          {/* Full names: kept out of the Details trail. */}
          <div className="flex flex-wrap gap-2" data-trail="off">
            {result.matches.map((m) => (
              <button key={m} type="button" disabled={busy} onClick={() => void ask(m)} className={secondary}>
                <bdi>{m}</bdi>
              </button>
            ))}
          </div>
        </div>
      )}
      {message && (
        <p id="shared-name-problem" role="alert" className="text-sm text-red-500">
          {message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={secondary}>
          {t("sharedCancel")}
        </button>
        {!over && (
          <button type="submit" disabled={busy || !name.trim()} className={primary}>
            {busy ? t("sharedChecking") : t("sharedContinue")}
          </button>
        )}
      </div>
    </form>
  );
}
