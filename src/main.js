import './style.css';
import * as THREE from 'three';
import { createAtlas, createCrackTextures } from './engine/textures.js';
import { World } from './world/world.js';
import { PlayerControls } from './player/controls.js';
import { Inventory } from './player/inventory.js';
import { raycastVoxel } from './world/raycast.js';
import { B, BLOCK_DEFS, DEFAULT_HOTBAR, STARTING_TOOLS, ITEM_DEFS, isBlockItem, itemName } from './world/blocks.js';
import { RECIPES, matchRecipe, consumeGrid, fillGrid, returnGrid, canFill, gridHasItems, recipeIngredients } from './player/crafting.js';
import { UI } from './ui/ui.js';
import { NetClient } from './net/client.js';
import { CHUNK_HEIGHT } from './world/constants.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const skyColor = new THREE.Color(0x8fc0ff);
scene.background = skyColor;
scene.fog = new THREE.Fog(skyColor, 45, 130);
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 400);
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x4a4030, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e0, 1.05); sun.position.set(80, 120, 40); scene.add(sun);

const atlas = createAtlas();
const crackTextures = createCrackTextures(10);
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 20260101;
const world = new World(scene, atlas, seed);
const inventory = new Inventory(36);
for (const id of STARTING_TOOLS) inventory.add(id, 1);
inventory.add(B.CRAFTING_TABLE, 1);
const controls = new PlayerControls(camera, renderer.domElement, world);
const spawn = world.findSpawn();
controls.teleport(spawn); controls.setSpawn(spawn); camera.position.set(spawn.x, spawn.y + 1.62, spawn.z);

const creativeHotbar = DEFAULT_HOTBAR.slice(0, 9);
const remotePlayers = new Map();
const knownPlayers = new Map();
const craftGrid = new Array(9).fill(null);
let myId = null, started = false, selected = 0;
let leftHeld = false, rightHeld = false, mining = null, placeCooldown = 0, lastCreativeBreak = 0, currentTarget = null, timeOfDay = 0.28;
let fps = 0, fpsAccum = 0, fpsFrames = 0;
let money = 250, shards = 0, afk = false, homePos = null, spawnProtected = 28;
let lastInvSync = 0;

const highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x101010, transparent: true, opacity: 0.6 }));
highlight.visible = false; scene.add(highlight);
const crackMaterials = crackTextures.map((tex) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), crackMaterials[0]); crackMesh.visible = false; scene.add(crackMesh);
const _eye = new THREE.Vector3(); const _dir = new THREE.Vector3();
let ui;

