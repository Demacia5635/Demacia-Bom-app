/**
 * The Tutorials page's extension sections, every feature of the
 * Demacia BOM panel in Onshape (listed from the code), in English and Hebrew.
 * Pictures: Ext's panel preview with made-up names and numbers.
 */

import type { TutorialMedia, TutorialSection } from "./tutorialTypes";

const m = (file: string, en: string, he: string, narrow?: boolean): TutorialMedia => ({ file, alt: { en, he }, ...(narrow ? { narrow } : {}) });

export const EXT_SECTIONS: TutorialSection[] = [
  // ---------------------------------------------------------------- 11
  {
    id: "ext-open",
    title: { en: "Extension: opening it, signing in, the header", he: "התוסף: פתיחה, התחברות והכותרת" },
    purpose: {
      en: "The Chrome extension adds the Demacia BOM panel next to Onshape. It reads the assembly or Part Studio you have open and publishes it to the website.",
      he: "התוסף לכרום מוסיף את החלונית [[Demacia BOM]] ליד [[Onshape]]. הוא קורא את ההרכבה או ה-[[Part Studio]] הפתוחים ומפרסם אותם לאתר.",
    },
    topics: [
      {
        id: "open",
        title: { en: "Opening the panel and signing in", he: "פתיחת החלונית והתחברות" },
        points: {
          en: [
            "Open an assembly or a Part Studio in Onshape, then click the Demacia logo at the bottom of Onshape's right-hand bar, or the extension's icon in Chrome's toolbar (Open Demacia BOM). Click again to close. The panel belongs to that tab.",
            "The first time: Sign in with Google with your team account. Only team members can use it; otherwise it says your account isn't on the team list (Use another account).",
            "It also checks that you're signed in to Onshape and in the team's Onshape team; follow what it says, then Try again / Check again.",
            "\"Can't reach the Demacia BOM website\" means no internet: Retry. \"Please update the extension\" links to the team's Drive folder.",
          ],
          he: [
            "פותחים הרכבה או [[Part Studio]] ב-[[Onshape]], ולוחצים על הלוגו של [[Demacia]] בתחתית הסרגל הימני של [[Onshape]], או על הסמל של התוסף בסרגל של כרום ([[Open Demacia BOM]]). לחיצה נוספת סוגרת. החלונית שייכת ללשונית הזאת.",
            "בפעם הראשונה: [[Sign in with Google]] עם חשבון הקבוצה. רק חברי הצוות יכולים להשתמש בו; אחרת כתוב שהחשבון לא ברשימה ([[Use another account]]).",
            "הוא גם בודק שאתם מחוברים ל-[[Onshape]] ונמצאים בצוות ה-[[Onshape]] של הקבוצה; עושים מה שכתוב, ואז [[Try again]] / [[Check again]].",
            "[[Can't reach the Demacia BOM website]] אומר שאין אינטרנט: [[Retry]]. [[Please update the extension]] מקשר לתיקיית ה-[[Drive]] של הקבוצה.",
          ],
        },
        media: [m("ext-sign-in.webp", "The panel before signing in", "החלונית לפני התחברות", true)],
      },
      {
        id: "header",
        title: { en: "The header", he: "הכותרת" },
        points: {
          en: [
            "The assembly's name and description, and a server badge: Online, Waking up, Offline or Checking… (click it to check again).",
            "\"Panel 6.x · extension 6.0.0\" and when it was loaded from Onshape. Update available: a newer extension is in the team's Drive folder (click to open it).",
            "Open on the website ↗ opens this BOM on the website (once it's published).",
            "? Keys lists the keyboard shortcuts (or press ?). Sign out signs this extension out of Google. The palette button picks a theme (Light or a dark one); until you pick, it follows the browser.",
            "A new panel version reloads by itself, or asks (Reload) if you're in the middle of something. If the server is being updated, a banner says so and Publish is off until it's back.",
          ],
          he: [
            "שם ההרכבה והתיאור שלה, ותג שרת: [[Online]], ‏[[Waking up]], ‏[[Offline]] או [[Checking…]] (לחיצה בודקת שוב).",
            "[[Panel 6.x · extension 6.0.0]] ומתי נטען מ-[[Onshape]]. [[Update available]]: יש תוסף חדש יותר בתיקיית ה-[[Drive]] של הקבוצה (לחיצה פותחת אותה).",
            "[[Open on the website ↗]] פותח את ה-[[BOM]] באתר (אחרי שפורסם).",
            "[[? Keys]] מציג את קיצורי המקלדת (או לוחצים [[?]]). [[Sign out]] מנתק את התוסף מ-[[Google]]. כפתור הפלטה בוחר ערכת נושא ([[Light]] או כהה); עד שבוחרים, הוא הולך לפי הדפדפן.",
            "גרסה חדשה של החלונית נטענת לבד, או שואלת ([[Reload]]) אם אתם באמצע משהו. אם השרת מתעדכן, פס אומר זאת ו-[[Publish]] כבוי עד שהוא חוזר.",
          ],
        },
        media: [
          m("ext-header.webp", "The header: name, Online badge, versions, ? Keys, Sign out, theme, Refresh BOM and Publish BOM", "הכותרת: שם, התג Online, גרסאות, ‏? Keys, ‏Sign out, ערכת נושא, Refresh BOM ו-Publish BOM"),
          m("ext-keys.webp", "? Keys: the keyboard shortcuts", "‏? Keys: קיצורי המקלדת", true),
          m("ext-theme.webp", "The panel in the Midnight theme, with the theme picker open", "החלונית בערכת Midnight, עם בוחר ערכות הנושא פתוח", true),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 12
  {
    id: "ext-bom",
    title: { en: "Extension: an assembly's BOM", he: "התוסף: ה-[[BOM]] של הרכבה" },
    purpose: {
      en: "With an assembly open, the panel shows its BOM as a table: every part and sub-assembly, what you changed, and what has to be fixed before a work order.",
      he: "כשהרכבה פתוחה, החלונית מציגה את ה-[[BOM]] שלה כטבלה: כל חלק ותת־הרכבה, מה שיניתם, ומה צריך לתקן לפני הזמנת עבודה.",
    },
    topics: [
      {
        id: "loading",
        title: { en: "Loading and Refresh BOM", he: "טעינה ו-[[Refresh BOM]]" },
        points: {
          en: [
            "Opening an assembly shows its saved copy right away (\"Saved copy from …\"); Publish BOM reads Onshape again first, keeping your edits. The first time, it reads the tree from Onshape with a progress bar.",
            "\"⟳ Onshape changed since this was loaded\" appears when the model changes: Refresh BOM (or Alt+R) reloads everything. It saves nothing.",
            "With unpublished edits it asks first: Refresh, keep my edits (puts them back), Discard and refresh (Ctrl+Z brings them back) or Cancel. If Onshape changed the same cell, you pick Keep mine or Take Onshape's for each one.",
          ],
          he: [
            "פתיחת הרכבה מציגה מיד את העותק השמור ([[Saved copy from …]]); ‏[[Publish BOM]] קורא שוב מ-[[Onshape]] קודם, ושומר את העריכות שלכם. בפעם הראשונה העץ נקרא מ-[[Onshape]] עם פס התקדמות.",
            "[[⟳ Onshape changed since this was loaded]] מופיע כשהמודל משתנה: [[Refresh BOM]] (או [[Alt+R]]) טוען הכול מחדש. הוא לא שומר כלום.",
            "כשיש עריכות שלא פורסמו הוא שואל קודם: [[Refresh, keep my edits]] (מחזיר אותן), ‏[[Discard and refresh]] (‏[[Ctrl+Z]] מחזיר אותן) או [[Cancel]]. אם [[Onshape]] שינה את אותו תא, בוחרים לכל אחד [[Keep mine]] או [[Take Onshape's]].",
          ],
        },
        media: [
          m("ext-bom.webp", "An assembly's BOM in the side panel", "ה-BOM של הרכבה בחלונית הצד", true),
          m("ext-refresh.webp", "Refresh BOM with an unpublished edit: keep it, discard it, or cancel", "Refresh BOM עם עריכה שלא פורסמה: לשמור, לבטל או לחזור", true),
        ],
      },
      {
        id: "toolbar",
        title: { en: "Table, Tree and the toolbar", he: "[[Table]], ‏[[Tree]] וסרגל הכלים" },
        points: {
          en: [
            "Table or Tree (remembered). Tree is the diagram from the website's Assembly tree: boxes, zoom, Fit, images, Hide standard parts, Long names.",
            "Search (Ctrl+F) filters by name, catalog number or description and keeps the parents of matches; \"N matches\". Esc clears it.",
            "↶ ↷ undo and redo table edits (Ctrl+Z / Ctrl+Y) until the next load or publish. ↺ Revert all puts every edited cell back (it asks when more than 5 items are edited, and can be undone).",
            "Expand all / Collapse all; Hide standard parts (N) and Hide standard assemblies (N) (remembered); Show size adds the read-only Size column (bounding box, longest side first).",
          ],
          he: [
            "[[Table]] או [[Tree]] (נשמר). [[Tree]] הוא התרשים מעץ ההרכבה באתר: קופסאות, הגדלה, ‏[[Fit]], תמונות, ‏[[Hide standard parts]], ‏[[Long names]].",
            "החיפוש ([[Ctrl+F]]) מסנן לפי שם, מק״ט או תיאור ומשאיר את ההורים של ההתאמות; [[N matches]]. ‏[[Esc]] מנקה.",
            "[[↶ ↷]] מבטלים ומחזירים עריכות בטבלה ([[Ctrl+Z]] / [[Ctrl+Y]]) עד הטעינה או הפרסום הבאים. [[↺ Revert all]] מחזיר כל תא ששונה (שואל כשיותר מ-5 פריטים שונו, ואפשר לבטל).",
            "[[Expand all]] / [[Collapse all]]; ‏[[Hide standard parts (N)]] ו-[[Hide standard assemblies (N)]] (נשמרים); ‏[[Show size]] מוסיף את העמודה [[Size]] לקריאה בלבד (תיבת גבולות, הצלע הארוכה קודם).",
          ],
        },
        media: [m("ext-toolbar.webp", "The toolbar: search, undo / redo, Revert all, the ⚠ problems box, Expand / Collapse all, Hide standard…, Show size", "סרגל הכלים: חיפוש, ביטול / החזרה, ‏Revert all, תיבת הבעיות ⚠, ‏Expand / Collapse all, ‏Hide standard…, ‏Show size")],
      },
      {
        id: "columns",
        title: { en: "The columns", he: "העמודות" },
        points: {
          en: [
            "Can be changed: Name, Description, Catalog No., Engineer, Material, Price and Comments; ticks for STL, Parasolid (the files to keep on Publish; unticking deletes the saved file) and Standard part (a bought item: locked, no files; a sub-assembly marked standard becomes one item).",
            "Read-only: Avatar, Size, Revision (set by the server when a publish changes the part; \"new\" before the first publish, — for bought parts), Quantity (per parent) and Mass (from Onshape).",
            "A name that starts with a catalog number (AAAA-BBBB) fills an empty Catalog No. by itself. An empty Engineer on a new item shows the default engineer (you) in grey; Publish writes it.",
            "Changing Material reminds you to change it in Onshape's Part Studio too (the BOM doesn't change the model), and re-ticks the files: printing plastics get STL; aluminum and polycarbonate get Parasolid.",
            "Onshape standard content and vendor parts are locked; parts marked standard are locked except the Standard part tick. Bought rows have a faint tint. Links → Open Onshape opens the item.",
          ],
          he: [
            "אפשר לשנות: [[Name]], ‏[[Description]], ‏[[Catalog No.]], ‏[[Engineer]], ‏[[Material]], ‏[[Price]] ו-[[Comments]]; וסימונים ל-[[STL]], ‏[[Parasolid]] (הקבצים שיישמרו ב-[[Publish]]; ביטול הסימון מוחק את הקובץ השמור) ו-[[Standard part]] (פריט קנוי: נעול, בלי קבצים; תת־הרכבה שמסומנת כך הופכת לפריט אחד).",
            "לקריאה בלבד: [[Avatar]], ‏[[Size]], ‏[[Revision]] (השרת קובע אותה כשפרסום משנה את החלק; [[new]] לפני הפרסום הראשון, — לחלקים קנויים), ‏[[Quantity]] (לכל הורה) ו-[[Mass]] (מ-[[Onshape]]).",
            "שם שמתחיל במק״ט ([[AAAA-BBBB]]) ממלא לבד [[Catalog No.]] ריק. ‏[[Engineer]] ריק בפריט חדש מציג באפור את מהנדס ברירת המחדל (אתם); ‏[[Publish]] כותב אותו.",
            "שינוי [[Material]] מזכיר לשנות אותו גם ב-[[Part Studio]] של [[Onshape]] (ה-[[BOM]] לא משנה את המודל), ומסמן מחדש את הקבצים: פלסטיקים להדפסה מקבלים [[STL]]; אלומיניום ופוליקרבונט מקבלים [[Parasolid]].",
            "חלקים סטנדרטיים מהספרייה של [[Onshape]] וחלקי ספק נעולים; חלקים שסומנו כסטנדרטיים נעולים חוץ מהסימון [[Standard part]]. לשורות קנויות יש גוון עדין. [[Links]] ← [[Open Onshape]] פותח את הפריט.",
          ],
        },
        media: [m("ext-bom-wide.webp", "The table in a wide panel", "הטבלה בחלונית רחבה")],
      },
      {
        id: "editing",
        title: { en: "Editing, edited cells and Revert", he: "עריכה, תאים ששונו ו-[[Revert]]" },
        points: {
          en: [
            "Editing works like the website's table: click and type to replace, double-click or F2 to change in place, Enter / Tab to save and move, Esc to cancel; Ctrl+C / Ctrl+V (also with Excel), Ctrl+D, Ctrl+Enter, Delete and the fill square. Space toggles a tick.",
            "An edited cell gets an amber tint, a bar and a ✎ until it matches the saved value again; the footer counts \"✎ N edited\". Edits are kept in the browser, so they survive closing the panel.",
            "↺ Revert on an edited row puts that row back. Nothing is saved to the database until Publish BOM.",
          ],
          he: [
            "העריכה עובדת כמו בטבלה באתר: לוחצים ומקלידים כדי להחליף, לחיצה כפולה או [[F2]] לשינוי במקום, ‏[[Enter]] / [[Tab]] שומרים וזזים, ‏[[Esc]] מבטל; ‏[[Ctrl+C]] / [[Ctrl+V]] (גם עם אקסל), ‏[[Ctrl+D]], ‏[[Ctrl+Enter]], ‏[[Delete]] וריבוע המילוי. רווח מסמן או מבטל סימון.",
            "תא ששונה מקבל גוון כתום, פס ו-[[✎]] עד שהוא שוב שווה לערך השמור; בתחתית נספר [[✎ N edited]]. העריכות נשמרות בדפדפן, כך שהן נשארות גם אחרי סגירת החלונית.",
            "[[↺ Revert]] בשורה ששונתה מחזיר את השורה. שום דבר לא נשמר במסד הנתונים עד [[Publish BOM]].",
          ],
        },
        media: [m("ext-edit-clip.webm", "Clip: change a material (the reminder appears at the top), then ↺ Revert that row", "סרטון: שינוי חומר (התזכורת מופיעה למעלה), ואז ↺ Revert לשורה")],
      },
      {
        id: "problems",
        title: { en: "Problems to fix, and the row menu", he: "בעיות לתיקון, ותפריט השורה" },
        points: {
          en: [
            "Red cells with ⚠ are problems that would stop a work order: a catalog number that isn't like 2603-1101 (AABB-CDEF) or is in the wrong place in the tree or used twice, or a made part with no material or engineer. Point at one to see why.",
            "The red ⚠ N box: click the top to show only those parts; « » jump to the previous / next one. \"⚠ N to fix · show next ↓\" in the footer does the same. ✓ Ready for a work order shows when there are none.",
            "A closed sub-assembly shows ⚠ N (problems inside; click to open the way to them) and ✎ N (unsaved edits inside).",
            "Right-click a row: 💡 Suggested fix (for example \"Use 2603-1101 (from the name)\" or a material used by other parts), Open on the website ↗, Copy Onshape link. Shift+right-click gives the browser's own menu.",
            "When the same catalog number is used by more than one item, a notice above the table offers Combine (same name: one row with the total quantity) or Combine anyway.",
          ],
          he: [
            "תאים אדומים עם ⚠ הם בעיות שיעצרו הזמנת עבודה: מק״ט שלא בצורה [[2603-1101]] ([[AABB-CDEF]]), או שבמקום לא נכון בעץ או בשימוש פעמיים, או חלק מיוצר בלי חומר או מהנדס. הצבעה על תא מסבירה למה.",
            "התיבה האדומה [[⚠ N]]: לחיצה על החלק העליון מציגה רק את החלקים האלה; [[« »]] קופצים לקודם / לבא. [[⚠ N to fix · show next ↓]] בתחתית עושה אותו דבר. [[✓ Ready for a work order]] מופיע כשאין בעיות.",
            "תת־הרכבה סגורה מציגה [[⚠ N]] (בעיות בפנים; לחיצה פותחת את הדרך אליהן) ו-[[✎ N]] (עריכות שלא נשמרו בפנים).",
            "קליק ימני על שורה: [[💡 Suggested fix]] (למשל [[Use 2603-1101 (from the name)]] או חומר שחלקים אחרים משתמשים בו), ‏[[Open on the website ↗]], ‏[[Copy Onshape link]]. ‏[[Shift]]+קליק ימני נותן את התפריט של הדפדפן.",
            "כשאותו מק״ט משמש יותר מפריט אחד, הודעה מעל הטבלה מציעה [[Combine]] (אותו שם: שורה אחת עם הכמות הכוללת) או [[Combine anyway]].",
          ],
        },
        media: [m("ext-problem-menu.webp", "A catalog number problem: the reason, and the row menu", "בעיה במק״ט: ההסבר, ותפריט השורה")],
      },
      {
        id: "selection",
        title: { en: "Selecting several rows", he: "בחירה של כמה שורות" },
        points: {
          en: [
            "Select as on the website: drag, Shift+click, Ctrl+click, row numbers, column titles, the corner. Moving a column: drag ⋮⋮; right-click a title for Move Left / Move Right. Sorting and filtering are in ▾.",
            "With 2 or more rows selected, a bar appears: \"N rows selected (M editable)\", Material … Set, Engineer … Set, and STL ✓ / ✗, Parasolid ✓ / ✗. Locked rows are skipped.",
          ],
          he: [
            "בוחרים כמו באתר: גרירה, ‏[[Shift]]+לחיצה, ‏[[Ctrl]]+לחיצה, מספרי שורות, כותרות עמודות, הפינה. הזזת עמודה: גוררים [[⋮⋮]]; קליק ימני על כותרת ל-[[Move Left]] / [[Move Right]]. מיון וסינון ב-[[▾]].",
            "כשנבחרו 2 שורות או יותר מופיע פס: [[N rows selected (M editable)]], ‏[[Material … Set]], ‏[[Engineer … Set]], ו-[[STL ✓ / ✗]], ‏[[Parasolid ✓ / ✗]]. שורות נעולות מדולגות.",
          ],
        },
        media: [m("ext-selbar.webp", "Five rows selected: the bar to set Material, Engineer, STL and Parasolid on all of them", "חמש שורות נבחרו: הפס לקביעת Material, ‏Engineer, ‏STL ו-Parasolid לכולן")],
      },
      {
        id: "tree",
        title: { en: "Tree view", he: "תצוגת [[Tree]]" },
        points: {
          en: ["The same diagram as on the website (zoom, Fit, images, Hide standard parts, Long names). The table and toolbar are hidden while it's on."],
          he: ["אותו תרשים כמו באתר (הגדלה, ‏[[Fit]], תמונות, ‏[[Hide standard parts]], ‏[[Long names]]). הטבלה וסרגל הכלים מוסתרים בזמן שהוא מוצג."],
        },
        media: [m("ext-tree.webp", "Tree view in the panel", "תצוגת Tree בחלונית", true)],
      },
    ],
  },
  // ---------------------------------------------------------------- 13
  {
    id: "ext-publish",
    title: { en: "Extension: Publish BOM", he: "התוסף: [[Publish BOM]]" },
    purpose: {
      en: "Publish BOM saves the assembly and everything in it to the database, with pictures, STL and Parasolid files, and writes your edited cells to Onshape too.",
      he: "[[Publish BOM]] שומר את ההרכבה וכל מה שבתוכה במסד הנתונים, עם תמונות וקבצי [[STL]] ו-[[Parasolid]], וכותב גם ל-[[Onshape]] את התאים ששיניתם.",
    },
    topics: [
      {
        id: "check",
        title: { en: "Checking first", he: "בדיקה קודם" },
        points: {
          en: [
            "Publish BOM (N changes), or Ctrl+Shift+Enter, first checks Onshape for changes (your edits are kept), which catalog numbers are already used, and the parts' shapes for revision changes. Cancel stops it.",
            "If names or materials you edited differ from Onshape's, you choose which to publish for each one (Keep mine / Take Onshape's), then Continue to Publish.",
          ],
          he: [
            "[[Publish BOM (N changes)]], או [[Ctrl+Shift+Enter]], בודק קודם שינויים ב-[[Onshape]] (העריכות שלכם נשמרות), אילו מק״טים כבר בשימוש, ואת צורות החלקים, כדי לדעת אם גרסת החלק עולה. [[Cancel]] עוצר.",
            "אם שמות או חומרים ששיניתם שונים מאלה שב-[[Onshape]], בוחרים לכל אחד מה לפרסם ([[Keep mine]] / [[Take Onshape's]]), ואז [[Continue to Publish]].",
          ],
        },
        media: [
          m("ext-publish-check.webp", "Checking Onshape for changes", "בדיקת שינויים ב-Onshape", true),
          m("ext-publish-differs.webp", "A material that differs from Onshape: choose which to publish", "חומר ששונה מ-Onshape: בוחרים מה לפרסם", true),
        ],
      },
      {
        id: "dialog",
        title: { en: "The Publish BOM window", he: "החלון [[Publish BOM]]" },
        points: {
          en: [
            "Name and Catalog number are required; Description, Comments and Default engineer (for new items that have none) are optional.",
            "Changes (N) opens the list of what Publish will write, old value → new value; a revision line says why (for example \"1 → 2 (shape changed)\").",
            "A summary: items (new), edited cells, the files it will export, and files it will delete from Drive. Files of models that didn't change are kept.",
            "Catalog number checks: items without a number stop the publish (Show them selects the first one); same-number combines and numbers already used elsewhere need a tick (Combine these and publish / I understand, publish anyway).",
            "Publish (Ctrl+Enter). Publish ready parts (N) appears when some parts are ready and others still have problems: it saves only those parts' records, not the BOM's lines and quantities, which the next full Publish BOM saves.",
          ],
          he: [
            "[[Name]] ו-[[Catalog number]] חובה; ‏[[Description]], ‏[[Comments]] ו-[[Default engineer]] (לפריטים חדשים שאין להם) רשות.",
            "[[Changes (N)]] פותח את רשימת מה ש-[[Publish]] יכתוב, ערך ישן ← ערך חדש; שורת גרסה אומרת למה (למשל [[1 → 2 (shape changed)]]).",
            "סיכום: פריטים (חדשים), תאים ששונו, הקבצים שייוצאו, וקבצים שיימחקו מ-[[Drive]]. קבצים של מודלים שלא השתנו נשמרים.",
            "בדיקות מק״ט: פריטים בלי מק״ט עוצרים את הפרסום ([[Show them]] בוחר את הראשון); איחוד של מק״ט כפול ומק״טים שכבר בשימוש במקום אחר צריכים סימון ([[Combine these and publish]] / [[I understand, publish anyway]]).",
            "[[Publish]] ‏([[Ctrl+Enter]]). ‏[[Publish ready parts (N)]] מופיע כשחלק מהחלקים מוכנים ולאחרים עדיין יש בעיות: הוא שומר רק את הרשומות של החלקים האלה, לא את השורות והכמויות של ה-[[BOM]], שיישמרו ב-[[Publish BOM]] המלא הבא.",
          ],
        },
        media: [
          m("ext-publish-bom.webp", "The Publish BOM window", "החלון Publish BOM", true),
          m("ext-publish-changes.webp", "Changes (5) open, the summary, Cancel and Publish", "‏Changes (5) פתוח, הסיכום, Cancel ו-Publish", true),
        ],
      },
      {
        id: "progress",
        title: { en: "While it publishes, and after", he: "בזמן הפרסום ואחריו" },
        points: {
          en: [
            "It uploads the files first (nothing is saved yet: ■ Stop publishing deletes what was uploaded), then saves to the database. \"N of M done · about X min left\", with each item's step.",
            "When it's done: \"<name> was published to the database.\" If some items failed, publish again to retry. If someone else published meanwhile, press Refresh BOM, then publish again.",
            "A long publish (over 30 s) with the panel out of view sends a desktop notification.",
          ],
          he: [
            "קודם הוא מעלה את הקבצים (עוד לא נשמר כלום: [[■ Stop publishing]] מוחק את מה שהועלה), ואז שומר במסד הנתונים. [[N of M done · about X min left]], עם השלב של כל פריט.",
            "בסוף: [[<name> was published to the database.]] אם פריטים נכשלו, מפרסמים שוב כדי לנסות שוב. אם מישהו אחר פרסם בינתיים, לוחצים [[Refresh BOM]] ומפרסמים שוב.",
            "פרסום ארוך (יותר מ-30 שניות) כשהחלונית לא מוצגת שולח התראה בשולחן העבודה.",
          ],
        },
      },
    ],
  },
  // ---------------------------------------------------------------- 14
  {
    id: "ext-part-studio",
    title: { en: "Extension: Part Studio cards", he: "התוסף: כרטיסי [[Part Studio]]" },
    purpose: {
      en: "With a Part Studio open, each part gets a card: its catalog number, material, mass, size and files, and whether it's New, Changed or Up to date. Publish a part's data without publishing a whole assembly.",
      he: "כש-[[Part Studio]] פתוח, לכל חלק יש כרטיס: מק״ט, חומר, מסה, גודל וקבצים, והאם הוא [[New]], ‏[[Changed]] או [[Up to date]]. מפרסמים את נתוני החלק בלי לפרסם הרכבה שלמה.",
    },
    topics: [
      {
        id: "cards",
        title: { en: "Filters and cards", he: "מסננים וכרטיסים" },
        points: {
          en: [
            "Filters with counts: All, New, Changed, Up to date, Problems; and Search parts…. Refresh reads Onshape again, keeping your edits.",
            "Each card: picture, Name, Catalog number, a New / Changed / Up to date pill (and Standard for bought parts), Material and Engineer (with suggestions), Revision (what Publish will make it), Mass, Size, Description, and the STL / Parasolid / Standard ticks.",
            "Click a value to edit it; Enter or clicking away keeps it, Esc cancels. ✎ marks a field that differs from the saved part.",
            "A Changed card has \"Since it was published: N changes\" (old → new, including mass, size and \"Shape: changed in Onshape\"). Problems are listed in red.",
            "The footer: \"In <BOMs>\" (or In no BOM yet), Publish to BOM, and ⋯.",
          ],
          he: [
            "מסננים עם ספירה: [[All]], ‏[[New]], ‏[[Changed]], ‏[[Up to date]], ‏[[Problems]]; ו-[[Search parts…]]. ‏[[Refresh]] קורא שוב מ-[[Onshape]], ושומר את העריכות.",
            "בכל כרטיס: תמונה, ‏[[Name]], ‏[[Catalog number]], תווית [[New]] / [[Changed]] / [[Up to date]] (ו-[[Standard]] לחלקים קנויים), ‏[[Material]] ו-[[Engineer]] (עם הצעות), ‏[[Revision]] (מה ש-[[Publish]] יקבע), ‏[[Mass]], ‏[[Size]], ‏[[Description]], והסימונים [[STL]] / [[Parasolid]] / [[Standard]].",
            "לוחצים על ערך כדי לערוך; [[Enter]] או לחיצה בחוץ שומרים, ‏[[Esc]] מבטל. [[✎]] מסמן שדה ששונה מהחלק השמור.",
            "בכרטיס [[Changed]] יש [[Since it was published: N changes]] (ישן ← חדש, כולל מסה, גודל ו-[[Shape: changed in Onshape]]). בעיות מופיעות באדום.",
            "בתחתית: [[In <BOMs>]] (או [[In no BOM yet]]), ‏[[Publish to BOM]] ו-[[⋯]].",
          ],
        },
        media: [m("ext-ps.webp", "Part Studio cards with their filters", "כרטיסי Part Studio עם המסננים", true)],
      },
      {
        id: "publish",
        title: { en: "Publish to BOM and Publish all", he: "[[Publish to BOM]] ו-[[Publish all]]" },
        points: {
          en: [
            "Publish to BOM shows what will happen: a new part (revision 1) or an update (revision 1 → 2 if its shape changed), the changes, mass and size, files, what's written to Onshape, and which BOMs will show it. Publish (Ctrl+Enter).",
            "Publish all (N) publishes every New or Changed part that isn't blocked, one after another, and lists the skipped ones with the reason. Publish ready (N), in the same window, leaves out parts with a warning. Stop finishes the current part and stops.",
            "A part can't be published while it's suppressed, has no catalog number (or not one like 2603-1101), or shares its number with another part here.",
          ],
          he: [
            "[[Publish to BOM]] מראה מה יקרה: חלק חדש (גרסה 1) או עדכון (גרסה [[1 → 2]] אם הצורה השתנתה), השינויים, מסה וגודל, קבצים, מה נכתב ל-[[Onshape]], ואילו [[BOM]] יציגו אותו. ‏[[Publish]] ‏([[Ctrl+Enter]]).",
            "[[Publish all (N)]] מפרסם כל חלק [[New]] או [[Changed]] שלא חסום, אחד אחרי השני, ומפרט את אלה שדולגו ולמה. [[Publish ready (N)]], באותו חלון, משאיר בחוץ חלקים עם אזהרה. [[Stop]] מסיים את החלק הנוכחי ועוצר.",
            "אי אפשר לפרסם חלק כשהוא מושתק ([[Suppressed]]), כשאין לו מק״ט (או שהוא לא בצורה [[2603-1101]]), או כשהמק״ט שלו משותף לחלק אחר כאן.",
          ],
        },
        media: [
          m("ext-ps-confirm.webp", "Publish to BOM: what will change", "Publish to BOM: מה ישתנה", true),
          m("ext-ps-all.webp", "Publish all: two parts, one skipped", "Publish all: שני חלקים, אחד דולג", true),
        ],
      },
      {
        id: "menu",
        title: { en: "The ⋯ menu and Suppress", he: "התפריט [[⋯]] ו-[[Suppress]]" },
        points: {
          en: [
            "⋯ (or right-click the card): Publish to BOM…, Suppress / Unsuppress, Undo my edits, Copy catalog number, Open on the website ↗, Copy Onshape link.",
            "Suppress is for helper parts that never go into an assembly: the part and its problems are hidden, for everyone on the team. Hide suppressed (on by default) hides them; untick it to see them, crossed out.",
          ],
          he: [
            "[[⋯]] (או קליק ימני על הכרטיס): ‏[[Publish to BOM…]], ‏[[Suppress]] / [[Unsuppress]], ‏[[Undo my edits]], ‏[[Copy catalog number]], ‏[[Open on the website ↗]], ‏[[Copy Onshape link]].",
            "[[Suppress]] מיועד לחלקי עזר שלא נכנסים להרכבה: החלק והבעיות שלו מוסתרים, לכל הצוות. ‏[[Hide suppressed]] (מסומן כברירת מחדל) מסתיר אותם; מבטלים את הסימון כדי לראות אותם, מסומנים ב-X.",
          ],
        },
        media: [
          m("ext-ps-clip.webm", "Clip: Publish to BOM on Top plate, then Suppress Steering gear", "סרטון: Publish to BOM ל-Top plate, ואז Suppress ל-Steering gear", true),
          m("ext-ps-menu.webp", "A card's ⋯ menu", "התפריט ⋯ של כרטיס", true),
          m("ext-ps-supp.webp", "Hide suppressed unticked: the suppressed part is crossed out", "Hide suppressed לא מסומן: החלק המושתק מסומן ב-X", true),
        ],
      },
    ],
  },
];
