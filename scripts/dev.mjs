import { existsSync } from "node:fs";
import { spawn } from "node:child_process";

const children = [
  spawn("npm", ["--prefix", "back", "run", "dev"], { stdio: "inherit", shell: false }),
  spawn("npm", ["--prefix", "front", "run", "dev"], { stdio: "inherit", shell: false }),
];

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  process.exit(code);
}

for (const child of children) {
  child.on("exit", (code, signal) => {
    if (signal) shutdown(1);
    else if (code && code !== 0) shutdown(code);
  });
}

if (!process.env.VOICE_ENGINE_URL && existsSync(".voice/build/bin/whisper-server") && existsSync(".voice/ggml-large-v3.bin")) {
  const voice = spawn("npm", ["run", "dev:voice"], { stdio: "inherit" });
  voice.on("exit", (code) => {
    if (code) console.warn("Voice engine stopped. You can still enter expenses by text.");
  });
  children.push(voice);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