function getHotbarItems() { return controls.mode === 'creative' ? creativeHotbar.map((id) => (id ? { id, count: 0 } : null)) : inventory.slots.slice(0, 9); }
function syncInventoryNow() {
  if (net.connected) net.sendInvSync(inventory.toJSON());
}
function refreshHotbar() { ui.renderHotbar(getHotbarItems(), selected); syncInventoryNow(); }
function getSelectedId() { if (controls.mode === 'creative') return creativeHotbar[selected] || 0; const slot = inventory.get(selected); return slot ? slot.id : 0; }
function selectHotbar(index) { selected = Math.max(0, Math.min(8, index)); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); }
function rerenderInventory() { ui.renderInventory({ mode: controls.mode, slots: inventory.slots, palette: Object.values(B).filter((v) => v > 0) }); }
function setCrack(progress) {
  const active = progress > 0 && progress < 1 && currentTarget && controls.mode === 'survival';
  if (!active) { crackMesh.visible = false; return; }
  const stage = Math.min(crackMaterials.length - 1, Math.floor(progress * crackMaterials.length));
  crackMesh.material = crackMaterials[stage];
  crackMesh.position.set(currentTarget.x + 0.5, currentTarget.y + 0.5, currentTarget.z + 0.5);
  crackMesh.visible = true;
}
function buildCraftingData() {
  const match = matchRecipe(craftGrid);
  return { grid: craftGrid, output: match ? { id: match.out.id, count: match.out.count } : null, recipes: RECIPES.map((recipe) => ({ recipe, can: canFill(inventory, recipe), ingredients: recipeIngredients(recipe) })), invSlots: inventory.slots };
}
function renderCrafting() { ui.renderCrafting(buildCraftingData()); }
function openCrafting() {
  if (!started || controls.mode !== 'survival') { if (started) ui.showToast('Crafting is a survival feature'); return; }
  if (ui.inventoryOpen) ui.setInventoryOpen(false);
  if (gridHasItems(craftGrid)) returnGrid(inventory, craftGrid);
  craftGrid.fill(null);
  if (document.pointerLockElement) document.exitPointerLock();
  ui.setCraftingOpen(true); renderCrafting();
}
function closeCrafting() {
  if (!ui.craftingOpen) return;
  if (gridHasItems(craftGrid)) returnGrid(inventory, craftGrid);
  craftGrid.fill(null); refreshHotbar(); ui.setCraftingOpen(false); ui.refreshOverlays(); controls.requestLock();
}
function openChat(prefill='') { if (!started || ui.craftingOpen) return; if (ui.inventoryOpen) ui.setInventoryOpen(false); if (document.pointerLockElement) document.exitPointerLock(); ui.openChat(prefill); }
function closeChat() { ui.closeChat(); ui.refreshOverlays(); controls.requestLock(); }
function sendChat(text) {
  const trimmed = String(text || '').trim().slice(0, 200); if (!trimmed) return;
  if (net.connected) net.sendChat(trimmed); else { ui.addChatMessage({ name: net.name, text: trimmed, self: true }); ui.addChatMessage({ system: true, text: 'Offline: not sent.' }); }
}
function rebuildTablist() { ui.setTablist([...knownPlayers.values()], myId); }
function setMode(mode) { controls.mode = mode; controls.flying = false; if (mode === 'creative') for (let i=0;i<9;i++) if(!creativeHotbar[i]) creativeHotbar[i]=DEFAULT_HOTBAR[i]; refreshHotbar(); ui.setModeLabel(mode); if (ui.inventoryOpen) rerenderInventory(); syncHud(); }
function toggleInventory(open) { if (!started) return; if (open) { if (document.pointerLockElement) document.exitPointerLock(); ui.setInventoryOpen(true); rerenderInventory(); } else { ui.setInventoryOpen(false); controls.requestLock(); } ui.refreshOverlays(); }
function onStart(mode) { started = true; setMode(mode); ui.setStarted(true); selectHotbar(0); refreshHotbar(); controls.requestLock(); ui.refreshOverlays(); ui.showToast(`DonutSMP mode: ${mode}. Use /rtp then /sethome.`); }
function intersectsPlayer(px, py, pz) {
  const minX=controls.pos.x-0.3,maxX=controls.pos.x+0.3,minY=controls.pos.y,maxY=controls.pos.y+1.8,minZ=controls.pos.z-0.3,maxZ=controls.pos.z+0.3;
  return px+1>minX && px<maxX && py+1>minY && py<maxY && pz+1>minZ && pz<maxZ;
}
function breakBlock(target) {
  const def = BLOCK_DEFS[target.id]; if (!def || def.hardness === Infinity) return;
  world.setBlock(target.x, target.y, target.z, 0);
  if (controls.mode === 'survival') { const drop = def.drop ?? target.id; if (drop) inventory.add(drop, 1); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); }
}
function placeBlock() {
  const sel = getSelectedId(); if (!sel || !isBlockItem(sel)) return false; if (!currentTarget) return false;
  const n = currentTarget.normal; if (n.x===0&&n.y===0&&n.z===0) return false;
  const px=currentTarget.place.x, py=currentTarget.place.y, pz=currentTarget.place.z;
  if (py < 0 || py >= CHUNK_HEIGHT) return false;
  const existing = world.getBlock(px,py,pz); if (existing !== 0 && existing !== B.WATER) return false;
  if (intersectsPlayer(px,py,pz)) return false;
  if (Math.abs(px) <= spawnProtected && Math.abs(pz) <= spawnProtected) { ui.showToast('Spawn is protected'); return false; }
  world.setBlock(px,py,pz, sel);
  if (controls.mode === 'survival') { inventory.remove(sel, 1); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); }
  return true;
}
function handleMining(dt) {
  if (!currentTarget) { mining=null; ui.setMining(0); setCrack(0); return; }
  const def = BLOCK_DEFS[currentTarget.id]; if (!def || def.hardness === Infinity) { mining=null; ui.setMining(0); setCrack(0); return; }
  if (controls.mode === 'creative') { const now=performance.now(); if (now-lastCreativeBreak>140){ breakBlock(currentTarget); lastCreativeBreak=now; } ui.setMining(0); setCrack(0); return; }
  if (!mining || mining.x!==currentTarget.x||mining.y!==currentTarget.y||mining.z!==currentTarget.z) mining={x:currentTarget.x,y:currentTarget.y,z:currentTarget.z,progress:0};
  const selId=getSelectedId(); const tool = selId ? ITEM_DEFS[selId] : null;
  let speed=1; if (tool && def.tool && tool.tool===def.tool) speed = 3 + (tool.tier||1);
  const time = Math.max(0.08, def.hardness / speed);
  mining.progress += dt/time; ui.setMining(mining.progress); setCrack(mining.progress);
  if (mining.progress >= 1) { breakBlock(currentTarget); mining=null; ui.setMining(0); setCrack(0); }
}

