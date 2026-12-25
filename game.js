import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = (selector) => document.querySelector(selector);

// ---------- Constants ----------
const BLOCK = 40;
const ROAD_RANGE = 4;
const WORLD_LIMIT = 166;
const LANE = 2.5;
const MAP_WORLD = 360;
const START_PLAYER = { x: -5.5, z: 9 };
const ENTER_RANGE = 6;
const START_CAR = { x: -2.5, z: 8, heading: 0 };
const COLORS = { pickup: 0x58e6e0, drop: 0xffd36b, car: 0xff812d, wrecked: 0x2b2b2e };
const TRAFFIC_COLORS = [0x48a9c8, 0xd8d8d2, 0x9c8bc4, 0xe4c35b, 0x6fbf8e];
const TRAFFIC_COUNT = 14;

const CAR = { maxSpeed: 32, maxReverse: 10, accel: 16, reverseAccel: 10, brake: 40, steer: 2.1, radius: 1.7 };
const FOOT = { walk: 6, sprint: 11, back: 3.5, turn: 3, radius: 0.5 };

// ---------- DOM ----------
const ui = {
  cash: $('#cash'),
  jobs: $('#jobs'),
  vehicle: $('#vehicle'),
  speed: $('#speed'),
  health: $('#healthBar'),
  carHealth: $('#carBar'),
  mission: $('#mission'),
  distance: $('#distance'),
  timer: $('#timer'),
  toast: $('#toast'),
  minimap: $('#minimap'),
  overlay: $('#overlay'),
  overlayKicker: $('#overlayKicker'),
  overlayTitle: $('#overlayTitle'),
  overlayText: $('#overlayText'),
  overlayBtn: $('#overlayBtn'),
};

const hudCache = new Map();
function setText(el, value) {
  if (hudCache.get(el) === value) return;
  hudCache.set(el, value);
  el.textContent = value;
}
function setBar(el, pct) {
  const value = Math.max(0, Math.round(pct));
  if (hudCache.get(el) === value) return;
  hudCache.set(el, value);
  el.style.width = `${value}%`;
  el.classList.toggle('low', value < 30);
}

let toastTimer = 0;
let lastToast = { text: '', at: 0 };
function toast(text) {
  const now = performance.now();
  if (text === lastToast.text && now - lastToast.at < 1500) return;
  lastToast = { text, at: now };
  ui.toast.textContent = text;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}

// ---------- Renderer & scene ----------
const mount = $('#game');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b9ca);
scene.fog = new THREE.Fog(0x87b9ca, 125, 360);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 700);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xc9edff, 0x3b4650, 2.0));
const sun = new THREE.DirectionalLight(0xffe2b0, 2.2);
sun.position.set(-90, 130, 70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, far: 400 });
scene.add(sun);

