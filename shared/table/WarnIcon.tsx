/** The ⚠ of a problem (a problem cell, the tree badge, a row number whose problem column is hidden, the assembly tree diagram). */
export const WarnIcon = () => (
    <svg className="cell-warn-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1.5 15 14H1L8 1.5Z" fill="currentColor" />
        <path d="M8 6v3.5M8 11.6v.4" stroke="var(--tbl-warn-ink, #fff)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);