function explodeAt(x,y,z,radius=3,damage=14) {
  // block destruction
  for (let dx=-radius; dx<=radius; dx++) for (let dy=-radius; dy<=radius; dy++) for (let dz=-radius; dz<=radius; dz++) {
    const d2 = dx*dx+dy*dy+dz*dz; if (d2 > radius*radius) continue;
    const bx=x+dx, by=y+dy, bz=z+dz; const id=world.getBlock(bx,by,bz);
    if (!id || id===B.BEDROCK || id===B.WATER) continue;
    const def=BLOCK_DEFS[id]; if (!def) continue;
    if (id===B.OBSIDIAN && Math.random() < 0.7) continue; // obsidian resists
    world.setBlock(bx,by,bz,0);
  }
  // self damage
  const d = controls.pos.distanceTo(new THREE.Vector3(x+0.5,y+0.5,z+0.5));
  if (d < radius+2) {
    const dmg = Math.max(0, damage * (1 - d/(radius+2)));
    if (dmg > 0) applyDamage(dmg, 'an end crystal');
    controls.vel.addScaledVector(controls.pos.clone().sub(new THREE.Vector3(x+0.5,y+0.5,z+0.5)).normalize(), Math.max(0, 10-d*2));
  }
  ui.showToast('Crystal exploded!');
}
function tryTotemSave() {
  const idx = inventory.slots.findIndex(s => s && s.id === 202);
  if (idx < 0) return false;
  inventory.removeAt(idx, 1);
  controls.health = 8; controls.hunger = Math.max(controls.hunger, 8);
  ui.showToast('Totem of Undying saved you!');
  refreshHotbar(); if (ui.inventoryOpen) rerenderInventory();
  return true;
}
function damagePlayer(amount, source='PvP') {
  if (controls.mode !== 'survival') return;
  controls.health -= amount;
  if (controls.health <= 0) {
    if (tryTotemSave()) return;
    controls.respawn();
    ui.showToast(`You died to ${source}. Respawned at spawn.`);
    ui.addChatMessage({system:true,text:`You died to ${source}. Use /home or /rtp.`});
  } else {
    ui.showToast(`-${amount.toFixed(1)} HP (${source})`);
  }
}

