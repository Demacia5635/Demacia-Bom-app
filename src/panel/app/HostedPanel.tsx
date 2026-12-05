/**
 * The hosted panel's start (hostedMain.tsx): connects to the Chrome shell,
 * then shows the panel, or why it can't: a shell too old for this panel
 * ("Please update the extension", with the team's Drive folder), or no shell
 * answering ("The extension didn't answer", e.g. opened outside the extension).
 */
import { useEffect, useState, type ReactNode } from "react";
import PanelApp from "./PanelApp";
import { connectBridge, type BridgeProblem } from "../../extension/bridge/client";
import { DOWNLOADS_URL } from "../bom/load/latestVersion";

function Message({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-4">
      <h1 className="text-base font-bold mb-3">Demacia BOM</h1>
      {children}
    </main>
  );
}

export default function HostedPanel() {
  const [state, setState] = useState<"connecting" | "ready" | BridgeProblem>("connecting");

  useEffect(() => {
    connectBridge().then(
      () => setState("ready"),
      (problem: BridgeProblem) => setState(problem === "update-needed" || problem === "not-in-extension" ? problem : "no-answer")
    );
  }, []);

  if (state === "ready") return <PanelApp />;
  if (state === "connecting") {
    return (
      <Message>
        <p className="text-sm text-zinc-400">Starting…</p>
      </Message>
    );
  }
  if (state === "not-in-extension") {
    return (
      <Message>
        <p className="text-sm">Open this from the Demacia BOM extension.</p>
      </Message>
    );
  }
  if (state === "update-needed") {
    return (
      <Message>
        <p className="text-sm mb-3">
          Please update the extension. This version of the panel needs a newer Demacia BOM extension. Download it from the team&apos;s Drive
          folder:
        </p>
        {/* A plain link: an old shell may not open tabs for the panel. */}
        <a
          href={DOWNLOADS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
        >
          Open the folder
        </a>
      </Message>
    );
  }
  return (
    <Message>
      <p className="text-sm mb-3">The extension didn&apos;t answer.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
      >
        Retry
      </button>
    </Message>
  );
}