const materialCache = new Map();
function mat(color, roughness = 0.85) {
  const key = `${color}-${roughness}`;
  if (!materialCache.has(key)) materialCache.set(key, new THREE.MeshStandardMaterial({ color, roughness }));
  return materialCache.get(key);
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function cube(parent, x, y, z, sx, sy, sz, material, castShadow = true) {
  const m = new THREE.Mesh(boxGeo, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------- World ----------
const obstacles = [];
const BUILDING_COLORS = [0xe5a18d, 0x83b9c7, 0xd8bd85, 0x9e9acb, 0xb6c7c4, 0xd58eaa];

function buildWorld() {
  const roadMat = mat(0x252b35);
  const lineMat = mat(0xf0d78a);
  cube(scene, 0, -1, 0, 360, 2, 360, mat(0x426b55), false);

  for (let i = -ROAD_RANGE; i <= ROAD_RANGE; i++) {
    const p = i * BLOCK;
    cube(scene, p, 0.04, 0, 10, 0.12, 340, roadMat, false);
    cube(scene, 0, 0.05, p, 340, 0.12, 10, roadMat, false);
    for (let d = -160; d <= 160; d += 12) {
      if (Math.abs(d - Math.round(d / BLOCK) * BLOCK) > 6) {
        cube(scene, p, 0.115, d, 0.18, 0.025, 4, lineMat, false);
        cube(scene, d, 0.12, p, 4, 0.025, 0.18, lineMat, false);
      }
    }
  }

  for (let i = -ROAD_RANGE; i < ROAD_RANGE; i++) {
    for (let j = -ROAD_RANGE; j < ROAD_RANGE; j++) {
      const x = i * BLOCK + BLOCK / 2;
      const z = j * BLOCK + BLOCK / 2;
      cube(scene, x, 0.1, z, 29, 0.2, 29, mat(0x89969a), false);

      if ((i + j) % 5 === 0) {
        cube(scene, x, 0.22, z, 25, 0.15, 25, mat(0x5f9568), false);
        for (const dx of [-8, 8]) {
          for (const dz of [-8, 8]) {
            cube(scene, x + dx, 1.5, z + dz, 0.8, 3, 0.8, mat(0x73513b));
            cube(scene, x + dx, 4, z + dz, 4, 3.5, 4, mat(0x34724b));
            obstacles.push({ x: x + dx, z: z + dz, w: 1.2, d: 1.2 });
          }
        }
        continue;
      }

      const w = 18 + Math.random() * 6;
      const d = 18 + Math.random() * 6;
      const h = 9 + Math.random() * 24;
      cube(scene, x, h / 2 + 0.2, z, w, h, d, mat(BUILDING_COLORS[Math.floor(Math.random() * BUILDING_COLORS.length)]));
      cube(scene, x, h * 0.75 + 0.2, z, w + 0.2, 0.65, d + 0.2, mat(0x35485a), false);
      for (let yy = 3; yy < h - 2; yy += 4) cube(scene, x, yy, z, w + 0.08, 0.55, d + 0.08, mat(0x53677a), false);
      obstacles.push({ x, z, w, d });
    }
  }
}
buildWorld();

function blocked(x, z, r = 1) {
  if (Math.abs(x) > WORLD_LIMIT || Math.abs(z) > WORLD_LIMIT) return true;
  return obstacles.some((o) => Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r);
}

function moveActor(obj, dx, dz, r) {
  let hit = false;
  if (!blocked(obj.position.x + dx, obj.position.z, r)) obj.position.x += dx;
  else hit = true;
  if (!blocked(obj.position.x, obj.position.z + dz, r)) obj.position.z += dz;
  else hit = true;
  return hit;
}

const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const approach = (value, target, step) => (value < target ? Math.min(value + step, target) : Math.max(value - step, target));

// ---------- Models ----------
function carModel(color) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
  cube(g, 0, 0.85, 0, 2.2, 0.8, 4.2, body);
  cube(g, 0, 1.48, -0.25, 1.8, 0.7, 2.1, mat(0x253d4d, 0.35));
  const frontWheels = [];
  for (const x of [-1.12, 1.12]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = cube(g, x, 0.42, z, 0.35, 0.8, 0.85, mat(0x11151b));
      if (z > 0) frontWheels.push(wheel);
    }
  }
  for (const x of [-0.7, 0.7]) {
    cube(g, x, 0.95, 2.12, 0.4, 0.18, 0.12, mat(0xfff2b0, 0.3), false);
    cube(g, x, 0.95, -2.12, 0.4, 0.18, 0.12, mat(0xd9343a, 0.3), false);
  }
  g.userData.body = body;
  g.userData.frontWheels = frontWheels;
  return g;
}

function personModel() {
  const g = new THREE.Group();
  cube(g, 0, 0.9, 0, 0.65, 1, 0.4, mat(0xe85e89));
  cube(g, 0, 1.65, 0, 0.48, 0.48, 0.48, mat(0xc99472));
  cube(g, 0, 1.7, 0.25, 0.4, 0.12, 0.05, mat(0x1b2230), false);
  const legs = [-0.19, 0.19].map((x) => cube(g, x, 0.3, 0, 0.2, 0.6, 0.25, mat(0x26334a)));
  g.userData.legs = legs;
  return g;
}

const player = personModel();
scene.add(player);
const car = carModel(COLORS.car);
scene.add(car);

// Objective beacon
const marker = new THREE.Group();
const ringMat = new THREE.MeshBasicMaterial({ color: COLORS.pickup });
const beamMat = new THREE.MeshBasicMaterial({ color: COLORS.pickup, transparent: true, opacity: 0.35 });
const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.22, 8, 32), ringMat);
ring.rotation.x = Math.PI / 2;
ring.position.y = 0.3;
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 12, 10), beamMat);
beam.position.y = 6;
marker.add(ring, beam);
scene.add(marker);

