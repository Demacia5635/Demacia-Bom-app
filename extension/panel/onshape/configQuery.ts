/**
 * `?configuration=...` (or "") so exports and BOMs match the configuration
 * used in the assembly. Everything but letters, digits and `_.-~` is
 * percent-encoded: the Chrome shell's allow-list takes only those in a query,
 * and encodeURIComponent alone leaves `!'()*`, which it would refuse.
 */
export function configQuery(configuration: string | undefined, sep: "?" | "&"): string {
  if (!configuration) return "";
  const encoded = encodeURIComponent(configuration).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${sep}configuration=${encoded}`;
}
