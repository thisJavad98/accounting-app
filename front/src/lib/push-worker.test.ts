import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

function worker() {
  const handlers = new Map<string, ((event: unknown) => void)[]>();
  const notifications: { title: string; options: NotificationOptions }[] = [];
  const opened: string[] = [];
  const cached = new Map<string, Response>();
  const caches = {
    async open() {
      return {
        async put(key: string, value: Response) { cached.set(key, value); },
        async match(key: string) { return cached.get(key); },
      };
    },
  };
  class WorkerResponse extends Response {}
  Object.defineProperty(WorkerResponse, "json", { value: undefined });
  const self = {
    location: { origin: "https://dakhl.example" },
    addEventListener(name: string, handler: (event: unknown) => void) {
      handlers.set(name, [...(handlers.get(name) ?? []), handler]);
    },
    registration: { async showNotification(title: string, options: NotificationOptions) { notifications.push({ title, options }); } },
    clients: {
      async matchAll() { return []; },
      async openWindow(url: string) { opened.push(url); },
    },
  };
  runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), { self, URL, Response: WorkerResponse, caches });
  async function dispatch(name: string, event: Record<string, unknown>) {
    const work: Promise<unknown>[] = [];
    for (const handler of handlers.get(name) ?? []) handler({ ...event, waitUntil(promise: Promise<unknown>) { work.push(promise); } });
    await Promise.all(work);
  }
  return { notifications, opened, dispatch, cached };
}

test("background push displays a notification without any app window", async () => {
  const sw = worker();
  await sw.dispatch("push", { data: { json: () => ({ title: "Trip", body: "New group message", url: "/app/dong/test?tab=chat", tag: "chat-test", kind: "chat" }) } });
  assert.equal(sw.notifications.length, 1);
  assert.equal(sw.notifications[0].title, "Trip");
  assert.equal(sw.notifications[0].options.data.url, "/app/dong/test?tab=chat");
});

test("subscription renewal settings persist without the static Response.json API", async () => {
  const sw = worker();
  await sw.dispatch("message", {
    source: { url: "https://dakhl.example/app/settings" },
    data: { type: "PUSH_SETTINGS", config: { deviceToken: "test-device", locale: "fa" } },
  });
  const response = sw.cached.get("https://dakhl.example/__push-settings");
  assert.ok(response);
  assert.deepEqual(await response.json(), { deviceToken: "test-device", locale: "fa" });
});

test("malformed push still produces a visible fallback and external destinations are rejected", async () => {
  const sw = worker();
  await sw.dispatch("push", { data: { json() { throw new Error("bad payload"); } } });
  await sw.dispatch("push", { data: { json: () => ({ title: "Update", url: "https://attacker.example/app" }) } });
  assert.equal(sw.notifications.length, 2);
  assert.equal(sw.notifications[0].options.data.url, "/app");
  assert.equal(sw.notifications[1].options.data.url, "/app");
});

test("notification clicks open the selected app flow when the PWA is closed", async () => {
  const sw = worker();
  let closed = false;
  await sw.dispatch("notificationclick", { notification: { close() { closed = true; }, data: { url: "/app#add-expense" } } });
  assert.equal(closed, true);
  assert.deepEqual(sw.opened, ["https://dakhl.example/app#add-expense"]);
});
