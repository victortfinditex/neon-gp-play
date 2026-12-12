"use strict";

const layout = [
  "###################",
  "#o.......#.......o#",
  "#.##.###.#.###.##.#",
  "#....G.......G....#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.###.#.###.####",
  "#....#...G...#....#",
  "#.##.#.#####.#.##.#",
  "#......#####......#",
  "#.##.#.#####.#.##.#",
  "#....#.......#....#",
  "####.#.#####.#.####",
  "#........#........#",
  "#.##.###.#.###.##.#",
  "#o...#...P...#...o#",
  "#.##.#.#####.#.##.#",
  "#.................#",
  "###################",
];

const columns = layout[0].length;
const board = layout.join("");
const tile = 26;
const size = columns * tile;
const steps = { up: -columns, left: -1, down: columns, right: 1 };
const offsets = Object.values(steps);
const neighbors = Array.from(board, (cell, index) => cell === "#" ? [] :
  offsets.map(offset => index + offset).filter(next => board[next] && board[next] !== "#"));
const portrait = new Image();
const playerStart = board.indexOf("P");
const ghostColors = ["#ff6b88", "#74e6ff", "#ffae66"];
const ghostStarts = Array.from(board.matchAll(/G/g), match => match.index);
const initialHair = Array.from(board, cell => cell === "." ? 1 : cell === "o" ? 2 : 0);
const startingHairCount = initialHair.filter(Boolean).length;
const scalpCell = 9 * columns + 9;
const releaseDuration = 1500;
const playerInterval = 124;
const ghostInterval = 230;
const recordKey = "juanmi-pacman-best";

const canvas = document.querySelector("#maze");
const ctx = canvas.getContext("2d");
const startButton = document.querySelector("#start");
const pauseButton = document.querySelector("#pause");
const panel = document.querySelector("#panel");
const panelTag = document.querySelector("#panel-tag");
const panelTitle = document.querySelector("#panel-title");
const panelText = document.querySelector("#panel-text");
const status = document.querySelector("#status");
const scoreDisplay = document.querySelector("#score");
const bestDisplay = document.querySelector("#best");
const livesDisplay = document.querySelector("#lives");
const hairDisplay = document.querySelector("#hair-left");
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = Math.round(size * pixelRatio);
canvas.height = canvas.width;
ctx.scale(canvas.width / size, canvas.width / size);

let mode = "ready";
let player;
let ghosts;
let hair;
let remaining;
let score;
let lives;
let best = 0;
let queued = 0;
let power = 0;
let playerElapsed = 0;
let ghostElapsed = 0;
let releaseElapsed = 0;
let lastFrame = 0;
let frameId = 0;

try {
  best = Math.max(0, Number(localStorage.getItem(recordKey)) || 0);
} catch {
  // El juego también funciona con el almacenamiento deshabilitado.
}

function showScore() {
  scoreDisplay.textContent = score;
  bestDisplay.textContent = Math.max(score, best);
  livesDisplay.textContent = lives;
  hairDisplay.textContent = remaining;
}

function saveScore() {
  if (score <= best) return;
  best = score;
  try {
    localStorage.setItem(recordKey, String(best));
  } catch {
    // El récord sigue disponible durante esta visita.
  }
}

function resetActors() {
  player = { cell: playerStart, from: playerStart, direction: 0 };
  ghosts = ghostStarts.map((home, index) => ({ home, cell: home, from: home, recovery: 0, color: ghostColors[index] }));
  queued = 0;
  power = 0;
  playerElapsed = 0;
  ghostElapsed = 0;
}

function resetGame() {
  hair = initialHair.slice();
  remaining = startingHairCount;
  releaseElapsed = 0;
  score = 0;
  lives = 3;
  resetActors();
  showScore();
}

function showPanel(nextMode, tag, title, text, action) {
  mode = nextMode;
  cancelAnimationFrame(frameId);
  panel.dataset.state = nextMode;
  panelTag.textContent = tag;
  panelTitle.textContent = title;
  panelText.textContent = text;
  startButton.textContent = action;
  panel.hidden = false;
  pauseButton.disabled = true;
  startButton.focus({ preventScroll: true });
  draw();
}

function start() {
  if (mode === "running") return;
  if (mode === "won" || mode === "lost") resetGame();
  mode = "running";
  lastFrame = 0;
  panel.hidden = true;
  pauseButton.disabled = false;
  pauseButton.focus({ preventScroll: true });
  if (releaseElapsed < releaseDuration) {
    status.textContent = "¡Los pelos salen de la cabeza de Juanmi!";
  } else {
    status.textContent = power ? "¡Poder activo! Puedes comerte a los fantasmas." : "Come los pelos y esquiva a los fantasmas.";
  }
  frameId = requestAnimationFrame(tick);
}

function pause() {
  if (mode !== "running") return;
  status.textContent = "Partida en pausa.";
  showPanel("paused", "Pausa", "Tómate un respiro", "El laberinto te espera.", "Continuar");
}

