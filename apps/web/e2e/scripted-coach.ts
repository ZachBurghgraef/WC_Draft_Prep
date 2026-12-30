import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { E2E } from "./stack";

interface Request {
  wait?: boolean;
  teamPreview?: boolean;
  forceSwitch?: boolean[];
}

/** A Coach on the real Battle Server, over the connection Showdown's client uses. In a battle it
 * always picks its first move, and sends in whoever is next when one faints. */
export class ScriptedCoach {
  private messages: string[] = [];
  private ws = new WebSocket(`ws://127.0.0.1:${E2E.showdownPort}/showdown/websocket`);

  constructor(
    readonly name: string,
    private options: { terastallize?: boolean } = {},
  ) {
    this.ws.addEventListener("message", (event) => {
      const message = String(event.data);
      this.messages.push(message);
      const asked = /^>(battle-\S+)\n\|request\|(\{.+)/.exec(message);
      if (asked) this.answer(asked[1]!, JSON.parse(asked[2]!) as Request);
    });
  }

  private answer(room: string, request: Request) {
    if (request.wait) return;
    if (request.teamPreview || request.forceSwitch) {
      this.send(`${room}|/choose default`);
      return;
    }
    const tera = this.options.terastallize ? " terastallize" : "";
    this.options.terastallize = false; // once a battle
    this.send(`${room}|/choose move 1${tera}`);
  }

  send(message: string) {
    this.ws.send(message);
  }

  close() {
    this.ws.close();
  }

  /** How many messages there are so far, to only wait for later ones. */
  get now(): number {
    return this.messages.length;
  }

  async waitFor(pattern: RegExp, { since = 0, timeoutMs = 15_000 } = {}): Promise<string> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const later = this.messages.slice(since);
      const hit = later.find((m) => pattern.test(m));
      if (hit) return hit;
      if (Date.now() > deadline) {
        throw new Error(`${this.name} never saw ${pattern}:\n${later.join("\n").slice(-3000)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  /** Everything the server said in one room, as lines. */
  linesIn(room: string): string[] {
    return this.messages.filter((m) => m.startsWith(`>${room}\n`)).flatMap((m) => m.split("\n"));
  }

  /** Logs in as a registered name, signed the way Showdown's login server would. */
  async logIn() {
    const challenge = (await this.waitFor(/\|challstr\|/)).split("|challstr|")[1]!.split("|")[1]!;
    const id = this.name.toLowerCase();
    const data = `${challenge},${id},2,${Math.floor(Date.now() / 1000)},localhost`;
    const key = readFileSync(E2E.loginKey, "utf8");
    this.send(
      `|/trn ${this.name},0,${data};${createSign("RSA-SHA1").update(data).sign(key, "hex")}`,
    );
  }

  /** Challenges `rival`, who accepts. The battle may still not start. */
  async challenge(rival: ScriptedCoach, format: string) {
    const since = rival.now;
    this.send(`|/challenge ${rival.name}, ${format}`);
    await rival.waitFor(new RegExp(`\\|/challenge ${format}`), { since });
    rival.send(`|/accept ${this.name}`);
  }
}

/** One Pokémon the way Showdown packs it, with a single move. */
export function pokemon(species: string, ability: string, move: string): string {
  return `|${species}|leftovers|${ability}|${move}|Hardy|252,,,,,||||100|,,,,,Ghost`;
}
