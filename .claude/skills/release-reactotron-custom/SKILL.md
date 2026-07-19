---
name: release-reactotron-custom
description: >-
  Cut a new macOS (Apple Silicon / arm64) release of the custom Reactotron desktop fork
  at github.com/olegmelnyk123/reactotron-custom — clean old build artifacts, bump the version,
  commit, build the ad-hoc-signed DMG, and publish a GitHub release. Use this whenever the user
  asks to "release", "cut a release", "publish", "ship", "make a new build/DMG", "bump the version",
  or "create a release" for reactotron-custom (the forked Reactotron / reactotron-app Electron
  desktop app), even if they don't name every step. Also use when they mention releasing the custom
  Reactotron, a new reactotron_custom_X.Y build, or pushing a Reactotron desktop DMG to GitHub
  releases. This encodes the fork-specific gotchas (gh defaulting to the upstream repo, stale-lineage
  tags, unsigned/xattr install, localStorage carryover) so a release doesn't leak internal history,
  land on the wrong repo, or ship users a poison persisted value.
---

# Release reactotron-custom

Publishes a new arm64 macOS DMG of the forked Reactotron desktop app to the **fork's** GitHub
releases. The workflow is short but has sharp edges that have burned this release before — read
"Gotchas" before running.

## Repo facts

- **Fork (release target):** `olegmelnyk123/reactotron-custom` — origin remote.
- **Upstream (never release here):** `infinitered/reactotron` — the `upstream` remote.
- **App package:** `apps/reactotron-app`. Its `package.json` `"build"` block holds `productName`
  and `artifactName`, both carrying the version (e.g. `reactotron_custom_1.3`). The installed app
  name and the DMG filename come from these.
- **Build output:** `apps/reactotron-app/release/reactotron_custom_<ver>-arm64.dmg`.
- **Build is unsigned / ad-hoc** (no Apple Developer ID). First launch needs a one-time
  `xattr -cr` — always include that in the release notes.

## Gotchas (the reason this skill exists)

1. **`gh` defaults to the UPSTREAM repo.** In this clone `gh` resolves to `infinitered/reactotron`
   (no write access) and fails with a misleading "workflow scope may be required". ALWAYS pass
   `--repo olegmelnyk123/reactotron-custom` to every `gh release` command.
2. **`gh release create` tags the wrong commit — `--target` does NOT reliably fix it.** A plain
   `gh release create vX` once tagged a pre-scrub commit still containing scrubbed internal URLs,
   leaking them publicly even though `master` was clean. Passing `--target <sha>` is *not* enough
   either: on v1.8 the release's `target_commitish` reported the right sha while the actual tag ref
   pointed at the previous commit, so the tagged source did not contain the released feature.
   **Create and push the tag yourself, verify it equals master, then publish against that existing
   tag** (step 6). gh cannot re-resolve a tag that already exists.
3. **Working directory drifts between Bash calls.** `cd` inside one command does not reliably carry
   to the next, and a drifted cwd makes `gh` hit the wrong repo or "no matches" on the DMG path.
   Use absolute paths (or re-`cd` to the repo root at the start of each command).
4. **localStorage survives version upgrades.** The build's Electron userData dir is constant
   ("Reactotron"), so persisted renderer state carries across installs — a bad saved value can wedge
   the app forever. Bumping `STORAGE_VERSION` (step 3) wipes it on next launch.

Repo root is the user's clone (they had it at `~/Documents/GitHub/reactotron-custom`; confirm with
`git rev-parse --show-toplevel`).

## Workflow

Run in order. Stop and surface the problem if any step fails — never push or publish on top of a
failed build or a dirty verification.

### 0. Pre-flight

- `cd` to the repo root (`git rev-parse --show-toplevel`). Confirm `git remote get-url origin` is
  the `reactotron-custom` fork.
- Confirm the feature work is committed on `master` and the tree is as expected
  (`git status --short`). Uncommitted feature changes are fine — you'll commit them with the version
  bump — but make sure they're intended.
