import { useEffect, useState } from "react";
import {
  fetchOnshapeImage,
  getOnshapeImageCache,
  imageBlobFromResponse,
  isOnshapeApiUrl,
  publicDriveImageUrl,
} from "../util/parts/images";
import { isDataImage } from "../util/parts/imageSources";
import { describeError } from "../util/api/friendlyError";
import { strings } from "./components.strings";

/** A failed Onshape picture's status (the bridge's failures arrive as 503, the shell's rate limit as 429). */
class OnshapeImageError extends Error {
  readonly status: number;
  constructor(status: number, statusText: string) {
    super(`Onshape or the extension answered ${status}${statusText ? ` ${statusText}` : ""}`);
    this.name = "OnshapeImageError";
    this.status = status;
  }
}

/** Why a picture failed, in plain words, for its tooltip: Onshape busy or unreachable is expected; anything else isn't. */
function pictureFailure(err: unknown): string {
  const status = err instanceof OnshapeImageError ? err.status : undefined;
  if (status === 429) return strings.t("onshapeBusy");
  if (status === 0 || status === 503) return strings.t("onshapeUnreachable");
  // The panel's address holds Onshape IDs: no page in the technical line.
  const d = describeError(err, "Loading a picture", { page: "" });
  return d.detail ? `${d.message}
${d.detail}` : d.message;
}
import { driveFileAttrs, driveFileIdFromSrc } from "../util/parts/driveLinks";

interface AuthenticatedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
}

/**
 * Shows a record's image. Only three kinds load (security review L9):
 * - a saved image on our server (/api/drive/file/id/:id): a plain <img>;
 * - an inline data:image/(png|jpeg|gif|webp);
 * - in the Chrome extension, an Onshape API image, with the browser's Onshape
 *   session, shown through an in-memory object URL (URL.createObjectURL)
 *   released when the image goes away.
 * Anything else (another host, a path) shows "No image" and is never fetched;
 * our client secret is never sent with an image.
 */
export function AuthenticatedImage({ src, alt, className, ...props }: AuthenticatedImageProps) {
  const t = strings.useT();
  // Both kept with the src they belong to, so a new src never shows the previous
  // image (its object URL is revoked by the cleanup below) or its failure.
  const [loaded, setLoaded] = useState<{ src: string; url: string } | null>(null);
  const [failed, setFailed] = useState<{ src: string; why: string } | null>(null);
  const error = failed?.src === src;
  const setFailedSrc = (s: string, why = "") => setFailed({ src: s, why });
  // Inline images need no fetching.
  const isInline = isDataImage(src);
  const imageSrc = isInline ? src : loaded?.src === src ? loaded.url : null;

  // Saved images (Google Drive, via our server) are public to read: a plain
  // <img> lets the browser cache them (the server sends Cache-Control) and
  // load only the ones scrolled into view.
  const publicUrl = publicDriveImageUrl(src);
  // Onshape API images (Chrome extension only) use the browser's Onshape
  // session; nothing else is fetched.
  const isOnshape = !publicUrl && isOnshapeApiUrl(src);

  useEffect(() => {
    if (!isOnshape) return;

    let isMounted = true;
    let objectUrl: string | null = null;

    const getPicture = async () => {
      const imageCache = getOnshapeImageCache();
      try {
        // An Onshape image stored earlier is reused while its model is unchanged.
        if (imageCache) {
          const stored = await imageCache.get(src);
          if (stored) {
            if (!isMounted) return;
            objectUrl = URL.createObjectURL(stored);
            setLoaded({ src, url: objectUrl });
            return;
          }
        }

        const res = await fetchOnshapeImage(src, () => isMounted);
        if (!res) return; // went away while waiting its turn

        if (!res.ok) throw new OnshapeImageError(res.status, res.statusText);

        const blob = await imageBlobFromResponse(res);

        // Storing is only a speed-up: a full or blocked cache mustn't break the image.
        if (imageCache) imageCache.put(src, blob).catch(() => undefined);
        if (!isMounted) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ src, url: objectUrl });
      } catch (err) {
        // Why, on hover and in the console (6.1.0: every Part Studio picture failed, cause unseen).
        console.warn("[image] couldn't load", src, (err as Error)?.message || String(err));
        if (isMounted) setFailedSrc(src, pictureFailure(err));
      }
    };

    getPicture();

    return () => {
      isMounted = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, isOnshape]);

  // No saved image for this record (rather than "Loading..." forever), or one
  // that isn't ours to load.
  if (!src || (!publicUrl && !isInline && !isOnshape)) {
    return <span className="text-zinc-600 text-sm">{t("noImage")}</span>;
  }

  if (publicUrl) {
    return error ? (
      // Still in Drive, so it can still be opened there.
      <span className="text-zinc-600 text-sm" {...driveFileAttrs(driveFileIdFromSrc(src), "image")}>{t("imageFailed")}</span>
    ) : (
      <img
        src={publicUrl}
        alt={alt}
        className={className}
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(src)}
        // Right-click: "Open image in Google Drive" (DriveFileMenu).
        {...driveFileAttrs(driveFileIdFromSrc(src), "image")}
        {...props}
      />
    );
  }

  if (error) {
    return (
      <span className="text-zinc-600 text-sm" title={failed?.why || undefined}>
        {t("imageFailed")}
      </span>
    );
  }

  if (!imageSrc) {
    return <span className="text-zinc-600 text-sm">{t("loading")}</span>;
  }

  return <img src={imageSrc} alt={alt} className={className} {...props} />;
}
