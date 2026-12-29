import { expect, test, type Page } from "@playwright/test";
import QRCode from "qrcode";
import { PWA_OPEN_URL, SITE_URL } from "../../src/lib/site";
import { TERMS_VERSION } from "../../src/lib/terms";

const token = "1234567890abcdef1234567890abcdef1234";
const roomId = "12345678-1234-4234-8234-123456789abc";
const invitePath = `/app/dong/join/${token}`;
const user = { id: "12345678-1234-4234-8234-123456789def", nickname: "Invite member", phone: "09120000000", hasAvatar: false, termsAccepted: true };

async function mockApi(page: Page, initialUser = false, member = false) {
  let signedIn = initialUser;
  let joined = member;
  let joins = 0;
  let failPreview = false;
  await page.route("**/api/backend/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/backend", "");
    if (path === "/auth/me") return route.fulfill(signedIn ? { json: { user } } : { status: 401, json: { error: "unauthorized" } });
    if (path === "/auth/login" || path === "/auth/signup") { signedIn = true; return route.fulfill({ json: { user } }); }
    if (path === `/invites/${token}`) return route.fulfill(failPreview ? { status: 500, json: { error: "server_error" } } : {
      json: { invite: { id: roomId, name: "Shared trip", owner_nickname: "Group creator", image_path: null, isMember: joined } },
    });
    if (path === `/invites/${token}/join`) { joins++; joined = true; return route.fulfill({ json: { roomId } }); }
    if (path === `/rooms/${roomId}`) return route.fulfill({ json: {
      room: { id: roomId, name: "Shared trip", isOwner: true, image_path: null, invitePath },
      members: [{ ...user, role: "owner", cards: [] }], expenses: [], debts: [], receipts: [],
    } });
    if (path === `/rooms/${roomId}/messages`) return route.fulfill({ json: { messages: [], unreadCount: 0 } });
    if (path === "/rooms") return route.fulfill({ json: { rooms: [], ownedCount: 0, unreadTotal: 0 } });
    return route.fulfill({ json: { ok: true } });
  });
  return { joins: () => joins, failPreview: (value: boolean) => { failPreview = value; } };
}

async function setup(page: Page, standalone = false, fresh = false, clipboard = "") {
  await page.context().addCookies([{ name: "dk_lang", value: "en", url: test.info().project.use.baseURL! }]);
  await page.addInitScript(({ standalone, fresh, clipboard }) => {
    if (!fresh) localStorage.setItem("dakhl:onboarding:v1", "1");
    localStorage.setItem("dakhl:release-notes:seen", "2026-12-29-dongi-plus");
    if (standalone) Object.defineProperty(navigator, "standalone", { configurable: true, value: true });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      async readText() { sessionStorage.setItem("clipboardReads", String(Number(sessionStorage.getItem("clipboardReads") ?? "0") + 1)); return clipboard; },
      async writeText(value: string) { sessionStorage.setItem("copiedInvite", value); },
    } });
  }, { standalone, fresh, clipboard });
}

for (const mode of ["login", "signup"] as const) {
  test(`${mode} continues the invite and joins exactly once`, async ({ page }) => {
    await setup(page);
    const api = await mockApi(page);
    await page.goto(invitePath);
    await page.getByRole("link", { name: mode === "login" ? "Log in and join" : "Create account and join", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/app/${mode}\\?next=`));
    await page.locator('input[type="tel"]').fill("09120000000");
    if (mode === "signup") await page.locator('input[autocomplete="nickname"]').fill("Invite member");
    await page.locator('input[type="password"]').fill("Valid password");
    if (mode === "signup") {
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      await expect(page.getByText("By using this app, you accept its Terms and Conditions.", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Terms and Conditions", exact: true })).toHaveAttribute("href", "/terms");
    }
    const submitted = page.waitForRequest((request) => request.url().endsWith(`/auth/${mode}`) && request.method() === "POST");
    await page.locator('form button[type="submit"]').click();
    if (mode === "signup") expect((await submitted).postDataJSON()).toMatchObject({ acceptedTerms: true, termsVersion: TERMS_VERSION });
    else await submitted;
    await expect(page).toHaveURL(new RegExp(`/app/dong/${roomId}$`));
    await expect(page.getByRole("heading", { name: "Shared trip", exact: true })).toBeVisible();
    expect(api.joins()).toBe(1);
  });
}

test("an existing member opens the group directly in standalone mode", async ({ page }) => {
  await setup(page, true);
  const api = await mockApi(page, true, true);
  await page.goto(invitePath);
  await expect(page).toHaveURL(new RegExp(`/app/dong/${roomId}$`));
  expect(api.joins()).toBe(0);
});

test("iPhone browser offers a copied invite and a direct installed-app launch link", async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1" }));
  await mockApi(page);
  await page.goto(invitePath);
  await page.getByRole("button", { name: "Copy invite for Dakhl", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open installed Dakhl", exact: true })).toHaveAttribute("href", PWA_OPEN_URL);
  expect(await page.evaluate(() => sessionStorage.getItem("copiedInvite"))).toBe(SITE_URL + invitePath);
});

test("a copied invite opens and joins inside the PWA after a user tap", async ({ page }) => {
  await setup(page, true, false, SITE_URL + invitePath);
  const api = await mockApi(page, true);
  await page.goto("/app");
  const sheet = page.getByRole("dialog", { name: "Continue from clipboard", exact: true });
  await expect(sheet).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("clipboardReads"))).toBeNull();
  await sheet.getByRole("button", { name: "Open copied group invite", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/app/dong/${roomId}$`));
  expect(api.joins()).toBe(1);
});

test("a pending invite survives a launch that lands on the PWA home", async ({ page }) => {
  await setup(page, true, true);
  await page.addInitScript(({ token }) => localStorage.setItem("dakhl:pending-group-invite", JSON.stringify({ token, join: true, expiresAt: Date.now() + 60000 })), { token });
  const api = await mockApi(page, true);
  await page.goto("/app");
  await expect(page).toHaveURL(new RegExp(`/app/dong/${roomId}$`));
  expect(api.joins()).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem("dakhl:pending-group-invite"))).toBeNull();
});

