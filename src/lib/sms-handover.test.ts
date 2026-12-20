import assert from "node:assert/strict";
import { test } from "node:test";
import { consumeSmsHandover } from "./sms-handover";

function withBrowser(url: string, marker: boolean, run: (globals: { location: { href: string }; dataset: Record<string, string> }) => void) {
  const location = { href: url };
  const dataset: Record<string, string> = marker ? { legacySms: "1" } : {};
  const history = {
    state: { router: "preserved" },
    replaceState(state: unknown, _unused: string, href: string) {
      assert.deepEqual(state, history.state);
      assert.equal(new URL(href).origin, new URL(location.href).origin);
      location.href = href;
    },
  };
  const document = { documentElement: { dataset } };
  const originals = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({ location, document, history })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true });
  }
  try {
    run({ location, dataset });
  } finally {
    for (const [key, value] of originals) {
      if (value) Object.defineProperty(globalThis, key, value);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test("legacy query handoff drops all message fields and preserves unrelated state", () => {
  withBrowser("https://example.test/app?text=synthetic%20transfer&view=day&title=synthetic#tour", false, ({ location }) => {
    assert.deepEqual(consumeSmsHandover(), { type: "legacy-query" });
    assert.equal(location.href, "https://example.test/app?view=day#tour");
    assert.equal(consumeSmsHandover(), null);
  });
});

test("an earlier query cleanup marker is consumed exactly once", () => {
  withBrowser("https://example.test/app", true, ({ dataset }) => {
    assert.deepEqual(consumeSmsHandover(), { type: "legacy-query" });
    assert.equal(dataset.legacySms, undefined);
    assert.equal(consumeSmsHandover(), null);
  });
});

test("clipboard intent contains no financial payload and is removed after opening", () => {
  withBrowser("https://example.test/app#paste-sms", false, ({ location }) => {
    assert.deepEqual(consumeSmsHandover(), { type: "clipboard" });
    assert.equal(location.href, "https://example.test/app");
    assert.equal(consumeSmsHandover(), null);
  });
});

test("a browser-local legacy fragment is read once and the URL is immediately cleared", () => {
  withBrowser("https://example.test//app#sms=synthetic%20message", false, ({ location }) => {
    assert.deepEqual(consumeSmsHandover(), { type: "fragment", raw: "synthetic message" });
    assert.equal(location.href, "https://example.test//app");
    assert.equal(consumeSmsHandover(), null);
  });
});

test("the dedicated entry point has no transient input to consume on a new visit", () => {
  withBrowser("https://example.test/app/sms-import", false, ({ location }) => {
    assert.equal(consumeSmsHandover(), null);
    assert.equal(location.href, "https://example.test/app/sms-import");
  });
});

test("clears oversized legacy fragments without passing SMS input to the editor", () => {
  withBrowser(`https://example.test/app#sms=${"0".repeat(288_001)}`, false, ({ location }) => {
    assert.deepEqual(consumeSmsHandover(), { type: "invalid" });
    assert.equal(location.href, "https://example.test/app");
    assert.equal(consumeSmsHandover(), null);
  });
});