- If anything under `lib/reactotron-core-ui` changed since the last release, rebuild it first so
  electron-webpack bundles the latest dist: `yarn workspace reactotron-core-ui build`. (The app
  bundles core-ui's `dist`, not its `src`.)

### 1. Determine the version

Default: **auto-increment the last number** of the current `productName`
(`reactotron_custom_1.3` → `1.4`). If the user gave an explicit version, use that. Read current:
`grep productName apps/reactotron-app/package.json`.

### 2. Clean old build artifacts

Remove ALL prior build output so only the fresh DMG remains:

```bash
cd "$(git rev-parse --show-toplevel)"
rm -f apps/reactotron-app/release/reactotron_custom_*.dmg \
      apps/reactotron-app/release/reactotron_custom_*.dmg.blockmap
rm -rf apps/reactotron-app/release/mac-arm64
```

### 3. Bump the version

Edit `apps/reactotron-app/package.json` `"build"` block — set both to the new version:

```json
"productName": "reactotron_custom_<ver>",
"artifactName": "reactotron_custom_<ver>-${arch}.${ext}",
```

Also bump `APP_VERSION` in `apps/reactotron-app/src/renderer/version.ts` to `<ver>`. It is the
single source of truth and drives two things:
- **Storage reset** — localStorage survives upgrades (constant userData dir), so a bad saved value
  (e.g. a wedging deep link input) would keep re-triggering after the fix ships. A bumped version
  stamps new storage, wiping persisted renderer state on next launch.
- **Home update check** — compared against the latest GitHub release tag to show the update banner.
  If this lags the published tag, every user is told an update is available.

Keep all three in lockstep: `productName`, `artifactName`, and `APP_VERSION`.

### 4. Commit and push

```bash
cd "$(git rev-parse --show-toplevel)"
git add -A
git commit -m "chore(reactotron): release <ver>"   # or a fuller message describing the feature
git push origin master
```

End commit messages with the Co-Authored-By trailer per the user's global convention.

### 4.5 Leak check — BLOCKING gate before you build/publish

This fork is **public** and is derived from an internal app, so a release must never expose internal
identifiers. A prior release leaked a scrubbed-out internal URL through a stale tag — this gate
exists so that never ships again. Run it on the commit you just pushed (`master`). If ANY marker
matches, STOP and surface it; do not build or publish until it's resolved.

Internal markers are kept in a **local, gitignored** file so the real identifiers never enter this
public repo (a skill that hardcoded them would itself be the leak). The file
`.claude/skills/release-reactotron-custom/markers.local` holds one regex fragment per line (the
internal API host, bundle id, real screen names). If it's missing (fresh clone), ask the user for
the internal identifiers and recreate it before scanning. Scan the **tree** and, because a leak can
hide in an ancestor commit's diff even when the tree is clean, the **history** too — but scope
source paths to avoid false positives from minified vendored bundles under `dist`.

```bash
cd "$(git rev-parse --show-toplevel)"
MFILE=.claude/skills/release-reactotron-custom/markers.local
[ -s "$MFILE" ] || { echo "markers.local missing — ask the user for internal markers"; }
MARKERS=$(grep -v '^\s*$' "$MFILE" 2>/dev/null | paste -sd'|' -)
SRC=(apps/reactotron-app/src 'lib/*/src' '*.json' '*.md')
# 1. Source tree (never scan built dist — minified bundles cause false positives).
git grep -In -iE "$MARKERS" -- "${SRC[@]}" && echo "!!! LEAK IN TREE — STOP" || echo "tree clean"
# 2. History: any commit that added/removed a marker string.
for m in $(grep -v '^\s*$' "$MFILE"); do git log --oneline -S "$m" master | head -1; done
echo "(empty above = history clean)"
# 3. Common secret shapes accidentally committed.
git grep -InE '(ctx7sk-|gho_|xox[baprs]-|-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16})' -- apps/reactotron-app/src 'lib/*/src' && echo "!!! SECRET — STOP" || echo "no secret shapes"
```

The leak also came from a tag pointing at a pre-scrub lineage — so never publish a tag whose sha
differs from the `master` you validated here (re-verified in step 7).

### 5. Build the DMG

```bash
cd "$(git rev-parse --show-toplevel)/apps/reactotron-app"
BUILD_TARGET=macos yarn build:release
```

Runs `electron-webpack` then `electron-builder --macos --arm64` with ad-hoc signing. Expect a
`skipped macOS application code signing … identity=-` line — that's the intended unsigned/ad-hoc
build, not an error. Confirm the artifact:
`ls -lh apps/reactotron-app/release/reactotron_custom_<ver>-arm64.dmg` (~117M).

### 6. Publish the GitHub release

Create the tag yourself and confirm it matches master **before** publishing — do not rely on
`--target` (see gotcha 2). Then attach the release to that existing tag:

```bash
cd "$(git rev-parse --show-toplevel)"
git tag v<ver> master
git push origin refs/tags/v<ver>

# Gate: refuse to publish unless the pushed tag is exactly the commit you validated.
TAG=$(git ls-remote --tags origin refs/tags/v<ver> | awk '{print $1}')
MASTER=$(git rev-parse master)
[ "$TAG" = "$MASTER" ] || { echo "tag $TAG != master $MASTER — fix before publishing"; exit 1; }
```

Write notes to a temp file (avoids shell-quoting issues):

```bash
cat > /tmp/rel-notes-<ver>.md <<'EOF'
Custom Reactotron desktop build (Apple Silicon / arm64).

## What's new
- <bullet the feature(s) in this release>

## Install (Apple Silicon only)
1. Open the DMG, drag the app to Applications.
2. First launch is blocked by Gatekeeper (unsigned). Clear quarantine once, then open:
   xattr -cr /Applications/reactotron_custom_<ver>.app
EOF

gh release create v<ver> \
  apps/reactotron-app/release/reactotron_custom_<ver>-arm64.dmg \
  --repo olegmelnyk123/reactotron-custom \
  --title "reactotron_custom v<ver>" \
  --notes-file /tmp/rel-notes-<ver>.md
```

### 7. Verify — tag lineage + no public leak (BLOCKING)

Both must hold. If either fails, treat the release as compromised: delete it (see below) and re-cut.

**a) The tag landed on your clean commit:**

