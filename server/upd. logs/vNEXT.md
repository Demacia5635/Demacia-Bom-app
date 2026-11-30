# Server: next version

**Unreleased.** On branch `fix/serv`, not on `MASTER` yet.

## New

- **Stoppable publish: staging.** The extension can upload a publish's new files into a temporary folder (`<type folder>/_staging/<publish id>`) and save nothing else until the end. (`b8108ed`, `76cd0d4`)
  - **Finish** moves the staged files into their type folder (same Drive IDs, so links stay valid) and removes the empty staging folders; the post-publish sort then files them into assembly folders as usual.
  - **Stop** moves the staged files to the Drive trash. A file a record already uses is moved out instead, never trashed. It's recorded in the activity feed and the Change Log.
  - Leftover staging folders older than 6 hours (a panel closed mid-publish) are swept when the server starts and every hour, with the same safety check.
  - Both actions are safe to repeat. `#/files` doesn't list staged files as unused.

## Not tested yet

- Against the real Google Drive (tested with a stand-in Drive).
