import { useGoogleUser } from "../../../signIn/googleUser";
import { PANEL_BUILD, PANEL_VERSION, versionLine } from "../../../app/panelUpdate";
import type { usePanelThemeSetting } from "../../../app/theme";
import ThemePicker from "../../../../../shared/theme/ThemePicker";
import { openExternal } from "../../../../../shared/util/misc/openExternal";
import { DOWNLOADS_URL, useUpdateAvailable } from "../../load/latestVersion";
import { describeAge } from "../../load/treeCache";
import { useNow } from "../../hooks/useNow";
import { SHORTCUTS } from "../../hooks/shortcuts";
import ServerStatusBadge from "./ServerStatusBadge";
import { localeOf, useLanguage } from "../../../i18n/language";
import { counted } from "../../../i18n/texts";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import type { ServerStatus } from "../../hooks/useServerStatus";

/**
 * The top of the panel: the assembly's name, description and status notes,
 * the theme picker, and the Refresh BOM / Publish BOM buttons.
 */
export default function BomHeader({
  displayName,
  description,
  rootIsPublished,
  websiteUrl,
  loadedAt,
  onshapeChanged,
  serverStatus,
  onCheckServer,
  topProblem,
  topNumber,
  theme,
  busy,
  publishLocked = false,
  loading,
  publishing,
  hasRows,
  pendingEditCount,
  onRefresh,
  onPublish,
  onShowShortcuts,
}: {
  displayName: string;
  description: string | undefined;
  rootIsPublished: boolean;
  /** The assembly's page on the website, once it is saved there. */
  websiteUrl: string | null;
  /** When the tree on screen was read from Onshape; null while loading. */
  loadedAt: number | null;
  /** The assembly changed in Onshape since it was loaded. */
  onshapeChanged: boolean;
  serverStatus: ServerStatus;
  onCheckServer: () => void;
  /** Why the top assembly's catalog number would stop a work order, if it would. */
  topProblem: string | undefined;
  topNumber: string;
  theme: ReturnType<typeof usePanelThemeSetting>;
  /** Loading, publishing or loading a sub-tree: both buttons are off. */
  busy: boolean;
  /** The server is being updated / waking up (the panel's banner): Publish is off until it's back. */
  publishLocked?: boolean;
  loading: boolean;
  publishing: boolean;
  hasRows: boolean;
  pendingEditCount: number;
  onRefresh: () => void;
  onPublish: () => void;
  onShowShortcuts: () => void;
}) {
  const now = useNow(30_000);
  /** A newer extension version is in the team's Drive folder (latestVersion.ts). */
  const update = useUpdateAvailable();
  /** Signed in with Google (the extension's panel): its Sign out. */
  const googleUser = useGoogleUser();
  useLanguage();
  return (
    <div className="assembly-bom-header flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 border-b border-zinc-200 dark:border-zinc-800 pb-4">
      <div>
        <h1 className="assembly-bom-title text-2xl font-bold" title={PANEL_BUILD ? t("hdrBuild", { version: PANEL_VERSION ? `${PANEL_VERSION} · ` : "", build: PANEL_BUILD }) : undefined}>
          <bdi>{displayName}</bdi>
          <ServerStatusBadge status={serverStatus} onCheck={onCheckServer} />
          {update && (
            <a
              href={DOWNLOADS_URL}
              className="assembly-bom-update-tag ms-2 align-middle rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-blue-500"
              title={t("updateTitle", { current: update.current, latest: update.latest })}
              onClick={(e) => {
                e.preventDefault();
                openExternal(DOWNLOADS_URL);
              }}
            >
              {t("updateAvailable", { latest: update.latest })}
            </a>
          )}
        </h1>
        {description && (
          <p className="assembly-bom-subtitle text-zinc-500 text-sm mt-1">
            <bdi>{description}</bdi>
          </p>
        )}
        {versionLine() && <p className="assembly-bom-version text-xs text-zinc-500 mt-1">{versionLine()}</p>}
        {loadedAt !== null && (
          <p className="assembly-bom-loaded-at text-xs text-zinc-500 mt-1" title={new Date(loadedAt).toLocaleString(localeOf())}>
            {t("loadedFrom", { age: describeAge(loadedAt, now) })}
          </p>
        )}
        {onshapeChanged && (
          <p className="assembly-bom-onshape-changed text-xs mt-1 text-amber-400" role="status">
            {t("onshapeChanged")}{" "}
            <button
              type="button"
              className="underline hover:no-underline"
              onClick={onRefresh}
              disabled={busy}
              title={t("reloadTitle", { key: SHORTCUTS.refresh })}
            >
              {t("refreshBom")}
            </button>
          </p>
        )}
        {!rootIsPublished && (
          <p className="assembly-bom-unpublished-hint text-xs text-blue-500 mt-1 italic">
            {t("unpublishedHint")}
          </p>
        )}
        {websiteUrl && (
          <p className="text-xs mt-1">
            <a
              href={websiteUrl}
              className="assembly-bom-website-link text-blue-500 hover:underline"
              onClick={(e) => {
                e.preventDefault();
                openExternal(websiteUrl);
              }}
              title={t("websiteTitle")}
            >
              {t("openWebsite")}
            </a>
          </p>
        )}
        {topProblem && (
          <p className="assembly-bom-top-problem text-xs mt-1" title={t("topProblemTitle")}>
            ⚠ {topNumber ? t("topProblemNumber", { number: topNumber }) : ""}
            {topProblem}
          </p>
        )}
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onShowShortcuts}
          aria-label={t("keysLabel")}
          title={t("keysTitle", { key: SHORTCUTS.help })}
          className="p-1.5 rounded-md text-sm text-zinc-400 hover:text-zinc-100 whitespace-nowrap"
        >
          {t("keysButton")}
        </button>
        {googleUser && (
          <button
            type="button"
            onClick={googleUser.signOut}
            title={t("signOutTitle", { email: googleUser.user.email })}
            className="p-1.5 rounded-md text-sm text-zinc-400 hover:text-zinc-100 whitespace-nowrap"
          >
            {t("signOut")}
          </button>
        )}
        {theme && (
          // The website's picker too (shared/theme): a palette button with the theme circles.
          <ThemePicker
            value={theme.theme}
            onChange={theme.choose}
            buttonClassName="p-1.5 rounded-md text-sm whitespace-nowrap text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          />
        )}
        <button
          type="button"
          className="publish-btn-primary shadow-md"
          onClick={onRefresh}
          disabled={busy}
          title={t("refreshTitle", { key: SHORTCUTS.refresh })}
        >
          {loading ? t("refreshing") : t("refreshBom")}
        </button>

        <button
          type="button"
          className="publish-btn-primary shadow-md"
          onClick={onPublish}
          disabled={busy || !hasRows || publishLocked}
          title={
            publishLocked
              ? t("publishLockedTitle")
              : t("publishTitle", { key: SHORTCUTS.publish })
          }
        >
          {publishing
            ? t("publishing")
            : pendingEditCount > 0
            ? counted(t, pendingEditCount, "publishBomChangesOne", "publishBomChangesMany")
            : t("publishBom")}
        </button>
      </div>
    </div>
  );
}