// Arrow that floats above the player and points at the current objective
const guide = new THREE.Group();
const arrowGeo = new THREE.ConeGeometry(0.45, 1.3, 4);
arrowGeo.rotateX(Math.PI / 2);
const guideMat = new THREE.MeshBasicMaterial({ color: COLORS.pickup });
guide.add(new THREE.Mesh(arrowGeo, guideMat));
scene.add(guide);

// ---------- Game state ----------
const state = {
  mode: 'menu',
  driving: false,
  speed: 0,
  heading: 0,
  steer: 0,
  health: 100,
  carHealth: 100,
  carWrecked: false,
  cash: 0,
  jobs: 0,
  sinceHurt: 99,
  crashCooldown: 0,
  callCooldown: 0,
  walkCycle: 0,
};

const mission = {
  stage: 'pickup',
  pickup: new THREE.Vector3(),
  drop: new THREE.Vector3(),
  timeLeft: 0,
  wait: 0,
};

const activeActor = () => (state.driving ? car : player);

// ---------- Input ----------
const held = new Set();
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'brake',
};

addEventListener('keydown', (e) => {
  const action = KEYMAP[e.code];
  if (action) {
    e.preventDefault();
    held.add(action);
  }
  if (e.repeat) return;
  switch (e.code) {
    case 'KeyF':
    case 'KeyE':
      toggleCar();
      break;
    case 'KeyR':
      callCar();
      break;
    case 'KeyP':
    case 'KeyH':
    case 'Escape':
      togglePause();
      break;
    case 'Enter':
      if (state.mode !== 'playing') {
        e.preventDefault();
        primaryAction();
      }
      break;
  }
});
addEventListener('keyup', (e) => {
  const action = KEYMAP[e.code];
  if (action) held.delete(action);
});

function releaseAll() {
  held.clear();
  document.querySelectorAll('[data-hold].active').forEach((b) => b.classList.remove('active'));
}
addEventListener('blur', () => {
  releaseAll();
  if (state.mode === 'playing') togglePause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseAll();
    if (state.mode === 'playing') togglePause();
  }
});

document.querySelectorAll('[data-hold]').forEach((button) => {
  const action = button.dataset.hold;
  const release = () => {
    held.delete(action);
    button.classList.remove('active');
  };
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    held.add(action);
    button.classList.add('active');
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => button.addEventListener(ev, release));
  button.addEventListener('contextmenu', (e) => e.preventDefault());
});

const tapActions = { enter: () => toggleCar(), call: () => callCar(), pause: () => togglePause() };
document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    tapActions[button.dataset.action]?.();
  });
  button.addEventListener('contextmenu', (e) => e.preventDefault());
});

ui.overlayBtn.addEventListener('click', () => {
  ui.overlayBtn.blur();
  primaryAction();
});

// ---------- Screens ----------
function showOverlay({ kicker, title, text, button }) {
  ui.overlayKicker.textContent = kicker;
  ui.overlayTitle.textContent = title;
  ui.overlayText.textContent = text;
  ui.overlayBtn.textContent = button;
  ui.overlay.dataset.kind = title.toLowerCase();
  ui.overlay.classList.add('show');
}
const hideOverlay = () => ui.overlay.classList.remove('show');

function primaryAction() {
  if (state.mode === 'menu') {
    state.mode = 'playing';
    hideOverlay();
    newMission();
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    hideOverlay();
  } else if (state.mode === 'wasted') {
    respawn();
  }
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    releaseAll();
    showOverlay({ kicker: 'GAME PAUSED', title: 'PAUSED', text: 'Take a breather. Your delivery timer is frozen.', button: 'RESUME' });
  } else if (state.mode === 'paused') {
    primaryAction();
  }
}

function wasted() {
  state.mode = 'wasted';
  releaseAll();
  const fee = Math.min(state.cash, 100 + Math.round(state.cash * 0.1));
  state.cash -= fee;
  showOverlay({
    kicker: 'YOU WERE TAKEN TO THE HOSPITAL',
    title: 'WASTED',
    text: fee > 0 ? `Hospital bill: -$${fee}. The current delivery was cancelled.` : 'The current delivery was cancelled.',
    button: 'RESPAWN',
  });
}

