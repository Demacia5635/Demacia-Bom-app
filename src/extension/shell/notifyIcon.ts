/**
 * The icon for the shell's notifications ("Publish done"): the website's
 * logo drawn as a PNG (chrome.notifications doesn't take SVG, and the
 * extension ships no PNG icons). Made once, on first use.
 */
import logoUrl from "../../../public/favicon.svg?url";

let icon: Promise<string> | null = null;

export function notificationIcon(): Promise<string> {
  icon ??= new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      canvas.getContext("2d")?.drawImage(img, 0, 0, 128, 128);
      resolve(canvas.toDataURL("image/png"));
    };
    // Without the logo a 1-pixel image still shows the notification.
    img.onerror = () => resolve("data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=");
    img.src = logoUrl;
  });
  return icon;
}
