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
      he: "התוסף לכרום מוסיף את החלונית [[Demacia BOM]] ליד [[Onshape]]. הוא קורא את המכלול או ה-[[Part Studio]] הפתוחים ומפרסם אותם לאתר.",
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
            "פותחים מכלול או [[Part Studio]] ב-[[Onshape]], ולוחצים על הלוגו של [[Demacia]] בתחתית הסרגל הימני של [[Onshape]], או על הסמל של התוסף בסרגל הכלים של Chrome. לחיצה נוספת סוגרת. החלונית שייכת ללשונית הזאת.",
            "בפעם הראשונה: [[התחברות עם Google]] עם חשבון הקבוצה. רק חברי הקבוצה יכולים להשתמש בו; אחרת כתוב שהחשבון לא ברשימה ([[חשבון אחר]]).",
            "הוא גם בודק שאתם מחוברים ל-[[Onshape]] ונמצאים בצוות ה-[[Onshape]] של הקבוצה; עושים מה שכתוב, ואז [[ניסיון נוסף]] / [[בדיקה חוזרת]].",
            "הודעה (באנגלית) שאין גישה לאתר של Demacia BOM אומרת שאין אינטרנט: בודקים את החיבור ולוחצים על הכפתור לניסיון חוזר. [[יש לעדכן את התוסף]] מקשר לתיקיית ה-[[Drive]] של הקבוצה.",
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
            "Open on the website ↗ opens this assembly on the website (once it's published).",
            "? Keys lists the keyboard shortcuts (or press ?). Sign out signs this extension out of Google. The palette button picks a theme (Light or a dark one); until you pick, it follows the browser.",
            "A new panel version reloads by itself, or asks (Reload) if you're in the middle of something. If the server is being updated, a banner says so and Publish is off until it's back.",
          ],
          he: [
            "שם המכלול והתיאור שלו, ותג שרת: [[מחובר]], [[מתעורר]], [[לא מחובר]] או [[בבדיקה…]] (לחיצה בודקת שוב).",
            "[[פאנל 6.1.7 · תוסף 6.0.0]] ומתי נטען מ-[[Onshape]]. [[יש עדכון]]: יש תוסף חדש יותר בתיקיית ה-[[Drive]] של הקבוצה (לחיצה פותחת אותה).",
            "[[פתיחה באתר ↗]] פותח את המכלול באתר (אחרי שפורסם).",
            "[[? מקשים]] מציג את קיצורי המקלדת (או לוחצים [[?]]). [[התנתקות]] מנתק את התוסף מ-[[Google]]. כפתור הפלטה בוחר ערכת נושא ([[בהיר]] או כהה); עד שבוחרים, הוא הולך לפי הדפדפן.",
            "גרסה חדשה של החלונית נטענת לבד, או שואלת ([[טעינה מחדש]]) אם אתם באמצע משהו. אם השרת מתעדכן, פס אומר זאת ו[[פרסום בום]] כבוי עד שהוא חוזר.",
          ],
        },
        media: [
          m("ext-header.webp", "The header: name, Online badge, versions, ? Keys, Sign out, theme, Refresh BOM and Publish BOM", "הכותרת: שם, התג [[מחובר]], גרסאות, [[? מקשים]], [[התנתקות]], ערכת נושא, [[רענון בום]] ו[[פרסום בום]]"),
          m("ext-keys.webp", "? Keys: the keyboard shortcuts", "[[? מקשים]]: קיצורי המקלדת", true),
          m("ext-theme.webp", "The panel in the Midnight theme, with the theme picker open", "החלונית בערכת [[חצות]], עם בוחר ערכות הנושא פתוח", true),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 12
  {
    id: "ext-bom",
    title: { en: "Extension: an assembly's BOM", he: "התוסף: הבום של מכלול" },
    purpose: {
      en: "With an assembly open, the panel shows its BOM as a table: every part and sub-assembly, what you changed, and what has to be fixed before a work order.",
      he: "כשמכלול פתוח, החלונית מציגה את הבום שלו כטבלה: כל חלק ותת-מכלול, מה שיניתם, ומה צריך לתקן לפני פקודת עבודה.",
    },
    topics: [
      {
        id: "loading",
        title: { en: "Loading and Refresh BOM", he: "טעינה ו[[רענון בום]]" },
        points: {
          en: [
            "Opening an assembly shows its saved copy right away (\"Saved copy from …\"); Publish BOM reads Onshape again first, keeping your edits. The first time, it reads the tree from Onshape with a progress bar.",
            "\"⟳ Onshape changed since this was loaded\" appears when the model changes: Refresh BOM (or Alt+R) reloads everything. It saves nothing.",
            "With unpublished edits it asks first: Refresh, keep my edits (puts them back), Discard and refresh (Ctrl+Z brings them back) or Cancel. If Onshape changed the same cell, you pick Keep mine or Take Onshape's for each one.",
          ],
          he: [
            "פתיחת מכלול מציגה מיד את העותק השמור ([[עותק שמור (…)]]); [[פרסום בום]] קורא שוב מ-[[Onshape]] קודם, ושומר את העריכות שלכם. בפעם הראשונה העץ נקרא מ-[[Onshape]] עם פס התקדמות.",
            "[[⟳ היו שינויים ב-Onshape מאז הטעינה]] מופיע כשהמודל משתנה: [[רענון בום]] (או [[Alt+R]]) טוען הכול מחדש. הוא לא שומר כלום.",
            "כשיש עריכות שלא פורסמו הוא שואל קודם: [[רענון ושמירת השינויים]] (מחזיר אותן), [[מחיקת השינויים ורענון]] (‏[[Ctrl+Z]] מחזיר אותן) או [[ביטול]]. אם [[Onshape]] שינה את אותו תא, בוחרים לכל אחד [[להשאיר את שלי]] או [[לקחת את של Onshape]].",
          ],
        },
        media: [
          m("ext-bom.webp", "An assembly's BOM in the side panel", "הבום של מכלול בחלונית הצד", true),
          m("ext-refresh.webp", "Refresh BOM with an unpublished edit: keep it, discard it, or cancel", "[[רענון בום]] עם עריכה שלא פורסמה: לשמור, לבטל או לחזור", true),
        ],
      },
      {
        id: "toolbar",
        title: { en: "Table, Tree and the toolbar", he: "[[טבלה]], [[עץ]] וסרגל הכלים" },
        points: {
          en: [
            "Table or Tree (remembered). Tree is the diagram from the website's Product tree: boxes, zoom, Fit, images, Hide standard items, Long names.",
            "Search (Ctrl+F) filters by name, catalog number or description and keeps the parents of matches; \"N matches\". Esc clears it.",
            "↶ ↷ undo and redo table edits (Ctrl+Z / Ctrl+Y) until the next load or publish. ↺ Revert all puts every edited cell back (greyed out when nothing is edited; it asks when more than 5 items are edited, and can be undone).",
            "Expand all / Collapse all; Hide standard items (N) and Hide standard assemblies (N) (remembered); Show size adds the read-only Size column (bounding box, longest side first).",
          ],
          he: [
            "[[טבלה]] או [[עץ]] (נשמר). [[עץ]] הוא התרשים מעץ המוצר באתר: קופסאות, הגדלה, [[התאמה]], תמונות, [[הסתרת פריטים סטנדרטיים]], [[שמות מלאים]].",
            "החיפוש ([[Ctrl+F]]) מסנן לפי שם, מק״ט או תיאור ומשאיר את ההורים של ההתאמות; [[4 תוצאות]]. ‏[[Esc]] מנקה.",
            "[[↶ ↷]] מבטלים ומחזירים עריכות בטבלה ([[Ctrl+Z]] / [[Ctrl+Y]]) עד הטעינה או הפרסום הבאים. [[↺ חזור בכל השינויים]] מחזיר כל תא ששונה (אפור כשאין שינויים; שואל כשיותר מ-5 מרכיבים שונו, ואפשר לבטל).",
            "[[הרחבת הכול]] / [[כיווץ הכול]]; [[הסתרת פריטים סטנדרטיים (8)]] ו[[הסתרת מכלולים סטנדרטיים (2)]] (נשמרים); [[הצגת מידות]] מוסיף את העמודה [[מידות]] לקריאה בלבד (תיבת גבולות, הצלע הארוכה קודם).",
          ],
        },
        media: [m("ext-toolbar.webp", "The toolbar: search, undo / redo, Revert all, the ⚠ problems box, Expand / Collapse all, Hide standard…, Show size", "סרגל הכלים: חיפוש, ביטול / החזרה, [[↺ חזור בכל השינויים]], תיבת הבעיות ⚠, [[הרחבת הכול]] / [[כיווץ הכול]], [[הסתרת פריטים סטנדרטיים]], [[הצגת מידות]]")],
      },
      {
        id: "columns",
        title: { en: "The columns", he: "העמודות" },
        points: {
          en: [
            "Can be changed: Name, Description, Catalog No., Engineer, Material, Price and Comments; ticks for STL, Parasolid (the files to keep on Publish; unticking deletes the saved file) and Standard item (a bought item: locked, no files; a sub-assembly marked standard becomes one item).",
            "Read-only: Avatar, Size, Revision (set by the server when a publish changes the part; \"new\" before the first publish, — for bought items), Quantity (per parent) and Mass (from Onshape).",
            "A name that starts with a catalog number (AAAA-BBBB) fills an empty Catalog No. by itself. An empty Engineer on a new item shows the default engineer (you) in grey; Publish writes it.",
            "Changing Material reminds you to change it in Onshape's Part Studio too (the BOM doesn't change the model), and re-ticks the files: printing plastics get STL; aluminum and polycarbonate get Parasolid.",
            "Onshape standard content and vendor items are locked; items marked standard are locked except the Standard item tick. Bought rows have a faint tint. Links → Open Onshape opens the item.",
          ],
          he: [
            "אפשר לשנות: [[שם]], [[תיאור]], [[מק״ט]], [[מהנדס]], [[חומר]], [[מחיר]] ו[[הערות]]; וסימונים ל-[[STL]], ‏[[Parasolid]] (הקבצים שיישמרו ב[[פרסום]]; ביטול הסימון מוחק את הקובץ השמור) ו[[פריט סטנדרטי]] (פריט קנוי: נעול, בלי קבצים; תת-מכלול שמסומן כך הופך לפריט אחד).",
            "לקריאה בלבד: [[תמונה]], [[מידות]], [[מהדורה]] (השרת קובע אותה כשפרסום משנה את החלק; [[חדשה]] לפני הפרסום הראשון, — לפריטים קנויים), [[כמות]] (לכל הורה) ו[[מסה]] (מ-[[Onshape]]).",
            "שם שמתחיל במק״ט ([[AAAA-BBBB]]) ממלא לבד [[מק״ט]] ריק. [[מהנדס]] ריק במרכיב חדש מציג באפור את מהנדס ברירת המחדל (אתם); [[פרסום]] כותב אותו.",
            "שינוי [[חומר]] מזכיר לשנות אותו גם ב-[[Part Studio]] של [[Onshape]] (הבום לא משנה את המודל), ומסמן מחדש את הקבצים: פלסטיקים להדפסה מקבלים [[STL]]; אלומיניום ופוליקרבונט מקבלים [[Parasolid]].",
            "פריטים סטנדרטיים מהספרייה של [[Onshape]] ופריטי ספק נעולים; פריטים שסומנו כסטנדרטיים נעולים חוץ מהסימון [[פריט סטנדרטי]]. לשורות קנויות יש גוון עדין. [[קישורים]] ← [[פתיחה ב-Onshape]] פותח את המרכיב.",
          ],
        },
        media: [m("ext-bom-wide.webp", "The table in a wide panel", "הטבלה בחלונית רחבה")],
      },
      {
        id: "editing",
        title: { en: "Editing, edited cells and Revert", he: "עריכה, תאים ששונו ו[[חזור]]" },
        points: {
          en: [
            "Editing works like the website's table: click and type to replace, double-click or F2 to change in place, Enter / Tab to save and move, Esc to cancel; Ctrl+C / Ctrl+V (also with Excel), Ctrl+D, Ctrl+Enter, Delete and the fill square. Space toggles a tick.",
            "An edited cell gets an amber tint, a bar and a ✎ until it matches the saved value again; the status bar under the table counts \"✎ N edited\". Edits are kept in the browser, so they survive closing the panel.",
            "↺ Revert on an edited row puts that row back. Nothing is saved to the database until Publish BOM.",
          ],
          he: [
            "העריכה עובדת כמו בטבלה באתר: לוחצים ומקלידים כדי להחליף, לחיצה כפולה או [[F2]] לשינוי במקום, ‏[[Enter]] / [[Tab]] שומרים וזזים, ‏[[Esc]] מבטל; ‏[[Ctrl+C]] / [[Ctrl+V]] (גם עם אקסל), ‏[[Ctrl+D]], ‏[[Ctrl+Enter]], [[מחיקה]] וריבוע המילוי. רווח מסמן או מבטל סימון.",
            "תא ששונה מקבל גוון כתום, פס ו-[[✎]] עד שהוא שוב שווה לערך השמור; בשורת המצב שמתחת לטבלה נספר [[✎ 3 שונו]]. העריכות נשמרות בדפדפן, כך שהן נשארות גם אחרי סגירת החלונית.",
            "[[↺ חזור]] בשורה ששונתה מחזיר את השורה. שום דבר לא נשמר במסד הנתונים עד [[פרסום בום]].",
          ],
        },
        media: [m("ext-edit-clip.webm", "Clip: change a material (the reminder appears at the top), then ↺ Revert that row", "סרטון: שינוי חומר (התזכורת מופיעה למעלה), ואז [[↺ חזור]] לשורה")],
      },
      {
        id: "problems",
        title: { en: "Problems to fix, and the row menu", he: "בעיות לתיקון, ותפריט השורה" },
        points: {
          en: [
            "Red cells with ⚠ are problems that would stop a work order: a catalog number that isn't like 2603-1101 (AABB-CDEF) or is in the wrong place in the tree or used twice, or a made part with no material or engineer. Point at one to see why.",
            "The red ⚠ N button shows only the parts with problems; click it again to show everything. « and » (Previous problem / Next problem) jump between the problem cells. \"⚠ N to fix · show next ↓\" in the status bar under the table opens the way to the next one. With no problems the button becomes ✓ Ready for a work order.",
            "A closed sub-assembly shows ⚠ N (problems inside; click to open the way to them) and ✎ N (unsaved edits inside).",
            "Right-click a row: 💡 Suggested fix (for example \"Use 2603-1101 (from the name)\" or a material used by other parts), Open on the website ↗, Copy Onshape link. Shift+right-click gives the browser's own menu.",
            "When the same catalog number is used by more than one item, a notice above the table offers Combine (same name: one row with the total quantity) or Combine anyway.",
          ],
          he: [
            "תאים אדומים עם ⚠ הם בעיות שיעצרו פקודת עבודה: מק״ט שלא בצורה [[2603-1101]] ([[AABB-CDEF]]), או שבמקום לא נכון בעץ או בשימוש פעמיים, או חלק מיוצר בלי חומר או מהנדס. הצבעה על תא מסבירה למה.",
            "הכפתור האדום (למשל [[⚠ 3]]) מציג רק את החלקים עם בעיות; לחיצה נוספת מציגה הכול. [[«]] ו-[[»]] ([[הבעיה הקודמת]] / [[הבעיה הבאה]]) קופצים בין התאים עם הבעיות. [[⚠ 3 לתיקון · לבעיה הבאה ↓]] בשורת המצב שמתחת לטבלה פותח את הדרך לבעיה הבאה. כשאין בעיות הכפתור הופך ל[[✓ מוכן לפקודת עבודה]].",
            "תת-מכלול סגור מציג [[⚠ 2]] (בעיות בפנים; לחיצה פותחת את הדרך אליהן) ו-[[✎ 1]] (עריכות שלא נשמרו בפנים).",
            "קליק ימני על שורה: [[💡 תיקון מוצע]] (למשל [[שימוש ב-2603-1101 (מהשם)]] או חומר שחלקים אחרים משתמשים בו), [[פתיחה באתר ↗]], [[העתקת הקישור ל-Onshape]]. ‏[[Shift]]+קליק ימני נותן את התפריט של הדפדפן.",
            "כשאותו מק״ט משמש יותר ממרכיב אחד, הודעה מעל הטבלה מציעה [[איחוד]] (אותו שם: שורה אחת עם הכמות הכוללת) או [[איחוד בכל זאת]].",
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
            "בוחרים כמו באתר: גרירה, ‏[[Shift]]+לחיצה, ‏[[Ctrl]]+לחיצה, מספרי שורות, כותרות עמודות, הפינה. הזזת עמודה: גוררים [[⋮⋮]]; קליק ימני על כותרת ל[[הזזה שמאלה]] / [[הזזה ימינה]]. מיון וסינון ב-[[▾]].",
            "כשנבחרו 2 שורות או יותר מופיע פס: [[5 שורות נבחרו (4 ניתנות לעריכה)]], [[חומר … הגדרה]], [[מהנדס … הגדרה]], ו-[[STL ✓ / ✗]], ‏[[Parasolid ✓ / ✗]]. שורות נעולות מדולגות.",
          ],
        },
        media: [m("ext-selbar.webp", "Five rows selected: the bar to set Material, Engineer, STL and Parasolid on all of them", "חמש שורות נבחרו: הפס לקביעת [[חומר]], [[מהנדס]], STL ו-Parasolid לכולן")],
      },
      {
        id: "tree",
        title: { en: "Tree view", he: "תצוגת [[עץ]]" },
        points: {
          en: ["The same diagram as on the website (zoom, Fit, images, Hide standard items, Long names). The table and toolbar are hidden while it's on."],
          he: ["אותו תרשים כמו באתר (הגדלה, [[התאמה]], תמונות, [[הסתרת פריטים סטנדרטיים]], [[שמות מלאים]]). הטבלה וסרגל הכלים מוסתרים בזמן שהוא מוצג."],
        },
        media: [m("ext-tree.webp", "Tree view in the panel", "תצוגת [[עץ]] בחלונית", true)],
      },
    ],
  },
  // ---------------------------------------------------------------- 13
  {
    id: "ext-publish",
    title: { en: "Extension: Publish BOM", he: "התוסף: [[פרסום בום]]" },
    purpose: {
      en: "Publish BOM saves the assembly and everything in it to the database, with pictures, STL and Parasolid files, and writes your edited cells to Onshape too.",
      he: "[[פרסום בום]] שומר את המכלול וכל מה שבתוכו במסד הנתונים, עם תמונות וקבצי [[STL]] ו-[[Parasolid]], וכותב גם ל-[[Onshape]] את התאים ששיניתם.",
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
            "[[פרסום בום (5 שינויים)]], או [[Ctrl+Shift+Enter]], בודק קודם שינויים ב-[[Onshape]] (העריכות שלכם נשמרות), אילו מק״טים כבר בשימוש, ואת צורות החלקים, כדי לדעת אם מהדורת החלק עולה. [[ביטול]] עוצר.",
            "אם שמות או חומרים ששיניתם שונים מאלה שב-[[Onshape]], בוחרים לכל אחד מה לפרסם ([[להשאיר את שלי]] / [[לקחת את של Onshape]]), ואז [[המשך לפרסום]].",
          ],
        },
        media: [
          m("ext-publish-check.webp", "Checking Onshape for changes", "בדיקת שינויים ב-Onshape", true),
          m("ext-publish-differs.webp", "A material that differs from Onshape: choose which to publish", "חומר ששונה מ-Onshape: בוחרים מה לפרסם", true),
        ],
      },
      {
        id: "dialog",
        title: { en: "The Publish BOM window", he: "החלון [[פרסום בום]]" },
        points: {
          en: [
            "Name and Catalog number are required; Description, Comments and Default engineer (for new items that have none) are optional.",
            "Changes (N) opens the list of what Publish will write, old value → new value; a revision line says why (for example \"1 → 2 (shape changed)\").",
            "A summary: items (new), edited cells, the files it will export, and files it will delete from Drive. Files of models that didn't change are kept.",
            "Catalog number checks: items without a number stop the publish (Show them selects the first one); same-number combines and numbers already used elsewhere need a tick (Combine these and publish / I understand, publish anyway).",
            "Publish (Ctrl+Enter). Publish ready parts (N) appears when some parts are ready and others still have problems: it saves only those parts' records, not the BOM's lines and quantities, which the next full Publish BOM saves.",
          ],
          he: [
            "[[שם]] ו[[מק״ט]] חובה; [[תיאור]], [[הערות]] ו[[מהנדס ברירת מחדל]] (למרכיבים חדשים שאין להם) רשות.",
            "[[שינויים (5)]] פותח את רשימת מה ש[[פרסום]] יכתוב, ערך ישן ← ערך חדש; שורת מהדורה אומרת למה (למשל [[1 ← 2 (הצורה השתנתה)]]).",
            "סיכום: מרכיבים (חדשים), תאים ששונו, הקבצים שייוצאו, וקבצים שיימחקו מ-[[Drive]]. קבצים של מודלים שלא השתנו נשמרים.",
            "בדיקות מק״ט: מרכיבים בלי מק״ט עוצרים את הפרסום ([[הצגתם]] בוחר את הראשון); איחוד של מק״ט כפול ומק״טים שכבר בשימוש במקום אחר צריכים סימון ([[לאחד אותם ולפרסם]] / [[הבנתי, לפרסם בכל זאת]]).",
            "[[פרסום]] ‏([[Ctrl+Enter]]). [[פרסום חלקים מוכנים (3)]] מופיע כשחלק מהחלקים מוכנים ולאחרים עדיין יש בעיות: הוא שומר רק את הרשומות של החלקים האלה, לא את השורות והכמויות של הבום, שיישמרו ב[[פרסום בום]] המלא הבא.",
          ],
        },
        media: [
          m("ext-publish-bom.webp", "The Publish BOM window", "החלון [[פרסום בום]]", true),
          m("ext-publish-changes.webp", "Changes (5) open, the summary, Cancel and Publish", "[[שינויים (5)]] פתוח, הסיכום, [[ביטול]] ו[[פרסום]]", true),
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
            "קודם הוא מעלה את הקבצים (עוד לא נשמר כלום: [[■ עצירת הפרסום]] מוחק את מה שהועלה), ואז שומר במסד הנתונים. מוצג כמה מרכיבים הושלמו מתוך כמה וכמה זמן נשאר בערך, עם השלב של כל מרכיב.",
            "בסוף: [[\"<שם>\" פורסם.]] אם מרכיבים נכשלו, מפרסמים שוב כדי לנסות שוב. אם מישהו אחר פרסם בינתיים, לוחצים [[רענון בום]] ומפרסמים שוב.",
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
      he: "כש-[[Part Studio]] פתוח, לכל חלק יש כרטיס: מק״ט, חומר, מסה, גודל וקבצים, והאם הוא [[חדש]], [[השתנה]] או [[מעודכן]]. מפרסמים את נתוני החלק בלי לפרסם מכלול שלם.",
    },
    topics: [
      {
        id: "cards",
        title: { en: "Filters and cards", he: "מסננים וכרטיסים" },
        points: {
          en: [
            "Filters with counts: All, New, Changed, Up to date, Problems; and Search parts…. Refresh reads Onshape again, keeping your edits.",
            "Each card: picture, Name, Catalog number, a New / Changed / Up to date pill (and Standard for bought items), Material and Engineer (with suggestions), Revision (what Publish will make it), Mass, Size, Description, and the STL / Parasolid / Standard ticks.",
            "Click a value to edit it; Enter or clicking away keeps it, Esc cancels. ✎ marks a field that differs from the saved part.",
            "A Changed card has \"Since it was published: N changes\" (old → new, including mass, size and \"Shape: changed in Onshape\"). Problems are listed in red.",
            "The footer: \"In <assemblies>\" (or In no assembly yet), Publish to BOM, and ⋯.",
          ],
          he: [
            "מסננים עם ספירה: [[הכול]], [[חדשים]], [[השתנו]], [[מעודכנים]], [[בעיות]]; ו[[חיפוש חלקים…]]. [[רענון]] קורא שוב מ-[[Onshape]], ושומר את העריכות.",
            "בכל כרטיס: תמונה, [[שם]], [[מק״ט]], תווית [[חדש]] / [[השתנה]] / [[מעודכן]] (ו[[סטנדרטי]] לפריטים קנויים), [[חומר]] ו[[מהנדס]] (עם הצעות), [[מהדורה]] (מה ש[[פרסום]] יקבע), [[מסה]], [[מידות]], [[תיאור]], והסימונים [[STL]] / [[Parasolid]] / [[סטנדרטי]].",
            "לוחצים על ערך כדי לערוך; [[Enter]] או לחיצה בחוץ שומרים, ‏[[Esc]] מבטל. [[✎]] מסמן שדה ששונה מהחלק השמור.",
            "בכרטיס [[השתנה]] יש [[מאז הפרסום: 2 שינויים]] (ישן ← חדש, כולל מסה, גודל ו[[צורה: השתנתה ב-Onshape]]). בעיות מופיעות באדום.",
            "בתחתית: [[בשימוש ב: <מכלולים>]] (או [[עדיין לא באף מכלול]]), [[פרסום לבום]] ו-[[⋯]].",
          ],
        },
        media: [m("ext-ps.webp", "Part Studio cards with their filters", "כרטיסי Part Studio עם המסננים", true)],
      },
      {
        id: "publish",
        title: { en: "Publish to BOM and Publish all", he: "[[פרסום לבום]] ו[[פרסום הכול]]" },
        points: {
          en: [
            "Publish to BOM shows what will happen: a new part (revision 1) or an update (revision 1 → 2 if its shape changed), the changes, mass and size, files, what's written to Onshape, and which assemblies will show it. Publish (Ctrl+Enter).",
            "Publish all (N) publishes every New or Changed part that isn't blocked, one after another, and lists the skipped ones with the reason. Publish ready (N), in the same window, leaves out parts with a warning. Stop finishes the current part and stops.",
            "A part can't be published while it's suppressed, has no catalog number (or not one like 2603-1101), or shares its number with another part here.",
          ],
          he: [
            "[[פרסום לבום]] מראה מה יקרה: חלק חדש (מהדורה 1) או עדכון (מהדורה [[1 ← 2]] אם הצורה השתנתה), השינויים, מסה וגודל, קבצים, מה נכתב ל-[[Onshape]], ואילו מכלולים יציגו אותו. [[פרסום]] ‏([[Ctrl+Enter]]).",
            "[[פרסום הכול (3)]] מפרסם כל חלק [[חדש]] או [[השתנה]] שלא חסום, אחד אחרי השני, ומפרט את אלה שדולגו ולמה. [[פרסום המוכנים (2)]], באותו חלון, משאיר בחוץ חלקים עם אזהרה. [[עצירה]] מסיים את החלק הנוכחי ועוצר.",
            "אי אפשר לפרסם חלק כשהוא מושתק ([[מושבת]]), כשאין לו מק״ט (או שהוא לא בצורה [[2603-1101]]), או כשהמק״ט שלו משותף לחלק אחר כאן.",
          ],
        },
        media: [
          m("ext-ps-confirm.webp", "Publish to BOM: what will change", "[[פרסום לבום]]: מה ישתנה", true),
          m("ext-ps-all.webp", "Publish all: two parts, one skipped", "[[פרסום הכול]]: שני חלקים, אחד דולג", true),
        ],
      },
      {
        id: "menu",
        title: { en: "The ⋯ menu and Suppress", he: "התפריט [[⋯]] ו[[השבתה]]" },
        points: {
          en: [
            "⋯ (or right-click the card): Publish to BOM…, Suppress / Unsuppress, Undo my edits, Copy catalog number, Open on the website ↗, Copy Onshape link.",
            "Suppress is for helper parts that never go into an assembly: the part and its problems are hidden, for everyone on the team. Hide suppressed (on by default) hides them; untick it to see them, crossed out.",
          ],
          he: [
            "[[⋯]] (או קליק ימני על הכרטיס): [[פרסום לבום…]], [[השבתה]] / [[ביטול השבתה]], [[ביטול השינויים שלי]], [[העתקת המק״ט]], [[פתיחה באתר ↗]], [[העתקת הקישור ל-Onshape]].",
            "[[השבתה]] מיועד לחלקי עזר שלא נכנסים למכלול: החלק והבעיות שלו מוסתרים, לכל הקבוצה. [[הסתרת המושבתים]] (מסומן כברירת מחדל) מסתיר אותם; מבטלים את הסימון כדי לראות אותם, מסומנים ב-X.",
          ],
        },
        media: [
          m("ext-ps-clip.webm", "Clip: Publish to BOM on Top plate, then Suppress Steering gear", "סרטון: [[פרסום לבום]] לחלק אחד, ואז [[השבתה]] לחלק אחר", true),
          m("ext-ps-menu.webp", "A card's ⋯ menu", "התפריט ⋯ של כרטיס", true),
          m("ext-ps-supp.webp", "Hide suppressed unticked: the suppressed part is crossed out", "[[הסתרת המושבתים]] לא מסומן: החלק המושבת מסומן ב-X", true),
        ],
      },
    ],
  },
];
