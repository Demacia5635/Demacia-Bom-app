import { useEffect, useState } from "react";
import {
  fetchOnshapeImage,
  getOnshapeImageCache,
  imageBlobFromResponse,
  isOnshapeApiUrl,
  publicDriveImageUrl,
} from "../util/parts/images";
import { isDataImage } from "../util/parts/imageSources";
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

        if (!res.ok) throw new Error(`Onshape or the extension answered ${res.status}${res.statusText ? ` ${res.statusText}` : ""}`);

        const blob = await imageBlobFromResponse(res);

        // Storing is only a speed-up: a full or blocked cache mustn't break the image.
        if (imageCache) imageCache.put(src, blob).catch(() => undefined);
        if (!isMounted) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ src, url: objectUrl });
      } catch (err) {
        // Why, on hover and in the console (6.1.0: every Part Studio picture failed, cause unseen).
        const why = (err as Error)?.message || String(err);
        console.warn("[image] couldn't load", src, why);
        if (isMounted) setFailedSrc(src, why);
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
    return <span className="text-zinc-600 text-sm">No image</span>;
  }

  if (publicUrl) {
    return error ? (
      // Still in Drive, so it can still be opened there.
      <span className="text-zinc-600 text-sm" {...driveFileAttrs(driveFileIdFromSrc(src), "image")}>Image Load Failed</span>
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
      <span className="text-zinc-600 text-sm" title={failed?.why ? `Couldn't load the picture: ${failed.why}` : undefined}>
        Image Load Failed
      </span>
    );
  }

  if (!imageSrc) {
    return <span className="text-zinc-600 text-sm">Loading...</span>;
  }

  return <img src={imageSrc} alt={alt} className={className} {...props} />;
}
