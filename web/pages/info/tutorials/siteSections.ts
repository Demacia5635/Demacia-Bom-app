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
      en: "Anyone can look at assemblies and parts. To edit, create work orders and see work orders and Data health, sign in with your team Google account.",
      he: "כל אחד יכול לצפות במכלולים ובחלקים. כדי לערוך, ליצור פקודות עבודה ולראות פקודות עבודה ו[[תקינות הנתונים]], צריך להתחבר עם חשבון ה-[[Google]] של הקבוצה.",
    },
    topics: [
      {
        id: "top-bar",
        title: { en: "The top bar", he: "הסרגל העליון" },
        points: {
          en: [
            "☰ (left) opens the sidebar.",
            "Demacia PIM v… opens What's new for the website; · extension … opens What's new for the extension (wide screens only).",
            "Your name (or Sign in with Google) is on the right; see Signing in below.",
            "The palette button picks a theme: Light, or one of the dark ones (Dim, Ocean, Violet, Midnight, Dark). Pointing at a swatch previews it; arrow keys move, Enter or Esc closes. Each browser remembers its own; Dark is the default.",
          ],
          he: [
            "[[☰]] (משמאל) פותח את תפריט הצד.",
            "[[Demacia PIM]] והגרסה שלידו פותחים את \"מה חדש\" של האתר; [[· תוסף …]] פותח את \"מה חדש\" של התוסף (רק במסך רחב).",
            "השם שלכם (או כפתור ההתחברות של Google) בצד; ראו \"התחברות\" למטה.",
            "כפתור הפלטה בוחר ערכת נושא: [[בהיר]], או אחת הכהות ([[עמום]], [[אוקיינוס]], [[סגול]], [[חצות]], [[כהה]]). הצבעה על עיגול מציגה תצוגה מקדימה; החצים זזים, [[Enter]] או [[Esc]] סוגרים. כל דפדפן זוכר את הבחירה שלו; ברירת המחדל היא [[כהה]].",
          ],
        },
        media: [
          m("top-bar.webp", "The top bar: sidebar button, versions, account, theme", "הסרגל העליון: תפריט צד, גרסאות, חשבון, ערכת נושא"),
          m("theme-picker.webp", "The theme picker: Light, then the dark themes", "בוחר ערכת הנושא: [[בהיר]], ואחריו הערכות הכהות", true),
          m("sidebar.webp", "The sidebar (Work Orders and Data Health show only when signed in)", "תפריט הצד ([[פקודות עבודה]] ו[[תקינות הנתונים]] מופיעים רק אחרי התחברות)", true),
        ],
      },
      {
        id: "sidebar",
        title: { en: "The sidebar", he: "תפריט הצד" },
        points: {
          en: [
            "BOMs, Item Master, Standard Items, and when signed in Work Orders and Data Health. The page you're on is highlighted.",
            "Close it with ✕ or a click outside it.",
            "If edits are still saving, a sidebar link asks before leaving the page; closing or reloading the tab asks too.",
          ],
          he: [
            "[[בומים]], [[קטלוג כללי]], [[פריטים סטנדרטיים]], ואחרי התחברות גם [[פקודות עבודה]] ו[[תקינות הנתונים]]. העמוד הנוכחי מודגש.",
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
            "לוחצים על כפתור ההתחברות של Google (״כניסה באמצעות Google״) בסרגל העליון ובוחרים את חשבון הקבוצה.",
            "התמונה שלכם ו[[שלום, <שם>]] מופיעים. לחיצה עליהם מציגה שם, אימייל ו[[התנתקות]].",
            "בפקודות העבודה וב[[תקינות הנתונים]] מופיע כרטיס [[לחברי הקבוצה בלבד]] עד שמתחברים; העמוד נפתח מיד אחרי ההתחברות.",
            "אם כתוב שהחשבון לא ברשימת הקבוצה, בוחרים [[חשבון אחר]] או מבקשים מהמנהל להוסיף אתכם.",
            "ההתחברות נשמרת 30 יום בדפדפן הזה, וחלה על כל הלשוניות שלו.",
          ],
        },
        media: [
          m("sign-in-gate.webp", "A page for team members only, with the Sign in with Google button", "עמוד לחברי הקבוצה בלבד, עם כפתור ההתחברות של Google"),
          m("sign-in-menu.webp", "Signed in: the account menu with Sign out (a demo account)", "אחרי התחברות: תפריט החשבון עם [[התנתקות]] (חשבון לדוגמה)", true),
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
            "When a page is slow to load, the Demacia PIM screen stays up and shows what is loading and for how long; the page appears once all of it has arrived. If the server is down (\"The server is being updated\", \"Waking up the server\"), the same screen covers the page until it's back, usually within a minute. Edits you haven't saved yet are kept. A slow request after that shows a timer at the bottom.",
            "On a phone (narrower than 640 px) tables become cards; Table view brings the table back.",
          ],
          he: [
            "לחיצה על תמונה שכתוב עליה [[לחצו להגדלת התמונה]] פותחת את המציג: [[‹ ›]] או [[← →]] עוברים בין התמונות של הרשימה (למשל [[2 / 7]]), גלגלת או צביטה מגדילות עד פי 4, גרירה מזיזה, לחיצה כפולה מגדילה פי 2, ו[[איפוס]] מחזיר. [[Esc]], [[✕ סגירה]] או לחיצה בחוץ סוגרים.",
            "קליק ימני על תמונה (או על כפתור [[STL]] / [[Parasolid]] של חלק) נותן [[פתיחת … ב־Google Drive]]; הוא אפור כשאין קובץ שמור.",
            "בכל תיבת חיפוש, [[/]] קופץ אליה ו-[[Esc]] מנקה אותה; אותיות גדולות ורווחים מיותרים לא משנים.",
            "הודעות קטנות מופיעות בפינה הימנית למטה; לחיצה סוגרת אותן. הודעות שגיאה מתחילות ב-⚠.",
            "כשעמוד נטען לאט, מסך Demacia PIM נשאר ומראה מה נטען וכמה זמן; העמוד מופיע כשכל הנתונים שלו הגיעו. אם השרת לא זמין ([[השרת מתעדכן]], [[מעירים את השרת]]), אותו מסך מכסה את העמוד עד שהשרת חוזר, בדרך כלל תוך דקה. שינויים שעוד לא נשמרו לא הולכים לאיבוד. בקשה איטית אחר כך מציגה שעון למטה.",
            "בטלפון (צר מ-640 פיקסלים) טבלאות הופכות לכרטיסים; [[תצוגת טבלה]] מחזיר את הטבלה.",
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
    title: { en: "BOMs: the assembly list", he: "בומים: רשימת המכלולים" },
    purpose: {
      en: "Every top-level assembly published from Onshape, newest first: picture, Catalog No., name and designer.",
      he: "כל המכלולים הראשיים שפורסמו מ-[[Onshape]], מהחדש לישן: תמונה, מק״ט, שם ומתכנן.",
    },
    topics: [
      {
        id: "list",
        title: { en: "Finding and opening an assembly", he: "חיפוש ופתיחה של מכלול" },
        points: {
          en: [
            "Type in the search box (or press /) to filter by assembly name or catalog number.",
            "▶ next to an assembly shows its sub-assemblies, at any depth.",
            "Click a row to open that assembly. A sub-assembly opens with a breadcrumb trail back to its parents.",
            "Click a picture to enlarge it.",
            "Only top-level assemblies are listed; bought sub-assemblies are on Standard Items.",
          ],
          he: [
            "מקלידים בתיבת החיפוש (או [[/]]) כדי לסנן לפי שם המכלול או המק״ט.",
            "[[▶]] ליד מכלול מציג את תתי-המכלולים שלו, בכל עומק.",
            "לחיצה על שורה פותחת את המכלול. תת-מכלול נפתח עם שביל ניווט חזרה למכלולים שמעליו.",
            "לחיצה על תמונה מגדילה אותה.",
            "מופיעים רק מכלולים ראשיים; תתי-מכלולים קנויים נמצאים ב[[פריטים סטנדרטיים]].",
          ],
        },
        media: [
          m("home.webp", "The assembly list with its search box", "רשימת המכלולים עם תיבת החיפוש"),
          m("home-clip.webm", "Clip: ▶ shows the sub-assemblies; clicking Steering housing opens it", "סרטון: ▶ מציג את תתי-המכלולים; לחיצה על תת-מכלול פותחת אותו"),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 3
  {
    id: "bom",
    route: "/bom/…",
    title: { en: "An assembly", he: "עמוד מכלול" },
    purpose: {
      en: "All the parts of one assembly in a table that works like Excel. Anyone can look; signed in, you can fix the parts the team makes, and create a work order.",
      he: "כל החלקים של מכלול אחד בטבלה שעובדת כמו אקסל. כל אחד יכול לצפות; אחרי התחברות אפשר לתקן את החלקים שהקבוצה מייצרת וליצור פקודת עבודה.",
    },
    topics: [
      {
        id: "header",
        title: { en: "The header", he: "הכותרת" },
        points: {
          en: [
            "Breadcrumbs (Assemblies › parent › … › this) go back up; they stay in the address, so a shared link keeps them.",
            "Catalog No. with a copy button, the designer, and when and by whom it was last published.",
            "N parts counts the different parts in the whole assembly (a bought sub-assembly counts as one); N total quantity counts every piece for one assembly.",
            "USED IN lists the assemblies that use this one (×qty when more than one); WORK ORDERS lists this assembly's work orders, newest first (signed in only). Each chip is a link.",
            "Open Onshape CAD opens the assembly in Onshape. Pointing at the buttons shows the assembly's comments.",
          ],
          he: [
            "שביל הניווט ([[מכלולים › הורה › … › זה]]) מחזיר למעלה; הוא נשמר בכתובת, כך שגם קישור ששולחים שומר אותו.",
            "[[מק״ט]] עם כפתור העתקה, המתכנן, ומתי ומי פרסם לאחרונה.",
            "[[12 חלקים]] סופר את החלקים השונים בכל המכלול (תת-מכלול קנוי נספר כאחד); [[40 כמות כוללת]] סופר כל יחידה למכלול אחד.",
            "[[בשימוש במכלולים]] מציג את המכלולים שמשתמשים במכלול הזה (עם [[×2]] כשיותר מאחד); [[פקודות העבודה]] מציג את פקודות העבודה שלו, מהחדשה לישנה (רק אחרי התחברות). כל תווית היא קישור.",
            "[[פתיחת ה־CAD ב־Onshape]] פותח את המכלול ב-[[Onshape]]. הצבעה על הכפתורים מציגה את ההערות של המכלול.",
          ],
        },
        media: [m("bom-header.webp", "A sub-assembly's header: breadcrumbs, facts, totals, USED IN and WORK ORDERS, then the toolbar", "הכותרת של תת-מכלול: שביל ניווט, פרטים, סיכומים, [[בשימוש במכלולים]] ו[[פקודות העבודה]], ומתחת סרגל הכלים")],
      },
      {
        id: "views",
        title: { en: "The three views: Single-level, Structured, Flattened", he: "שלוש התצוגות: [[רמה אחת]], [[מובנה]], [[שטוח]]" },
        points: {
          en: [
            "Single-level (the default): only this assembly's own parts and sub-assemblies. Each sub-assembly is one row, like a part, and doesn't open.",
            "Structured: the whole tree, every sub-assembly closed. ▸ in the Name column opens one to show what's inside it (the number next to it counts its items); ▾ closes it. Quantities are per parent, like Onshape's structured BOM.",
            "Flattened: not a tree. Every part and bought item appears once, with its total quantity for one assembly (multiplied down through the sub-assemblies). Sub-assemblies the team makes have no row of their own.",
            "The page remembers your view, and edits are kept when you switch.",
            "While a filter or search is on, the ▸ arrows are off (\"Clear the search to expand or collapse\").",
          ],
          he: [
            "[[רמה אחת]] (ברירת המחדל): רק החלקים ותתי-המכלולים של המכלול הזה עצמו. כל תת-מכלול הוא שורה אחת, כמו חלק, ולא נפתח.",
            "[[מובנה]]: כל העץ, וכל תתי-המכלולים סגורים. [[▸]] בעמודה [[שם]] פותח אחד ומראה מה בתוכו (המספר לידו סופר את המרכיבים שבו); [[▾]] סוגר. הכמויות הן לכל הורה, כמו בבום המובנה של [[Onshape]].",
            "[[שטוח]]: לא עץ. כל חלק ופריט קנוי מופיע פעם אחת, עם הכמות הכוללת שלו למכלול אחד (מוכפלת לאורך תתי-המכלולים). לתתי-מכלולים שהקבוצה מייצרת אין שורה משלהם.",
            "העמוד זוכר את התצוגה, ועריכות נשמרות כשעוברים ביניהן.",
            "כשיש סינון או חיפוש, החצים [[▸]] כבויים ([[נקו את החיפוש כדי להרחיב או לכווץ]]).",
          ],
        },
        media: [
          m("bom-views-clip.webm", "Clip: Single-level → Structured, open Wheel pod with ▸ and close it, then Flattened (each part once, total quantity)", "סרטון: [[רמה אחת]] ← [[מובנה]], פתיחת תת-מכלול עם ▸ וסגירה, ואז [[שטוח]] (כל חלק פעם אחת, כמות כוללת)"),
          m("bom-single.webp", "Single-level: Wheel pod is one row, with no ▸", "[[רמה אחת]]: תת-המכלול הוא שורה אחת, בלי ▸", true),
          m("bom-structured.webp", "Structured with Wheel pod open: its parts, indented under it", "[[מובנה]] כשתת-המכלול פתוח: החלקים שלו מוזחים מתחתיו", true),
        ],
      },
      {
        id: "columns",
        title: { en: "The columns", he: "העמודות" },
        points: {
          en: [
            "Avatar: the picture; click to enlarge, ← → goes through the rows' pictures.",
            "The columns, in order: Avatar, Catalog No., Revision, Name, Quantity, Part type (Regular part, Standard or Purchased, picked in the extension), Designer, Material, Mass (g), Comments, Links, Export STL and Export Parasolid.",
            "Only Comments can be changed here, signed in (on any part or bought item). Everything else comes from Onshape, the extension or the server: change it in Onshape and publish the BOM. Revision is raised by the server each time the part's data changes (— for bought items and sub-assemblies); Quantity is per parent assembly.",
            "Links → Open Onshape opens the part in Onshape; Export STL / Export Parasolid → Download saves the file from Google Drive. They work signed out, and are greyed out when there's no link or file.",
            "Sub-assembly rows are locked (edit them in the extension); bought items (part type Standard or Purchased) have a faint tint. Typing in a locked cell says \"This cell can't be changed.\"",
            "Pointing at a cut-off cell shows all its text; an empty cell shows —. The header row and the first two columns stay in place while you scroll.",
          ],
          he: [
            "[[תמונה]]: התמונה; לחיצה מגדילה, ו-[[← →]] עוברים בין התמונות של השורות.",
            "העמודות, לפי הסדר: [[תמונה]], [[מק״ט]], [[מהדורה]], [[שם]], [[כמות]], [[סוג מרכיב]] ([[חלק רגיל]], [[פריט סטנדרטי]] או [[פריט קנוי]], נבחר בתוסף), [[מתכנן]], [[חומר]], [[מסה (גרם)]], [[הערות]], [[קישורים]], [[ייצוא STL]] ו[[ייצוא Parasolid]].",
            "כאן אפשר לשנות רק את [[הערות]], אחרי התחברות (בכל חלק או פריט קנוי). כל השאר מגיע מ-[[Onshape]], מהתוסף או מהשרת: משנים ב-[[Onshape]] ומפרסמים את הבום. [[מהדורה]] עולה בשרת בכל שינוי בנתוני החלק (— לפריטים קנויים ולתתי-מכלולים); [[כמות]] היא לכל מכלול־אם.",
            "[[קישורים]] ← [[פתיחה ב־Onshape]] פותח את החלק ב-[[Onshape]]; [[ייצוא STL]] / [[ייצוא Parasolid]] ← [[הורדה]] מוריד את הקובץ מ-[[Google Drive]]. הם עובדים גם בלי התחברות, ואפורים כשאין קישור או קובץ.",
            "שורות של תתי-מכלולים נעולות (עורכים אותם בתוסף); לפריטים קנויים ([[סוג מרכיב]] [[פריט סטנדרטי]] או [[פריט קנוי]]) יש גוון עדין. הקלדה בתא נעול מציגה [[אי אפשר לשנות את התא הזה.]]",
            "הצבעה על תא שנחתך מציגה את כל הטקסט; תא ריק מציג —. שורת הכותרות ושתי העמודות הראשונות נשארות במקום בזמן גלילה.",
          ],
        },
        media: [
          m("bom-columns-1.webp", "The first columns", "העמודות הראשונות"),
          m("bom-columns-2.webp", "Scrolled right: Mass, Comments, Links and the file downloads", "גלילה הלאה: [[מסה (גרם)]], [[הערות]], [[קישורים]] והורדות הקבצים"),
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
            "השינויים נשמרים לבד אחרי כחצי שנייה: סרגל הכלים מציג [[שומר…]] ואז [[נשמר ✓]] (או [[לא נשמר]], עם תיבה אדומה שמפרטת מה נכשל).",
            "[[Ctrl+Z]] מבטל ו-[[Ctrl+Y]] (או [[Ctrl+Shift+Z]]) מחזיר; גם הביטול נשמר.",
            "[[Ctrl+C]] / [[Ctrl+X]] / [[Ctrl+V]] מעתיקים, גוזרים ומדביקים, גם מאקסל ואליו. ערך אחד שהועתק ממלא את כל הבחירה; הודעה אומרת כמה תאים נקבעו וכמה דולגו.",
            "[[Ctrl+Enter]] כותב את הערך בכל התאים שנבחרו; [[Ctrl+D]] ממלא למטה; [[מחיקה]] מנקה את התאים שנבחרו; הריבוע הקטן בפינת הבחירה ([[גררו למילוי]]) מעתיק אותה למטה או ימינה.",
          ],
        },
        media: [
          m("bom-edit-clip.webm", "Clip: type to replace a comment, double-click to add to another, Ctrl+Z, then try a read-only Revision cell", "סרטון: הקלדה שמחליפה הערה, לחיצה כפולה להוספה להערה אחרת, Ctrl+Z, וניסיון לשנות תא [[מהדורה]], שהוא לקריאה בלבד"),
          m("bom-fill-clip.webm", "Clip: Ctrl+C a comment, select two cells, Ctrl+V; then drag the fill square down", "סרטון: Ctrl+C על הערה, בחירת שני תאים, Ctrl+V; ואז גרירת ריבוע המילוי למטה"),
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
            "מתחת לטבלה: [[24 מרכיבים]], וכשנבחרו 2 תאים או יותר גם [[ספירה]], ו[[ממוצע]] ו[[סכום]] כשאלה מספרים.",
          ],
        },
        media: [m("bom-select.webp", "A range selected: the status bar shows Average, Count and Sum", "טווח שנבחר: שורת המצב מציגה [[ממוצע]], [[ספירה]] ו[[סכום]]")],
      },
      {
        id: "row-menu",
        title: { en: "Right-click a row", he: "קליק ימני על שורה" },
        points: {
          en: [
            "Go to Sub-assembly (sub-assembly rows): opens it, with the breadcrumbs extended.",
            "Show Part Data: opens the part's Part Portal card (section 7) and puts it in the address, so the link can be shared. A sub-assembly the team makes opens a read-only summary card instead (edit sub-assemblies in the extension).",
            "Open image / STL / Parasolid in Google Drive: when you right-click the Avatar, Export STL or Export Parasolid cell.",
            "Right-clicking inside a selection keeps it. A click outside, Esc or scrolling closes the menu. None of this needs signing in.",
          ],
          he: [
            "[[מעבר לתת-המכלול]] (בשורות של תתי-מכלולים): פותח אותו, ושביל הניווט מתארך.",
            "[[הצגת נתוני החלק]]: פותח את כרטיס החלק (פרק 7) ומכניס אותו לכתובת, כך שאפשר לשלוח קישור. תת-מכלול שהקבוצה מייצרת פותח במקום זה כרטיס סיכום לקריאה בלבד (עורכים תתי-מכלולים בתוסף).",
            "[[פתיחת תמונה / STL / Parasolid ב־Google Drive]]: כשלוחצים קליק ימני על תא [[תמונה]], [[ייצוא STL]] או [[ייצוא Parasolid]].",
            "קליק ימני בתוך בחירה שומר עליה. לחיצה בחוץ, [[Esc]] או גלילה סוגרים את התפריט. שום דבר כאן לא דורש התחברות.",
          ],
        },
        media: [
          m("bom-menu.webp", "A sub-assembly row's menu: Go to Sub-assembly, Show Part Data", "התפריט של שורת תת-מכלול: [[מעבר לתת-המכלול]], [[הצגת נתוני החלק]]", true),
          m("bom-menu-file.webp", "On a file cell: Open Parasolid in Google Drive", "על תא של קובץ: [[פתיחת Parasolid ב־Google Drive]]", true),
          m("bom-sub-summary.webp", "Show Part Data on a sub-assembly: its read-only summary card", "[[הצגת נתוני החלק]] על תת-מכלול: כרטיס הסיכום שלו, לקריאה בלבד"),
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
            "[[▾]] ← [[מיון A → Z]] / [[מיון Z → A]] (מהקטן לגדול / מהגדול לקטן במספרים) או [[ביטול המיון]]. השורות ממוינות בין אחיותיהן, כך שהעץ נשמר. הטבלה נפתחת ממוינת לפי [[מק״ט]]; [[↑]] או [[↓]] מסמנים את עמודת המיון.",
            "[[▾]] ← [[חיפוש]], מסמנים את הערכים שרוצים להשאיר ([[(בחירת הכול)]], ‏[[(ריקים)]] לתאים ריקים) ו[[אישור]]. ה-[[▾]] של עמודה מסוננת הופך למשפך; [[ניקוי הסינון מ„…”]] מסיר את הסינון.",
            "בזמן סינון, ההורים של שורות שמתאימות נשארים מוצגים.",
          ],
        },
        media: [m("bom-filter-clip.webm", "Clip: ▾ on Material, search \"Alum\", OK: only aluminum parts and their sub-assemblies stay", "סרטון: ▾ על [[חומר]], חיפוש אלומיניום, [[אישור]]: נשארים רק חלקי האלומיניום ותתי-המכלולים שלהם")],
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
            "קליק ימני על כותרת עמודה: [[הזזה שמאלה]] / [[הזזה ימינה]], [[עמודות…]] (מסמנים אילו עמודות להציג; את האחרונה אי אפשר להסתיר) ו[[איפוס העמודות]] (רוחב, סדר, מיון, סינון ועמודות מוסתרות חוזרים לרגיל).",
            "רוחב, סדר, מיון ועמודות מוסתרות נשמרים בדפדפן הזה; סינונים לא.",
          ],
        },
        media: [m("bom-colmenu.webp", "Right-click a column title: Move Left / Right, Columns… and Reset columns", "קליק ימני על כותרת עמודה: [[הזזה שמאלה]] / [[הזזה ימינה]], [[עמודות…]] ו[[איפוס העמודות]]", true)],
      },
      {
        id: "toolbar",
        title: { en: "Tree diagram and Export CSV", he: "[[תרשים עץ]] ו[[ייצוא CSV]]" },
        points: {
          en: [
            "Tree diagram opens the same assembly as a diagram (section 4).",
            "Export CSV saves exactly the rows and columns you see (after filters, sorting and closed sub-assemblies, in your column order) as <assembly name>.csv, which opens in Excel with Hebrew intact. Pictures and buttons are left out. The assembly page has no PDF; a work order does.",
          ],
          he: [
            "[[תרשים עץ]] פותח את אותו מכלול כתרשים (פרק 4).",
            "[[ייצוא CSV]] שומר בדיוק את השורות והעמודות שרואים (אחרי סינון, מיון ותתי-מכלולים סגורים, בסדר העמודות שלכם) כקובץ CSV בשם המכלול, שנפתח ב-Excel עם עברית תקינה. תמונות וכפתורים לא נכללים. בעמוד מכלול אין [[PDF]]; בפקודת עבודה יש.",
          ],
        },
      },
      {
        id: "create-wo",
        title: { en: "Create Work Order", he: "[[יצירת פקודת עבודה]]: יצירת פקודת עבודה" },
        points: {
          en: [
            "Signed in, Create Work Order first checks whether this assembly already has a work order. If it does: Open work order, Create another anyway, or Cancel. (A work order follows its BOM: publishing the BOM again updates it.)",
            "The form: Work Order Owner (required) and Comments; then Submit Work Order. There's no name: the new work order gets the next number (Work order 1000, 1001, …).",
            "Before creating it checks every catalog number in the tree and that every made part has a material and a designer, and lists what to fix (fix it in the extension and publish again).",
            "It makes one line per different part. Bought items start as Purchased; a made part gets Printed if only STL is ticked, CNC if only Parasolid, otherwise Manual. Then the new work order opens.",
          ],
          he: [
            "אחרי התחברות, [[יצירת פקודת עבודה]] בודק קודם אם כבר יש למכלול פקודת עבודה. אם יש: [[פתיחת פקודת העבודה]], [[ליצור עוד אחת בכל זאת]] או [[ביטול]]. (פקודת עבודה עוקבת אחרי הבום שלה: פרסום מחדש מעדכן אותה.)",
            "הטופס: [[אחראי פקודת העבודה]] (חובה) ו[[הערות]]; ואז [[יצירת פקודת העבודה]]. אין שם: פקודת העבודה החדשה מקבלת את המספר הבא ([[פקודת עבודה 1000]], 1001, …).",
            "לפני היצירה נבדקים כל המק״טים בעץ, ושלכל חלק מיוצר יש חומר ומתכנן, ומוצגת רשימה של מה לתקן (מתקנים בתוסף ומפרסמים שוב).",
            "נוצרת שורה לכל חלק שונה. פריטים קנויים מתחילים כ[[נקנה]]; חלק מיוצר מקבל [[הדפסה]] אם סומן רק [[STL]], ‏[[CNC]] אם רק [[Parasolid]], ואחרת [[ידני]]. אחר כך נפתחת פקודת העבודה החדשה.",
          ],
        },
        media: [
          m("bom-wo-exists.webp", "This assembly already has a work order: Open work order, Create another anyway, Cancel", "כבר יש למכלול פקודת עבודה: [[פתיחת פקודת העבודה]], [[ליצור עוד אחת בכל זאת]], [[ביטול]]", true),
          m("bom-wo-form.webp", "The Work Order Details form", "טופס פרטי פקודת העבודה", true),
        ],
      },
      {
        id: "phone",
        title: { en: "On a phone", he: "בטלפון" },
        points: {
          en: [
            "Each row becomes a card (picture, name, catalog number, revision, ×qty), sorted by catalog number. Otherwise only the top level is listed (Flattened lists each part once anyway).",
            "Tap a card for its Part Portal; a sub-assembly card has Open the assembly ›. Cards can't be edited: Table view brings the full table back.",
          ],
          he: [
            "כל שורה הופכת לכרטיס (תמונה, שם, מק״ט, מהדורה, [[×2]]), ממוינים לפי מק״ט. מופיעה רק הרמה העליונה (ב[[שטוח]] ממילא כל חלק מופיע פעם אחת).",
            "לחיצה על כרטיס פותחת את כרטיס החלק; בכרטיס של תת-מכלול יש [[פתיחת המכלול ›]]. אי אפשר לערוך כרטיסים: [[תצוגת טבלה]] מחזיר את הטבלה המלאה.",
          ],
        },
        media: [m("bom-phone.webp", "An assembly on a phone: cards", "מכלול בטלפון: כרטיסים", true)],
      },
    ],
  },
  // ---------------------------------------------------------------- 4
  {
    id: "tree",
    route: "/bom/…/tree",
    title: { en: "Product tree", he: "עץ מוצר" },
    purpose: {
      en: "The same assembly as a diagram: each assembly is a box, with its parts hanging below it. Read-only, no sign-in.",
      he: "אותו מכלול כתרשים: כל מכלול הוא קופסה, והחלקים שלו תלויים מתחתיו. לקריאה בלבד, בלי התחברות.",
    },
    topics: [
      {
        id: "diagram",
        title: { en: "Using the diagram", he: "שימוש בתרשים" },
        points: {
          en: [
            "Boxes show the catalog number, name and ×qty. Click a box to open that assembly; pointing at it shows more (for example \"Bought whole\").",
            "Drag the background to move around. − / + / Fit / 100% or Ctrl + mouse wheel zoom (10%–200%); it opens fitted to the width.",
            "Hide bought/standard parts (on at first) leaves only what the team makes: bought and standard parts and sub-assemblies are left out, with everything in them; Long names shows full names; Assembly images and Part images show pictures (click one to enlarge, ← → for the others). These are remembered.",
            "The line above counts assemblies and parts. \"<name> · BOM table\" goes back to the table.",
          ],
          he: [
            "בקופסאות מופיעים מק״ט, שם וכמות (למשל [[×2]]). לחיצה על קופסה פותחת את אותו מכלול; הצבעה עליה מציגה עוד (למשל [[נקנה בשלמותו]]).",
            "גוררים את הרקע כדי לזוז. [[− / + / התאמה / 100%]] או [[Ctrl]] + גלגלת מגדילים (10%–200%); התרשים נפתח מותאם לרוחב.",
            "[[הסתרת חלקים קנויים/סטנדרטיים]] (מסומן בהתחלה) משאיר רק את מה שהקבוצה מייצרת: חלקים ותתי-מכלולים קנויים וסטנדרטיים לא מוצגים, וגם כל מה שבתוכם; [[שמות מלאים]] מציג שמות מלאים; [[תמונות מכלולים]] ו[[תמונות חלקים]] מציגים תמונות (לחיצה מגדילה, [[← →]] לאחרות). הבחירות נשמרות.",
            "השורה למעלה סופרת מכלולים וחלקים. [[<שם> · טבלת בום]] מחזיר לטבלה.",
          ],
        },
        media: [
          m("tree.webp", "The product tree diagram", "תרשים עץ המוצר"),
          m("tree-clip.webm", "Clip: Part images on, zoom in with +, drag to move, then Fit", "סרטון: הצגת [[תמונות חלקים]], הגדלה עם +, גרירה, ואז [[התאמה]]"),
        ],
      },
    ],
  },
  // ---------------------------------------------------------------- 5
  {
    id: "work-orders",
    route: "/workorders",
    title: { en: "Work orders", he: "פקודות עבודה" },
    purpose: {
      en: "Every work order, with how far along it is. Signed-in team members only.",
      he: "כל פקודות העבודה, ועד כמה כל אחת התקדמה. רק לחברי הקבוצה שמחוברים.",
    },
    topics: [
      {
        id: "list",
        title: { en: "The list", he: "הרשימה" },
        points: {
          en: [
            "Each work order is known by its number (Work order 1042). Search by number, catalog number, assembly name or owner (/ jumps to the box). Results: N counts what's shown.",
            "Owner picks one owner; Only with unfinished parts hides finished orders; Sort: Oldest first (number order) or Newest first, remembered.",
            "Under each work order: a progress bar (\"14/30 finished (47%)\", green at 100%; untracked parts aren't counted) and a line like \"2 in production · 7 finished · 7 to buy\".",
            "Each row shows the assembly's picture (click to enlarge), catalog number (copy button on hover), assembly and owner. Click a row to open the work order.",
          ],
          he: [
            "כל פקודת עבודה נקראת לפי המספר שלה ([[פקודת עבודה 1042]]). מחפשים לפי מספר הפקודה, מק״ט, שם המכלול או אחראי ([[/]] קופץ לתיבה). [[תוצאות: 5]] סופר את מה שמוצג.",
            "[[אחראי]] בוחר אחראי אחד; [[רק עם חלקים שלא הסתיימו]] מסתיר פקודות שהסתיימו; [[מיון]]: [[הישנות קודם]] (לפי המספר) או [[החדשות קודם]], והבחירה נשמרת.",
            "מתחת לכל פקודה: פס התקדמות ([[14/30 הסתיימו (47%)]], ירוק ב-100%; חלקים שלא עוקבים אחריהם לא נספרים) ושורה כמו [[בייצור: 2 · הושלם: 7 · לקנייה: 7]].",
            "בכל שורה: תמונת המכלול (לחיצה מגדילה), מק״ט (כפתור העתקה במעבר עכבר), המכלול והאחראי. לחיצה על שורה פותחת את פקודת העבודה.",
          ],
        },
        media: [m("work-orders.webp", "The work order list with progress bars", "רשימת פקודות העבודה עם פסי התקדמות")],
      },
    ],
  },
  // ---------------------------------------------------------------- 6
  {
    id: "work-order",
    route: "/workOrder/…",
    title: { en: "A work order", he: "פקודת עבודה" },
    purpose: {
      en: "The parts to make or buy for one work order, and where each one stands. Parts and quantities follow the assembly's current BOM: publishing it again updates the work order.",
      he: "החלקים שצריך לייצר או לקנות בפקודה אחת, ואיפה כל אחד עומד. החלקים והכמויות עוקבים אחרי הבום הנוכחי של המכלול: פרסום מחדש מעדכן את הפקודה.",
    },
    topics: [
      {
        id: "header",
        title: { en: "Header and filters", he: "כותרת ומסננים" },
        points: {
          en: [
            "The header: \"Work order 1042\" (its address, #/workOrder/1042, is the link to share), catalog number, owner, N parts, N pieces and \"x/y (z%) finished\" (made parts and bought items; untracked ones left out). Open assembly goes to its assembly; pointing at the buttons shows the comments.",
            "Production method and Priority chips (with counts) filter the table; pick several. Hide bought/standard parts and Hide finished parts hide those. \"Showing X of Y parts\"; Clear filters undoes them. Filters are remembered for all work orders.",
            "Show size adds the Size column (remembered in this browser). The save status shows Saving… / Saved ✓ / Not saved.",
          ],
          he: [
            "בכותרת: [[פקודת עבודה 1042]] (הכתובת של העמוד היא הקישור לשיתוף), מק״ט, אחראי, [[12 חלקים]], [[40 יחידות]] ו[[14/30 הסתיימו (47%)]] (חלקים מיוצרים ופריטים קנויים; כאלה שלא עוקבים אחריהם לא נספרים). [[פתיחת המכלול]] פותח את המכלול; הצבעה על הכפתורים מציגה את ההערות.",
            "התוויות [[שיטת ייצור]] ו[[עדיפות]] (עם ספירה) מסננות את הטבלה; אפשר לבחור כמה. [[הסתרת חלקים קנויים/סטנדרטיים]] ו[[הסתרת חלקים שהסתיימו]] מסתירים אותם. [[מוצגים X מתוך Y חלקים]]; [[ניקוי המסננים]] מבטל. המסננים נשמרים לכל פקודות העבודה.",
            "[[הצגת מידות]] מוסיף את העמודה [[מידות]] (הבחירה נשמרת בדפדפן הזה). מצב השמירה מציג [[שומר…]] / [[נשמר ✓]] / [[לא נשמר]].",
          ],
        },
        media: [m("wo-top.webp", "The header, the filters, Export CSV / PDF and Copy list", "הכותרת, המסננים, [[ייצוא CSV]] / [[ייצוא PDF]] ו[[העתקת הרשימה]]")],
      },
      {
        id: "columns",
        title: { en: "The columns", he: "העמודות" },
        points: {
          en: [
            "One line per different part, quantities added up over the whole assembly (Qty Per Assembly). Standard items have a faint tint.",
            "Editable: Production Making Owner (who makes it), Status, ETC, Production Method, Priority and Links. They save by themselves.",
            "Status for made parts: CATNUM Written, In Design, Production approved, In production, Finished, Untracked. Bought items have Untracked, To buy, Finished. Method: Manual, Milled, Lathed, CNC, Printed, Outsourced, Purchased (locked to Purchased for bought items). Priority: High, Medium, Low, Untracked, Finished. Double-click (or Alt+↓) opens the list; typing a value that isn't in it is refused.",
            "Read-only: Name, Size, Last Updated (when the part's revision last changed; — for bought items), Catalog No., Revision, Qty Per Assembly, Material and Comments.",
            "Open CAD opens Onshape; Export STL / Export Parasolid download the files.",
            "Everything from the BOM table works here too: selecting, copy and paste, fill, undo, ▾ sort and filter, moving and hiding columns.",
          ],
          he: [
            "שורה לכל חלק שונה, והכמויות מסוכמות על כל המכלול ([[כמות למכלול]]). לפריטים קנויים יש גוון עדין.",
            "אפשר לשנות: [[אחראי ייצור]] (מי מייצר), [[סטטוס]], [[צפי סיום]], [[שיטת ייצור]], [[עדיפות]] ו[[קישורים]]. הם נשמרים לבד.",
            "[[סטטוס]] לחלקים מיוצרים: [[נרשם מק״ט]], [[בתיכון]], [[מאושר לייצור]], [[בייצור]], [[הושלם]], [[לא למעקב]]. לפריטים קנויים: [[לא למעקב]], [[לקנות]], [[הסתיים]]. [[שיטת ייצור]]: [[ידני]], [[כרסום]], [[חריטה]], ‏[[CNC]], [[הדפסה]], [[מיקור חוץ]], [[נקנה]] (נעול על [[נקנה]] בפריטים קנויים). [[עדיפות]]: [[גבוהה]], [[בינונית]], [[נמוכה]], [[לא למעקב]], [[הסתיים]]. לחיצה כפולה (או [[Alt+↓]]) פותחת את הרשימה; ערך שלא ברשימה נדחה.",
            "לקריאה בלבד: [[שם]], [[מידות]], [[עודכן לאחרונה]] (מתי המהדורה של החלק השתנתה לאחרונה; — לפריטים קנויים), [[מק״ט]], [[מהדורה]], [[כמות למכלול]], [[חומר]] ו[[הערות]].",
            "[[פתיחת CAD]] פותח את [[Onshape]]; [[ייצוא STL]] / [[ייצוא Parasolid]] מורידים את הקבצים.",
            "כל מה שעובד בטבלת הבום עובד גם כאן: בחירה, העתקה והדבקה, מילוי, ביטול, מיון וסינון ב-[[▾]], הזזה והסתרה של עמודות.",
          ],
        },
        media: [
          m("wo-table.webp", "The parts table", "טבלת החלקים"),
          m("wo-table-2.webp", "Scrolled right: Comments, Links (one merged cell for a CNC job), Open CAD and the downloads", "גלילה הלאה: [[הערות]], [[קישורים]] (תא מאוחד אחד לעבודת CNC), [[פתיחת CAD]] וההורדות"),
        ],
      },
      {
        id: "rules",
        title: { en: "What changes by itself", he: "מה משתנה לבד" },
        points: {
          en: [
            "A finished Status sets Priority to Finished, and Priority Finished sets the finished Status. Un-finishing the Status sets Priority back to Medium; un-finishing the Priority sets Status back to In production (made) or To buy (bought).",
            "Setting the method to Outsourced or Purchased sets Status to Untracked.",
            "A line going from bought back to made: To buy becomes In Design, Finished becomes Finished.",
          ],
          he: [
            "[[סטטוס]] גמור קובע [[עדיפות]] ל[[הסתיים]], ו[[עדיפות]] [[הסתיים]] קובע [[סטטוס]] גמור. ביטול הגמר ב[[סטטוס]] מחזיר את [[עדיפות]] ל[[בינונית]]; ביטול הגמר ב[[עדיפות]] מחזיר את [[סטטוס]] ל[[בייצור]] (מיוצר) או [[לקנות]] (קנוי).",
            "קביעת השיטה ל[[מיקור חוץ]] או [[נקנה]] קובעת [[סטטוס]] ל[[לא למעקב]].",
            "שורה שעוברת מקנוי חזרה למיוצר: [[לקנות]] הופך ל[[בתיכון]], ו[[הסתיים]] ל[[הושלם]].",
          ],
        },
        media: [m("wo-status-clip.webm", "Clip: Hub body's Status → Finished; its Priority becomes Finished by itself", "סרטון: ה[[סטטוס]] של חלק ← [[הושלם]]; ה[[עדיפות]] שלו הופכת ל[[הסתיים]] לבד")],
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
            "בוחרים כמה שורות (לחיצה, ואז [[Shift]] או [[Ctrl]] עם לחיצה), קליק ימני בתוך הבחירה: [[קביעת סטטוס]] / [[קביעת שיטת ייצור]] / [[קביעת עדיפות ל־3 שנבחרו ▸]], ואז ערך.",
            "כל שורה שנבחרה שהערך נמצא ברשימה שלה מקבלת אותו; תאים נעולים מדולגים, והודעה אומרת כמה נקבעו וכמה דולגו. [[Ctrl+Z]] אחד מבטל הכול.",
            "[[הצגת נתוני החלק]] פותח את כרטיס החלק; על תא של תמונה או קובץ, [[פתיחת … ב־Google Drive]].",
          ],
        },
        media: [
          m("wo-bulk-clip.webm", "Clip: select three rows, right-click, Set Status → In production", "סרטון: בחירת שלוש שורות, קליק ימני, [[קביעת סטטוס]] ← [[בייצור]]"),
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
            "חלקים יכולים לחלוק ריצת [[CNC]] אחת כשכולם מפוליקרבונט או כולם מאלומיניום, ויש להם צלע משותפת של 10 מ״מ או פחות. הכרטיס [[איחוד ל־CNC]] (רק במחשב) מציע קבוצות: [[איחוד 3]].",
            "בחירה ידנית: קליק ימני על חלק ← [[בחירה לאיחוד ל־CNC]] (או, כשנבחרו כמה שורות, [[בחירת 3 החלקים שנבחרו]]), ואז [[איחוד הנבחרים (3)]]. אם אי אפשר לאחד, הכפתור מסביר למה (למשל [[המידות לא ידועות: פרסמו שוב את הבום מהתוסף]]).",
            "חלקים מאוחדים יושבים יחד וחולקים תא [[קישורים]] אחד, כמו תא ממוזג באקסל: שם שמים את הקישור ל-[[G-code]]. [[הוצאה מעבודת ה־CNC]] מוציא חלק.",
          ],
        },
        media: [
          m("wo-cnc.webp", "The CNC merge card: one merged job", "הכרטיס [[איחוד ל־CNC]]: עבודה מאוחדת אחת"),
          m("wo-menu-cnc.webp", "Right-click a part: Select for CNC merge", "קליק ימני על חלק: [[בחירה לאיחוד ל־CNC]]", true),
        ],
      },
      {
        id: "export",
        title: { en: "Export CSV, Export PDF, Copy list, all STLs / Parasolids", he: "[[ייצוא CSV]], [[ייצוא PDF]], [[העתקת הרשימה]], כל קובצי ה־STL / Parasolid" },
        points: {
          en: [
            "Export CSV saves the parts shown, with their columns in order, for Excel.",
            "The download icon in the Export STL column's header saves the STL of every line in the work order as one ZIP file; the one in the Export Parasolid header does the same with the Parasolids. When a line needs more than one, the file's name ends with its quantity, e.g. \"2714-2006 x8.stl\" (the same when you download one file here). Lines with no file are skipped, and a message says how many.",
            "Export PDF makes one compact document of the work order: its details (number, assembly, owner, dates, progress, comments), then the parts shown, one short row each with a small picture, all their work-order data and an empty Done box to tick by hand. No links or STL / Parasolid files. It opens the print window: choose Save as PDF.",
            "Copy list copies the parts shown as text (\"9901-1101 – Wheel fork ×1\" per line, with the work order's number and date) to paste in a message to a supplier or WhatsApp. It keeps the right order in Hebrew messages too.",
          ],
          he: [
            "[[ייצוא CSV]] שומר את החלקים שמוצגים, עם העמודות לפי הסדר, לאקסל.",
            "סמל ההורדה בכותרת העמודה [[ייצוא STL]] שומר את קובץ ה־STL של כל שורה בפקודת העבודה כקובץ ZIP אחד; זה שבכותרת [[ייצוא Parasolid]] עושה אותו דבר עם קובצי ה־Parasolid. כשצריך יותר מאחד מהשורה, שם הקובץ מסתיים בכמות שצריך (כך גם כשמורידים כאן קובץ אחד). שורות בלי קובץ מדלגים עליהן, והודעה אומרת כמה.",
            "[[ייצוא PDF]] מכין מסמך אחד ותמציתי של פקודת העבודה: הפרטים שלה (מספר, מכלול, אחראי, תאריכים, התקדמות, הערות), ואחריהם החלקים שמוצגים, שורה קצרה לכל אחד עם תמונה קטנה, כל הנתונים שלו בפקודה ותיבת [[בוצע]] ריקה לסימון ביד. בלי קישורים ובלי קובצי STL / Parasolid. הוא פותח את חלון ההדפסה: בוחרים לשמור כ-PDF.",
            "[[העתקת הרשימה]] מעתיק את החלקים שמוצגים כטקסט (מק״ט, שם וכמות בכל שורה, עם מספר הפקודה והתאריך) כדי להדביק בהודעה לספק או בוואטסאפ. הסדר נשמר נכון גם בהודעה בעברית.",
          ],
        },
      },
      {
        id: "delete",
        title: { en: "Deleting a work order", he: "מחיקת פקודת עבודה" },
        points: {
          en: [
            "Delete (red) asks first. The work order is hidden right away and the admin is asked to approve; until then the admin can bring it back.",
            "While it waits, an amber banner says so and nothing in it can be changed.",
          ],
          he: [
            "[[מחיקה]] (אדום) שואל קודם. הפקודה מוסתרת מיד והמנהל מתבקש לאשר; עד אז המנהל יכול להחזיר אותה.",
            "בזמן ההמתנה, פס כתום אומר זאת ואי אפשר לשנות בה כלום.",
          ],
        },
        media: [m("wo-delete.webp", "Delete asks first", "[[מחיקה]] שואל קודם", true)],
      },
      {
        id: "files",
        title: { en: "Files: G-code, pictures, drawings", he: "קבצים: ג׳י־קוד, תמונות, שרטוטים" },
        points: {
          en: [
            "Files (N) on a made part's line opens its files: G-code and pictures for this work order, and the part's drawings (PDF), which show on every work order with the part. Bought items have none.",
            "Add G-code, Add picture and Add drawing add a file (up to 20 MB), or drop files anywhere on the window: a PDF goes to the drawings, a picture to the pictures, anything else to the G-code.",
            "Each G-code file shows next to its picture, as in the CNC folder. Click a picture to open it full size. Download saves a file; nothing opens in a new tab, and drawings are download only.",
            "Each file says its state: Up to date; ⚠ Needs a decision (amber: the part changed since the file was made, so check before making anything with it; decide in Publish BOM, or replace it); Old. \"set by\" says who decided. An obsolete file disappears from the site.",
            "Replace swaps in a new file and keeps the old one as Old, or makes it Obsolete. A drawing is never obsolete: a newer one replaces it and it stays as Old. ⚠ Files (N) on the line means some files wait for a decision.",
            "The admin can make a G-code file or a picture obsolete: it disappears from the site and goes to Drive's trash.",
            "Process runs the production team's G-code processor on a G-code file. The result is saved as a new file (marked Processed) and the one processed becomes Old. A file is processed only once; if the processor refuses it, the message says why.",
          ],
          he: [
            "[[קבצים (3)]] בשורה של חלק מיוצר פותח את הקבצים שלו: ג׳י־קוד ותמונות של פקודת העבודה הזו, והשרטוטים (PDF) של החלק, שמופיעים בכל פקודת עבודה שיש בה אותו. לפריטים קנויים אין קבצים.",
            "[[הוספת ג׳י־קוד]], [[הוספת תמונה]] ו[[הוספת שרטוט]] מוסיפים קובץ (עד 20 מגה־בייט). אפשר גם לגרור קבצים לכל מקום בחלון: קובץ PDF נכנס לשרטוטים, תמונה לתמונות, וכל השאר לג׳י־קוד.",
            "כל קובץ ג׳י־קוד מופיע ליד התמונה שלו, כמו בתיקייה של המכונה. לחיצה על תמונה פותחת אותה בגודל מלא. [[הורדה]] שומר קובץ; שום דבר לא נפתח בלשונית חדשה, ושרטוטים אפשר רק להוריד.",
            "ליד כל קובץ כתוב המצב שלו: [[עדכני]]; [[⚠ ממתין להחלטה]] (בכתום: החלק השתנה מאז שהקובץ נוצר, אז בודקים לפני שמייצרים לפיו; מחליטים בפרסום הבום מהתוסף או מחליפים אותו); [[ישן]]. ״נקבע ע״י״ אומר מי החליט. קובץ שסומן כלא בתוקף נעלם מהאתר.",
            "[[החלפה]] מכניס קובץ חדש ומשאיר את הקודם כ[[ישן]], או מסמן אותו [[לא בתוקף]]. שרטוט אף פעם לא מסומן כלא בתוקף: שרטוט חדש מחליף אותו והוא נשאר כ[[ישן]]. [[⚠ קבצים (1)]] בשורה אומר שיש קבצים שממתינים להחלטה.",
            "המנהל יכול לסמן קובץ ג׳י־קוד או תמונה כלא בתוקף: הקובץ נעלם מהאתר ועובר לאשפה של הדרייב.",
            "[[עיבוד]] מריץ על קובץ ג׳י־קוד את מעבד הג׳י־קוד של צוות הייצור. התוצאה נשמרת כקובץ חדש (מסומן [[עבר עיבוד]]) והקובץ שעובד הופך ל[[ישן]]. מעבדים קובץ פעם אחת בלבד; אם המעבד לא מקבל אותו, ההודעה אומרת למה.",
          ],
        },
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
            "[[מסננים]] פותח את כרטיס המסננים; [[העתקת הרשימה]]; [[תצוגת כרטיסים]] / [[תצוגת טבלה]].",
            "בכרטיסים: תמונה, שם, מק״ט, מהדורה וכמות, עם רשימות [[סטטוס]] ו[[עדיפות]] שאפשר לשנות במקום. לחיצה על כרטיס פותחת את כרטיס החלק.",
          ],
        },
        media: [m("wo-phone.webp", "A work order on a phone: cards with Status and Priority", "פקודת עבודה בטלפון: כרטיסים עם [[סטטוס]] ו[[עדיפות]]", true)],
      },
    ],
  },
  // ---------------------------------------------------------------- 7
  {
    id: "parts",
    route: "/partSearch",
    title: { en: "Item Master and Part Portal", he: "קטלוג כללי וכרטיס החלק" },
    purpose: {
      en: "Find any part or sub-assembly the team makes, see its details, and fix them.",
      he: "מוצאים כל חלק או תת-מכלול שהקבוצה מייצרת, רואים את הפרטים ומתקנים אותם.",
    },
    topics: [
      {
        id: "search",
        title: { en: "Searching", he: "חיפוש" },
        points: {
          en: [
            "Search by name, catalog number, material, designer or vendor; matches are highlighted in yellow. Results: N counts them.",
            "Each card shows the picture, name, SUB-ASSEMBLY when it is one, and the catalog number (copy button on hover).",
            "View: Cards | Table above the results switches between cards and a table with the assembly page's columns (no quantity), here and on Standard Items. The choice is remembered in this browser.",
            "Click a part for its Part Portal; click a sub-assembly to open it. Bought items are on Standard Items.",
          ],
          he: [
            "מחפשים לפי שם, מק״ט, חומר, מתכנן או ספק; ההתאמות מסומנות בצהוב. [[תוצאות: 5]] סופר אותן.",
            "בכל כרטיס: תמונה, שם, [[תת-מכלול]] כשזה תת-מכלול, ומק״ט (כפתור העתקה במעבר עכבר).",
            "[[תצוגה:]] [[כרטיסים]] | [[טבלה]] מעל התוצאות עובר בין כרטיסים לטבלה עם העמודות של עמוד המכלול (בלי כמות), כאן וגם בפריטים סטנדרטיים. הבחירה נשמרת בדפדפן הזה.",
            "לחיצה על חלק פותחת את כרטיס החלק; לחיצה על תת-מכלול פותחת אותו. פריטים קנויים נמצאים ב[[פריטים סטנדרטיים]].",
          ],
        },
        media: [
          m("part-search.webp", "Searching for \"plate\": matches highlighted", "חיפוש: ההתאמות מסומנות"),
          m("part-search-clip.webm", "Clip: search for \"plate\", then open Top plate's card", "סרטון: חיפוש ופתיחת הכרטיס של אחד החלקים"),
        ],
      },
      {
        id: "portal",
        title: { en: "The Part Portal card", he: "כרטיס החלק" },
        points: {
          en: [
            "It opens from the Item Master, Standard items, an assembly and a work order, and its address can be shared (Copy link). Close it with ✕ Close, Esc or a click outside.",
            "Signed in, you can change Price ($) and Comments & Notes (on bought items too), then Save part (or Enter). It shows Saving…, then Saved ✓ and the new revision.",
            "Everything else is shown only: name, catalog number, designer and material come from Onshape and the extension; Revision is raised by the server on each change; Mass (g) comes from Onshape. Signed out, everything is read-only and a note says why.",
            "Open Onshape, Download STL and Download Parasolid work without signing in (right-click the downloads or the picture for Google Drive).",
            "View Linked Assembly goes to the assembly that uses this part; with several, it lists them to pick from.",
          ],
          he: [
            "הוא נפתח מהקטלוג הכללי, מפריטים סטנדרטיים, ממכלול ומפקודת עבודה, ואפשר לשלוח את הכתובת שלו ([[העתקת קישור]]). סוגרים עם [[✕ סגירה]], ‏[[Esc]] או לחיצה בחוץ.",
            "אחרי התחברות אפשר לשנות [[מחיר ($)]] ו[[הערות]] (גם בפריטים קנויים), ואז [[שמירת החלק]] (או [[Enter]]). מוצג [[שומר…]], ואז [[נשמר ✓]] והמהדורה החדשה.",
            "כל השאר מוצג בלבד: שם, מק״ט, מתכנן וחומר מגיעים מ-[[Onshape]] ומהתוסף; [[מהדורה]] עולה בשרת בכל שינוי; [[מסה (גרם)]] מגיעה מ-[[Onshape]]. בלי התחברות הכול לקריאה בלבד והודעה מסבירה למה.",
            "[[פתיחה ב־Onshape]], [[הורדת STL]] ו[[הורדת Parasolid]] עובדים גם בלי התחברות (קליק ימני על ההורדות או על התמונה ל-[[Google Drive]]).",
            "[[הצגת המכלול המקושר]] עובר למכלול שבו החלק מופיע; כשיש כמה, מוצגת רשימה לבחירה.",
          ],
        },
        media: [m("part-portal.webp", "A Part Portal card, signed in: Price and Comments can be changed", "כרטיס החלק אחרי התחברות: אפשר לשנות מחיר והערות")],
      },
    ],
  },
  // ---------------------------------------------------------------- 8
  {
    id: "standard-parts",
    route: "/standardParts",
    title: { en: "Standard items", he: "פריטים סטנדרטיים" },
    purpose: {
      en: "Bought items saved by Publish BOM: part type Standard (Onshape's library, set by the extension) or Purchased (picked in the extension), plus bought sub-assemblies.",
      he: "פריטים קנויים שנשמרו ב[[פרסום בום]]: [[פריט סטנדרטי]] מהספרייה של [[Onshape]] (נקבע בתוסף) או [[פריט קנוי]] שנבחר בתוסף, וגם תתי-מכלולים קנויים.",
    },
    topics: [
      {
        id: "list",
        title: { en: "Searching and opening", he: "חיפוש ופתיחה" },
        points: {
          en: [
            "Search the same way as in the Item Master (the two boxes keep their own text).",
            "A part opens its Part Portal: as everywhere, only its price and comments can be changed; downloads, Copy link and View Linked Assembly work. A bought sub-assembly opens its assembly page.",
          ],
          he: [
            "מחפשים בדיוק כמו בקטלוג הכללי (לכל תיבה הטקסט שלה).",
            "חלק פותח את כרטיס החלק: כמו בכל מקום, אפשר לשנות רק מחיר והערות; ההורדות, [[העתקת קישור]] ו[[הצגת המכלול המקושר]] עובדים. תת-מכלול קנוי פותח את עמוד המכלול שלו.",
          ],
        },
        media: [
          m("standard-parts.webp", "The standard items list", "רשימת הפריטים הסטנדרטיים"),
          m("standard-portal.webp", "A bought item's card", "הכרטיס של פריט קנוי"),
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
            "Open it from the version next to Demacia PIM in the top bar (the extension's version opens its own tab).",
            "Website and Extension tabs. One card per version, newest first; the newest three are open and marked Latest on top, older ones are folded.",
            "The Extension tab can also show the next version, planned but not released yet.",
          ],
          he: [
            "פותחים מהגרסה שליד [[Demacia PIM]] בסרגל העליון (גרסת התוסף פותחת את הלשונית שלו).",
            "לשוניות [[אתר]] ו[[תוסף]]. כרטיס לכל גרסה, מהחדשה לישנה; שלוש החדשות פתוחות והעליונה מסומנת [[האחרונה]], הישנות מקופלות.",
            "בלשונית [[תוסף]] יכולה להופיע גם הגרסה הבאה, מתוכננת ועוד לא שוחררה.",
          ],
        },
        media: [
          m("whats-new.webp", "What's new: the website's versions", "מה חדש: הגרסאות של האתר"),
          m("whats-new-ext.webp", "The Extension tab", "הלשונית [[תוסף]]"),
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
      en: "Problems in the saved parts and assemblies. Errors are data the app should never have saved; warnings are data the team should fix. Signed-in members only (Data Health in the sidebar).",
      he: "בעיות בחלקים ובמכלולים השמורים. שגיאות הן נתונים שהאפליקציה לא הייתה אמורה לשמור; אזהרות הן נתונים שהקבוצה צריכה לתקן. רק לחברי הקבוצה שמחוברים ([[תקינות הנתונים]] בתפריט הצד).",
    },
    topics: [
      {
        id: "problems",
        title: { en: "Finding and fixing problems", he: "מציאה ותיקון של בעיות" },
        points: {
          en: [
            "The chips at the top count each problem type (red ✖ errors, amber ⚠ warnings); click one to jump to its section.",
            "Each section (▾ / ▸) lists the records: a part opens its Part Portal, a sub-assembly its page; Onshape ↗ opens it in Onshape; \"in:\" shows the assemblies that use it.",
            "Filter by name, catalog number or assembly. Refresh checks again.",
            "Fix each problem in Onshape and publish again from the extension.",
          ],
          he: [
            "התוויות למעלה סופרות כל סוג בעיה (שגיאות באדום ✖, אזהרות בכתום ⚠); לחיצה על אחת קופצת לקטע שלה.",
            "כל קטע ([[▾]] / [[▸]]) מציג את הרשומות: חלק פותח את כרטיס החלק, תת-מכלול את העמוד שלו; [[Onshape ↗]] פותח ב-[[Onshape]]; [[בשימוש ב:]] מציג את המכלולים שמשתמשים בו.",
            "מסננים לפי שם, מק״ט או מכלול. [[רענון]] בודק שוב.",
            "מתקנים כל בעיה ב-[[Onshape]] ומפרסמים שוב מהתוסף.",
          ],
        },
        media: [m("health.webp", "The data health page with one error and one warning", "עמוד בריאות הנתונים עם שגיאה אחת ואזהרה אחת")],
      },
    ],
  },
];
