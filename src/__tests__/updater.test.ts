import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockCheck, mockRelaunch, mockDownloadAndInstall } = vi.hoisted(() => ({
  mockCheck: vi.fn(),
  mockRelaunch: vi.fn(),
  mockDownloadAndInstall: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-updater", () => ({ check: mockCheck }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: mockRelaunch }));

async function freshRunAutoUpdate() {
  // Reset the module so the internal `ran` guard starts false each test.
  vi.resetModules();
  const mod = await import("../lib/updater");
  return mod.runAutoUpdate;
}

beforeEach(() => {
  mockCheck.mockReset();
  mockRelaunch.mockReset();
  mockDownloadAndInstall.mockReset();
});

describe("runAutoUpdate", () => {
  it("is a no-op when no update is available", async () => {
    mockCheck.mockResolvedValue(null);
    const runAutoUpdate = await freshRunAutoUpdate();
    expect(await runAutoUpdate()).toBe(false);
    expect(mockRelaunch).not.toHaveBeenCalled();
  });

  it("downloads, installs and relaunches when an update exists", async () => {
    mockDownloadAndInstall.mockResolvedValue(undefined);
    mockCheck.mockResolvedValue({
      version: "0.4.0",
      currentVersion: "0.3.0",
      downloadAndInstall: mockDownloadAndInstall,
    });
    const runAutoUpdate = await freshRunAutoUpdate();
    expect(await runAutoUpdate()).toBe(true);
    expect(mockDownloadAndInstall).toHaveBeenCalledOnce();
    expect(mockRelaunch).toHaveBeenCalledOnce();
  });

  it("swallows errors so startup is never blocked", async () => {
    mockCheck.mockRejectedValue(new Error("offline"));
    const runAutoUpdate = await freshRunAutoUpdate();
    expect(await runAutoUpdate()).toBe(false);
    expect(mockRelaunch).not.toHaveBeenCalled();
  });

  it("only runs once per process", async () => {
    mockCheck.mockResolvedValue(null);
    const runAutoUpdate = await freshRunAutoUpdate();
    await runAutoUpdate();
    await runAutoUpdate();
    expect(mockCheck).toHaveBeenCalledOnce();
  });
});