function useSelectedItem() {
  const sel = getSelectedId(); if (!sel) return false;
  const def = ITEM_DEFS[sel]; if (!def) return false;
  if (def.usable === 'food') {
    controls.health = Math.min(controls.maxHealth, controls.health + 8);
    controls.hunger = Math.min(controls.maxHunger, controls.hunger + 10);
    inventory.remove(sel, 1); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory();
    ui.showToast('Ate Golden Apple (+HP/+Food)'); return true;
  }
  return false;
}
function placeCrystal(target) {
  const n = target.normal; const px=target.place.x, py=target.place.y, pz=target.place.z;
  // place on obsidian/bedrock/stone
  const base = world.getBlock(target.x,target.y,target.z);
  if (![B.OBSIDIAN,B.BEDROCK,B.STONE,B.COBBLESTONE].includes(base)) { ui.showToast('Place crystals on obsidian/stone.'); return false; }
  if (world.getBlock(px,py,pz) !== 0) return false;
  // consume and explode immediately for PvP chaos style
  inventory.remove(201,1); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory();
  explodeAt(px,py,pz,3,16);
  return true;
}

function handleRightClickAction() {
  if (currentTarget && currentTarget.id === B.CRAFTING_TABLE) { openCrafting(); return; }
  const sel = getSelectedId();
  if (sel === 201 && currentTarget) { if (controls.mode==='survival') placeCrystal(currentTarget); return; }
  if (sel && ITEM_DEFS[sel]?.usable === 'food') { useSelectedItem(); return; }
  if (currentTarget && controls.mode==='survival' && sel && !isBlockItem(sel)) {
    // maybe attack remote player? ignore
  }
  placeCooldown = 0; if (placeBlock()) placeCooldown = 0.16;
}

function tryMeleeAttack() {
  // hit nearest remote player in crosshair range
  const origin = controls.getEyePosition(new THREE.Vector3());
  const dir = controls.getForward(new THREE.Vector3());
  let best=null, bestDist=4.2;
  for (const [id, rp] of remotePlayers.entries()) {
    const p = rp.group.position;
    // approximate center
    const center = new THREE.Vector3(p.x, p.y+1.0, p.z);
    const to = center.clone().sub(origin); const dist = to.length();
    if (dist > bestDist) continue;
    const dot = to.normalize().dot(dir);
    if (dot < 0.92) continue;
    best = {id, dist};
  }
  if (best && net.connected) { net.sendPvPHit(best.id, 2); ui.showToast('Hit!'); return true; }
  return false;
}

function updateInteractions(dt) {
  if (!started || ui.inventoryOpen || ui.craftingOpen || ui.chatOpen || !controls.locked) { currentTarget=null; highlight.visible=false; mining=null; ui.setMining(0); setCrack(0); return; }
  controls.getEyePosition(_eye); controls.getForward(_dir);
  currentTarget = raycastVoxel(world, _eye, _dir, 5.5);
  if (currentTarget) { highlight.visible=true; highlight.position.set(currentTarget.x+0.5,currentTarget.y+0.5,currentTarget.z+0.5); } else highlight.visible=false;
  if (leftHeld) {
    // in survival, melee attempt if no block very close? keep mining priority
    handleMining(dt);
  } else { mining=null; ui.setMining(0); setCrack(0); }
  placeCooldown -= dt;
  if (rightHeld && placeCooldown <= 0) { handleRightClickAction(); placeCooldown = 0.18; }
}

