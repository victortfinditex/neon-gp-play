"use strict";

const canvas = document.querySelector("#track");
const ctx = canvas.getContext("2d");
const panel = document.querySelector("#panel");
const startButton = document.querySelector("#start");
const pauseButton = document.querySelector("#pause");
const scoreDisplay = document.querySelector("#score");
const bestDisplay = document.querySelector("#best");
const leftButton = document.querySelector("#left");
const rightButton = document.querySelector("#right");
const panelTag = document.querySelector("#panel-tag");
const panelTitle = document.querySelector("#panel-title");
const panelText = document.querySelector("#panel-text");

const width = 360;
const height = 525;
const laneCenters = [90, 180, 270];
const playerY = 435;
const carWidth = 43;
const carHeight = 70;
const playerAvatarSize = 56;
const playerAvatar = new Image();
const trafficColors = ["#e5dfd6", "#bdb7ac", "#9f9a90", "#d2cdc4"];
const recordKey = "neon-gp-best";

let mode = "ready";
let lane = 1;
let playerX = laneCenters[lane];
let traffic = [];
let distance = 0;
let stripeOffset = 0;
let spawnTimer = 0;
let lastFrame = 0;
let frameId = 0;
let best = 0;

try {
  best = Math.max(0, Number(localStorage.getItem(recordKey)) || 0);
} catch {
  // El juego también funciona con el almacenamiento deshabilitado.
}

function showScore() {
  scoreDisplay.textContent = `${Math.floor(distance)} m`;
  bestDisplay.textContent = `${Math.floor(Math.max(best, distance))} m`;
}

function drawCar(center, y, color) {
  const x = center - carWidth / 2;
  ctx.fillStyle = "#111110";
  for (const wheelY of [y + 13, y + 49]) {
    ctx.fillRect(x - 3, wheelY, 7, 14);
    ctx.fillRect(x + carWidth - 4, wheelY, 7, 14);
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, carWidth, carHeight, [11, 11, 8, 8]);
  ctx.fill();
  ctx.fillStyle = "#333230";
  ctx.beginPath();
  ctx.roundRect(x + 7, y + 19, carWidth - 14, 31, [8, 8, 4, 4]);
  ctx.fill();
  ctx.fillStyle = "#f7f4ee";
  ctx.fillRect(center - 2, y + 24, 4, 19);
  ctx.fillRect(x + 5, y + 6, 8, 4);
  ctx.fillRect(x + carWidth - 13, y + 6, 8, 4);
  ctx.fillStyle = "#55514b";
  ctx.fillRect(x + 5, y + carHeight - 8, 8, 4);
  ctx.fillRect(x + carWidth - 13, y + carHeight - 8, 8, 4);
}

function drawPlayer() {
  const centerY = playerY + carHeight / 2;
  const radius = playerAvatarSize / 2;
  const scaleX = canvas.width / width;
  const scaleY = canvas.height / height;
  const scale = Math.min(scaleX, scaleY);

  ctx.save();
  ctx.translate(playerX, centerY);
  ctx.scale(scale / scaleX, scale / scaleY);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);

  ctx.save();
  ctx.clip();
  if (playerAvatar.complete && playerAvatar.naturalWidth > 0) {
    ctx.drawImage(playerAvatar, -radius, -radius, playerAvatarSize, playerAvatarSize);
  } else {
    ctx.fillStyle = "#252421";
    ctx.fill();
    ctx.fillStyle = "#fffdfa";
    ctx.font = "28px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("V", 0, 0);
  }
  ctx.restore();

  ctx.strokeStyle = "#fffdfa";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function draw() {
  ctx.fillStyle = "#171715";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#292826";
  ctx.fillRect(45, 0, 270, height);
  ctx.fillStyle = "#b7b0a5";
  ctx.fillRect(44, 0, 3, height);
  ctx.fillRect(313, 0, 3, height);
  for (let y = stripeOffset - 64; y < height; y += 64) {
    ctx.fillStyle = "#b7b0a5";
    ctx.fillRect(134, y, 3, 28);
    ctx.fillRect(224, y, 3, 28);
    ctx.fillStyle = "#716b62";
    ctx.fillRect(37, y, 7, 32);
    ctx.fillRect(316, y, 7, 32);
  }
  for (const car of traffic) drawCar(car.x, car.y, car.color);
  drawPlayer();
}

