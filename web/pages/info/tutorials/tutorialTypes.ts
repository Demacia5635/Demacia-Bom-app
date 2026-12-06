/**
 * The shape of the Tutorials page's text (tutorialsContent.ts and the
 * section files). [[...]] marks a button, column or status name exactly as
 * the page shows it in that language (Hebrew in the Hebrew text), a key or a
 * product name: shown in its own direction (<bdi dir="auto">), so it doesn't
 * scramble the line. The Hebrew text is all Hebrew except the names the
 * Hebrew site keeps in English (tests/web/pages/info/tutorials/hebrewOnly.test.ts).
 */

import type { Language as Lang } from "../../../../shared/i18n/language";

export interface TutorialMedia {
  /** File under public/tutorials/ (webp, or a short silent webm clip). */
  file: string;
  alt: Record<Lang, string>;
  /** A tall or small picture (the extension panel, a menu): shown half width, two side by side. */
  narrow?: boolean;
}

/** One feature (or a few close ones) of a page: what it does and how to use it. */
export interface TutorialTopic {
  id: string;
  title: Record<Lang, string>;
  points: Record<Lang, string[]>;
  media?: TutorialMedia[];
}

export interface TutorialSection {
  id: string;
  /** Where the page is (shown as a link); none for the extension or pages with an id in the address. */
  route?: string;
  title: Record<Lang, string>;
  /** What the page is for: one or two short sentences. */
  purpose: Record<Lang, string>;
  /** Every feature of the page, in the order they appear on it. */
  topics: TutorialTopic[];
}
