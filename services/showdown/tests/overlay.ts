// Test helper: an overlay install of the pinned pokemon-showdown package in a temp folder, the
// same files the Dockerfile copies in, started on a free port. Hard links keep the copy cheap.
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const pinned = join(here, "node_modules/pokemon-showdown");

export interface OverlayServer {
  port: number;
  dir: string;
  output: () => string;
  stop: () => void;
}

/** Copies the package (hard links where possible) and our overlay files into a temp folder. */
export function buildOverlay(extraConfig: string): string {
  // Inside our node_modules, so Showdown's own (hoisted) dependencies still resolve.
  const cache = join(here, "node_modules/.cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, "wcd-overlay-"));
  const dest = join(dir, "pokemon-showdown");
  try {
    execFileSync("cp", ["-al", pinned, dest]);
  } catch {
    execFileSync("cp", ["-R", pinned, dest]);
  }
  // Replace, never write through, a hard-linked file.
  const config = join(dest, "config/config.js");
  rmSync(config, { force: true });
  copyFileSync(join(here, "config/config.js"), config);
  writeFileSync(config, `${extraConfig}\n`, { flag: "a" });
  copyFileSync(join(here, "config/custom-formats.js"), join(dest, "dist/config/custom-formats.js"));
  for (const file of ["wcd-roster-login.js", "wcd-privacy.js", "wcd-league-battles.js"]) {
    const plugin = join(dest, "dist/server/chat-plugins", file);
    rmSync(plugin, { force: true });
    copyFileSync(join(here, "chat-plugins", file), plugin);
  }
  mkdirSync(join(dest, "config/chat-plugins"), { recursive: true });
  mkdirSync(join(dest, "logs/repl"), { recursive: true });
  return dest;
}

export async function startOverlay(
  port: number,
  extraConfig: string,
  env: Record<string, string>,
): Promise<OverlayServer> {
  const dir = buildOverlay(`exports.port = ${port};\nexports.bindaddress = '127.0.0.1';\n${extraConfig}`);
  let out = "";
  const child: ChildProcess = spawn(
    process.execPath,
    ["pokemon-showdown", "start", "--skip-build", String(port)],
    { cwd: dir, env: { ...process.env, ...env } },
  );
  child.stdout?.on("data", (d: Buffer) => (out += d.toString()));
  child.stderr?.on("data", (d: Buffer) => (out += d.toString()));
  const stop = () => {
    child.kill("SIGKILL");
    rmSync(join(dir, ".."), { recursive: true, force: true });
  };
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/showdown/info`);
      if (r.ok) return { port, dir, output: () => out, stop };
    } catch {
      // not up yet
    }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  stop();
  throw new Error(`Showdown didn't start:\n${out}`);
}
