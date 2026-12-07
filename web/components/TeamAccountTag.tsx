/**
 * "via team account" beside a person's name, on the admin pages that say who
 * did something (Activity, Change log, Revisions, Extension usage): shown when
 * the server's actedVia says it was done on the team's shared Google account,
 * so the admin's own name picked there can't pass for the admin. Visible, not
 * a tooltip. The admin pages are in English.
 */
export default function TeamAccountTag({ via }: { via?: string | null }) {
  if (!via) return null;
  return (
    <span className="ms-1 inline-block whitespace-nowrap rounded border border-amber-500/50 bg-amber-500/10 px-1.5 py-px text-[11px] font-semibold text-amber-500 align-middle">
      via team account
    </span>
  );
}