function respawn() {
  state.health = 100;
  state.driving = false;
  state.speed = 0;
  state.heading = 0;
  state.sinceHurt = 99;
  player.visible = true;
  player.position.set(START_PLAYER.x, 0, START_PLAYER.z);
  placeCar(START_CAR);
  repairCar();
  state.mode = 'playing';
  hideOverlay();
  newMission();
}

// ---------- Vehicle actions ----------
function placeCar({ x, z, heading }) {
  car.position.set(x, 0, z);
  car.rotation.y = heading;
  state.speed = 0;
}

function repairCar() {
  state.carHealth = 100;
  state.carWrecked = false;
  car.userData.body.color.setHex(COLORS.car);
}

function wreckCar() {
  state.carHealth = 0;
  state.carWrecked = true;
  state.speed = 0;
  car.userData.body.color.setHex(COLORS.wrecked);
  if (state.driving) {
    exitCar(true);
    damagePlayer(15);
  }
  toast('Your car is wrecked! Press R to call a new one.');
}

function toggleCar() {
  if (state.mode !== 'playing') return;
  if (state.driving) {
    exitCar(false);
    return;
  }
  if (state.carWrecked) {
    toast('Your car is wrecked. Press R to call a new one.');
    return;
  }
  const distance = flatDistance(player.position, car.position);
  if (distance < ENTER_RANGE) {
    state.driving = true;
    state.speed = 0;
    player.visible = false;
    toast('Engine on. W to accelerate, Space to brake.');
  } else {
    toast(`Your car is ${Math.round(distance)} m away. Walk closer or press R.`);
  }
}

function exitCar(force) {
  if (!force && Math.abs(state.speed) > 3) {
    toast('Slow down before getting out.');
    return;
  }
  const h = car.rotation.y;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const candidates = [
    [fz * 2.6, -fx * 2.6],
    [-fz * 2.6, fx * 2.6],
    [-fx * 3.8, -fz * 3.8],
    [fx * 3.8, fz * 3.8],
  ];
  const spot = candidates.find(([dx, dz]) => !blocked(car.position.x + dx, car.position.z + dz, FOOT.radius + 0.1)) ?? [0, 0];
  player.position.set(car.position.x + spot[0], 0, car.position.z + spot[1]);
  state.heading = h;
  state.driving = false;
  state.speed = 0;
  player.visible = true;
  if (!force) toast('You stepped out of the car.');
}

function nearestRoadSpot(pos) {
  const clampRoad = (v) => THREE.MathUtils.clamp(v, -158, 158);
  const roadX = THREE.MathUtils.clamp(Math.round(pos.x / BLOCK), -ROAD_RANGE, ROAD_RANGE) * BLOCK;
  const roadZ = THREE.MathUtils.clamp(Math.round(pos.z / BLOCK), -ROAD_RANGE, ROAD_RANGE) * BLOCK;
  let spot;
  if (Math.abs(pos.x - roadX) <= Math.abs(pos.z - roadZ)) {
    spot = { x: roadX - LANE, z: clampRoad(pos.z), heading: 0 };
    if (Math.hypot(spot.x - pos.x, spot.z - pos.z) < 3.5) spot.z = clampRoad(spot.z + 6);
  } else {
    spot = { x: clampRoad(pos.x), z: roadZ + LANE, heading: Math.PI / 2 };
    if (Math.hypot(spot.x - pos.x, spot.z - pos.z) < 3.5) spot.x = clampRoad(spot.x + 6);
  }
  return spot;
}

function callCar() {
  if (state.mode !== 'playing') return;
  if (state.driving) {
    if (Math.abs(state.speed) > 3) {
      toast('Stop the car before resetting it.');
      return;
    }
    placeCar(nearestRoadSpot(car.position));
    toast('Car reset onto the nearest road.');
    return;
  }
  if (state.callCooldown > 0) {
    toast(`Car service available in ${Math.ceil(state.callCooldown)} s.`);
    return;
  }
  placeCar(nearestRoadSpot(player.position));
  repairCar();
  state.callCooldown = 10;
  toast('A fresh car was delivered to the nearest road.');
}

