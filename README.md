# Reactotron Custom

A personal fork of **[Reactotron](https://github.com/infinitered/reactotron)** by
[Infinite Red](https://infinite.red) — the desktop debugger for React and React Native apps —
adapted with extra tooling for a specific React Native workflow.

> This is an unofficial fork. For the real thing, docs, and support, go to the original repo:
> **https://github.com/infinitered/reactotron**. All credit for Reactotron goes to Infinite Red
> and its contributors.

This README only covers **what differs from upstream**. Everything else works exactly as documented
in the [official docs](https://docs.infinite.red/reactotron/).

---

## Added

**Per-logger tabs** — dedicated sidebar tabs that scope the timeline to one stream, each with its
own search and clear:
- **Network** 🌐 — API requests/responses only.
- **MobX Actions** 🗄️ — named MobX actions.
- **Analytics** 📈 — analytics events.

**State → Stores browser** — a new State tab that lists every MobX store from a one-shot snapshot.
Stores are collapsed by default; **expanding a store subscribes it live, collapsing pauses it**.
Streaming only happens while the tab is open, so the app no longer re-serializes its whole store
graph on every mutation — a large dev-runtime performance win over subscribing the root.

**Analytics debug toggle (sidebar)** — a vertical switch next to the Analytics tab that flips the
app's `analytics_debug` flag live via a registered custom command.

**Custom Commands → Hidden tab** — hide/unhide registered custom commands so the list stays focused;
the analytics-debug command is hidden by default (it lives in the sidebar toggle instead).

**Timeline → Hide Warnings filter** — a checkbox in the timeline filter modal (under Informational),
off by default, to drop `warn`-level logs.

**Tools → FCM Sender** — send a test FCM v1 push notification to a single device token, authenticated
with your local `gcloud` Application Default Credentials (handled in the main process; guards against
broadcast targets).

**Tools → Deep Link** — open a deep link on a booted iOS simulator (`simctl`) or a connected Android
emulator/device (`adb`) via `npx uri-scheme`. Includes a configurable URL template, screen-name
substitution, URL validation, and a **QR code** of the resolved link to open it on a physical iPhone
(which `simctl` can't drive).

**Storage reset on version change** — persisted renderer state is wiped on a version bump / fresh
install, so a bad saved value can no longer keep the app stuck in a broken state across launches.

## Removed / changed

- **Removed** the React Native image-overlay / storybook tab from the sidebar.
- **Moved** "Hide Warnings" from a timeline header button into the filter modal checkbox above.
- **State subscriptions no longer default to the whole store root** — nothing streams until you
  expand a store, and the MobX action logger is batched and capped to bound cost.
- **Build is macOS Apple Silicon (arm64) only, unsigned/ad-hoc.** First launch needs a one-time
  quarantine clear (see below).

## Install (macOS, Apple Silicon)

Grab the latest `reactotron_custom_<version>-arm64.dmg` from the
[Releases](https://github.com/olegmelnyk123/reactotron-custom/releases) page, then:

1. Open the DMG and drag the app to Applications.
2. It's unsigned, so Gatekeeper blocks the first launch. Clear quarantine once, then open normally:

   ```bash
   xattr -cr /Applications/reactotron_custom_<version>.app
   ```

## Setup in your app

Identical to upstream — see the official
[React Native](https://docs.infinite.red/reactotron/quick-start/react-native/) /
[React](https://docs.infinite.red/reactotron/quick-start/react-js/) quick-start guides.

## Credits

Reactotron is created and maintained by [Infinite Red](https://infinite.red) and 70+ contributors.
This fork only layers project-specific tooling on top of their work.
