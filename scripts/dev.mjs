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

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
