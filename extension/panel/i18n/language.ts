/**
 * The panel's one way in to the language setting (Web's shared/i18n/language.ts:
 * the website and the hosted panel share the stored choice, same origin).
 */
export { applyLanguage, createTranslator, fillIn, getLanguage, isRtl, localeOf, rememberEnglish, setLanguage, subscribeLanguage, toEnglish, useLanguage, type Language } from "../../../shared/i18n/language";