function move(actor, next) {
  actor.from = actor.cell;
  actor.cell = next;
}

function movePlayer() {
  const options = neighbors[player.cell];
  if (options.includes(player.cell + queued)) player.direction = queued;
  const destination = player.cell + player.direction;
  move(player, options.includes(destination) ? destination : player.cell);

  const strand = hair[player.cell];
  if (!strand) return;
  hair[player.cell] = 0;
  remaining--;
  score += strand === 2 ? 50 : 10;
  if (strand === 2) {
    power = 6500;
    status.textContent = "¡Poder activo! Puedes comerte a los fantasmas.";
  }
  showScore();
  if (remaining === 0) {
    saveScore();
    status.textContent = "¡Juanmi se ha quedado calvo!";
    showPanel("won", "Victoria", "¡Juanmi calvo!", `Te has comido todos sus pelos. Puntuación: ${score}.`, "Volver a jugar");
  }
}

function distancesFrom(target) {
  const distances = new Int16Array(board.length).fill(-1);
  const queue = [target];
  distances[target] = 0;
  for (let index = 0; index < queue.length; index++) {
    const cell = queue[index];
    for (const next of neighbors[cell]) {
      if (distances[next] >= 0) continue;
      distances[next] = distances[cell] + 1;
      queue.push(next);
    }
  }
  return distances;
}

function moveGhosts() {
  const ahead = player.cell + player.direction;
  const target = neighbors[player.cell].includes(ahead) ? ahead : player.cell;
  const chase = distancesFrom(player.cell);
  const intercept = distancesFrom(target);
  for (const [index, ghost] of ghosts.entries()) {
    if (ghost.recovery > 0) continue;
    const options = neighbors[ghost.cell];
    const onward = options.filter(next => next !== ghost.from);
    const choices = onward.length ? onward : options;
    const distances = !power && index === 1 ? intercept : chase;
    let bestCell = choices[index % choices.length];
    for (const next of choices) {
      if (power ? distances[next] > distances[bestCell] : distances[next] < distances[bestCell]) bestCell = next;
    }
    move(ghost, bestCell);
  }
}

function checkCollisions() {
  for (const ghost of ghosts) {
    if (ghost.recovery > 0 || ghost.cell !== player.cell) continue;
    if (power > 0) {
      score += 200;
      ghost.cell = ghost.from = ghost.home;
      ghost.recovery = 1700;
      showScore();
      continue;
    }

    lives--;
    showScore();
    if (lives === 0) {
      saveScore();
      status.textContent = "Partida terminada.";
      showPanel("lost", "Fin de partida", "¡Te pillaron!", `Has conseguido ${score} puntos.`, "Volver a jugar");
    } else {
      resetActors();
      status.textContent = `Vidas restantes: ${lives}.`;
      showPanel("life-lost", "Vida perdida", "Sigue la partida", `Vidas restantes: ${lives}. Los pelos que ya comiste no vuelven a salir.`, "Continuar");
    }
    return;
  }
}

function tick(now) {
  if (mode !== "running") return;
  const elapsed = lastFrame ? Math.min(50, now - lastFrame) : 0;
  lastFrame = now;
  if (releaseElapsed < releaseDuration) {
    releaseElapsed = Math.min(releaseDuration, releaseElapsed + elapsed);
    if (releaseElapsed === releaseDuration) status.textContent = "Come los pelos y esquiva a los fantasmas.";
    draw();
    frameId = requestAnimationFrame(tick);
    return;
  }
  if (power > 0) {
    power = Math.max(0, power - elapsed);
    if (!power) status.textContent = "Poder agotado. Esquiva a los fantasmas.";
  }
  for (const ghost of ghosts) ghost.recovery = Math.max(0, ghost.recovery - elapsed);
  playerElapsed += elapsed;
  ghostElapsed += elapsed;
  if (playerElapsed >= playerInterval) {
    playerElapsed -= playerInterval;
    movePlayer();
    if (mode === "running") checkCollisions();
    if (mode !== "running") return;
  }
  if (ghostElapsed >= ghostInterval) {
    ghostElapsed -= ghostInterval;
    moveGhosts();
    checkCollisions();
    if (mode !== "running") return;
  }
  draw();
  frameId = requestAnimationFrame(tick);
}

function center(cell) {
  return [(cell % columns + .5) * tile, (Math.floor(cell / columns) + .5) * tile];
}

function position(actor, fraction) {
  const [x, y] = center(actor.cell);
  if (mode !== "running" || actor.from === actor.cell) return [x, y];
  const [fromX, fromY] = center(actor.from);
  return [fromX + (x - fromX) * fraction, fromY + (y - fromY) * fraction];
}

