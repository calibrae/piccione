import { test, expect } from "@playwright/test";

// Inject a fake Tauri IPC so the Svelte app renders ChatLayout with fixture
// data in a plain browser — no Tauri runtime, no real Signal account. Lets us
// screenshot real layout (sender labels, group fallback names, bubbles).
const NOW = 1_750_000_000_000;

const fixtures = {
  conversations: [
    { id: "contact-1", name: "Alice Martin", last_message: "À tout à l'heure", last_timestamp: NOW + 5000, is_group: false, avatar_path: null },
    { id: "group-1", name: "Coloc 🏠", last_message: "Bob: je ramène le pain", last_timestamp: NOW + 4000, is_group: true, avatar_path: null },
    // Group whose title never synced — backend now derives this name from members.
    { id: "group-2", name: "Bob Dylan, Carol Danvers +2", last_message: null, last_timestamp: 0, is_group: true, avatar_path: null },
  ],
  messages: {
    "group-1": [
      { timestamp: NOW + 1000, sender_id: "bob", sender_name: "Bob Dylan", body: "Salut la coloc, qui fait les courses ce soir ?", attachments: [], is_outgoing: false },
      { timestamp: NOW + 2000, sender_id: "carol", sender_name: "Carol Danvers", body: "Moi je peux passer au marché en rentrant 🥖", attachments: [], is_outgoing: false },
      { timestamp: NOW + 2500, sender_id: "carol", sender_name: "Carol Danvers", body: "Il manque quoi exactement ?", attachments: [], is_outgoing: false },
      { timestamp: NOW + 3000, sender_id: "self", sender_name: "You", body: "Pain, lait, œufs. Merci !", attachments: [], is_outgoing: true },
      { timestamp: NOW + 4000, sender_id: "bob", sender_name: "Bob Dylan", body: "je ramène le pain", attachments: [], is_outgoing: false, expires_in: 86400 },
    ],
    "contact-1": [
      { timestamp: NOW + 4500, sender_id: "contact-1", sender_name: "Alice Martin", body: "On se voit à 18h ?", attachments: [], is_outgoing: false },
      { timestamp: NOW + 5000, sender_id: "self", sender_name: "You", body: "Parfait, à tout à l'heure", attachments: [], is_outgoing: true },
    ],
  } as Record<string, unknown[]>,
  groupMembers: {
    "group-1": [
      { uuid: "bob", name: "Bob Dylan" },
      { uuid: "carol", name: "Carol Danvers" },
      { uuid: "self", name: "You" },
    ],
  } as Record<string, unknown[]>,
};

async function installTauriMock(page: import("@playwright/test").Page) {
  await page.addInitScript((fx) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__TAURI_INTERNALS__ = {
      transformCallback: (cb: unknown) => {
        const id = Math.floor(Math.random() * 1e9);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any)[`_${id}`] = cb;
        return id;
      },
      unregisterCallback: () => {},
      convertFileSrc: (p: string) => `https://asset.localhost/${encodeURIComponent(p)}`,
      invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
        switch (cmd) {
          case "get_link_status": return true;
          case "get_self_id": return "self";
          case "get_settings": return { read_receipts: true, typing_indicators: true, theme: "dark" };
          case "get_call_state": return null;
          case "get_conversations": return fx.conversations;
          case "get_messages": return fx.messages[args.conversationId as string] ?? [];
          case "get_group_members": return fx.groupMembers[args.conversationId as string] ?? [];
          default: return null; // plugin:event|listen, etc. — dormant
        }
      },
    };
  }, fixtures);
}

test.describe("Piccione — layout snapshots", () => {
  test("conversation list + group chat render", async ({ page }) => {
    await installTauriMock(page);
    await page.setViewportSize({ width: 1100, height: 760 });
    await page.goto("/");

    await expect(page.locator("text=Alice Martin").first()).toBeVisible({ timeout: 10000 });
    // Fallback-named group appears instead of a blank row (bug #2 fix).
    await expect(page.locator("text=Bob Dylan, Carol Danvers +2").first()).toBeVisible();
    await page.screenshot({ path: "e2e/__shots__/01-conversation-list.png" });

    // Group chat: sender labels must sit ABOVE bubbles, not shift them right (bug #3 fix).
    await page.locator("text=Coloc").first().click();
    await expect(page.locator(".sender-label").first()).toBeVisible({ timeout: 10000 });
    const labels = await page.locator(".sender-label").allTextContents();
    expect(labels).toContain("Bob Dylan");
    await page.screenshot({ path: "e2e/__shots__/02-group-chat.png" });

    // 1:1 chat: clean two-party layout.
    await page.locator("text=Alice Martin").first().click();
    await expect(page.locator(".bubble").first()).toBeVisible();
    await page.screenshot({ path: "e2e/__shots__/03-direct-chat.png" });
  });
});
