/**
 * Showdown's own battle scene, running in an iframe and driven by messages.
 *
 * The scripts come from play.pokemonshowdown.com, unmodified, the way Showdown's downloadable
 * replays load them (ADR 0004: embed the official client, don't fork it). The iframe is
 * sandboxed without `allow-same-origin`, so that code can't reach the site or its cookies.
 */

export type FrameCommand =
  /** Ask for "ready" again, in case the frame said it before the page was listening. */
  | { type: "hello" }
  /** Start over at this position, without animating how it got there. */
  | { type: "show"; log: readonly string[] }
  /** Animate more of the battle, then answer with "done". */
  | { type: "play"; log: readonly string[] }
  | { type: "pause" }
  | { type: "resume" };

export type FrameEvent = { type: "ready" } | { type: "done" };

export function isFrameEvent(data: unknown): data is FrameEvent {
  if (typeof data !== "object" || data === null || !("type" in data)) return false;
  return data.type === "ready" || data.type === "done";
}

const CLIENT = "https://play.pokemonshowdown.com";

const SCRIPTS = [
  "js/lib/ps-polyfill.js",
  "config/config.js",
  "js/lib/jquery-1.11.0.min.js",
  "js/lib/html-sanitizer-minified.js",
  "js/battle-sound.js",
  "js/battledata.js",
  "data/pokedex-mini.js",
  "data/pokedex-mini-bw.js",
  "data/graphics.js",
  "data/pokedex.js",
  "data/moves.js",
  "data/abilities.js",
  "data/items.js",
  "js/battle-tooltips.js",
  "js/battle.js",
];

export const REPLAY_FRAME = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${CLIENT}/style/battle.css">
<style>
  html, body { margin: 0; overflow: hidden; background: #11141b; }
  .battle { top: 0; left: 0; border: 0; transform-origin: top left; }
  .battle-log { display: none; }
</style>
<script>window.exports = window;</script>
${SCRIPTS.map((path) => `<script src="${CLIENT}/${path}"></script>`).join("\n")}
</head>
<body>
<div class="battle"></div>
<div class="battle-log"></div>
<script>
(function () {
  if (typeof Battle === "undefined") return;
  var battle = null;
  var playing = false;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tell(type) { parent.postMessage({ type: type }, "*"); }
  // The scene is always 640 by 360, so scale it to the space there is.
  function fit() { $(".battle").css("transform", "scale(" + innerWidth / 640 + ")"); }
  addEventListener("resize", fit);
  function show(log) {
    playing = false;
    if (battle) battle.destroy();
    battle = new Battle({
      $frame: $(".battle"), $logFrame: $(".battle-log"),
      // Showdown picks the background and trainers from the id, so keep it the same.
      id: "learn-1", log: log.slice(), paused: true,
    });
    fit();
    battle.setMute(true);
    battle.subscribe(function (state) {
      if (state === "atqueueend" && playing) { playing = false; tell("done"); }
    });
    battle.seekTurn(Infinity);
  }
  function play(log) {
    if (!battle) return;
    playing = true;
    battle.stepQueue = battle.stepQueue.concat(log);
    battle.atQueueEnd = false;
    if (still) battle.seekTurn(Infinity); else battle.play();
  }
  addEventListener("message", function (event) {
    if (event.source !== parent) return;
    var command = event.data;
    if (command.type === "hello") tell("ready");
    else if (command.type === "show") show(command.log);
    else if (command.type === "play") play(command.log);
    else if (command.type === "pause" && battle) battle.pause();
    else if (command.type === "resume" && battle) battle.play();
  });
  tell("ready");
})();
</script>
</body>
</html>`;