function dot(x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawScalp(x, y) {
  dot(x - 26, y + 5, 7, "#ed985e");
  dot(x + 26, y + 5, 7, "#ed985e");
  ctx.beginPath();
  ctx.ellipse(x, y, 28, 31, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#ffc586";
  ctx.fill();

  ctx.beginPath();
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#382638";
  ctx.moveTo(x - 9, y + 15);
  ctx.quadraticCurveTo(x, y + 23, x + 9, y + 15);
  ctx.stroke();
  dot(x - 10, y + 5, 2.5, "#382638");
  dot(x + 10, y + 5, 2.5, "#382638");
  dot(x, y + 11, 2, "#e59062");

  const locks = 16;
  const visible = Math.ceil(remaining * locks / startingHairCount);
  ctx.beginPath();
  for (let index = 0; index < locks; index++) {
    if ((index * 7) % locks >= visible) continue;
    const angle = -Math.PI + (index + .5) * Math.PI / locks;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    ctx.moveTo(x + dx * 26, y + dy * 28);
    ctx.quadraticCurveTo(x + dx * 36 - 4, y + dy * 40, x + dx * 36 + 2, y + dy * 38);
  }
  ctx.stroke();

  ctx.fillStyle = "#ffe9ac";
  ctx.font = "bold 8px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("JUANMI", x, y + 41);
}

function drawHair(cell, x, y, scalpX, scalpY) {
  if (releaseElapsed === 0) return;
  if (releaseElapsed < releaseDuration) {
    const delay = (cell % 12) * 38;
    const progress = Math.max(0, (releaseElapsed - delay) / (releaseDuration - delay));
    if (progress === 0) return;
    const travel = 1 - (1 - progress) ** 2;
    x = scalpX + (x - scalpX) * travel;
    y = scalpY + (y - scalpY) * travel - 24 * Math.sin(Math.PI * travel);
  }

  const big = hair[cell] === 2;
  const lean = cell % 2 ? 1 : -1;
  const length = big ? 8 : 4.5;
  ctx.beginPath();
  ctx.lineWidth = big ? 3.4 : 2;
  ctx.lineCap = "round";
  ctx.strokeStyle = big ? "#8cffef" : "#ffc082";
  ctx.moveTo(x - lean * length / 2, y + length / 2);
  ctx.quadraticCurveTo(x + lean * length, y - length / 4, x + lean * length / 4, y - length);
  ctx.stroke();
}

function drawGhost(ghost) {
  if (ghost.recovery > 0) return;
  const [x, y] = position(ghost, ghostElapsed / ghostInterval);
  ctx.beginPath();
  ctx.arc(x, y - 1, 10, Math.PI, 0);
  ctx.lineTo(x + 10, y + 9);
  ctx.lineTo(x + 5, y + 6);
  ctx.lineTo(x, y + 10);
  ctx.lineTo(x - 5, y + 6);
  ctx.lineTo(x - 10, y + 9);
  ctx.closePath();
  ctx.fillStyle = power ? "#a8a9ff" : ghost.color;
  ctx.fill();
  for (const eye of [-4, 4]) {
    dot(x + eye, y - 2, 2.5, "#fff8e8");
    dot(x + eye + 1, y - 2, power ? .9 : 1.3, "#171830");
  }
}

function drawPlayer() {
  const [x, y] = position(player, playerElapsed / playerInterval);
  dot(x, y, 12, power ? "#8cffef" : "#ffd66f");
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 10.5, 0, Math.PI * 2);
  ctx.clip();
  if (portrait.complete && portrait.naturalWidth > 0) {
    ctx.drawImage(portrait, x - 11, y - 11, 22, 22);
  } else {
    ctx.fillStyle = "#151b37";
    ctx.font = "bold 14px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("V", x, y);
  }
  ctx.restore();
}

function draw() {
  ctx.fillStyle = "#0d1330";
  ctx.fillRect(0, 0, size, size);
  for (let cell = 0; cell < board.length; cell++) {
    const [x, y] = center(cell);
    if (board[cell] === "#") {
      ctx.fillStyle = "#252e66";
      ctx.fillRect(x - tile / 2, y - tile / 2, tile, tile);
      ctx.fillStyle = "#384586";
      ctx.fillRect(x - tile / 2 + 1, y - tile / 2 + 1, tile - 2, 2);
    }
  }
  const [scalpX, scalpY] = center(scalpCell);
  drawScalp(scalpX, scalpY);
  for (let cell = 0; cell < hair.length; cell++) {
    if (hair[cell]) drawHair(cell, ...center(cell), scalpX, scalpY - 30);
  }
  ghosts.forEach(drawGhost);
  drawPlayer();
}

function steer(direction) {
  if (mode === "running") queued = steps[direction];
}

const keys = {
  arrowup: "up", w: "up", arrowleft: "left", a: "left",
  arrowdown: "down", s: "down", arrowright: "right", d: "right",
};

startButton.addEventListener("click", start);
pauseButton.addEventListener("click", pause);
document.querySelectorAll("[data-direction]").forEach(button => {
  button.addEventListener("click", () => steer(button.dataset.direction));
});
window.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  if (keys[key] && mode === "running") {
    event.preventDefault();
    steer(keys[key]);
  }
  if (key === "escape") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});

resetGame();
portrait.addEventListener("load", draw);
portrait.src = "player-face.jpg";
draw();
