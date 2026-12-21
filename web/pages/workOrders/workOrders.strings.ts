import { defineStrings } from "../../../shared/i18n/language";

/** The work orders list: search, filters, the table and each order's progress. */
export const strings = defineStrings(
  {
    title: "Work Orders",
    intro: "Manage and search work orders by number, Catalog No., assembly, or owner.",
    results: "Results:",
    searchAria: "Search work orders",
    searchPlaceholder: "Search by work order number, Catalog No., assembly name, or owner…   ( / )",
    clear: "Clear",
    owner: "Owner",
    allOwners: "All owners",
    unfinishedOnly: "Only with unfinished parts",
    sort: "Sort",
    oldestFirst: "Oldest first",
    newestFirst: "Newest first",
    loadFailed: "Couldn't load the work orders",
    loading: "Loading work orders…",
    noMatch: "No work orders match the search and filters.",
    noneAvailable: "No work orders available.",
    tryAgain: "Try searching with a different term or clearing filters.",

    // Table
    colImage: "Image",
    colName: "Work Order",
    colCatalog: "Catalog No.",
    colBomName: "Assembly Name",
    colOwner: "Owner",
    clickToEnlarge: "Click to enlarge image",
    noImg: "NO IMG",
    notAvailable: "N/A",

    // Progress
    progressUnavailable: "⚠ Progress unavailable: {error}",
    piecesFinished: "{finished} of {total} pieces finished",
    finishedParts: "Finished parts",
    finishedOfTotal: "{finished}/{total} finished ({percent}%)",
    nothingToFollow: "No parts to follow (all untracked)",

    // Summary line: "2 in production · 1 to buy · 19 bought"
    statusCount: "{count} {status}",
    toBuy: "{count} to buy",
    boughtCount: "{count} bought",
  },
  {
    title: "פקודות עבודה",
    intro: "ניהול וחיפוש פקודות עבודה לפי מספר, מק״ט, מכלול או אחראי.",
    results: "תוצאות:",
    searchAria: "חיפוש פקודות עבודה",
    searchPlaceholder: "חיפוש לפי מספר פקודת העבודה, מק״ט, שם המכלול או אחראי…   ( / )",
    clear: "ניקוי",
    owner: "אחראי",
    allOwners: "כל האחראים",
    unfinishedOnly: "רק עם חלקים שלא הסתיימו",
    sort: "מיון",
    oldestFirst: "הישנות קודם",
    newestFirst: "החדשות קודם",
    loadFailed: "לא הצלחנו לטעון את פקודות העבודה",
    loading: "טוען פקודות עבודה…",
    noMatch: "אין פקודות עבודה שמתאימות לחיפוש ולסינון.",
    noneAvailable: "אין פקודות עבודה.",
    tryAgain: "נסו לחפש מילה אחרת או לנקות את הסינון.",

    colImage: "תמונה",
    colName: "פקודת עבודה",
    colCatalog: "מק״ט",
    colBomName: "שם המכלול",
    colOwner: "אחראי",
    clickToEnlarge: "לחצו להגדלת התמונה",
    noImg: "אין תמונה",
    notAvailable: "אין",

    progressUnavailable: "⚠ ההתקדמות לא זמינה: {error}",
    piecesFinished: "{finished} מתוך {total} יחידות הסתיימו",
    finishedParts: "חלקים שהסתיימו",
    finishedOfTotal: "{finished}/{total} הסתיימו ({percent}%)",
    nothingToFollow: "אין חלקים למעקב (כולם ״לא למעקב״)",

    statusCount: "{status}: {count}",
    toBuy: "לקנייה: {count}",
    boughtCount: "נקנו: {count}",
  }
);