function resize() {
  const bounds = canvas.getBoundingClientRect();
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(bounds.width * scale));
  canvas.height = Math.max(1, Math.round(bounds.height * scale));
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  draw();
}

function showPanel(tag, title, text, action) {
  panelTag.textContent = tag;
  panelTitle.textContent = title;
  panelText.textContent = text;
  startButton.textContent = action;
  panel.hidden = false;
  pauseButton.disabled = true;
  startButton.focus({ preventScroll: true });
}

function start() {
  if (mode !== "paused") {
    lane = 1;
    playerX = laneCenters[lane];
    traffic = [];
    distance = 0;
    stripeOffset = 0;
    spawnTimer = .55;
  }
  mode = "running";
  lastFrame = 0;
  pauseButton.disabled = false;
  panel.hidden = true;
  pauseButton.focus({ preventScroll: true });
  showScore();
  frameId = requestAnimationFrame(tick);
}

function pause() {
  if (mode !== "running") return;
  mode = "paused";
  cancelAnimationFrame(frameId);
  showPanel("CARRERA EN PAUSA", "Boxes", "Tu carrera te espera.", "Continuar");
}

function finish() {
  mode = "finished";
  const score = Math.floor(distance);
  const record = score > best;
  if (record) {
    best = score;
    try {
      localStorage.setItem(recordKey, String(best));
    } catch {
      // El récord sigue disponible durante esta visita.
    }
  }
  showPanel(record ? "NUEVO RÉCORD" : "FIN DE CARRERA", "¡Choque!", `Has recorrido ${score} m.`, "Volver a correr");
}

function steer(direction) {
  if (mode !== "running") return;
  lane = Math.min(laneCenters.length - 1, Math.max(0, lane + direction));
}

function addTraffic() {
  const first = Math.floor(Math.random() * laneCenters.length);
  const blocked = [first];
  if (distance > 120 && Math.random() < .45) {
    blocked.push((first + 1 + Math.floor(Math.random() * 2)) % laneCenters.length);
  }
  for (const trafficLane of blocked) {
    const color = trafficColors[Math.floor(Math.random() * trafficColors.length)];
    traffic.push({ x: laneCenters[trafficLane], y: -carHeight, color });
  }
}

function tick(now) {
  if (mode !== "running") return;
  const elapsed = lastFrame ? Math.min((now - lastFrame) / 1000, .035) : 0;
  lastFrame = now;
  const speed = Math.min(440, 165 + distance * .85);
  distance += speed * elapsed * .095;
  stripeOffset = (stripeOffset + speed * elapsed) % 64;
  playerX += (laneCenters[lane] - playerX) * Math.min(1, elapsed * 15);
  spawnTimer -= elapsed;
  if (spawnTimer <= 0) {
    addTraffic();
    spawnTimer = Math.max(.62, 1.16 - distance / 850);
  }
  for (const car of traffic) car.y += speed * elapsed;
  traffic = traffic.filter(car => car.y < height);
  draw();
  showScore();
  const collision = traffic.some(car => Math.abs(car.x - playerX) < carWidth - 9
    && Math.abs(car.y - playerY) < carHeight - 10);
  if (collision) {
    finish();
    return;
  }
  frameId = requestAnimationFrame(tick);
}

startButton.addEventListener("click", start);
pauseButton.addEventListener("click", pause);
leftButton.addEventListener("click", () => steer(-1));
rightButton.addEventListener("click", () => steer(1));
window.addEventListener("keydown", event => {
  if (["ArrowLeft", "ArrowRight"].includes(event.key) && mode === "running") {
    event.preventDefault();
    if (!event.repeat) steer(event.key === "ArrowLeft" ? -1 : 1);
  }
  if (event.key === "Escape") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
playerAvatar.addEventListener("load", draw);
playerAvatar.src = "player-face.jpg";
new ResizeObserver(resize).observe(canvas);
showScore();
resize();
