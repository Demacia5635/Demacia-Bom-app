// The server's one Google Drive client, shared by the Drive routes and the
// folder sorting (services/drive/driveOrganizer.ts).
import { OAuth2Client } from "google-auth-library";
import { google as googleConfig } from "../../config";
import { createGoogleDriveService } from "./driveService";

const auth = new OAuth2Client(
  googleConfig.clientId,
  googleConfig.clientSecret,
  googleConfig.redirectUri,
);
auth.setCredentials({
  refresh_token: googleConfig.refreshToken,
});

export const drive = createGoogleDriveService(auth);