```bash
cd "$(git rev-parse --show-toplevel)"
git fetch origin --tags 2>/dev/null
echo "tag:    $(git ls-remote --tags origin refs/tags/v<ver> | awk '{print $1}')"
echo "master: $(git rev-parse master)"
```

The two shas MUST match. The release URL `gh` printed must be under
`olegmelnyk123/reactotron-custom` (never `infinitered`).

**b) No origin ref exposes an internal marker.** The tree can be clean while an old tag still
publishes internal history. Load markers from the local file and scan every origin ref's tree:

```bash
cd "$(git rev-parse --show-toplevel)"
MARKERS=$(grep -v '^\s*$' .claude/skills/release-reactotron-custom/markers.local 2>/dev/null | paste -sd'|' -)
git fetch origin --tags 2>/dev/null
leak=0
while read sha ref; do
  case "$ref" in *"^{}") continue;; esac
  [ -z "$sha" ] && continue
  if git grep -I -i -E "$MARKERS" "$sha" -- apps/reactotron-app/src 'lib/*/src' '*.json' '*.md' >/dev/null 2>&1; then
    echo "LEAK reachable from $ref ($sha)"; leak=1
  fi
done < <(git ls-remote origin 2>/dev/null)
[ "$leak" -eq 0 ] && echo "ALL ORIGIN REFS CLEAN"
```

Report the release URL and both verification results to the user.

## Remediating a contaminated release

If a release tag points to a stale/contaminated lineage, delete it on the fork, then re-cut with
`--target` pinned to the clean `master` commit:

```bash
# Release + its tag:
gh release delete vX --repo olegmelnyk123/reactotron-custom --yes --cleanup-tag
# Bare tag with no release attached:
gh api -X DELETE repos/olegmelnyk123/reactotron-custom/git/refs/tags/vX
```

Then bump to the next version and re-run from step 2. Note for the user: GitHub may retain
cached/forked copies of a deleted commit briefly; deletion removes it from the repo but cannot
guarantee third-party caches. An internal URL/name is not a credential (nothing to rotate) — but
still worth removing.
