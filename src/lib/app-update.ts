const UPDATE_WAIT_MS = 2800;

function waitForWorker(worker: ServiceWorker) {
  if (worker.state === "installed" || worker.state === "activated" || worker.state === "redundant") {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, UPDATE_WAIT_MS);
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" || worker.state === "activated" || worker.state === "redundant") {
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
}

async function activateWaitingWorker(registration: ServiceWorkerRegistration) {
  if (registration.installing) await waitForWorker(registration.installing);
  const waiting = registration.waiting;
  if (!waiting) return;
  waiting.postMessage({ type: "SKIP_WAITING" });
  await waitForWorker(waiting);
}

/**
 * Pull the latest service worker, activate it, then reload.
 * PWA and TWA both load this origin, so a refresh is the web update path.
 */
export async function updateApplication(): Promise<"offline" | "reloaded"> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";

  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update().catch(() => undefined);
        await activateWaitingWorker(registration);
      }
    }
  } catch {
    /* reload still fetches the latest document when the network is available */
  }

  window.location.reload();
  return "reloaded";
}
