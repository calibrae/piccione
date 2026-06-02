# Auto-update (Tauri updater plugin)

Piccione silently self-updates on startup: check → download → install → relaunch.
No "go download" UX. macOS swaps the `.app`, Windows runs the NSIS installer in
passive mode, Linux replaces the AppImage.

## How it works
- Frontend `src/lib/updater.ts` (`runAutoUpdate`) is fired fire-and-forget from
  `App.svelte` onMount. Failures (offline, rate-limit, signature mismatch) are
  swallowed — a bad update check never blocks startup.
- Endpoint: `https://github.com/calibrae/piccione/releases/latest/download/latest.json`
  — `releases/latest` always resolves to the newest **non-prerelease** release.
  So `-rc`/`-beta` tags (marked prerelease) do NOT auto-ship to users; only
  stable `vX.Y.Z` releases do.
- Every update artifact is signed (minisign). The plugin refuses any artifact
  that doesn't verify against the pubkey baked into `tauri.conf.json`
  (`plugins.updater.pubkey`). This is mandatory — a silent updater is only safe
  because of the signature.

## Release pipeline (`.github/workflows/release.yml`)
- `bundle.createUpdaterArtifacts: true` makes `tauri build` emit `.sig` files
  (and the macOS `.app.tar.gz`).
- Build steps export `TAURI_SIGNING_PRIVATE_KEY` + `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
  (GitHub secrets) so artifacts get signed.
- The release job generates `latest.json` from the downloaded `.sig` files
  (macOS universal → both darwin arches; AppImage → linux-x86_64; NSIS
  `-setup.exe` → windows-x86_64) and attaches it + the `.sig` files to the release.

## Signing key
- Minisign keypair, **passwordless**.
- Public key: in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
- Private key: GitHub secret `TAURI_SIGNING_PRIVATE_KEY` (password secret is
  empty). Local backup at `~/.private_keys/piccione_updater.key` on calimba.
- **Rotate**: `npx tauri signer generate --ci -w key.key -p ""`, update the
  pubkey in tauri.conf.json, `gh secret set TAURI_SIGNING_PRIVATE_KEY < key.key`.
  Note: rotating the key means clients on the OLD pubkey can't verify NEW
  updates — they'd need a manual reinstall once. Don't rotate casually.

## Caveat
UI-level only on the JS side; the actual install/replace is native (Tauri core).
First stable release after this lands is the first one users auto-update *to* —
the *from* side requires this code to already be installed.
