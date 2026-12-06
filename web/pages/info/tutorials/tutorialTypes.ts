/**
 * The shape of the Tutorials page's text (tutorialsContent.ts and the
 * section files). In Hebrew text, [[...]] marks English words, catalog
 * numbers and button labels: they're shown in their own left-to-right island
 * (<bdi>), so they don't scramble the line.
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