// ---------- Damage ----------
function damagePlayer(amount) {
  state.health -= amount;
  state.sinceHurt = 0;
  if (state.health <= 0) {
    state.health = 0;
    wasted();
  }
}

function damageCar(amount) {
  if (state.carWrecked) return;
  state.carHealth -= amount;
  if (state.carHealth <= 0) wreckCar();
}

// ---------- Missions ----------
function randomIntersection(awayFrom, minDist) {
  for (let i = 0; i < 80; i++) {
    const x = (Math.floor(Math.random() * 7) - 3) * BLOCK;
    const z = (Math.floor(Math.random() * 7) - 3) * BLOCK;
    if (Math.hypot(x - awayFrom.x, z - awayFrom.z) >= minDist) return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(120, 0, 80);
}

function setObjectiveColor(color) {
  ringMat.color.setHex(color);
  beamMat.color.setHex(color);
  guideMat.color.setHex(color);
}

function newMission() {
  mission.stage = 'pickup';
  mission.pickup = randomIntersection(activeActor().position, 50);
  mission.drop = randomIntersection(mission.pickup, 90);
  mission.timeLeft = 0;
  marker.position.copy(mission.pickup);
  marker.visible = true;
  setObjectiveColor(COLORS.pickup);
  setText(ui.mission, 'Pick up the package at the cyan beacon.');
  toast('New job: collect the package at the cyan beacon.');
}

function endMission(message, wait) {
  mission.stage = 'cooldown';
  mission.wait = wait;
  marker.visible = false;
  setText(ui.mission, 'Waiting for the next job…');
  toast(message);
}

function updateMission(dt) {
  if (mission.stage === 'cooldown') {
    mission.wait -= dt;
    if (mission.wait <= 0) newMission();
    return;
  }
  const pos = activeActor().position;
  if (mission.stage === 'pickup') {
    if (flatDistance(pos, mission.pickup) < 5) {
      const route = Math.abs(mission.drop.x - mission.pickup.x) + Math.abs(mission.drop.z - mission.pickup.z);
      mission.timeLeft = Math.round(route / 13 + 15);
      mission.stage = 'deliver';
      marker.position.copy(mission.drop);
      setObjectiveColor(COLORS.drop);
      setText(ui.mission, 'Deliver the package to the gold beacon before time runs out.');
      toast(`Package collected! Deliver it within ${mission.timeLeft} s.`);
    }
    return;
  }
  mission.timeLeft -= dt;
  if (flatDistance(pos, mission.drop) < 5) {
    const bonus = Math.round(Math.max(0, mission.timeLeft) * 10);
    const reward = 250 + state.jobs * 25 + bonus;
    state.cash += reward;
    state.jobs += 1;
    state.health = Math.min(100, state.health + 15);
    endMission(`Delivered! +$${reward} (time bonus $${bonus})`, 2.5);
  } else if (mission.timeLeft <= 0) {
    endMission('Out of time. The delivery failed.', 3);
  }
}

// ---------- Traffic ----------
const traffic = [];

function trafficForward(t) {
  const { axis, dir } = t.userData;
  return axis === 'z' ? [0, dir] : [dir, 0];
}

function spawnTraffic(t) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const axis = Math.random() < 0.5 ? 'z' : 'x';
    const dir = Math.random() < 0.5 ? 1 : -1;
    const road = (Math.floor(Math.random() * (ROAD_RANGE * 2 + 1)) - ROAD_RANGE) * BLOCK;
    const along = Math.random() * 300 - 150;
    const x = axis === 'z' ? road - dir * LANE : along;
    const z = axis === 'z' ? along : road + dir * LANE;
    const nearPlayer = Math.hypot(x - START_CAR.x, z - START_CAR.z) < 30;
    const overlaps = traffic.some((o) => o !== t && Math.hypot(o.position.x - x, o.position.z - z) < 10);
    if (nearPlayer || overlaps) continue;
    t.position.set(x, 0, z);
    t.rotation.y = axis === 'z' ? (dir > 0 ? 0 : Math.PI) : dir * (Math.PI / 2);
    t.userData.axis = axis;
    t.userData.dir = dir;
    return;
  }
}