function addRemotePlayer(p) {
  if (!p || p.id === myId || remotePlayers.has(p.id)) return;
  const group = new THREE.Group();
  const hue = ((p.id * 67) % 360) / 360;
  const color = new THREE.Color().setHSL(hue, 0.55, 0.55);
  const bodyMat = new THREE.MeshLambertMaterial({ color });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xe8b98a });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.2, 0.38), bodyMat); body.position.y = 0.95; group.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), skinMat); head.position.y = 1.8; group.add(head);
  group.position.set(p.x||0,p.y||0,p.z||0); group.rotation.y = p.yaw || 0;
  scene.add(group);
  remotePlayers.set(p.id, { group, target: new THREE.Vector3(p.x||0,p.y||0,p.z||0) });
}
function moveRemotePlayer(m) { const r = remotePlayers.get(m.id); if (!r) return; r.target.set(m.x,m.y,m.z); r.yaw = m.yaw; }
function removeRemotePlayer(id) { const r = remotePlayers.get(id); if (!r) return; scene.remove(r.group); r.group.traverse((o)=>{ if(o.geometry) o.geometry.dispose(); if(o.material) o.material.dispose(); }); remotePlayers.delete(id); }
function updateRemotePlayers(dt) { const t = 1 - Math.exp(-12*dt); for (const r of remotePlayers.values()) { r.group.position.lerp(r.target,t); if (r.yaw!==undefined){ let diff=r.yaw-r.group.rotation.y; while(diff>Math.PI) diff-=Math.PI*2; while(diff<-Math.PI) diff+=Math.PI*2; r.group.rotation.y += diff*t; } } }

const skyDay = new THREE.Color(0x8fc0ff); const skyNight = new THREE.Color(0x060912);
function updateSky(dt) { timeOfDay = (timeOfDay + dt/300) % 1; const angle=timeOfDay*Math.PI*2 - Math.PI/2; const elev=Math.sin(angle); const dayFactor=THREE.MathUtils.clamp((elev+0.25)/0.75,0,1); sun.position.set(Math.cos(angle)*140, Math.max(elev,-0.3)*140+12, 50); sun.intensity=0.12+dayFactor*1.05; hemi.intensity=0.22+dayFactor*0.7; skyColor.copy(skyNight).lerp(skyDay,dayFactor); scene.fog.color.copy(skyColor); }

function syncHud() { ui.setEconomy(money, shards, afk, homePos); }

const net = new NetClient({
  onStatus(state, text) { ui.setNet(text, state); },
  onInit(msg) {
    myId = msg.id ?? null; knownPlayers.clear(); if (myId!=null) knownPlayers.set(myId,{id:myId,name:net.name});
    for (const id of [...remotePlayers.keys()]) removeRemotePlayer(id);
    if (Array.isArray(msg.edits)) for (const e of msg.edits) { if (Array.isArray(e)) world.applyRemoteEdit(e[0],e[1],e[2],e[3]); else if (e && typeof e==='object') world.applyRemoteEdit(e.x,e.y,e.z,e.id); }
    if (Array.isArray(msg.players)) for (const p of msg.players) { knownPlayers.set(p.id,{id:p.id,name:p.name}); addRemotePlayer(p); }
    if (Number.isFinite(msg.spawnProtected)) spawnProtected = msg.spawnProtected;
    rebuildTablist(); ui.setNet('online','online');
    if (msg.seed && msg.seed !== seed) ui.showToast('Note: server uses a different world seed');
  },
  onEdit(msg) { world.applyRemoteEdit(msg.x,msg.y,msg.z,msg.id); },
  onJoin(player) { if(!player) return; knownPlayers.set(player.id,{id:player.id,name:player.name}); addRemotePlayer(player); rebuildTablist(); if(started) ui.addChatMessage({system:true,text:`${player.name} joined`}); },
  onLeave(id) { const info=knownPlayers.get(id); knownPlayers.delete(id); removeRemotePlayer(id); rebuildTablist(); if(started && info) ui.addChatMessage({system:true,text:`${info.name} left`}); },
  onMove(msg) { moveRemotePlayer(msg); },
  onChat(msg) { if (!msg || typeof msg.text !== 'string') return; ui.addChatMessage({ name: msg.name, text: msg.text, system: !!msg.system, self: msg.id === myId }); },
  onEconomy(msg) { if (Number.isFinite(msg.money)) money = msg.money; if (Number.isFinite(msg.shards)) shards = msg.shards; afk = !!msg.afk; homePos = msg.home || homePos; syncHud(); },
  onTeleport(msg) { if (!msg) return; controls.teleport(new THREE.Vector3(msg.x, msg.y, msg.z)); controls.maxAirY = msg.y; if (msg.reason==='afk') afk=true; if (msg.reason==='afk_leave') afk=false; syncHud(); },
  onGive(msg) { if (!msg) return; const left = inventory.add(msg.item, msg.count||1); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); if (left>0) ui.showToast(`Inventory full, ${left} items lost.`); },
  onKit(msg) { for (const it of (msg.items||[])) inventory.add(it.id, it.count||1); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); ui.showToast('Starter kit received.'); },
  onInv(msg) { if (msg && Array.isArray(msg.inventory)) { inventory.load(msg.inventory); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); } },
  onSellRequest(msg) { const have = inventory.count(msg.item); if (have < msg.count) { net.send({type:'sell_fail', token: msg.token}); return; } inventory.remove(msg.item, msg.count); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); net.send({type:'sell_confirm', token: msg.token, count: msg.count}); },
  onOrderRequest(msg) { const have = inventory.count(msg.item); if (have < msg.count) { net.send({type:'order_fail', token: msg.token}); return; } inventory.remove(msg.item, msg.count); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); net.send({type:'order_confirm', token: msg.token, count: msg.count}); },
  onAhSellRequest(msg) { // sell currently selected hotbar item
    const sel = getSelectedId(); if (!sel || !inventory.has(sel, msg.count||1)) { net.send({type:'ah_sell_fail', token: msg.token}); return; }
    inventory.remove(sel, msg.count||1); refreshHotbar(); if (ui.inventoryOpen) rerenderInventory(); net.send({type:'ah_sell_confirm', token: msg.token, item: sel, count: msg.count||1}); },
  onPvpDamage(msg) { damagePlayer(msg.damage || 1, msg.fromName || 'a player'); },
});

