import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const port = Number(process.env.PORT || 80);
const whisperPort = Number(process.env.WHISPER_PORT || 8788);
const whisperUrl = `http://127.0.0.1:${whisperPort}`;
const model = process.env.VOICE_MODEL || "/app/model.bin";
const threads = process.env.WHISPER_THREADS || "1";
const token = process.env.VOICE_ENGINE_TOKEN || "";
const maxBody = 3_000_000;
let stopping = false;

const whisper = spawn("/usr/local/bin/whisper-server", [
  "--host", "127.0.0.1",
  "--port", String(whisperPort),
  "-m", model,
  "-l", "fa",
  "-t", threads,
  "-bs", "1",
  "-nt",
  "--no-language-probabilities",
  "-ng",
], { stdio: "inherit" });

whisper.on("exit", (code, signal) => {
  if (stopping) return;
  console.error(`whisper-server exited (${signal ?? code})`);
  process.exit(1);
});

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBody) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function send(response, status, body, type = "application/json") {
  response.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  response.end(typeof body === "string" ? body : JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", "http://localhost");

  if (request.method === "GET" && url.pathname === "/health") {
    try {
      const result = await fetch(`${whisperUrl}/health`);
      send(response, result.status, await result.text());
    } catch {
      send(response, 503, { status: "starting" });
    }
    return;
  }

  if (request.method !== "POST" || url.pathname !== "/inference") {
    send(response, 404, { error: "not_found" });
    return;
  }

  if (token && request.headers.authorization !== `Bearer ${token}`) {
    send(response, 401, { error: "unauthorized" });
    return;
  }

  const contentType = request.headers["content-type"];
  if (!contentType?.startsWith("multipart/form-data")) {
    send(response, 400, { error: "invalid_request" });
    return;
  }

  const started = Date.now();
  const client = new AbortController();
  response.once("close", () => client.abort());
  try {
    const body = await readBody(request);
    if (!body) {
      send(response, 413, { error: "too_large" });
      return;
    }
    const result = await fetch(`${whisperUrl}/inference`, {
      method: "POST",
      headers: { "content-type": contentType },
      body,
      // Whisper stops decoding when its HTTP client disconnects.
      signal: AbortSignal.any([client.signal, AbortSignal.timeout(230_000)]),
    });
    console.log(`inference finished in ${Date.now() - started} ms (${result.status})`);
    send(response, result.status, await result.text(), result.headers.get("content-type") || "application/json");
  } catch {
    console.error(`inference failed after ${Date.now() - started} ms`);
    if (!response.destroyed) send(response, 503, { error: "unavailable" });
  }
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    stopping = true;
    whisper.kill(signal);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5_000).unref();
  });
}

// The platform can send traffic as soon as the public port opens.
const startup = AbortSignal.timeout(30_000);
while (!stopping) {
  const health = await fetch(`${whisperUrl}/health`, { signal: startup }).catch(() => null);
  if (health?.ok && (await health.json()).status === "ok") {
    if (!stopping) server.listen(port, "0.0.0.0");
    break;
  }
  if (startup.aborted) {
    console.error("Whisper did not become ready");
    whisper.kill();
    process.exit(1);
  }
  await delay(100);
}