for (let i = 0; i < TRAFFIC_COUNT; i++) {
  const t = carModel(TRAFFIC_COLORS[i % TRAFFIC_COLORS.length]);
  t.userData.speed = 0;
  t.userData.cruise = 7 + Math.random() * 4;
  t.userData.waiting = 0;
  t.userData.ignore = 0;
  scene.add(t);
  traffic.push(t);
  spawnTraffic(t);
}

function isAhead(t, fx, fz, px, pz, lateral) {
  const dx = px - t.position.x;
  const dz = pz - t.position.z;
  const along = dx * fx + dz * fz;
  const side = Math.abs(dx * fz - dz * fx);
  return along > 0 && along < 9 && side < lateral;
}

function updateTraffic(dt) {
  for (const t of traffic) {
    const u = t.userData;
    const [fx, fz] = trafficForward(t);
    let obstructed = false;
    if (u.ignore > 0) {
      u.ignore -= dt;
    } else {
      for (const other of traffic) {
        if (other !== t && isAhead(t, fx, fz, other.position.x, other.position.z, 2.4)) {
          obstructed = true;
          break;
        }
      }
      if (!obstructed && isAhead(t, fx, fz, car.position.x, car.position.z, 2.6)) obstructed = true;
      if (!obstructed && !state.driving && isAhead(t, fx, fz, player.position.x, player.position.z, 1.6)) obstructed = true;
    }

    u.speed = approach(u.speed, obstructed ? 0 : u.cruise, (obstructed ? 16 : 5) * dt);
    if (obstructed && u.speed < 0.5) {
      u.waiting += dt;
      if (u.waiting > 3) {
        u.waiting = 0;
        u.ignore = 1.2;
      }
    } else {
      u.waiting = 0;
    }

    t.position.x += fx * u.speed * dt;
    t.position.z += fz * u.speed * dt;
    if (u.axis === 'z' && Math.abs(t.position.z) > 168) t.position.z = -Math.sign(t.position.z) * 168;
    if (u.axis === 'x' && Math.abs(t.position.x) > 168) t.position.x = -Math.sign(t.position.x) * 168;
  }
}

function handleCollisions() {
  for (const t of traffic) {
    const u = t.userData;

    const cdx = car.position.x - t.position.x;
    const cdz = car.position.z - t.position.z;
    const carDist = Math.hypot(cdx, cdz);
    if (carDist < 3.3 && carDist > 0.001) {
      const push = 3.3 - carDist;
      moveActor(car, (cdx / carDist) * push, (cdz / carDist) * push, CAR.radius);
      if (state.driving) {
        const impact = Math.abs(state.speed) + u.speed * 0.5;
        if (state.crashCooldown <= 0 && impact > 4) {
          damageCar(impact * 1.4);
          state.crashCooldown = 0.6;
          if (!state.carWrecked) toast('Crash! Watch the traffic.');
        }
        state.speed *= -0.3;
        u.speed = 0;
      }
    }

    if (!state.driving && player.visible) {
      const pdx = player.position.x - t.position.x;
      const pdz = player.position.z - t.position.z;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 2 && pDist > 0.001) {
        const push = 2 - pDist + (u.speed > 3 ? 1.5 : 0);
        moveActor(player, (pdx / pDist) * push, (pdz / pDist) * push, FOOT.radius);
        if (u.speed > 3 && state.sinceHurt > 1) {
          damagePlayer(20 + u.speed * 1.5);
          if (state.mode === 'playing') toast('You got hit by a car!');
        }
      }
    }
  }
}