world.onEdit = (x, y, z, id) => net.sendEdit(x, y, z, id);

ui = new UI({
  onStart,
  onResume() { controls.requestLock(); },
  onHotbarSelect(index) { selectHotbar(index); },
  onInventorySlotClick(index) { inventory.swap(index, selected); refreshHotbar(); rerenderInventory(); },
  onPaletteClick(id) { creativeHotbar[selected] = id; refreshHotbar(); rerenderInventory(); },
  onCraftingGridClick(index) { const slot = craftGrid[index]; if (!slot) return; inventory.add(slot.id, slot.count); craftGrid[index] = null; refreshHotbar(); renderCrafting(); },
  onCraftingInvClick(index) { const slot = inventory.get(index); if (!slot) return; const empty = craftGrid.indexOf(null); if (empty < 0) return; const id = slot.id; inventory.removeAt(index, 1); craftGrid[empty] = { id, count: 1 }; refreshHotbar(); renderCrafting(); },
  onCraftingOutput() { const recipe = matchRecipe(craftGrid); if (!recipe) return; consumeGrid(craftGrid); inventory.add(recipe.out.id, recipe.out.count); refreshHotbar(); renderCrafting(); ui.showToast(`Crafted ${itemName(recipe.out.id)}`); },
  onFillRecipe(recipe) { if (gridHasItems(craftGrid)) returnGrid(inventory, craftGrid); if (fillGrid(inventory, recipe, craftGrid)) { refreshHotbar(); renderCrafting(); } else ui.showToast('Not enough materials'); },
  onCraftingClose() { closeCrafting(); },
  onChatSend(text) { sendChat(text); },
  onChatClose() { closeChat(); },
  onCloseInventory() { toggleInventory(false); },
  getLocked() { return controls.locked; },
}, atlas.icons);

refreshHotbar(); rerenderInventory(); ui.setNet('connecting', 'connecting'); syncHud();
const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const wsHost = window.location.host || 'localhost:3000';
net.connect(`${wsProto}//${wsHost}/ws`);

