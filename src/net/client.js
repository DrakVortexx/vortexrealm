export class NetClient {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.ws = null; this.id = null; this.connected = false; this.url = null;
    this.shouldReconnect = true; this.reconnectDelay = 1000; this._timer = null; this.lastMove = 0;
    this.name = `Vortexer${Math.floor(Math.random() * 9000 + 1000)}`;
  }
  connect(url) { this.url = url; this.shouldReconnect = true; this.open(); }
  open() {
    if (!this.url) return;
    try {
      const ws = new WebSocket(this.url); this.ws = ws;
      ws.addEventListener('open', () => { this.connected = true; this.reconnectDelay = 1000; this.cb.onStatus?.('online','online'); this.rawSend({ type:'hello', name:this.name }); });
      ws.addEventListener('message', (ev) => { let msg; try { msg = JSON.parse(ev.data); } catch { return; } this.handle(msg); });
      ws.addEventListener('close', () => { this.connected = false; this.cb.onStatus?.('offline','offline'); if (this.shouldReconnect) this.scheduleReconnect(); });
      ws.addEventListener('error', () => { this.cb.onStatus?.('error','server offline'); });
    } catch { this.cb.onStatus?.('error','server offline'); if (this.shouldReconnect) this.scheduleReconnect(); }
  }
  scheduleReconnect() { if (this._timer) return; this._timer = setTimeout(()=>{ this._timer=null; this.open(); }, this.reconnectDelay); this.reconnectDelay = Math.min(this.reconnectDelay*1.6, 8000); }
  handle(msg) {
    switch (msg.type) {
      case 'init': this.id = msg.id; this.cb.onInit?.(msg); break;
      case 'edit': this.cb.onEdit?.(msg); break;
      case 'join': this.cb.onJoin?.(msg.player); break;
      case 'leave': this.cb.onLeave?.(msg.id); break;
      case 'move': this.cb.onMove?.(msg); break;
      case 'chat': this.cb.onChat?.(msg); break;
      case 'economy': this.cb.onEconomy?.(msg); break;
      case 'teleport': this.cb.onTeleport?.(msg); break;
      case 'give': this.cb.onGive?.(msg); break;
      case 'kit': this.cb.onKit?.(msg); break;
      case 'sell_request': this.cb.onSellRequest?.(msg); break;
      case 'order_request': this.cb.onOrderRequest?.(msg); break;
      case 'ah_sell_request': this.cb.onAhSellRequest?.(msg); break;
      case 'pvp_damage': this.cb.onPvpDamage?.(msg); break;
      case 'inv': this.cb.onInv?.(msg); break;
      default: break;
    }
  }
  rawSend(obj) { if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj)); }
  send(obj){ this.rawSend(obj); }
  sendEdit(x,y,z,id) { this.rawSend({ type:'edit', x,y,z,id }); }
  sendChat(text) { const clean = String(text||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,200); if(!clean) return false; this.rawSend({ type:'chat', text:clean }); return true; }
  sendMove(pos,yaw,pitch) { const now = performance.now(); if (now - this.lastMove < 66) return; this.lastMove = now; this.rawSend({ type:'move', x:Math.round(pos.x*100)/100, y:Math.round(pos.y*100)/100, z:Math.round(pos.z*100)/100, yaw:Math.round(yaw*100)/100, pitch:Math.round(pitch*100)/100 }); }
  sendPvPHit(targetId, damage) { this.rawSend({ type:'pvp_hit', targetId, damage }); }
  sendInvSync(inventory) { this.rawSend({ type:'inv_sync', inventory }); }
  sendStateSync(state) { this.rawSend({ type:'state_sync', ...state }); }
  disconnect() { this.shouldReconnect=false; if(this._timer){clearTimeout(this._timer); this._timer=null;} if(this.ws) this.ws.close(); }
}