// ---------- Player & car movement ----------
function updatePlayer(dt) {
  const throttle = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
  const turn = (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0);

  if (!state.driving) {
    state.heading += turn * FOOT.turn * dt;
    const pace = throttle > 0 ? (held.has('sprint') ? FOOT.sprint : FOOT.walk) : FOOT.back;
    const v = throttle * pace;
    moveActor(player, Math.sin(state.heading) * v * dt, Math.cos(state.heading) * v * dt, FOOT.radius);
    player.rotation.y = state.heading;

    const moving = throttle !== 0;
    state.walkCycle = moving ? state.walkCycle + dt * pace * 1.6 : 0;
    const swing = Math.sin(state.walkCycle) * 0.18;
    player.userData.legs[0].position.z = moving ? swing : 0;
    player.userData.legs[1].position.z = moving ? -swing : 0;
    player.position.y = moving ? Math.abs(Math.sin(state.walkCycle)) * 0.06 : 0;
    return;
  }

  if (throttle > 0) state.speed += (state.speed < 0 ? CAR.brake : CAR.accel) * dt;
  else if (throttle < 0) state.speed -= (state.speed > 0 ? CAR.brake : CAR.reverseAccel) * dt;
  else state.speed = approach(state.speed, 0, 2 * dt);
  state.speed *= Math.exp(-(throttle ? 0.25 : 0.9) * dt);
  if (held.has('brake')) state.speed = approach(state.speed, 0, CAR.brake * dt);
  state.speed = THREE.MathUtils.clamp(state.speed, -CAR.maxReverse, CAR.maxSpeed);

  state.steer = approach(state.steer, turn, 6 * dt);
  const grip = THREE.MathUtils.clamp(Math.abs(state.speed) / 8, 0, 1) * (1 - Math.min(Math.abs(state.speed) / 90, 0.3));
  car.rotation.y += state.steer * CAR.steer * grip * Math.sign(state.speed) * dt;
  for (const wheel of car.userData.frontWheels) wheel.rotation.y = state.steer * 0.45;

  const dx = Math.sin(car.rotation.y) * state.speed * dt;
  const dz = Math.cos(car.rotation.y) * state.speed * dt;
  if (moveActor(car, dx, dz, CAR.radius)) {
    const impact = Math.abs(state.speed);
    if (impact > 7 && state.crashCooldown <= 0) {
      damageCar((impact - 5) * 2.2);
      state.crashCooldown = 0.6;
      if (!state.carWrecked) toast('Crash! Your car took damage.');
    }
    state.speed *= impact > 7 ? -0.3 : 0.5;
  }
}

// ---------- Camera & effects ----------
const camTarget = new THREE.Vector3();
let dayTime = 0;

function updateCamera(dt) {
  const a = activeActor();
  const h = state.driving ? car.rotation.y : state.heading;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const back = state.driving ? 12 + Math.abs(state.speed) * 0.08 : 8;
  camTarget.set(a.position.x - fx * back, state.driving ? 6.5 : 5, a.position.z - fz * back);
  camera.position.lerp(camTarget, 1 - Math.exp(-5 * dt));
  camera.lookAt(a.position.x + fx * 3, 1.5, a.position.z + fz * 3);
  const fov = 62 + (state.driving ? Math.abs(state.speed) * 0.35 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-3 * dt));
    camera.updateProjectionMatrix();
  }
}

function updateEffects(dt) {
  const now = performance.now();
  marker.rotation.y += dt * 0.8;
  beamMat.opacity = 0.22 + 0.13 * Math.sin(now * 0.004);

  const a = activeActor();
  guide.visible = state.mode === 'playing' && marker.visible;
  if (guide.visible) {
    guide.position.set(a.position.x, (state.driving ? 3.4 : 2.7) + Math.sin(now * 0.005) * 0.12, a.position.z);
    guide.rotation.y = Math.atan2(marker.position.x - a.position.x, marker.position.z - a.position.z);
  }

  if (state.mode === 'playing') dayTime += dt;
  const daylight = 0.72 + 0.28 * Math.sin(dayTime * 0.035);
  sun.intensity = 1.1 + daylight;
  scene.background.setRGB(0.035 + 0.28 * daylight, 0.075 + 0.38 * daylight, 0.12 + 0.48 * daylight);
  scene.fog.color.copy(scene.background);
}