document.addEventListener('pointerlockchange', () => { if (!controls.locked) { leftHeld=false; rightHeld=false; } ui.refreshOverlays(); });
renderer.domElement.addEventListener('mousedown', (e) => {
  if (!controls.locked || ui.inventoryOpen || ui.craftingOpen || ui.chatOpen) return;
  if (e.button === 0) { leftHeld = true; tryMeleeAttack(); }
  else if (e.button === 2) { handleRightClickAction(); rightHeld = true; }
});
window.addEventListener('mouseup', (e) => { if (e.button===0) leftHeld=false; if (e.button===2) rightHeld=false; });
window.addEventListener('blur', () => { leftHeld=false; rightHeld=false; ui.showTablist(false); });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('wheel', (e) => { if (!controls.locked) return; const dir = e.deltaY>0?1:-1; selectHotbar((selected + dir + 9) % 9); e.preventDefault(); }, { passive:false });

document.addEventListener('keydown', (e) => {
  if (ui.isChatOpen()) return;
  if (e.code === 'Tab' && started) { e.preventDefault(); ui.showTablist(true); return; }
  if (e.code === 'Escape') { if (ui.craftingOpen) { closeCrafting(); e.preventDefault(); return; } if (ui.inventoryOpen) { toggleInventory(false); e.preventDefault(); return; } }
  if (e.code === 'KeyE' && started) { if (ui.craftingOpen) { closeCrafting(); e.preventDefault(); return; } toggleInventory(!ui.inventoryOpen); e.preventDefault(); return; }
  if ((e.code === 'KeyT' || e.code === 'Enter' || e.code === 'Slash') && started && !ui.craftingOpen && !ui.inventoryOpen && controls.locked) { e.preventDefault(); openChat(e.code==='Slash' ? '/' : ''); return; }
  if (e.code === 'KeyC' && started && !ui.inventoryOpen && !ui.craftingOpen) { setMode(controls.mode === 'creative' ? 'survival' : 'creative'); ui.showToast(`Mode: ${controls.mode}`); return; }
  if (e.code === 'KeyM' && started && !ui.inventoryOpen && !ui.craftingOpen) { sendChat('/shop'); return; }
  if (e.code === 'KeyH' && started && !ui.inventoryOpen && !ui.craftingOpen) { sendChat('/home'); return; }
  if (e.code === 'KeyB' && started && !ui.inventoryOpen && !ui.craftingOpen) { sendChat('/balance'); return; }
  if (controls.locked && !ui.inventoryOpen && !ui.craftingOpen && /^Digit[1-9]$/.test(e.code)) { selectHotbar(Number(e.code.slice(5)) - 1); }
});
document.addEventListener('keyup', (e) => { if (e.code === 'Tab') ui.showTablist(false); });
window.addEventListener('resize', () => { camera.aspect = window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

let last = performance.now();
function animate(now) {
  const dt = Math.min(0.05, (now-last)/1000); last = now;
  fpsAccum += dt; fpsFrames++; if (fpsAccum >= 0.5) { fps = Math.round(fpsFrames/fpsAccum); fpsAccum=0; fpsFrames=0; }
  controls.update(dt); world.update(controls.pos); updateInteractions(dt); updateRemotePlayers(dt); updateSky(dt);
  net.sendMove(controls.pos, controls.yaw, controls.pitch);
  if (now - lastInvSync > 5000) { lastInvSync = now; if (net.connected) net.sendStateSync({ inventory: inventory.toJSON(), x: controls.pos.x, y: controls.pos.y, z: controls.pos.z, yaw: controls.yaw, pitch: controls.pitch }); }
  ui.updateState(controls.getState(), { fps, money, shards, afk });
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
  if (import.meta.env.DEV) window.__vortex = { world, controls, inventory, ui, net, sendChat };
}
requestAnimationFrame(animate);