test("failed invite previews show retry and recover", async ({ page }) => {
  await setup(page);
  const api = await mockApi(page);
  api.failPreview(true);
  await page.goto(invitePath);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not join");
  api.failPreview(false);
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dongi Dongi invite", exact: true })).toBeVisible();
});

test("the group share sheet shows a scannable invite QR", async ({ page }) => {
  await setup(page);
  await mockApi(page, true);
  await page.goto(`/app/dong/${roomId}`);
  await page.getByRole("button", { name: "Share link", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Invite link", exact: true });
  await expect(dialog).toBeVisible();
  const qr = dialog.locator('img[alt="Group invite QR"]');
  await expect(qr).toBeVisible();
  await expect.poll(() => qr.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(dialog.locator("a[download]")).toHaveAttribute("href", /^data:image\/png;base64,/);
});

test("scanning a group QR photo confirms the group and joins inside the app", async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => {
    const denied = async () => { throw new DOMException("Permission denied", "NotAllowedError"); };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: denied } });
  });
  const api = await mockApi(page, true);
  const inviteUrl = SITE_URL + invitePath;
  const [badQr, goodQr] = await Promise.all([
    QRCode.toBuffer("https://example.com/not-an-invite", { width: 420, margin: 3 }),
    QRCode.toBuffer(inviteUrl, { width: 420, margin: 3, errorCorrectionLevel: "M" }),
  ]);
  await page.goto("/app/dong");
  await page.getByRole("button", { name: "Scan QR to join", exact: true }).click();
  const scanner = page.getByRole("dialog", { name: "Scan invite QR", exact: true });
  await expect(scanner).toBeVisible();
  const input = scanner.locator('input[type="file"]');
  await input.setInputFiles({ name: "bad-qr.png", mimeType: "image/png", buffer: badQr });
  await expect(scanner.getByText("This QR is not a Dakhl group invite", { exact: false })).toBeVisible();
  expect(api.joins()).toBe(0);
  await input.setInputFiles({ name: "group-qr.png", mimeType: "image/png", buffer: goodQr });
  const confirm = page.getByRole("dialog", { name: "Confirm joining group", exact: true });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText("Shared trip", { exact: true })).toBeVisible();
  await expect(confirm.getByText("Group creator invited you to this group.", { exact: true })).toBeVisible();
  await confirm.getByRole("button", { name: "Join group", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/app/dong/${roomId}$`));
  expect(api.joins()).toBe(1);
});

for (const signedIn of [false, true]) {
  test(signedIn ? "signed-in users join Plus with their account name" : "guests join Plus before signup and keep their name and membership in chat", async ({ page }) => {
    await setup(page, false, true);
    const memberToken = "b".repeat(48);
    const invite = { groupId: roomId, groupName: "Table seven", cafeName: "Cafe test", totalRial: 120000,
      receiptCount: 0, memberCount: 1, createdAt: new Date().toISOString() };
    const group = { id: roomId, name: invite.groupName, cafeName: invite.cafeName, totalRial: invite.totalRial };
    let joins = 0;
    let personalRequests = 0;
    let authenticated = signedIn;
    const displayName = signedIn ? user.nickname : "Maryam";
    await page.route("**/api/backend/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname.replace("/api/backend", "");
      if (path === "/auth/me" && authenticated) return route.fulfill({ json: { user: { ...user, nickname: displayName } } });
      if (path === "/auth/signup") {
        expect(req.postDataJSON()).toMatchObject({ nickname: displayName, acceptedTerms: true, termsVersion: TERMS_VERSION });
        authenticated = true;
        return route.fulfill({ status: 201, json: { user: { ...user, nickname: displayName } } });
      }
      if (path === "/rooms" && authenticated) return route.fulfill({ json: { rooms: [], ownedCount: 0 } });
      if (path === "/rooms" || path.startsWith("/invites/")) personalRequests++;
      if (path === `/org/invites/${token}`) return route.fulfill({ json: { invite } });
      if (path === `/org/invites/${token}/join`) {
        expect(req.postDataJSON()).toEqual(signedIn ? {} : { name: displayName });
        joins++;
        return route.fulfill({ status: 201, json: { groupId: roomId, memberToken } });
      }
      if (path === "/org/member/groups") {
        expect(req.postDataJSON()).toEqual({ tokens: [memberToken] });
        return route.fulfill({ json: { groups: [{ ...group, memberCount: 1, joinedAt: invite.createdAt }] } });
      }
      if (path.startsWith("/org/member/groups/")) {
        expect(req.headers()["x-org-member-token"]).toBe(memberToken);
        if (path.endsWith("/chat")) {
          expect(authenticated).toBe(true);
          return route.fulfill({ json: { message: { id: "m", memberId: "guest", displayName,
            body: req.postDataJSON().body, createdAt: invite.createdAt } } });
        }
        return route.fulfill({ json: { group, members: [{ id: "guest", displayName, joinedAt: invite.createdAt, amountRial: null }], receipts: [], split: false, messages: [], chat: [], me: { memberId: "guest" } } });
      }
      return route.fulfill({ status: 401, json: { error: "unauthorized" } });
    });
    const path = `/plus/join/${token}`;
    await page.goto("/app/dong");
    await page.getByRole("button", { name: "Scan QR to join" }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "plus.png", mimeType: "image/png", buffer: await QRCode.toBuffer(SITE_URL + path, { width: 420 }),
    });
    if (signedIn) {
      await expect(page.getByText(`You’ll join as ${displayName}.`)).toBeVisible();
      await expect(page.locator('input[autocomplete="name"]')).toHaveCount(0);
    } else {
      await page.getByPlaceholder("For example Maryam").fill(displayName);
    }
    await page.getByRole("main").getByRole("button", { name: "Join group" }).click();
    await expect(page.getByRole("tab", { name: "Receipts" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('input[type="tel"]')).toHaveCount(0);
    await page.getByRole("tab", { name: "Chat" }).click();
    if (!signedIn) {
      await expect(page.locator("#org-member-chat")).toHaveCount(0);
      await expect(page.locator('input[autocomplete="nickname"]')).toHaveValue(displayName);
      await page.locator('input[type="tel"]').fill(user.phone);
      await page.locator('input[type="password"]').fill("Valid password");
      await page.getByRole("button", { name: "Create account", exact: true }).click();
    }
    await expect(page).toHaveURL(new RegExp(`/app/dong/plus/${roomId}$`));
    await page.locator("#org-member-chat").fill("Hello cafe");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Hello cafe")).toBeVisible();
    await page.locator('header a[href="/app/dong"]').click();
    await expect(page.getByRole("link", { name: /Table seven/ })).toBeVisible();
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/app/dong/plus/${roomId}$`));
    expect(joins).toBe(1);
    expect(personalRequests).toBe(0);
  });
}

test("saved Plus memberships remain accessible at the personal creation limit", async ({ page }) => {
  await setup(page);
  await mockApi(page, true);
  const groups = Array.from({ length: 5 }, (_, i) => ({
    id: roomId.slice(0, -1) + i, name: "Plus group " + i, cafeName: "Cafe", memberCount: 2, joinedAt: new Date().toISOString(),
  }));
  await page.addInitScript((groups) => groups.forEach(({ id }, i) => {
    localStorage.setItem("dakhl:org-member:" + id, String(i).repeat(48));
  }), groups);
  await page.route("**/api/backend/rooms", (route) => route.fulfill({ json: { rooms: [], ownedCount: 3 } }));
  await page.route("**/api/backend/org/member/groups", (route) => route.fulfill({ json: { groups } }));
  await page.goto("/app/dong");
  await expect(page.getByText("3 of 3 groups created")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create group", exact: true })).toBeDisabled();
  await expect(page.locator('a[href^="/app/dong/plus/"]')).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Scan QR to join" })).toBeEnabled();
});
