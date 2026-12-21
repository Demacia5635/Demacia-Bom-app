/**
 * A person's name from a request header (X-Updated-By): URL-decoded when it
 * is, without control characters (a header can carry them), trimmed, at most
 * 100 characters. "" when there's none.
 */
export function headerName(raw: string | undefined): string {
    if (!raw) return "";
    let name = raw;
    try {
        name = decodeURIComponent(raw);
    } catch {
        // Not URL-encoded: use it as sent.
    }
    // oxlint-disable-next-line no-control-regex
    return name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100);
}
