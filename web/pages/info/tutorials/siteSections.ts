/**
 * The Tutorials page's website sections, every feature of each
 * non-admin page (listed from the code), in English and Hebrew.
 * Pictures and clips: public/tutorials/, made-up data only (9901-* catalog
 * numbers, made-up names, demo@example.invalid).
 */

import type { TutorialMedia, TutorialSection } from "./tutorialTypes";

const m = (file: string, en: string, he: string, narrow?: boolean): TutorialMedia => ({ file, alt: { en, he }, ...(narrow ? { narrow } : {}) });

export const SITE_SECTIONS: TutorialSection[] = [
  // ---------------------------------------------------------------- 1
  {
    id: "around",
    route: "/home",
    title: { en: "Getting around and signing in", he: "התמצאות באתר והתחברות" },
    purpose: {
      en: "Anyone can look at BOMs and parts. To edit, create work orders and see work orders and Data health, sign in with your team Google account.",
      he: "כל אחד יכול לצפות ב-[[BOM]] ובחלקים. כדי לערוך, ליצור הזמנות עבודה ולראות הזמנות עבודה ו-[[Data health]], צריך להתחבר עם חשבון ה-[[Google]] של הקבוצה.",
    },
    topics: [
      {
        id: "top-bar",
        title: { en: "The top bar", he: "הסרגל העליון" },
        points: {
          en: [
            "☰ (left) opens the sidebar.",
            "Bom App v… opens What's new for the website; · extension … opens What's new for the extension (wide screens only).",
            "Your name (or Sign in with Google) is on the right; see Signing in below.",
            "The palette button picks a theme: Light, or one of the dark ones (Dim, Ocean, Violet, Midnight, Dark). Pointing at a swatch previews it; arrow keys move, Enter or Esc closes. Each browser remembers its own; Dark is the default.",
          ],
          he: [
            "[[☰]] (משמאל) פותח את תפריט הצד.",
            "[[Bom App v…]] פותח את \"מה חדש\" של האתר; [[· extension …]] פותח את \"מה חדש\" של התוסף (רק במסך רחב).",
            "השם שלכם (או [[Sign in with Google]]) מימין; ראו \"התחברות\" למטה.",
            "כפתור הפלטה בוחר ערכת נושא: [[Light]], או אחת הכהות ([[Dim]], [[Ocean]], [[Violet]], [[Midnight]], [[Dark]]). הצבעה על עיגול מציגה תצוגה מקדימה; החצים זזים, [[Enter]] או [[Esc]] סוגרים. כל דפדפן זוכר את הבחירה שלו; ברירת המחדל היא [[Dark]].",
          ],
        },
        media: [
          m("top-bar.webp", "The top bar: sidebar button, versions, account, theme", "הסרגל העליון: תפריט צד, גרסאות, חשבון, ערכת נושא"),
          m("theme-picker.webp", "The theme picker: Light, then the dark themes", "בוחר ערכת הנושא: Light, ואחריו הערכות הכהות", true),
          m("sidebar.webp", "The sidebar (Work Orders and Data Health show only when signed in)", "תפריט הצד (Work Orders ו-Data Health מופיעים רק אחרי התחברות)", true),
        ],
      },
      {
        id: "sidebar",
        title: { en: "The sidebar", he: "תפריט הצד" },
        points: {
          en: [
            "Home, Search Parts, Standard Parts, and when signed in Work Orders and Data Health. The page you're on is highlighted.",
            "Close it with ✕ or a click outside it.",
            "If edits are still saving, a sidebar link asks before leaving the page; closing or reloading the tab asks too.",
          ],
          he: [
            "[[Home]], [[Search Parts]], [[Standard Parts]], ואחרי התחברות גם [[Work Orders]] ו-[[Data Health]]. העמוד הנוכחי מודגש.",
            "סוגרים עם [[✕]] או בלחיצה מחוץ לתפריט.",
            "אם עריכות עדיין נשמרות, קישור בתפריט שואל לפני שעוזבים את העמוד; גם סגירה או רענון של הלשונית שואלים.",
          ],
        },
      },
      {
        id: "sign-in",
        title: { en: "Signing in", he: "התחברות" },
        points: {
          en: [
            "Click Sign in with Google at the top right and choose your team account. (Google may show the button in Hebrew: כניסה באמצעות Google.)",
            "Your picture and \"Hello, <name>\" appear. Click them for your name, email and Sign out.",
            "Work orders and Data health show a \"Team members only\" card until you sign in; the page opens as soon as you do.",
            "If it says your account isn't on the team list, choose Use another account or ask the admin to add you.",
            "You stay signed in for 30 days in this browser, and signing in or out applies to all its tabs.",
          ],
          he: [
            "לוחצים על [[Sign in with Google]] (לפעמים בעברית: כניסה באמצעות [[Google]]) בפינה העליונה ובוחרים את חשבון הקבוצה.",
            "התמונה שלכם ו-[[Hello, <name>]] מופיעים. לחיצה עליהם מציגה שם, אימייל ו-[[Sign out]].",
            "בהזמנות העבודה וב-[[Data health]] מופיע כרטיס [[Team members only]] עד שמתחברים; העמוד נפתח מיד אחרי ההתחברות.",
            "אם כתוב שהחשבון לא ברשימת הקבוצה, בוחרים [[Use another account]] או מבקשים מהמנהל להוסיף אתכם.",
            "ההתחברות נשמרת 30 יום בדפדפן הזה, וחלה על כל הלשוניות שלו.",
          ],
        },
        media: [
          m("sign-in-gate.webp", "A page for team members only, with the Sign in with Google button", "עמוד לחברי צוות בלבד, עם הכפתור Sign in with Google"),
          m("sign-in-menu.webp", "Signed in: the account menu with Sign out (a demo account)", "אחרי התחברות: תפריט החשבון עם Sign out (חשבון לדוגמה)", true),
        ],
      },
      {
        id: "pictures",
        title: { en: "Pictures, searching and messages", he: "תמונות, חיפוש והודעות" },
        points: {
          en: [
            "Click a picture that says \"Click to enlarge image\" to open the viewer: ‹ › or ← → go through the other pictures of the list (N / M), the mouse wheel or a pinch zooms up to 4×, drag to move, double-click for 2×, Reset goes back. Esc, ✕ Close or a click outside closes it.",
            "Right-click a picture (or a part's STL / Parasolid button) for Open … in Google Drive; it's greyed out when no file is saved.",
            "In every search box, / jumps to it and Esc clears it; capitals and extra spaces don't matter.",
            "Small messages appear at the bottom right; a click closes them. Error messages start with ⚠.",
            "\"The server is being updated\" or \"Waking up the server\" covers the page for a minute or so: don't make changes until it's gone. A slow request shows a timer at the bottom.",
            "On a phone (narrower than 640 px) tables become cards; Table view brings the table back.",
          ],
          he: [
            "לחיצה על תמונה שכתוב עליה [[Click to enlarge image]] פותחת את המציג: [[‹ ›]] או [[← →]] עוברים בין התמונות של הרשימה ([[N / M]]), גלגלת או צביטה מגדילות עד פי 4, גרירה מזיזה, לחיצה כפולה מגדילה פי 2, ו-[[Reset]] מחזיר. [[Esc]], [[✕ Close]] או לחיצה בחוץ סוגרים.",
            "קליק ימני על תמונה (או על כפתור [[STL]] / [[Parasolid]] של חלק) נותן [[Open … in Google Drive]]; הוא אפור כשאין קובץ שמור.",
            "בכל תיבת חיפוש, [[/]] קופץ אליה ו-[[Esc]] מנקה אותה; אותיות גדולות ורווחים מיותרים לא משנים.",
            "הודעות קטנות מופיעות בפינה הימנית למטה; לחיצה סוגרת אותן. הודעות שגיאה מתחילות ב-⚠.",
            "[[The server is being updated]] או [[Waking up the server]] מכסים את העמוד לדקה בערך: לא משנים כלום עד שהם נעלמים. בקשה איטית מציגה שעון למטה.",
            "בטלפון (צר מ-640 פיקסלים) טבלאות הופכות לכרטיסים; [[Table view]] מחזיר את הטבלה.",
          ],
        },
        media: [m("viewer.webp", "The picture viewer, 1 of 12, with ‹ › to go through the list", "מציג התמונות, 1 מתוך 12, עם ‹ › למעבר ברשימה")],
      },
    ],
  },
  // ---------------------------------------------------------------- 2
  {
    id: "home",
    route: "/home",
    title: { en: "Home: the BOM list", he: "דף הבית: רשימת ה-[[BOM]]" },
    purpose: {
      en: "Every top-level assembly published from Onshape, newest first, with its picture and engineer.",
      he: "כל ההרכבות הראשיות שפורסמו מ-[[Onshape]], מהחדשה לישנה, עם תמונה ומהנדס אחראי.",
    },
    topics: [
      {
        id: "list",
        title: { en: "Finding and opening a BOM", he: "חיפוש ופתיחה של [[BOM]]" },
        points: {
          en: [
            "Type in the search box (or press /) to filter by assembly name or catalog number.",
            "▶ next to an assembly shows its sub-assemblies, at any depth.",
            "Click a row to open that BOM. A sub-assembly opens with a breadcrumb trail back to its parents.",
            "Click a picture to enlarge it.",
            "Only top-level assemblies are listed; bought (standard) sub-assemblies are on Standard Parts.",
          ],
          he: [
            "מקלידים בתיבת החיפוש (או [[/]]) כדי לסנן לפי שם ההרכבה או המק״ט.",
            "[[▶]] ליד הרכבה מציג את תתי־ההרכבות שלה, בכל עומק.",
            "לחיצה על שורה פותחת את ה-[[BOM]]. תת־הרכבה נפתחת עם שביל ניווט ([[breadcrumbs]]) חזרה להרכבות שמעליה.",
            "לחיצה על תמונה מגדילה אותה.",
            "מופיעות רק הרכבות ראשיות; תתי־הרכבות קנויות (סטנדרטיות) נמצאות ב-[[Standard Parts]].",
          ],
        },
        media: [
          m("home.webp", "The BOM list with its search box", "רשימת ה-BOM עם תיבת החיפוש"),
          m("home-clip.webm", "Clip: ▶ shows the sub-assemblies; clicking Steering housing opens its BOM", "סרטון: ▶ מציג את תתי־ההרכבות; לחיצה על Steering housing פותחת את ה-BOM שלה"),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 3
  {
    id: "bom",
    route: "/bom/…",
    title: { en: "A BOM", he: "עמוד [[BOM]]" },
    purpose: {
      en: "All the parts of one assembly in a table that works like Excel. Anyone can look; signed in, you can fix the parts the team makes, and create a work order.",
      he: "כל החלקים של הרכבה אחת בטבלה שעובדת כמו אקסל. כל אחד יכול לצפות; אחרי התחברות אפשר לתקן את החלקים שהצוות מייצר וליצור הזמנת עבודה.",
    },
    topics: [
      {
        id: "header",
        title: { en: "The header", he: "הכותרת" },
        points: {
          en: [
            "Breadcrumbs (BOMs › parent › … › this) go back up; they stay in the address, so a shared link keeps them.",
            "Catalog No. with a copy button, the engineer, and when and by whom it was last published.",
            "N parts counts the different parts in the whole assembly (a bought sub-assembly counts as one); N total quantity counts every piece for one assembly.",
            "USED IN lists the assemblies that use this one (×qty when more than one); WORK ORDERS lists this BOM's work orders, newest first (signed in only). Each chip is a link.",
            "Open Onshape CAD opens the assembly in Onshape. Pointing at the buttons shows the BOM's comments.",
          ],
          he: [
            "שביל הניווט ([[BOMs › הורה › … › זה]]) מחזיר למעלה; הוא נשמר בכתובת, כך שגם קישור ששולחים שומר אותו.",
            "[[Catalog No.]] עם כפתור העתקה, המהנדס, ומתי ומי פרסם לאחרונה.",
            "[[N parts]] סופר את החלקים השונים בכל ההרכבה (תת־הרכבה קנויה נספרת כאחד); [[N total quantity]] סופר כל יחידה להרכבה אחת.",
            "[[USED IN]] מציג את ההרכבות שמשתמשות בהרכבה הזאת ([[×qty]] כשיותר מאחת); [[WORK ORDERS]] מציג את הזמנות העבודה שלה, מהחדשה לישנה (רק אחרי התחברות). כל תווית היא קישור.",
            "[[Open Onshape CAD]] פותח את ההרכבה ב-[[Onshape]]. הצבעה על הכפתורים מציגה את ההערות של ה-[[BOM]].",
          ],
        },
        media: [m("bom-header.webp", "A sub-assembly's header: breadcrumbs, facts, totals, USED IN and WORK ORDERS, then the toolbar", "הכותרת של תת־הרכבה: שביל ניווט, פרטים, סיכומים, USED IN ו-WORK ORDERS, ומתחת סרגל הכלים")],
      },
      {
        id: "views",
        title: { en: "The three views: Single-level, Structured, Flattened", he: "שלוש התצוגות: [[Single-level]], [[Structured]], [[Flattened]]" },
        points: {
          en: [
            "Single-level (the default): only this assembly's own parts and sub-assemblies. Each sub-assembly is one row, like a part, and doesn't open.",
            "Structured: the whole tree, every sub-assembly closed. ▸ in the Name column opens one to show what's inside it (the number next to it counts its items); ▾ closes it. Quantities are per parent, like Onshape's structured BOM.",
            "Flattened: the same tree with every sub-assembly already open, down to the last part. It stays indented (it isn't a list of each part once), and you can still close sub-assemblies.",
            "The page remembers your view, and edits are kept when you switch.",
            "While a filter or search is on, the ▸ arrows are off (\"Clear the search to expand or collapse\").",
          ],
          he: [
            "[[Single-level]] (ברירת המחדל): רק החלקים ותתי־ההרכבות של ההרכבה הזאת עצמה. כל תת־הרכבה היא שורה אחת, כמו חלק, ולא נפתחת.",
            "[[Structured]]: כל העץ, וכל תתי־ההרכבות סגורות. [[▸]] בעמודה [[Name]] פותח אחת ומראה מה בתוכה (המספר לידו סופר את הפריטים שבה); [[▾]] סוגר. הכמויות הן לכל הורה, כמו ב-[[BOM]] המובנה של [[Onshape]].",
            "[[Flattened]]: אותו עץ, כשכל תתי־ההרכבות כבר פתוחות עד החלק האחרון. השורות עדיין מוזחות (זו לא רשימה של כל חלק פעם אחת), ואפשר עדיין לסגור תתי־הרכבות.",
            "העמוד זוכר את התצוגה, ועריכות נשמרות כשעוברים ביניהן.",
            "כשיש סינון או חיפוש, החצים [[▸]] כבויים ([[Clear the search to expand or collapse]]).",
          ],
        },
        media: [
          m("bom-views-clip.webm", "Clip: Single-level → Structured, open Wheel pod with ▸ and close it, then Flattened (everything open)", "סרטון: Single-level ← Structured, פתיחת Wheel pod עם ▸ וסגירה, ואז Flattened (הכול פתוח)"),
          m("bom-single.webp", "Single-level: Wheel pod is one row, with no ▸", "Single-level: ‏Wheel pod היא שורה אחת, בלי ▸", true),
          m("bom-structured.webp", "Structured with Wheel pod open: its parts, indented under it", "Structured כש-Wheel pod פתוחה: החלקים שלה מוזחים מתחתיה", true),
        ],
      },
      {
        id: "columns",
        title: { en: "The columns", he: "העמודות" },
        points: {
          en: [
            "Avatar: the picture; click to enlarge, ← → goes through the rows' pictures.",
            "Name, Description, Catalog No., Engineer, Material, Price ($) and Comments can be changed, signed in, on parts the team makes. Price takes numbers only.",
            "Read-only, from Onshape or the server: Size (only with Show size on; the bounding box, longest side first, saved by Publish BOM in the extension), Revision (raised by the server each time the part's data changes; — for bought parts and sub-assemblies), Quantity (per parent assembly, from the BOM) and Mass (g) (from Onshape when the BOM is published).",
            "Links → Open Onshape opens the part in Onshape; Export STL / Export Parasolid → Download saves the file from Google Drive. They work signed out, and are greyed out when there's no link or file.",
            "Sub-assembly rows (edit them in the extension) and bought parts (Onshape standard content, vendor parts, parts marked standard; they have a faint tint) are locked. Typing in a locked cell says \"This cell can't be changed.\"",
            "Pointing at a cut-off cell shows all its text; an empty cell shows —. The header row and the first two columns stay in place while you scroll.",
          ],
          he: [
            "[[Avatar]]: התמונה; לחיצה מגדילה, ו-[[← →]] עוברים בין התמונות של השורות.",
            "[[Name]], [[Description]], [[Catalog No.]], [[Engineer]], [[Material]], [[Price ($)]] ו-[[Comments]] אפשר לשנות, אחרי התחברות, בחלקים שהצוות מייצר. [[Price]] מקבל רק מספרים.",
            "לקריאה בלבד, מ-[[Onshape]] או מהשרת: [[Size]] (רק עם [[Show size]]; תיבת הגבולות, הצלע הארוכה קודם, נשמרת ב-[[Publish BOM]] בתוסף), [[Revision]] (השרת מעלה אותה בכל פעם שנתוני החלק משתנים; — לחלקים קנויים ולתתי־הרכבות), [[Quantity]] (לכל הרכבת־אם, מה-[[BOM]]) ו-[[Mass (g)]] (מ-[[Onshape]] כשמפרסמים את ה-[[BOM]]).",
            "[[Links]] ← [[Open Onshape]] פותח את החלק ב-[[Onshape]]; [[Export STL]] / [[Export Parasolid]] ← [[Download]] מוריד את הקובץ מ-[[Google Drive]]. הם עובדים גם בלי התחברות, ואפורים כשאין קישור או קובץ.",
            "שורות של תתי־הרכבות (עורכים אותן בתוסף) וחלקים קנויים (חלקים סטנדרטיים מהספרייה של [[Onshape]], חלקי ספק, חלקים שסומנו כסטנדרטיים בתוסף; יש להם גוון עדין) נעולות. הקלדה בתא נעול מציגה [[This cell can't be changed.]]",
            "הצבעה על תא שנחתך מציגה את כל הטקסט; תא ריק מציג —. שורת הכותרות ושתי העמודות הראשונות נשארות במקום בזמן גלילה.",
          ],
        },
        media: [
          m("bom-columns-1.webp", "The left columns, with Show size on", "העמודות השמאליות, עם Show size"),
          m("bom-columns-2.webp", "Scrolled right: Mass, Price, Comments, Links and the file downloads", "גלילה ימינה: Mass, ‏Price, ‏Comments, ‏Links והורדות הקבצים"),
        ],
      },
      {
        id: "editing",
        title: { en: "Editing, like Excel", he: "עריכה, כמו באקסל" },
        points: {
          en: [
            "Click a cell and start typing to replace its value, or double-click (or F2) to change it in place.",
            "Enter saves and moves down (Shift+Enter: up); Tab saves and moves right; Esc cancels. Clicking elsewhere saves too.",
            "Changes save by themselves about half a second later: the toolbar shows Saving… then Saved ✓ (or Not saved, with a red box listing what failed).",
            "Ctrl+Z undoes and Ctrl+Y (or Ctrl+Shift+Z) redoes; an undo is saved too.",
            "Ctrl+C / Ctrl+X / Ctrl+V copy, cut and paste, also to and from Excel. One copied value fills the whole selection; a note says how many cells were set and skipped.",
            "Ctrl+Enter writes the value into every selected cell; Ctrl+D fills down; Delete clears the selected cells; the small square on the selection's corner (\"Drag to fill\") copies it down or right.",
          ],
          he: [
            "לוחצים על תא ומתחילים להקליד כדי להחליף את הערך, או לחיצה כפולה (או [[F2]]) כדי לשנות אותו במקום.",
            "[[Enter]] שומר ויורד שורה ([[Shift+Enter]]: עולה); [[Tab]] שומר וזז ימינה; [[Esc]] מבטל. גם לחיצה במקום אחר שומרת.",
            "השינויים נשמרים לבד אחרי כחצי שנייה: סרגל הכלים מציג [[Saving…]] ואז [[Saved ✓]] (או [[Not saved]], עם תיבה אדומה שמפרטת מה נכשל).",
            "[[Ctrl+Z]] מבטל ו-[[Ctrl+Y]] (או [[Ctrl+Shift+Z]]) מחזיר; גם הביטול נשמר.",
            "[[Ctrl+C]] / [[Ctrl+X]] / [[Ctrl+V]] מעתיקים, גוזרים ומדביקים, גם מאקסל ואליו. ערך אחד שהועתק ממלא את כל הבחירה; הודעה אומרת כמה תאים נקבעו וכמה דולגו.",
            "[[Ctrl+Enter]] כותב את הערך בכל התאים שנבחרו; [[Ctrl+D]] ממלא למטה; [[Delete]] מנקה את התאים שנבחרו; הריבוע הקטן בפינת הבחירה ([[Drag to fill]]) מעתיק אותה למטה או ימינה.",
          ],
        },
        media: [
          m("bom-edit-clip.webm", "Clip: type to replace a description, double-click to add to another, Ctrl+Z, then try a read-only Revision cell", "סרטון: הקלדה שמחליפה תיאור, לחיצה כפולה להוספה לתיאור אחר, Ctrl+Z, וניסיון לשנות תא Revision לקריאה בלבד"),
          m("bom-fill-clip.webm", "Clip: Ctrl+C an engineer, select two cells, Ctrl+V; then drag the fill square down", "סרטון: Ctrl+C על מהנדס, בחירת שני תאים, Ctrl+V; ואז גרירת ריבוע המילוי למטה"),
        ],
      },
      {
        id: "selection",
        title: { en: "Selecting, moving and the status bar", he: "בחירה, תנועה ושורת המצב" },
        points: {
          en: [
            "Click a cell; drag or Shift+click for a range; Ctrl+click adds another range.",
            "A row number selects the row, a column title selects the column, and the top-left corner (or Ctrl+A) selects everything. Esc goes back to one cell; a click outside the table clears it.",
            "Arrows move (Ctrl+arrow: to the edge), Home / End go to the row's ends (Ctrl: the table's corners), PageUp / PageDown move a screen. Shift with any of them extends the range.",
            "Under the table: N items, and with 2 or more cells selected, Count, plus Average and Sum when they're numbers.",
          ],
          he: [
            "לוחצים על תא; גוררים או [[Shift]]+לחיצה לטווח; [[Ctrl]]+לחיצה מוסיפה טווח נוסף.",
            "מספר שורה בוחר את השורה, כותרת עמודה בוחרת את העמודה, והפינה השמאלית העליונה (או [[Ctrl+A]]) בוחרת הכול. [[Esc]] חוזר לתא אחד; לחיצה מחוץ לטבלה מנקה.",
            "החצים זזים ([[Ctrl]]+חץ: עד הקצה), [[Home]] / [[End]] לקצות השורה ([[Ctrl]]: לפינות הטבלה), [[PageUp]] / [[PageDown]] זזים מסך. [[Shift]] עם כל אחד מהם מרחיב את הטווח.",
            "מתחת לטבלה: [[N items]], וכשנבחרו 2 תאים או יותר גם [[Count]], ו-[[Average]] ו-[[Sum]] כשאלה מספרים.",
          ],
        },
        media: [m("bom-select.webp", "A range selected: the status bar shows Average, Count and Sum", "טווח שנבחר: שורת המצב מציגה Average, ‏Count ו-Sum")],
      },
      {
        id: "row-menu",
        title: { en: "Right-click a row", he: "קליק ימני על שורה" },
        points: {
          en: [
            "Go to Subassembly BOM (sub-assembly rows): opens its BOM, with the breadcrumbs extended.",
            "Show Part Data: opens the part's Part Portal card (section 7) and puts it in the address, so the link can be shared. A sub-assembly the team makes opens a read-only summary card instead (edit sub-assemblies in the extension).",
            "Open image / STL / Parasolid in Google Drive: when you right-click the Avatar, Export STL or Export Parasolid cell.",
            "Right-clicking inside a selection keeps it. A click outside, Esc or scrolling closes the menu. None of this needs signing in.",
          ],
          he: [
            "[[Go to Subassembly BOM]] (בשורות של תתי־הרכבות): פותח את ה-[[BOM]] שלה, ושביל הניווט מתארך.",
            "[[Show Part Data]]: פותח את כרטיס ה-[[Part Portal]] של החלק (פרק 7) ומכניס אותו לכתובת, כך שאפשר לשלוח קישור. תת־הרכבה שהצוות מייצר פותחת במקום זה כרטיס סיכום לקריאה בלבד (עורכים תתי־הרכבות בתוסף).",
            "[[Open image / STL / Parasolid in Google Drive]]: כשלוחצים קליק ימני על תא [[Avatar]], ‏[[Export STL]] או [[Export Parasolid]].",
            "קליק ימני בתוך בחירה שומר עליה. לחיצה בחוץ, [[Esc]] או גלילה סוגרים את התפריט. שום דבר כאן לא דורש התחברות.",
          ],
        },
        media: [
          m("bom-menu.webp", "A sub-assembly row's menu: Go to Subassembly BOM, Show Part Data", "התפריט של שורת תת־הרכבה: Go to Subassembly BOM, ‏Show Part Data", true),
          m("bom-menu-file.webp", "On a file cell: Open Parasolid in Google Drive", "על תא של קובץ: Open Parasolid in Google Drive", true),
          m("bom-sub-summary.webp", "Show Part Data on a sub-assembly: its read-only summary card", "Show Part Data על תת־הרכבה: כרטיס הסיכום שלה, לקריאה בלבד"),
        ],
      },
      {
        id: "sort-filter",
        title: { en: "Sorting and filtering (▾)", he: "מיון וסינון ([[▾]])" },
        points: {
          en: [
            "Clicking a column title selects the column; it doesn't sort. Sorting and filtering are in each column's ▾ button.",
            "▾ → Sort A → Z / Z → A (smallest / largest for numbers) or Clear sort. Rows are sorted among their siblings, so the tree stays. The table starts sorted by Catalog No.; ↑ or ↓ shows the sorted column.",
            "▾ → Search, then tick the values to keep ((Select all), (Blanks) for empty cells) and OK. A filtered column's ▾ turns into a funnel; Clear filter from \"…\" removes it.",
            "While filtering, the parents of matching rows stay shown.",
          ],
          he: [
            "לחיצה על כותרת עמודה בוחרת את העמודה; היא לא ממיינת. מיון וסינון נמצאים בכפתור [[▾]] של כל עמודה.",
            "[[▾]] ← [[Sort A → Z]] / [[Z → A]] (מהקטן לגדול / מהגדול לקטן במספרים) או [[Clear sort]]. השורות ממוינות בין אחיותיהן, כך שהעץ נשמר. הטבלה נפתחת ממוינת לפי [[Catalog No.]]; [[↑]] או [[↓]] מסמנים את עמודת המיון.",
            "[[▾]] ← [[Search]], מסמנים את הערכים שרוצים להשאיר ([[(Select all)]], ‏[[(Blanks)]] לתאים ריקים) ו-[[OK]]. ה-[[▾]] של עמודה מסוננת הופך למשפך; [[Clear filter from \"…\"]] מסיר את הסינון.",
            "בזמן סינון, ההורים של שורות שמתאימות נשארים מוצגים.",
          ],
        },
        media: [m("bom-filter-clip.webm", "Clip: ▾ on Material, search \"Alum\", OK: only aluminum parts and their sub-assemblies stay", "סרטון: ‏▾ על Material, חיפוש Alum, ‏OK: נשארים רק חלקי האלומיניום ותתי־ההרכבות שלהם")],
      },
      {
        id: "column-layout",
        title: { en: "Moving, sizing and hiding columns", he: "הזזה, שינוי רוחב והסתרה של עמודות" },
        points: {
          en: [
            "Drag a column by the ⋮⋮ on its title to move it.",
            "Drag the right edge of a title to change the width; double-click the edge to fit the content.",
            "Right-click a column title: Move Left / Move Right, Columns… (tick the columns to show; the last one can't be hidden) and Reset columns (widths, order, sort, filters and hidden columns back to normal).",
            "Widths, order, sort and hidden columns are remembered in this browser; filters aren't.",
          ],
          he: [
            "גוררים עמודה בעזרת [[⋮⋮]] שבכותרת שלה כדי להזיז אותה.",
            "גוררים את הקצה הימני של כותרת כדי לשנות רוחב; לחיצה כפולה על הקצה מתאימה לתוכן.",
            "קליק ימני על כותרת עמודה: [[Move Left]] / [[Move Right]], ‏[[Columns…]] (מסמנים אילו עמודות להציג; את האחרונה אי אפשר להסתיר) ו-[[Reset columns]] (רוחב, סדר, מיון, סינון ועמודות מוסתרות חוזרים לרגיל).",
            "רוחב, סדר, מיון ועמודות מוסתרות נשמרים בדפדפן הזה; סינונים לא.",
          ],
        },
        media: [m("bom-colmenu.webp", "Right-click a column title: Move Left / Right, Columns… and Reset columns", "קליק ימני על כותרת עמודה: Move Left / Right, ‏Columns… ו-Reset columns", true)],
      },
      {
        id: "toolbar",
        title: { en: "Tree diagram, Export CSV and Show size", he: "[[Tree diagram]], ‏[[Export CSV]] ו-[[Show size]]" },
        points: {
          en: [
            "Tree diagram opens the same BOM as a diagram (section 4).",
            "Export CSV saves exactly the rows and columns you see (after filters, sorting and closed sub-assemblies, in your column order) as <assembly name>.csv, which opens in Excel with Hebrew intact. Pictures and buttons are left out. The BOM page has no PDF; a work order does.",
            "Show size adds the Size column. It's remembered, and shared with the work order page.",
          ],
          he: [
            "[[Tree diagram]] פותח את אותו [[BOM]] כתרשים (פרק 4).",
            "[[Export CSV]] שומר בדיוק את השורות והעמודות שרואים (אחרי סינון, מיון ותתי־הרכבות סגורות, בסדר העמודות שלכם) כ-[[<assembly name>.csv]], שנפתח באקסל עם עברית תקינה. תמונות וכפתורים לא נכללים. בעמוד [[BOM]] אין [[PDF]]; בהזמנת עבודה יש.",
            "[[Show size]] מוסיף את העמודה [[Size]]. הבחירה נשמרת, ומשותפת לעמוד הזמנת העבודה.",
          ],
        },
      },
      {
        id: "create-wo",
        title: { en: "Create Work Order", he: "[[Create Work Order]]: יצירת הזמנת עבודה" },
        points: {
          en: [
            "Signed in, Create Work Order first checks whether this BOM already has a work order. If it does: Open work order, Create another anyway, or Cancel. (A work order follows its BOM: publishing the BOM again updates it.)",
            "The form: Name and Work Order Owner (both required), Description and Comments; then Submit Work Order.",
            "Before creating it checks every catalog number in the tree and that every made part has a material and an engineer, and lists what to fix (fix it in the extension and publish again).",
            "It makes one line per different part. Bought parts start as Purchased; a made part gets Printed if only STL is ticked, CNC if only Parasolid, otherwise Manual. Then the new work order opens.",
          ],
          he: [
            "אחרי התחברות, [[Create Work Order]] בודק קודם אם כבר יש ל-[[BOM]] הזמנת עבודה. אם יש: [[Open work order]], ‏[[Create another anyway]] או [[Cancel]]. (הזמנת עבודה עוקבת אחרי ה-[[BOM]] שלה: פרסום מחדש מעדכן אותה.)",
            "הטופס: [[Name]] ו-[[Work Order Owner]] (שניהם חובה), [[Description]] ו-[[Comments]]; ואז [[Submit Work Order]].",
            "לפני היצירה נבדקים כל המק״טים בעץ, ושלכל חלק מיוצר יש חומר ומהנדס, ומוצגת רשימה של מה לתקן (מתקנים בתוסף ומפרסמים שוב).",
            "נוצרת שורה לכל חלק שונה. חלקים קנויים מתחילים כ-[[Purchased]]; חלק מיוצר מקבל [[Printed]] אם סומן רק [[STL]], ‏[[CNC]] אם רק [[Parasolid]], ואחרת [[Manual]]. אחר כך נפתחת הזמנת העבודה החדשה.",
          ],
        },
        media: [
          m("bom-wo-exists.webp", "This BOM already has a work order: Open work order, Create another anyway, Cancel", "כבר יש ל-BOM הזמנת עבודה: Open work order, ‏Create another anyway, ‏Cancel", true),
          m("bom-wo-form.webp", "The Work Order Details form", "הטופס Work Order Details", true),
        ],
      },
      {
        id: "phone",
        title: { en: "On a phone", he: "בטלפון" },
        points: {
          en: [
            "Each row becomes a card (picture, name, catalog number, revision, ×qty), sorted by catalog number. In Flattened every part is listed; otherwise only the top level.",
            "Tap a card for its Part Portal; a sub-assembly card has Open its BOM ›. Cards can't be edited: Table view brings the full table back.",
          ],
          he: [
            "כל שורה הופכת לכרטיס (תמונה, שם, מק״ט, גרסה, [[×qty]]), ממוינים לפי מק״ט. ב-[[Flattened]] מופיע כל חלק; אחרת רק הרמה העליונה.",
            "לחיצה על כרטיס פותחת את ה-[[Part Portal]] שלו; בכרטיס של תת־הרכבה יש [[Open its BOM ›]]. אי אפשר לערוך כרטיסים: [[Table view]] מחזיר את הטבלה המלאה.",
          ],
        },
        media: [m("bom-phone.webp", "A BOM on a phone: cards", "BOM בטלפון: כרטיסים", true)],
      },
    ],
  },
  // ---------------------------------------------------------------- 4
  {
    id: "tree",
    route: "/bom/…/tree",
    title: { en: "Assembly tree", he: "עץ הרכבה" },
    purpose: {
      en: "The same BOM as a diagram: each assembly is a box, with its parts hanging below it. Read-only, no sign-in.",
      he: "אותו [[BOM]] כתרשים: כל הרכבה היא קופסה, והחלקים שלה תלויים מתחתיה. לקריאה בלבד, בלי התחברות.",
    },
    topics: [
      {
        id: "diagram",
        title: { en: "Using the diagram", he: "שימוש בתרשים" },
        points: {
          en: [
            "Boxes show the catalog number, name and ×qty. Click a box to open that assembly's BOM; pointing at it shows more (for example \"Bought whole\").",
            "Drag the background to move around. − / + / Fit / 100% or Ctrl + mouse wheel zoom (10%–200%); it opens fitted to the width.",
            "Hide standard parts (on at first) leaves only what the team makes; Long names shows full names; Assembly images and Part images show pictures (click one to enlarge, ← → for the others). These are remembered.",
            "The line above counts assemblies and parts. \"<name> · BOM table\" goes back to the table.",
          ],
          he: [
            "בקופסאות מופיעים מק״ט, שם ו-[[×qty]]. לחיצה על קופסה פותחת את ה-[[BOM]] של אותה הרכבה; הצבעה עליה מציגה עוד (למשל [[Bought whole]]).",
            "גוררים את הרקע כדי לזוז. [[− / + / Fit / 100%]] או [[Ctrl]] + גלגלת מגדילים (10%–200%); התרשים נפתח מותאם לרוחב.",
            "[[Hide standard parts]] (מסומן בהתחלה) משאיר רק את מה שהצוות מייצר; [[Long names]] מציג שמות מלאים; [[Assembly images]] ו-[[Part images]] מציגים תמונות (לחיצה מגדילה, [[← →]] לאחרות). הבחירות נשמרות.",
            "השורה למעלה סופרת הרכבות וחלקים. [[<name> · BOM table]] מחזיר לטבלה.",
          ],
        },
        media: [
          m("tree.webp", "The assembly tree diagram", "תרשים עץ ההרכבה"),
          m("tree-clip.webm", "Clip: Part images on, zoom in with +, drag to move, then Fit", "סרטון: הצגת Part images, הגדלה עם +, גרירה, ואז Fit"),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 5
  {
    id: "work-orders",
    route: "/workorders",
    title: { en: "Work orders", he: "הזמנות עבודה" },
    purpose: {
      en: "Every work order, with how far along it is. Signed-in team members only.",
      he: "כל הזמנות העבודה, ועד כמה כל אחת התקדמה. רק לחברי צוות מחוברים.",
    },
    topics: [
      {
        id: "list",
        title: { en: "The list", he: "הרשימה" },
        points: {
          en: [
            "Search by work order name, catalog number, BOM name or owner (/ jumps to the box). Results: N counts what's shown.",
            "Owner picks one owner; Only with unfinished parts hides finished orders; Sort: Oldest first, Newest first or Name (A–Z), remembered.",
            "Under each name: a progress bar (\"14/30 finished (47%)\", green at 100%; untracked parts aren't counted) and a line like \"2 in manufacturing · 7 finished manufacturing · 7 to buy\".",
            "Each row shows the assembly's picture (click to enlarge), catalog number (copy button on hover), BOM and owner. Click a row to open the work order.",
          ],
          he: [
            "מחפשים לפי שם ההזמנה, מק״ט, שם ה-[[BOM]] או אחראי ([[/]] קופץ לתיבה). [[Results: N]] סופר את מה שמוצג.",
            "[[Owner]] בוחר אחראי אחד; [[Only with unfinished parts]] מסתיר הזמנות שהסתיימו; [[Sort]]: ‏[[Oldest first]], ‏[[Newest first]] או [[Name (A–Z)]], והבחירה נשמרת.",
            "מתחת לכל שם: פס התקדמות ([[14/30 finished (47%)]], ירוק ב-100%; חלקים שלא עוקבים אחריהם לא נספרים) ושורה כמו [[2 in manufacturing · 7 finished manufacturing · 7 to buy]].",
            "בכל שורה: תמונת ההרכבה (לחיצה מגדילה), מק״ט (כפתור העתקה במעבר עכבר), ה-[[BOM]] והאחראי. לחיצה על שורה פותחת את הזמנת העבודה.",
          ],
        },
        media: [m("work-orders.webp", "The work order list with progress bars", "רשימת הזמנות העבודה עם פסי התקדמות")],
      },
    ],
  },
  // ---------------------------------------------------------------- 6
  {
    id: "work-order",
    route: "/workOrder/…",
    title: { en: "A work order", he: "הזמנת עבודה" },
    purpose: {
      en: "The parts to make or buy for one work order, and where each one stands. Parts and quantities follow the assembly's current BOM: publishing it again updates the work order.",
      he: "החלקים שצריך לייצר או לקנות בהזמנה אחת, ואיפה כל אחד עומד. החלקים והכמויות עוקבים אחרי ה-[[BOM]] הנוכחי של ההרכבה: פרסום מחדש מעדכן את ההזמנה.",
    },
    topics: [
      {
        id: "header",
        title: { en: "Header and filters", he: "כותרת ומסננים" },
        points: {
          en: [
            "The header: catalog number, owner, N parts, N pieces and \"x/y (z%) finished\" (made and bought parts; untracked ones left out). Open BOM goes to its BOM; pointing at the buttons shows the comments.",
            "Manufacturing method and Priority chips (with counts) filter the table; pick several. Hide purchased & standard parts and Hide finished parts hide those. \"Showing X of Y parts\"; Clear filters undoes them. Filters are remembered for all work orders.",
            "Show size adds the Size column (shared with the BOM page). The save status shows Saving… / Saved ✓ / Not saved.",
          ],
          he: [
            "בכותרת: מק״ט, אחראי, [[N parts]], ‏[[N pieces]] ו-[[x/y (z%) finished]] (חלקים מיוצרים וקנויים; כאלה שלא עוקבים אחריהם לא נספרים). [[Open BOM]] פותח את ה-[[BOM]]; הצבעה על הכפתורים מציגה את ההערות.",
            "התוויות [[Manufacturing method]] ו-[[Priority]] (עם ספירה) מסננות את הטבלה; אפשר לבחור כמה. [[Hide purchased & standard parts]] ו-[[Hide finished parts]] מסתירים אותם. [[Showing X of Y parts]]; ‏[[Clear filters]] מבטל. המסננים נשמרים לכל הזמנות העבודה.",
            "[[Show size]] מוסיף את העמודה [[Size]] (משותף לעמוד ה-[[BOM]]). מצב השמירה מציג [[Saving…]] / [[Saved ✓]] / [[Not saved]].",
          ],
        },
        media: [m("wo-top.webp", "The header, the filters, Export CSV / PDF and Copy list", "הכותרת, המסננים, Export CSV / PDF ו-Copy list")],
      },
      {
        id: "columns",
        title: { en: "The columns", he: "העמודות" },
        points: {
          en: [
            "One line per different part, quantities added up over the whole assembly (Qty Per Assembly). Standard parts have a faint tint.",
            "Editable: Production Making Owner (who makes it), Status, Approx. Arrival Date, Manufacturing Method, Priority and Links. They save by themselves.",
            "Status for made parts: CATNUM Written, In Planning, Manufacturing approved, In manufacturing, Finished Manufacturing, Untracked. Bought parts have Untracked, To buy, Finished. Method: Manual, Milled, Lathed, CNC, Printed, Externally produced, Purchased (locked to Purchased for standard parts). Priority: High, Medium, Low, Untracked, Finished. Double-click (or Alt+↓) opens the list; typing a value that isn't in it is refused.",
            "Read-only: Name, Size, Last Updated (when this line last changed), Catalogue Number, Revision, Qty Per Assembly, Material and Comments.",
            "Open CAD opens Onshape; Export STL / Export Parasolid download the files.",
            "Everything from the BOM table works here too: selecting, copy and paste, fill, undo, ▾ sort and filter, moving and hiding columns.",
          ],
          he: [
            "שורה לכל חלק שונה, והכמויות מסוכמות על כל ההרכבה ([[Qty Per Assembly]]). לחלקים סטנדרטיים יש גוון עדין.",
            "אפשר לשנות: [[Production Making Owner]] (מי מייצר), ‏[[Status]], ‏[[Approx. Arrival Date]], ‏[[Manufacturing Method]], ‏[[Priority]] ו-[[Links]]. הם נשמרים לבד.",
            "[[Status]] לחלקים מיוצרים: [[CATNUM Written]], ‏[[In Planning]], ‏[[Manufacturing approved]], ‏[[In manufacturing]], ‏[[Finished Manufacturing]], ‏[[Untracked]]. לחלקים קנויים: [[Untracked]], ‏[[To buy]], ‏[[Finished]]. ‏[[Method]]: ‏[[Manual]], ‏[[Milled]], ‏[[Lathed]], ‏[[CNC]], ‏[[Printed]], ‏[[Externally produced]], ‏[[Purchased]] (נעול על [[Purchased]] בחלקים סטנדרטיים). ‏[[Priority]]: ‏[[High]], ‏[[Medium]], ‏[[Low]], ‏[[Untracked]], ‏[[Finished]]. לחיצה כפולה (או [[Alt+↓]]) פותחת את הרשימה; ערך שלא ברשימה נדחה.",
            "לקריאה בלבד: [[Name]], ‏[[Size]], ‏[[Last Updated]] (מתי השורה שונתה לאחרונה), ‏[[Catalogue Number]], ‏[[Revision]], ‏[[Qty Per Assembly]], ‏[[Material]] ו-[[Comments]].",
            "[[Open CAD]] פותח את [[Onshape]]; [[Export STL]] / [[Export Parasolid]] מורידים את הקבצים.",
            "כל מה שעובד בטבלת ה-[[BOM]] עובד גם כאן: בחירה, העתקה והדבקה, מילוי, ביטול, מיון וסינון ב-[[▾]], הזזה והסתרה של עמודות.",
          ],
        },
        media: [
          m("wo-table.webp", "The parts table", "טבלת החלקים"),
          m("wo-table-2.webp", "Scrolled right: Comments, Links (one merged cell for a CNC job), Open CAD and the downloads", "גלילה ימינה: Comments, ‏Links (תא מאוחד אחד לעבודת CNC), ‏Open CAD וההורדות"),
        ],
      },
      {
        id: "rules",
        title: { en: "What changes by itself", he: "מה משתנה לבד" },
        points: {
          en: [
            "A finished Status sets Priority to Finished, and Priority Finished sets the finished Status. Un-finishing the Status sets Priority back to Medium; un-finishing the Priority sets Status back to In manufacturing (made) or To buy (bought).",
            "Setting the method to Externally produced or Purchased sets Status to Untracked.",
            "A line going from bought back to made: To buy becomes In Planning, Finished becomes Finished Manufacturing.",
          ],
          he: [
            "[[Status]] גמור קובע [[Priority]] ל-[[Finished]], ו-[[Priority]] ‏[[Finished]] קובע [[Status]] גמור. ביטול הגמר ב-[[Status]] מחזיר את [[Priority]] ל-[[Medium]]; ביטול הגמר ב-[[Priority]] מחזיר את [[Status]] ל-[[In manufacturing]] (מיוצר) או [[To buy]] (קנוי).",
            "קביעת השיטה ל-[[Externally produced]] או [[Purchased]] קובעת [[Status]] ל-[[Untracked]].",
            "שורה שעוברת מקנוי חזרה למיוצר: [[To buy]] הופך ל-[[In Planning]], ו-[[Finished]] ל-[[Finished Manufacturing]].",
          ],
        },
        media: [m("wo-status-clip.webm", "Clip: Hub body's Status → Finished Manufacturing; its Priority becomes Finished by itself", "סרטון: ה-Status של Hub body ← Finished Manufacturing; ה-Priority שלו הופך ל-Finished לבד")],
      },
      {
        id: "bulk",
        title: { en: "Changing many lines at once", he: "שינוי של הרבה שורות יחד" },
        points: {
          en: [
            "Select several rows (click, then Shift- or Ctrl-click), right-click inside the selection: Set Status / Set Method / Set Priority for N selected ▸, then a value.",
            "Each selected row whose list has that value gets it; locked cells are skipped, and a note says how many were set and skipped. One Ctrl+Z undoes it all.",
            "Show Part Data opens the part's Part Portal; on a picture or file cell, Open … in Google Drive.",
          ],
          he: [
            "בוחרים כמה שורות (לחיצה, ואז [[Shift]] או [[Ctrl]] עם לחיצה), קליק ימני בתוך הבחירה: [[Set Status]] / [[Set Method]] / [[Set Priority for N selected ▸]], ואז ערך.",
            "כל שורה שנבחרה שהערך נמצא ברשימה שלה מקבלת אותו; תאים נעולים מדולגים, והודעה אומרת כמה נקבעו וכמה דולגו. [[Ctrl+Z]] אחד מבטל הכול.",
            "[[Show Part Data]] פותח את ה-[[Part Portal]] של החלק; על תא של תמונה או קובץ, [[Open … in Google Drive]].",
          ],
        },
        media: [
          m("wo-bulk-clip.webm", "Clip: select three rows, right-click, Set Status → In manufacturing", "סרטון: בחירת שלוש שורות, קליק ימני, Set Status ← In manufacturing"),
          m("wo-menu.webp", "The menu on a multi-row selection", "התפריט על בחירה של כמה שורות", true),
        ],
      },
      {
        id: "cnc",
        title: { en: "CNC merge", he: "איחוד לריצת [[CNC]]" },
        points: {
          en: [
            "Parts can share one CNC run when they're all polycarbonate or all aluminum and have a common side of 10 mm or less. The CNC merge card (computer screens only) suggests groups: Merge N.",
            "To pick by hand: right-click a part → Select for CNC merge (or, with several rows selected, Select the N selected parts), then Merge selected (N). If it can't merge, the button says why (for example \"Size unknown: publish the BOM again from the extension\").",
            "Merged parts sit together and share one Links cell, like a merged cell in Excel: put the G-code link there. Remove from CNC job takes a part out.",
          ],
          he: [
            "חלקים יכולים לחלוק ריצת [[CNC]] אחת כשכולם מפוליקרבונט או כולם מאלומיניום, ויש להם צלע משותפת של 10 מ״מ או פחות. הכרטיס [[CNC merge]] (רק במחשב) מציע קבוצות: [[Merge N]].",
            "בחירה ידנית: קליק ימני על חלק ← [[Select for CNC merge]] (או, כשנבחרו כמה שורות, [[Select the N selected parts]]), ואז [[Merge selected (N)]]. אם אי אפשר לאחד, הכפתור מסביר למה (למשל [[Size unknown: publish the BOM again from the extension]]).",
            "חלקים מאוחדים יושבים יחד וחולקים תא [[Links]] אחד, כמו תא ממוזג באקסל: שם שמים את הקישור ל-[[G-code]]. [[Remove from CNC job]] מוציא חלק.",
          ],
        },
        media: [
          m("wo-cnc.webp", "The CNC merge card: one merged job", "הכרטיס CNC merge: עבודה מאוחדת אחת"),
          m("wo-menu-cnc.webp", "Right-click a part: Select for CNC merge", "קליק ימני על חלק: Select for CNC merge", true),
        ],
      },
      {
        id: "export",
        title: { en: "Export CSV, Export PDF, Copy list", he: "[[Export CSV]], ‏[[Export PDF]], ‏[[Copy list]]" },
        points: {
          en: [
            "Export CSV saves the parts shown, with their columns in order, for Excel.",
            "Export PDF prepares a sheet of the parts shown (picture, name, catalogue number, size, quantity and an empty Done box to tick by hand) and opens the print window: choose Save as PDF.",
            "Copy list copies the parts shown as text (\"9901-1101 – Wheel fork ×1\" per line, with the work order's name and date) to paste in a message to a supplier or WhatsApp. It keeps the right order in Hebrew messages too.",
          ],
          he: [
            "[[Export CSV]] שומר את החלקים שמוצגים, עם העמודות לפי הסדר, לאקסל.",
            "[[Export PDF]] מכין דף של החלקים שמוצגים (תמונה, שם, מק״ט, גודל, כמות ותיבת [[Done]] ריקה לסימון ביד) ופותח את חלון ההדפסה: בוחרים [[Save as PDF]].",
            "[[Copy list]] מעתיק את החלקים שמוצגים כטקסט ([[9901-1101 – Wheel fork ×1]] בכל שורה, עם שם ההזמנה והתאריך) כדי להדביק בהודעה לספק או בוואטסאפ. הסדר נשמר נכון גם בהודעה בעברית.",
          ],
        },
      },
      {
        id: "delete",
        title: { en: "Deleting a work order", he: "מחיקת הזמנת עבודה" },
        points: {
          en: [
            "Delete (red) asks first. The work order is hidden right away and the admin is asked to approve; until then the admin can bring it back.",
            "While it waits, an amber banner says so and nothing in it can be changed.",
          ],
          he: [
            "[[Delete]] (אדום) שואל קודם. ההזמנה מוסתרת מיד והמנהל מתבקש לאשר; עד אז המנהל יכול להחזיר אותה.",
            "בזמן ההמתנה, פס כתום אומר זאת ואי אפשר לשנות בה כלום.",
          ],
        },
        media: [m("wo-delete.webp", "Delete asks first", "Delete שואל קודם", true)],
      },
      {
        id: "phone",
        title: { en: "On a phone", he: "בטלפון" },
        points: {
          en: [
            "Filters opens the filter card; Copy list; Card view / Table view.",
            "Cards show the picture, name, catalog number, revision and ×qty, with Status and Priority lists you can change right there. Tap a card for its Part Portal.",
          ],
          he: [
            "[[Filters]] פותח את כרטיס המסננים; [[Copy list]]; ‏[[Card view]] / [[Table view]].",
            "בכרטיסים: תמונה, שם, מק״ט, גרסה ו-[[×qty]], עם רשימות [[Status]] ו-[[Priority]] שאפשר לשנות במקום. לחיצה על כרטיס פותחת את ה-[[Part Portal]] שלו.",
          ],
        },
        media: [m("wo-phone.webp", "A work order on a phone: cards with Status and Priority", "הזמנת עבודה בטלפון: כרטיסים עם Status ו-Priority", true)],
      },
    ],
  },
  // ---------------------------------------------------------------- 7
  {
    id: "parts",
    route: "/partSearch",
    title: { en: "Part search and Part Portal", he: "חיפוש חלקים ו-[[Part Portal]]" },
    purpose: {
      en: "Find any part or sub-assembly the team makes, see its details, and fix them.",
      he: "מוצאים כל חלק או תת־הרכבה שהצוות מייצר, רואים את הפרטים ומתקנים אותם.",
    },
    topics: [
      {
        id: "search",
        title: { en: "Searching", he: "חיפוש" },
        points: {
          en: [
            "Search by name, catalog number, description, material, engineer or vendor; matches are highlighted in yellow. Results: N counts them.",
            "Each card shows the picture, name, SUB-ASSEMBLY when it is one, the catalog number (copy button on hover) and the description.",
            "Click a part for its Part Portal; click a sub-assembly to open its BOM. Bought parts are on Standard Parts.",
          ],
          he: [
            "מחפשים לפי שם, מק״ט, תיאור, חומר, מהנדס או ספק; ההתאמות מסומנות בצהוב. [[Results: N]] סופר אותן.",
            "בכל כרטיס: תמונה, שם, [[SUB-ASSEMBLY]] כשזו תת־הרכבה, מק״ט (כפתור העתקה במעבר עכבר) ותיאור.",
            "לחיצה על חלק פותחת את ה-[[Part Portal]] שלו; לחיצה על תת־הרכבה פותחת את ה-[[BOM]] שלה. חלקים קנויים נמצאים ב-[[Standard Parts]].",
          ],
        },
        media: [
          m("part-search.webp", "Searching for \"plate\": matches highlighted", "חיפוש plate: ההתאמות מסומנות"),
          m("part-search-clip.webm", "Clip: search for \"plate\", then open Top plate's card", "סרטון: חיפוש plate ופתיחת הכרטיס של Top plate"),
        ],
      },
      {
        id: "portal",
        title: { en: "The Part Portal card", he: "כרטיס ה-[[Part Portal]]" },
        points: {
          en: [
            "It opens from Part search, Standard parts, a BOM and a work order, and its address can be shared (Copy link). Close it with ✕ Close, Esc or a click outside.",
            "Signed in, on a part the team makes, you can change Part Name, Catalog Number, Engineer, Material, Price ($), Description and Comments & Notes, then Save part (or Enter). It shows Saving…, then Saved ✓ and the new revision.",
            "Revision (raised by the server on each change) and Mass (g) (from Onshape, saved by Publish BOM) are read-only. Signed out, or for a bought part, everything is read-only and a note says why.",
            "Open Onshape, Download STL and Download Parasolid work without signing in (right-click the downloads or the picture for Google Drive).",
            "View Linked BOM goes to the BOM that lists this part; with several, it lists them to pick from.",
          ],
          he: [
            "הוא נפתח מחיפוש חלקים, מחלקים סטנדרטיים, מ-[[BOM]] ומהזמנת עבודה, ואפשר לשלוח את הכתובת שלו ([[Copy link]]). סוגרים עם [[✕ Close]], ‏[[Esc]] או לחיצה בחוץ.",
            "אחרי התחברות, בחלק שהצוות מייצר, אפשר לשנות [[Part Name]], ‏[[Catalog Number]], ‏[[Engineer]], ‏[[Material]], ‏[[Price ($)]], ‏[[Description]] ו-[[Comments & Notes]], ואז [[Save part]] (או [[Enter]]). מוצג [[Saving…]], ואז [[Saved ✓]] והגרסה החדשה.",
            "[[Revision]] (השרת מעלה אותה בכל שינוי) ו-[[Mass (g)]] (מ-[[Onshape]], נשמר ב-[[Publish BOM]]) לקריאה בלבד. בלי התחברות, או בחלק קנוי, הכול לקריאה בלבד והודעה מסבירה למה.",
            "[[Open Onshape]], ‏[[Download STL]] ו-[[Download Parasolid]] עובדים גם בלי התחברות (קליק ימני על ההורדות או על התמונה ל-[[Google Drive]]).",
            "[[View Linked BOM]] עובר ל-[[BOM]] שבו החלק מופיע; כשיש כמה, מוצגת רשימה לבחירה.",
          ],
        },
        media: [m("part-portal.webp", "A Part Portal card, signed in: the fields can be changed", "כרטיס Part Portal אחרי התחברות: אפשר לשנות את השדות")],
      },
    ],
  },
  // ---------------------------------------------------------------- 8
  {
    id: "standard-parts",
    route: "/standardParts",
    title: { en: "Standard parts", he: "חלקים סטנדרטיים" },
    purpose: {
      en: "Bought items saved by Publish BOM: Onshape standard content, vendor parts and items marked standard, plus bought sub-assemblies.",
      he: "פריטים קנויים שנשמרו ב-[[Publish BOM]]: חלקים סטנדרטיים מהספרייה של [[Onshape]], חלקי ספק ופריטים שסומנו כסטנדרטיים בתוסף, וגם תתי־הרכבות קנויות.",
    },
    topics: [
      {
        id: "list",
        title: { en: "Searching and opening", he: "חיפוש ופתיחה" },
        points: {
          en: [
            "Search the same way as Part search (the two boxes keep their own text).",
            "A part opens its Part Portal, always read-only here (\"Standard part: edit it in Onshape\"); downloads, Copy link and View Linked BOM still work. A bought sub-assembly opens its BOM.",
          ],
          he: [
            "מחפשים בדיוק כמו בחיפוש חלקים (לכל תיבה הטקסט שלה).",
            "חלק פותח את ה-[[Part Portal]] שלו, תמיד לקריאה בלבד כאן ([[Standard part: edit it in Onshape]]); ההורדות, [[Copy link]] ו-[[View Linked BOM]] עדיין עובדים. תת־הרכבה קנויה פותחת את ה-[[BOM]] שלה.",
          ],
        },
        media: [
          m("standard-parts.webp", "The standard parts list", "רשימת החלקים הסטנדרטיים"),
          m("standard-portal.webp", "A standard part's card: read-only", "הכרטיס של חלק סטנדרטי: לקריאה בלבד"),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 9
  {
    id: "whats-new",
    route: "/whatsnew",
    title: { en: "What's new", he: "מה חדש" },
    purpose: {
      en: "What changed in each version of the website and of the extension.",
      he: "מה השתנה בכל גרסה של האתר ושל התוסף.",
    },
    topics: [
      {
        id: "versions",
        title: { en: "Versions", he: "גרסאות" },
        points: {
          en: [
            "Open it from the version next to Bom App in the top bar (the extension's version opens its own tab).",
            "Website and Extension tabs. One card per version, newest first; the newest three are open and marked Latest on top, older ones are folded.",
            "The Extension tab can also show the next version, planned but not released yet.",
          ],
          he: [
            "פותחים מהגרסה שליד [[Bom App]] בסרגל העליון (גרסת התוסף פותחת את הלשונית שלו).",
            "לשוניות [[Website]] ו-[[Extension]]. כרטיס לכל גרסה, מהחדשה לישנה; שלוש החדשות פתוחות והעליונה מסומנת [[Latest]], הישנות מקופלות.",
            "בלשונית [[Extension]] יכולה להופיע גם הגרסה הבאה, מתוכננת ועוד לא שוחררה.",
          ],
        },
        media: [
          m("whats-new.webp", "What's new: the website's versions", "מה חדש: הגרסאות של האתר"),
          m("whats-new-ext.webp", "The Extension tab", "הלשונית Extension"),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 10
  {
    id: "health",
    route: "/health",
    title: { en: "Data health", he: "בריאות הנתונים" },
    purpose: {
      en: "Problems in the saved parts and BOMs. Errors are data the app should never have saved; warnings are data the team should fix. Signed-in members only (Data Health in the sidebar).",
      he: "בעיות בחלקים וב-[[BOM]] השמורים. שגיאות הן נתונים שהאפליקציה לא הייתה אמורה לשמור; אזהרות הן נתונים שהצוות צריך לתקן. רק לחברי צוות מחוברים ([[Data Health]] בתפריט הצד).",
    },
    topics: [
      {
        id: "problems",
        title: { en: "Finding and fixing problems", he: "מציאה ותיקון של בעיות" },
        points: {
          en: [
            "The chips at the top count each problem type (red ✖ errors, amber ⚠ warnings); click one to jump to its section.",
            "Each section (▾ / ▸) lists the records: a part opens its Part Portal, a sub-assembly its BOM; Onshape ↗ opens it in Onshape; \"in:\" shows the BOMs that use it.",
            "Filter by name, catalog number or BOM. Refresh checks again.",
            "Fix each problem in Onshape and publish again from the extension.",
          ],
          he: [
            "התוויות למעלה סופרות כל סוג בעיה (שגיאות באדום ✖, אזהרות בכתום ⚠); לחיצה על אחת קופצת לקטע שלה.",
            "כל קטע ([[▾]] / [[▸]]) מציג את הרשומות: חלק פותח את ה-[[Part Portal]] שלו, תת־הרכבה את ה-[[BOM]] שלה; [[Onshape ↗]] פותח ב-[[Onshape]]; [[in:]] מציג את ה-[[BOM]] שמשתמשים בה.",
            "מסננים לפי שם, מק״ט או [[BOM]]. [[Refresh]] בודק שוב.",
            "מתקנים כל בעיה ב-[[Onshape]] ומפרסמים שוב מהתוסף.",
          ],
        },
        media: [m("health.webp", "The data health page with one error and one warning", "עמוד בריאות הנתונים עם שגיאה אחת ואזהרה אחת")],
      },
    ],
  },
];
