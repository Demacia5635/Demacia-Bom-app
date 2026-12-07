import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ErrorLines from "../../../../extension/panel/errors/ErrorLines";
import { TECH_LINE } from "../../../../extension/panel/errors/panelError";
import { setIssuesFolderUrl, unexpectedMessage } from "../../../../shared/util/api/friendlyError";

const FOLDER = "https://drive.google.com/drive/folders/abc";
const html = (text: string) => renderToStaticMarkup(createElement(ErrorLines, { text }));

afterEach(() => setIssuesFolderUrl(null));

describe("ErrorLines: the panel's toasts and error boxes (the shared ErrorMessage)", () => {
  it("an unexpected error links the issues folder when the server names one", () => {
    const text = `Publish BOM. ${unexpectedMessage()}\n${TECH_LINE}500 INTERNAL · Publish BOM`;
    expect(html(text)).not.toContain("<a ");
    setIssuesFolderUrl(FOLDER);
    const shown = html(text);
    expect(shown).toContain(`href="${FOLDER}"`);
    // The technical line is still its own, left to right.
    expect(shown).toMatch(/<bdi dir="ltr" class="panel-error-tech">500 INTERNAL · Publish BOM<\/bdi>/);
  });

  it("an expected one has no link, and keeps a catalog number on one line", () => {
    setIssuesFolderUrl(FOLDER);
    const shown = html("Catalog number 2714-1000 already belongs to another part.");
    expect(shown).not.toContain("<a ");
    expect(shown).toContain('<span class="whitespace-nowrap">2714-1000</span>');
  });
});
