import { defineStrings } from "../../../shared/i18n/language";

/** The BOMs page (the home page: the list of published assemblies). */
export const strings = defineStrings(
  {
    title: "BOMs",
    loading: "Loading assemblies…",
    search: "Search assemblies",
    searchPlaceholder: "Search by name or Catalog No.…   ( / )",
    clear: "Clear",
    loadError: "Couldn't load the assemblies",
    noMatch: "No assemblies match \"{query}\"",
    image: "Image",
    assemblyName: "Assembly Name",
    engineer: "Designer",
    empty: "No assemblies published yet. Publish one from the BOM extension in Onshape.",
    clickToEnlarge: "Click to enlarge image",
    toggleSubassemblies: "Show or hide sub-assemblies",
    bomAlt: "Assembly",
    noImg: "NO IMG",
    unnamed: "Unnamed assembly",
    notAvailable: "N/A",
  },
  {
    title: "בומים",
    loading: "טוען מכלולים…",
    search: "חיפוש מכלולים",
    searchPlaceholder: "חיפוש לפי שם או מק״ט…   ( / )",
    clear: "ניקוי",
    loadError: "לא הצלחנו לטעון את המכלולים",
    noMatch: "אין מכלולים שמתאימים ל־\"\u2068{query}\u2069\"",
    image: "תמונה",
    assemblyName: "שם המכלול",
    engineer: "מתכנן",
    empty: "עוד לא פורסמו מכלולים. פרסמו אחד מתוסף הבום ב־Onshape.",
    clickToEnlarge: "לחצו להגדלת התמונה",
    toggleSubassemblies: "הצגה או הסתרה של תתי-המכלולים",
    bomAlt: "מכלול",
    noImg: "אין תמונה",
    unnamed: "מכלול ללא שם",
    notAvailable: "אין",
  }
);
