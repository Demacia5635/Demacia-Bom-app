import { showToast } from "../../shared/util/misc/toast";
import { strings } from "./util.strings";

/** Copies `text` and confirms it with a short toast (`what` names it: "catalog number", "link"). */
export async function copyToClipboard(text: string, what: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(strings.t("copied", { what, text }), "success");
  } catch {
    showToast(strings.t("copyFailed", { what }), "error");
  }
}

/** The website address that opens a part's Part Portal (Search Parts, ?part=<record id>). */
export function partLink(partId: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/partSearch?part=${encodeURIComponent(partId)}`;
}
