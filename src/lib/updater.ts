// Silent auto-update against GitHub releases.
//
// Flow: check the `latest.json` manifest on the newest non-prerelease GitHub
// release; if a newer signed build exists, download + install it in place and
// relaunch. No "go download" prompt — the artifact is verified against the
// pubkey baked into the app, then applied. macOS swaps the .app bundle; Windows
// runs the NSIS installer in passive mode; Linux replaces the AppImage.
//
// Failures are swallowed (offline, rate-limited, signature mismatch): a broken
// update check must never block the app from starting.
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

let ran = false;

/**
 * Check for and silently apply an update. Safe to call once at startup.
 * Returns true if an update was applied (the process will relaunch and this
 * promise won't normally resolve in that case).
 */
export async function runAutoUpdate(): Promise<boolean> {
  if (ran) return false;
  ran = true;
  try {
    const update = await check();
    if (!update) return false;
    console.info(`[updater] ${update.version} available (current ${update.currentVersion}); installing`);
    await update.downloadAndInstall();
    await relaunch();
    return true;
  } catch (e) {
    console.warn("[updater] check/install failed (non-fatal):", e);
    return false;
  }
}
