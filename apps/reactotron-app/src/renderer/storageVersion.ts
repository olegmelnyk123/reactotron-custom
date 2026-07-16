// Persisted renderer state (deep link inputs, FCM fields, timeline filters,
// subscriptions, hidden commands, theme) lives in localStorage. The custom
// build's Electron userData directory is a CONSTANT ("Reactotron"), so
// localStorage SURVIVES version upgrades and reinstalls. That means a single bad
// saved value — e.g. a deep link that wedges a screen — keeps re-triggering on
// every launch, even after the code bug is fixed, because the poison value is
// still on disk.
//
// To break that trap, we stamp localStorage with a storage version and wipe
// everything whenever it changes. Bump STORAGE_VERSION on each release (or any
// time a persisted value could put the app in a stuck/broken state) so the next
// launch starts from a clean slate. A genuinely fresh install has no stamp, so
// it is treated as a reset too (clears nothing, just records the version).
import { APP_VERSION } from "./version"

const STORAGE_VERSION_KEY = "reactotron.storageVersion"
// Tied to the release version so every release starts from clean storage.
const STORAGE_VERSION = APP_VERSION

export function resetStorageOnVersionChange(): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return
    const stamped = window.localStorage.getItem(STORAGE_VERSION_KEY)
    if (stamped === STORAGE_VERSION) return
    // New version (or fresh install): drop all persisted state, then re-stamp so
    // this only happens once per version.
    window.localStorage.clear()
    window.localStorage.setItem(STORAGE_VERSION_KEY, STORAGE_VERSION)
  } catch {
    // Never let storage housekeeping break app startup.
  }
}