// ---------- HUD & minimap ----------
const mapCtx = ui.minimap.getContext('2d');
const MAP_SIZE = ui.minimap.width;
const toMap = (v) => MAP_SIZE / 2 + (v / MAP_WORLD) * MAP_SIZE;
const mapBase = document.createElement('canvas');
mapBase.width = mapBase.height = MAP_SIZE;
(function drawMapBase() {
  const c = mapBase.getContext('2d');
  c.fillStyle = '#101d28';
  c.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
  c.fillStyle = '#22384a';
  for (const o of obstacles) {
    if (o.w < 2) continue;
    c.fillRect(toMap(o.x - o.w / 2), toMap(o.z - o.d / 2), (o.w / MAP_WORLD) * MAP_SIZE, (o.d / MAP_WORLD) * MAP_SIZE);
  }
  c.strokeStyle = '#667783';
  c.lineWidth = (10 / MAP_WORLD) * MAP_SIZE;
  for (let i = -ROAD_RANGE; i <= ROAD_RANGE; i++) {
    const p = toMap(i * BLOCK);
    c.beginPath();
    c.moveTo(p, toMap(-170));
    c.lineTo(p, toMap(170));
    c.moveTo(toMap(-170), p);
    c.lineTo(toMap(170), p);
    c.stroke();
  }
})();

function drawMap() {
  const ctx = mapCtx;
  ctx.drawImage(mapBase, 0, 0);
  const dot = (x, z, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(toMap(x), toMap(z), r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const t of traffic) dot(t.position.x, t.position.z, '#9fb3bd', 1.8);
  if (marker.visible) {
    const color = mission.stage === 'deliver' ? '#ffd36b' : '#58e6e0';
    dot(marker.position.x, marker.position.z, color, 5.5);
    ctx.strokeStyle = '#07141d';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  if (!state.driving) dot(car.position.x, car.position.z, state.carWrecked ? '#5a5f66' : '#ff812d', 4);

  const a = activeActor();
  const h = state.driving ? car.rotation.y : state.heading;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const px = toMap(a.position.x);
  const pz = toMap(a.position.z);
  ctx.fillStyle = state.driving ? '#ff812d' : '#ffffff';
  ctx.strokeStyle = '#07141d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + fx * 7, pz + fz * 7);
  ctx.lineTo(px - fx * 4 + fz * 4.5, pz - fz * 4 - fx * 4.5);
  ctx.lineTo(px - fx * 4 - fz * 4.5, pz - fz * 4 + fx * 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function updateHud() {
  setText(ui.cash, `$${state.cash.toLocaleString()}`);
  setText(ui.jobs, String(state.jobs));
  setText(ui.vehicle, state.driving ? 'DRIVING' : 'ON FOOT');
  setText(ui.speed, state.driving ? `${Math.round(Math.abs(state.speed) * 3.6)} KM/H` : 'ON FOOT');
  setBar(ui.health, state.health);
  setBar(ui.carHealth, state.carHealth);

  if (mission.stage === 'cooldown' || state.mode === 'menu') {
    setText(ui.distance, '—');
    setText(ui.timer, '');
  } else {
    const target = mission.stage === 'pickup' ? mission.pickup : mission.drop;
    setText(ui.distance, `${Math.round(flatDistance(activeActor().position, target))} M AWAY`);
    setText(ui.timer, mission.stage === 'deliver' ? `${Math.max(0, Math.ceil(mission.timeLeft))} S LEFT` : 'NO TIME LIMIT');
    ui.timer.classList.toggle('urgent', mission.stage === 'deliver' && mission.timeLeft < 10);
  }
}

// ---------- Main loop ----------
function update(dt) {
  if (state.mode !== 'playing') return;
  state.sinceHurt += dt;
  state.crashCooldown -= dt;
  state.callCooldown = Math.max(0, state.callCooldown - dt);
  if (state.sinceHurt > 5 && state.health < 100) state.health = Math.min(100, state.health + 4 * dt);

  updatePlayer(dt);
  updateTraffic(dt);
  handleCollisions();
  if (state.mode === 'playing') updateMission(dt);
}

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  updateCamera(dt);
  updateEffects(dt);
  updateHud();
  drawMap();
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- Boot ----------
player.position.set(START_PLAYER.x, 0, START_PLAYER.z);
placeCar(START_CAR);
marker.visible = false;
camera.position.set(START_PLAYER.x, 5, START_PLAYER.z - 8);
showOverlay({
  kicker: 'BROWSER EDITION',
  title: 'NEON COAST',
  text: 'Grab packages at the cyan beacon and deliver them to the gold beacon before the clock runs out. Your orange car is parked right next to you.',
  button: 'START GAME',
});
frame();

const loading = $('#loading');
loading.style.opacity = '0';
setTimeout(() => loading.remove(), 550);
