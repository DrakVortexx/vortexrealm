import { itemColor, itemName } from '../world/blocks.js';

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

export class UI {
  constructor(callbacks, icons = {}) {
    this.cb = callbacks;
    this.icons = icons || {};
    this.mode = 'survival';
    this.selected = 0;
    this.inventoryOpen = false;
    this.craftingOpen = false;
    this.chatOpen = false;
    this.started = false;
    this._toastTimer = null;

    this.root = el('div', 'vr-ui');
    document.body.appendChild(this.root);

    this.crosshair = el('div', 'crosshair', this.root);

    this.miningWrap = el('div', 'mining-wrap', this.root);
    this.miningFill = el('div', 'mining-fill', this.miningWrap);

    this.hud = el('div', 'hud', this.root);
    this.coordsEl = el('div', 'hud-line hud-coords', this.hud, 'x 0  y 0  z 0');
    this.modeEl = el('div', 'hud-line hud-mode', this.hud, 'Survival');
    this.fpsEl = el('div', 'hud-line hud-fps', this.hud, '0 fps');
    this.netEl = el('div', 'hud-line hud-net', this.hud, 'offline');
    this.moneyEl = el('div', 'hud-line hud-money', this.hud, ' | 0 shards');

    this.vitals = el('div', 'vitals', this.root);
    this.healthWrap = el('div', 'vital health', this.vitals);
    el('span', 'vital-label', this.healthWrap, 'HP');
    const healthBar = el('div', 'vital-bar', this.healthWrap);
    this.healthFill = el('div', 'vital-fill', healthBar);
    this.hungerWrap = el('div', 'vital hunger', this.vitals);
    el('span', 'vital-label', this.hungerWrap, 'Food');
    const hungerBar = el('div', 'vital-bar', this.hungerWrap);
    this.hungerFill = el('div', 'vital-fill', hungerBar);

    this.hotbar = el('div', 'hotbar', this.root);
    this.hotbarSlots = [];
    for (let i = 0; i < 9; i++) {
      const slot = el('div', 'slot', this.hotbar);
      el('span', 'slot-key', slot, String(i + 1));
      const content = el('div', 'slot-content', slot);
      slot.addEventListener('click', () => this.cb.onHotbarSelect(i));
      this.hotbarSlots.push({ root: slot, content });
    }

    this.toastEl = el('div', 'toast', this.root);

    this.chatEl = el('div', 'chat', this.root);
    this.chatLog = el('div', 'chat-log', this.chatEl);
    this.chatInput = el('input', 'chat-input', this.chatEl);
    this.chatInput.type = 'text';
    this.chatInput.maxLength = 200;
    this.chatInput.placeholder = 'Say something... (Enter to send, Esc to cancel)';
    this.chatInput.autocomplete = 'off';
    this.chatInput.spellcheck = false;
    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter') {
        e.preventDefault();
        const text = this.chatInput.value.trim();
        this.closeChat();
        if (text) this.cb.onChatSend?.(text);
        this.cb.onChatClose?.();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        this.closeChat();
        this.cb.onChatClose?.();
      }
    });

    this.tablist = el('div', 'tablist', this.root);
    this.tabTitle = el('div', 'tablist-title', this.tablist, 'Players â€” 1');
    this.tabRows = el('div', 'tablist-rows', this.tablist);

    this.startScreen = el('div', 'start-screen', this.root);
    const startPanel = el('div', 'panel start-panel', this.startScreen);
    el('h1', 'title', startPanel, 'VORTEXREALM');
    el('p', 'tagline', startPanel, 'An infinite voxel sandbox in your browser');
    const controls = el('div', 'controls-help', startPanel);
    [
      'WASD move Â· Mouse look Â· Space jump',
      'Left click mine Â· Right click place',
      'Right-click a Crafting Table to craft',
      '1-9 select Â· Scroll hotbar Â· E inventory',
      'T chat Â· Hold Tab players Â· C creative',
      'Shift sprint Â· Double Space fly (creative)',
    ].forEach((line) => el('div', 'help-line', controls, line));
    const modes = el('div', 'modes', startPanel);
    this.survivalBtn = el('button', 'mode-btn', modes, 'Play Survival');
    this.survivalBtn.addEventListener('click', () => this.cb.onStart('survival'));
    this.creativeBtn = el('button', 'mode-btn creative', modes, 'Play Creative');
    this.creativeBtn.addEventListener('click', () => this.cb.onStart('creative'));
    this.startNet = el('div', 'start-net', startPanel, 'connecting to VortexRealm server...');

    this.pauseScreen = el('div', 'pause-screen', this.root);
    const pausePanel = el('div', 'panel pause-panel', this.pauseScreen);
    el('h2', 'pause-title', pausePanel, 'Paused');
    el('p', 'pause-hint', pausePanel, 'Click anywhere to resume');
    this.pauseScreen.addEventListener('click', () => this.cb.onResume());

    this.inventoryScreen = el('div', 'inventory-screen', this.root);
    const invPanel = el('div', 'panel inv-panel', this.inventoryScreen);
    const invHeader = el('div', 'inv-header', invPanel);
    this.invTitle = el('h2', 'inv-title', invHeader, 'Inventory');
    const closeBtn = el('button', 'close-btn', invHeader, 'Close (E)');
    closeBtn.addEventListener('click', () => this.cb.onCloseInventory());
    const invBody = el('div', 'inv-body', invPanel);
    this.invLeft = el('div', 'inv-left', invBody);
    this.invGrid = el('div', 'inv-grid', this.invLeft);
    this.invRight = el('div', 'inv-right', invBody);
    el('h3', 'inv-subtitle', this.invRight, 'Crafting');
    this.recipeList = el('div', 'recipe-list', this.invRight);
    this.invHint = el('div', 'inv-hint', invPanel, '');

    this.craftingScreen = el('div', 'craft-screen', this.root);
    const craftPanel = el('div', 'panel craft-panel', this.craftingScreen);
    const craftHeader = el('div', 'inv-header', craftPanel);
    el('h2', 'inv-title', craftHeader, 'Crafting Table');
    const craftClose = el('button', 'close-btn', craftHeader, 'Close (E)');
    craftClose.addEventListener('click', () => this.cb.onCraftingClose());
    const craftBody = el('div', 'craft-body', craftPanel);
    const craftLeft = el('div', 'craft-left', craftBody);
    const craftTop = el('div', 'craft-top', craftLeft);
    this.craftGridEl = el('div', 'craft-grid', craftTop);
    el('div', 'craft-arrow', craftTop, '\u2192');
    this.craftOuter = el('div', 'craft-output-wrap', craftTop);
    this.craftOutput = el('div', 'slot craft-output empty', this.craftOuter);
    this.craftOutput.addEventListener('click', () => this.cb.onCraftingOutput());
    el('div', 'craft-out-label', this.craftOuter, 'Craft');
    const invSection = el('div', 'craft-inv-section', craftLeft);
    el('h3', 'inv-subtitle', invSection, 'Inventory');
    this.craftInv = el('div', 'inv-grid', invSection);
    const book = el('div', 'craft-book', craftBody);
    el('h3', 'inv-subtitle', book, 'Recipe Book');
    this.craftRecipes = el('div', 'recipe-list', book);
    this.craftHint = el('div', 'inv-hint', craftPanel,
      'Click items in your inventory to add them to the grid, or click a recipe to fill the grid for you.');

    this.refreshOverlays();
  }

  applyIcon(ico, id) {
    const url = this.icons[id];
    if (url) {
      ico.classList.add('has-img');
      ico.style.backgroundImage = `url(${url})`;
      ico.textContent = '';
      return;
    }
    ico.style.background = itemColor(id);
  }

  makeSlot(item, opts = {}) {
    const slot = el('div', 'slot');
    if (item && item.id) {
      slot.classList.add('filled');
      slot.style.setProperty('--c', itemColor(item.id));
      const content = el('div', 'slot-content', slot);
      const ico = el('div', 'ico', content);
      this.applyIcon(ico, item.id);
      if (item.count && item.count > 1) {
        el('span', 'count', content, String(item.count));
      }
      slot.title = itemName(item.id) + (item.count > 1 ? ` (${item.count})` : '');
    } else {
      slot.classList.add('empty');
    }
    if (opts.key !== undefined) el('span', 'slot-key', slot, String(opts.key));
    if (opts.selected) slot.classList.add('selected');
    if (opts.hot) slot.classList.add('hot');
    if (opts.onClick) slot.addEventListener('click', opts.onClick);
    return slot;
  }

  renderHotbar(items, selected) {
    this.selected = selected;
    for (let i = 0; i < this.hotbarSlots.length; i++) {
      const { root, content } = this.hotbarSlots[i];
      root.classList.toggle('selected', i === selected);
      content.innerHTML = '';
      const item = items[i];
      if (item && item.id) {
        root.classList.add('filled');
        root.classList.remove('empty');
        root.style.setProperty('--c', itemColor(item.id));
        const ico = el('div', 'ico', content);
        this.applyIcon(ico, item.id);
        if (item.count && item.count > 1) el('span', 'count', content, String(item.count));
        root.title = itemName(item.id);
      } else {
        root.classList.remove('filled');
        root.classList.add('empty');
        root.title = '';
      }
    }
  }

  renderInventory(data) {
    this.mode = data.mode;
    this.invGrid.innerHTML = '';
    this.recipeList.innerHTML = '';

    if (data.mode === 'survival') {
      this.invTitle.textContent = 'Inventory';
      for (let i = 0; i < 36; i++) {
        const item = data.slots[i] || null;
        const slot = this.makeSlot(item, {
          hot: i < 9,
          selected: i < 9 && i === this.selected,
          onClick: () => this.cb.onInventorySlotClick(i),
        });
        if (i < 9) slot.classList.add('hotbar-row');
        this.invGrid.appendChild(slot);
      }
      this.invHint.textContent = 'Click an item to swap it with your selected hotbar slot (1-9).';
      el('div', 'recipe-empty', this.recipeList,
        'Mining and building happen anywhere, but crafting needs a Crafting Table. '
        + 'You start with one in your inventory: place it, then right-click it to open the 3x3 grid '
        + 'and recipe book.');
      return;
    }

    this.invTitle.textContent = 'Block Palette';
    const palette = data.palette;
    for (const id of palette) {
      const slot = this.makeSlot({ id, count: 0 }, {
        onClick: () => this.cb.onPaletteClick(id),
      });
      this.invGrid.appendChild(slot);
    }
    this.invHint.textContent = 'Click a block to put it in your selected hotbar slot (1-9).';
    const msg = el('div', 'recipe-empty', this.recipeList,
      'Creative mode has unlimited blocks. Switch to Survival (C) to gather and craft.');
    msg.classList.add('muted');
  }

  setCraftingOpen(open) {
    this.craftingOpen = open;
    this.craftingScreen.classList.toggle('visible', open);
    this.refreshOverlays();
  }

  renderCrafting(data) {
    this.craftGridEl.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const slot = this.makeSlot(data.grid[i], {
        onClick: () => this.cb.onCraftingGridClick(i),
      });
      this.craftGridEl.appendChild(slot);
    }

    this.craftOutput.innerHTML = '';
    this.craftOutput.classList.toggle('filled', !!data.output);
    this.craftOutput.classList.toggle('empty', !data.output);
    if (data.output) {
      this.craftOutput.title = `${itemName(data.output.id)}${data.output.count > 1 ? ` (${data.output.count})` : ''}`;
      const content = el('div', 'slot-content', this.craftOutput);
      const ico = el('div', 'ico', content);
      this.applyIcon(ico, data.output.id);
      if (data.output.count > 1) el('span', 'count', content, String(data.output.count));
    } else {
      this.craftOutput.title = 'Craft result';
    }

    this.craftInv.innerHTML = '';
    for (let i = 0; i < 36; i++) {
      const slot = this.makeSlot(data.invSlots[i], {
        hot: i < 9,
        onClick: () => this.cb.onCraftingInvClick(i),
      });
      if (i < 9) slot.classList.add('hotbar-row');
      this.craftInv.appendChild(slot);
    }

    this.craftRecipes.innerHTML = '';
    for (const entry of data.recipes) {
      const recipe = entry.recipe;
      const can = entry.can;
      const row = el('button', `recipe${can ? '' : ' disabled'}`, this.craftRecipes);
      row.type = 'button';
      const top = el('div', 'recipe-top', row);
      const ico = el('div', 'ico small', top);
      this.applyIcon(ico, recipe.out.id);
      el('span', 'recipe-name', top, `${itemName(recipe.out.id)} x${recipe.out.count}`);
      el('div', 'recipe-ing', row,
        entry.ingredients.map((x) => `${x.count}\u00d7 ${itemName(x.id)}`).join(' + '));
      el('div', 'recipe-ing recipe-fill', row, can ? 'Click to fill grid' : 'Missing materials');
      if (can) row.addEventListener('click', () => this.cb.onFillRecipe(recipe));
      this.craftRecipes.appendChild(row);
    }
  }

  openChat(prefill='') {
    if (this.chatOpen) return;
    this.chatOpen = true;
    this.chatEl.classList.add('open');
    this.chatInput.value = prefill || '';
    this.chatInput.focus();
    this.refreshOverlays();
  }

  closeChat() {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.chatEl.classList.remove('open');
    this.chatInput.value = '';
    this.chatInput.blur();
    this.refreshOverlays();
  }

  isChatOpen() {
    return this.chatOpen;
  }

  addChatMessage(msg) {
    const row = el('div', 'chat-msg', this.chatLog);
    if (msg.system) {
      row.classList.add('system');
      row.textContent = msg.text;
    } else {
      if (msg.self) row.classList.add('self');
      el('span', 'who', row, `${msg.name || 'Player'}: `);
      el('span', 'chat-text', row, msg.text);
    }
    while (this.chatLog.childElementCount > 40) this.chatLog.firstElementChild.remove();
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }

  setTablist(players, myId) {
    const list = [...players].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    this.tabTitle.textContent = `Players \u2014 ${list.length}`;
    this.tabRows.innerHTML = '';
    for (const p of list) {
      const row = el('div', 'tab-row', this.tabRows);
      if (p.id === myId) row.classList.add('me');
      el('span', 'tab-name', row, p.id === myId ? `${p.name} (you)` : p.name);
    }
    if (list.length === 0) el('div', 'tab-row', this.tabRows, 'No players online');
  }

  showTablist(show) {
    this.tablist.classList.toggle('visible', !!show && this.started && !this.chatOpen);
  }

  updateState(state, info) {
    const p = state.pos;
    this.coordsEl.textContent = `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  z ${p.z.toFixed(1)}`;
    let modeText = state.mode === 'creative' ? 'Creative' : 'Survival';
    if (state.flying) modeText += ' \u00b7 Flying';
    else if (state.inWater) modeText += ' \u00b7 Swimming';
    this.modeEl.textContent = modeText;
    if (info && info.fps !== undefined) this.fpsEl.textContent = `${info.fps} fps`;

    this.healthFill.style.width = `${Math.max(0, (state.health / state.maxHealth) * 100)}%`;
    this.hungerFill.style.width = `${Math.max(0, (state.hunger / state.maxHunger) * 100)}%`;
    this.healthWrap.classList.toggle('critical', state.health <= 6);
    this.vitals.classList.toggle('creative', state.mode === 'creative');
  }

  setMining(progress) {
    const p = Math.max(0, Math.min(1, progress));
    this.miningWrap.classList.toggle('active', p > 0 && p < 1);
    this.miningFill.style.width = `${p * 100}%`;
  }

  setNet(text, state = '') {
    this.netEl.textContent = text;
    this.netEl.className = `hud-line hud-net ${state}`;
    this.startNet.textContent = text;
  }

  showToast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toastEl.classList.remove('visible'), 2200);
  }

  setPaused(show) {
    this.pauseScreen.classList.toggle('visible', show);
  }

  setInventoryOpen(open) {
    this.inventoryOpen = open;
    this.inventoryScreen.classList.toggle('visible', open);
    this.refreshOverlays();
  }

  setStarted(started) {
    this.started = started;
    this.refreshOverlays();
  }

  refreshOverlays() {
    this.startScreen.classList.toggle('visible', !this.started);
    const menu = this.inventoryOpen || this.craftingOpen || this.chatOpen;
    const pause = this.started && !menu && !this.cb.getLocked();
    this.pauseScreen.classList.toggle('visible', pause);
    this.inventoryScreen.classList.toggle('visible', this.inventoryOpen);
    this.craftingScreen.classList.toggle('visible', this.craftingOpen);
    if (this.chatOpen) this.tablist.classList.remove('visible');
  }

  setModeLabel(mode) {
    this.mode = mode;
  }
}

