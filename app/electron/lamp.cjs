// Conversa com a lampada pela rede local (protocolo Tuya 3.3).
const net = require('node:net');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

const CMD = { CONTROL: 7, STATUS: 8, HEARTBEAT: 9, QUERY: 10 };
const PORT = 6668;
const VERSION_HEADER = Buffer.concat([Buffer.from('3.3'), Buffer.alloc(12)]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encode(key, seq, cmd, data) {
  const cipher = crypto.createCipheriv('aes-128-ecb', key, null);
  let payload = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]);
  if (cmd === CMD.CONTROL) payload = Buffer.concat([VERSION_HEADER, payload]);
  const head = Buffer.alloc(16);
  [0x55aa, seq, cmd, payload.length + 8].forEach((v, i) => head.writeUInt32BE(v, i * 4));
  const body = Buffer.concat([head, payload]);
  const tail = Buffer.alloc(8);
  tail.writeUInt32BE(crc32(body), 0);
  tail.writeUInt32BE(0xaa55, 4);
  return Buffer.concat([body, tail]);
}

function decodePayload(key, payload) {
  // respostas trazem um codigo de retorno de 4 bytes antes do conteudo
  if (payload.length >= 4 && payload.readUInt32BE(0) < 0x100) payload = payload.subarray(4);
  if (payload.subarray(0, 3).toString() === '3.3') payload = payload.subarray(15);
  if (!payload.length || payload.length % 16) return null;
  try {
    const d = crypto.createDecipheriv('aes-128-ecb', key, null);
    return JSON.parse(Buffer.concat([d.update(payload), d.final()]).toString());
  } catch {
    return null;
  }
}

/** Le os quadros completos do buffer. Devolve os quadros e o que sobrou. */
function readFrames(buffer) {
  const frames = [];
  for (;;) {
    const start = buffer.indexOf(Buffer.from([0, 0, 0x55, 0xaa]));
    if (start < 0) return { frames, rest: buffer.subarray(Math.max(0, buffer.length - 3)) };
    buffer = buffer.subarray(start);
    if (buffer.length < 16) return { frames, rest: buffer };
    const size = buffer.readUInt32BE(12);
    if (size < 8 || size > 4096) { buffer = buffer.subarray(4); continue; }
    if (buffer.length < 16 + size) return { frames, rest: buffer };
    frames.push({ cmd: buffer.readUInt32BE(8), payload: buffer.subarray(16, 16 + size - 8) });
    buffer = buffer.subarray(16 + size);
  }
}

/** Eventos: 'dps' (mudancas de estado) e 'offline'. */
class Lamp extends EventEmitter {
  constructor({ id, key, ip }) {
    super();
    Object.assign(this, { id, ip, key: Buffer.from(key, 'latin1') });
    this.seq = 0;
    this.waiters = new Map();
    this.pending = {};
    this.queue = Promise.resolve();
    this.keepOpen = false;
  }

  setIp(ip) { this.ip = ip; this.close(); }

  /** Com a janela aberta a conexao fica viva; escondida, fecha apos o uso. */
  setKeepOpen(on) { this.keepOpen = on; this._idle(); }

  close() {
    clearTimeout(this.idleTimer);
    clearInterval(this.beat);
    const socket = this.socket;
    this.socket = null;
    if (socket) socket.destroy();
    for (const w of this.waiters.values()) w.reject(new Error('desconectado'));
    this.waiters.clear();
  }

  _idle() {
    clearTimeout(this.idleTimer);
    if (!this.keepOpen) this.idleTimer = setTimeout(() => this.close(), 4000);
  }

  _connect() {
    if (this.socket) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const socket = net.connect({ host: this.ip, port: PORT });
      let buffer = Buffer.alloc(0);
      const timer = setTimeout(() => socket.destroy(new Error('tempo esgotado')), 3000);
      socket.setNoDelay(true);
      socket.once('connect', () => {
        clearTimeout(timer);
        this.socket = socket;
        this.beat = setInterval(() => this._write(CMD.HEARTBEAT, {}), 9000);
        resolve();
      });
      socket.on('data', (chunk) => {
        const { frames, rest } = readFrames(Buffer.concat([buffer, chunk]));
        buffer = rest;
        for (const f of frames) this._onFrame(f);
      });
      socket.on('error', reject);
      socket.on('close', () => {
        clearTimeout(timer);
        reject(new Error('conexao fechada'));
        if (this.socket === socket) this.close();
      });
    });
  }

  _onFrame({ cmd, payload }) {
    const data = decodePayload(this.key, payload);
    if (data?.dps) this.emit('dps', data.dps);
    if (cmd === CMD.QUERY && !data?.dps) return; // espera uma resposta util ou o tempo limite
    const w = this.waiters.get(cmd);
    if (w) { this.waiters.delete(cmd); w.resolve(data?.dps); }
  }

  _write(cmd, data) {
    this.socket?.write(encode(this.key, ++this.seq, cmd, data));
  }

  async _request(cmd, data) {
    await this._connect();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(cmd);
        reject(new Error('sem resposta'));
      }, 3000);
      const done = (fn) => (v) => { clearTimeout(timer); fn(v); };
      this.waiters.set(cmd, { resolve: done(resolve), reject: done(reject) });
      this._write(cmd, data);
    });
  }

  /** Um pedido por vez; uma nova tentativa se a conexao antiga tiver caido. */
  _enqueue(job) {
    const run = this.queue.then(async () => {
      try {
        try { return await job(); } catch { this.close(); return await job(); }
      } catch (e) {
        this.close();
        this.emit('offline');
        throw e;
      } finally {
        this._idle();
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }

  _ids() { return { devId: this.id, uid: this.id, t: String(Math.floor(Date.now() / 1000)) }; }

  query() {
    return this._enqueue(() => this._request(CMD.QUERY, { gwId: this.id, ...this._ids() }));
  }

  /** Junta mudancas seguidas (arrastar) e envia so os valores mais recentes. */
  set(dps) {
    const waiting = Object.keys(this.pending).length > 0;
    Object.assign(this.pending, dps);
    if (waiting) return;
    this._enqueue(async () => {
      this.inFlight = { ...this.inFlight, ...this.pending };
      this.pending = {};
      await this._request(CMD.CONTROL, { ...this._ids(), dps: this.inFlight });
      this.inFlight = {};
      await new Promise((r) => setTimeout(r, 40));
    }).catch(() => { this.inFlight = {}; });
  }
}

module.exports = { Lamp, PORT, encode, readFrames, decodePayload, crc32 };
