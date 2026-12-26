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
  | { type: "resume" }
  /** Open a whole battle, stopped before its first turn. The same id gives the same background. */
  | { type: "load"; id: string; log: readonly string[] }
  /** Jump to the start of a turn. 0 is before the battle, Infinity its end. */
  | { type: "seek"; turn: number }
  | { type: "speed"; speed: ReplaySpeed }
  /** Whose Pokémon are at the front. */
  | { type: "side"; side: "p1" | "p2" };

export type ReplaySpeed = "slow" | "normal" | "fast";

export type FrameEvent =
  | { type: "ready" }
  | { type: "done" }
  /** Where a loaded battle is, each time that changes. */
  | { type: "at"; turn: number; playing: boolean; ended: boolean };

export function isFrameEvent(data: unknown): data is FrameEvent {
  if (typeof data !== "object" || data === null || !("type" in data)) return false;
  return data.type === "ready" || data.type === "done" || data.type === "at";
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
<link rel="stylesheet" href="${CLIENT}/style/battle-log.css">
<style>
  html, body { margin: 0; overflow: hidden; background: #11141b; font-family: Verdana, sans-serif; }
  .battle { top: 0; left: 0; border: 0; transform-origin: top left; }
  .battle-log { box-sizing: border-box; border: 0; }
</style>
<script>window.exports = window;</script>
${SCRIPTS.map((path) => `<script src="${CLIENT}/${path}"></script>`).join("\n")}
</head>
<body class="dark">
<div class="battle"></div>
<div class="battle-log"></div>
<script>
(function () {
  if (typeof Battle === "undefined") return;
  var battle = null;
  var playing = false;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tell(type) { parent.postMessage({ type: type }, "*"); }
  // The scene is always 640 by 360, so scale it to the space there is. The play-by-play gets what
  // is left beside it, or below it. A lesson's frame has the scene's shape, so it shows none.
  function fit() {
    var beside = innerWidth - innerHeight * 640 / 360 > 200;
    var width = beside ? innerHeight * 640 / 360 : innerWidth;
    var height = width * 360 / 640;
    $(".battle").css("transform", "scale(" + width / 640 + ")");
    $(".battle-log").css({
      left: beside ? width : 0, top: beside ? 0 : height, right: 0, bottom: 0,
      width: "auto", height: "auto",
      display: beside || innerHeight - height > 40 ? "block" : "none",
    });
  }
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
  function load(id, log) {
    playing = false;
    if (battle) battle.destroy();
    battle = new Battle({
      $frame: $(".battle"), $logFrame: $(".battle-log"),
      id: id, log: log.slice(), paused: true, isReplay: true,
    });
    fit();
    battle.setMute(true);
    battle.subscribe(at);
    at();
  }
  function at() {
    parent.postMessage({
      type: "at", turn: Math.max(battle.turn, 0),
      playing: !battle.paused && !battle.atQueueEnd, ended: battle.atQueueEnd,
    }, "*");
  }
  // How long a message takes to fade and how long it stays, as Showdown's own replays have it.
  var SPEEDS = { slow: [500, 1000], normal: [300, 1], fast: [50, 1] };
  function setSpeed(speed) {
    battle.messageFadeTime = SPEEDS[speed][0];
    battle.messageShownTime = SPEEDS[speed][1];
    battle.scene.updateAcceleration();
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
    else if (command.type === "load") load(command.id, command.log);
    else if (command.type === "seek" && battle) battle.seekTurn(command.turn);
    else if (command.type === "speed" && battle) setSpeed(command.speed);
    else if (command.type === "side" && battle) battle.setViewpoint(command.side);
  });
  tell("ready");
})();
</script>
</body>
</html>`;
