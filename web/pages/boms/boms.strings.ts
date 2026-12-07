import { defineStrings } from "../../../shared/i18n/language";

/** The BOMs page (the list of published assemblies). */
export const strings = defineStrings(
  {
    title: "Boms",
    loading: "Loading BOMs…",
    search: "Search BOMs",
    searchPlaceholder: "Search by name or catalog #…   ( / )",
    clear: "Clear",
    loadError: "Couldn't load the BOMs",
    noMatch: "No BOMs match \"{query}\"",
    image: "Image",
    assemblyName: "Assembly Name",
    engineer: "Engineer",
    empty: "No BOMs published yet. Publish one from the BOM extension in Onshape.",
    clickToEnlarge: "Click to enlarge image",
    toggleSubassemblies: "Toggle Subassemblies",
    bomAlt: "BOM",
    noImg: "NO IMG",
    unnamed: "Unnamed BOM",
    notAvailable: "N/A",
  },
  {
    title: "בומים",
    loading: "טוען בומים…",
    search: "חיפוש בומים",
    searchPlaceholder: "חיפוש לפי שם או מק״ט…   ( / )",
    clear: "ניקוי",
    loadError: "לא הצלחנו לטעון את הבומים",
    noMatch: "אין בומים שמתאימים ל־\"\u2068{query}\u2069\"",
    image: "תמונה",
    assemblyName: "שם ההרכבה",
    engineer: "מהנדס",
    empty: "עוד לא פורסמו בומים. פרסמו אחד מתוסף הבום ב־Onshape.",
    clickToEnlarge: "לחצו להגדלת התמונה",
    toggleSubassemblies: "הצגה או הסתרה של תתי־ההרכבות",
    bomAlt: "בום",
    noImg: "אין תמונה",
    unnamed: "בום ללא שם",
    notAvailable: "אין",
  }
);
