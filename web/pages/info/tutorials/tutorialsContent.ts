/**
 * The Tutorials page's text: an introduction, then one section per non-admin
 * page of the website and four for the extension panel, every feature of each
 * (listed from the code), in English and Hebrew.
 */

import type { Language } from "../../../../shared/i18n/language";
import { EXT_SECTIONS } from "./extSections";
import { SITE_SECTIONS } from "./siteSections";
import type { TutorialSection } from "./tutorialTypes";

export type { TutorialMedia, TutorialSection, TutorialTopic } from "./tutorialTypes";

export const INTRO: Record<Language, { title: string; text: string }> = {
  en: {
    title: "Tutorials",
    text: "How to use each page of the BOM website, and the Chrome extension's panel in Onshape. The website shows what the team published from Onshape with the extension: assemblies (BOMs), their parts, and the work orders made from them. Click a picture to see it full size.",
  },
  he: {
    title: "מדריכים",
    text: "איך משתמשים בכל עמוד באתר ה-[[BOM]], ובחלונית של התוסף לכרום בתוך [[Onshape]]. האתר מציג את מה שהצוות פרסם מ-[[Onshape]] דרך התוסף: הרכבות ([[BOM]]), החלקים שלהן, והזמנות העבודה שנוצרו מהן. לחיצה על תמונה מציגה אותה בגודל מלא.",
  },
};

export const SECTIONS: TutorialSection[] = [...SITE_SECTIONS, ...EXT_SECTIONS];
