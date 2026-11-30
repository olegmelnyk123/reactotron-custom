// Single source of truth for this fork's release version.
//
// It drives two things, so keep it in lockstep with the `productName` /
// `artifactName` in apps/reactotron-app/package.json on every release:
//   1. the storage-version stamp (a bump wipes persisted renderer state), and
//   2. the Home tab's update check (compared against the latest GitHub release).
export const APP_VERSION = "1.10"

// Where releases live. The update check reads the latest tag from the API; the
// banner links a human to the releases page.
export const RELEASES_URL = "https://github.com/olegmelnyk123/reactotron-custom/releases"
export const LATEST_RELEASE_API =
  "https://api.github.com/repos/olegmelnyk123/reactotron-custom/releases/latest"
