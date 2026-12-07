import { describeError, errorSentence } from "../../shared/util/api/friendlyError";
import { showToast } from "../../shared/util/misc/toast";

/**
 * An error toast in plain words: "<lead>: <the server's words>" for an
 * expected problem, "<lead>. Something went wrong. Take a screenshot…" with a
 * small technical line otherwise. `action` names what was being done, for that line.
 */
export function showErrorToast(lead: string, err: unknown, action = lead): void {
  const d = describeError(err, action);
  showToast(errorSentence(lead, d), "error", d.detail || undefined);
}

/** The technical line in brackets, kept left to right inside a Hebrew sentence (U+2066 … U+2069). */
const technical = (detail: string) => ` ⁦(${detail})⁩`;

/** Just the plain words, with the technical line in brackets when unexpected (for a note that has its own lead). */
export function errorLine(err: unknown, action: string): string {
  const d = describeError(err, action);
  return d.detail ? `${d.message}${technical(d.detail)}` : d.message;
}

/** The same, as one line of text for a page's own note (the technical line in brackets). */
export function errorNote(lead: string, err: unknown, action = lead): string {
  const d = describeError(err, action);
  return d.detail ? `${errorSentence(lead, d)}${technical(d.detail)}` : errorSentence(lead, d);
}
