// Procura a lampada na rede local quando o roteador muda o IP dela.
const net = require('node:net');
const os = require('node:os');
const { Lamp, PORT } = require('./lamp.cjs');

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/** Faixas /24 das redes privadas em que o PC esta. VPNs com IP publico ficam de fora. */
function localNetworks(interfaces = os.networkInterfaces()) {
  const own = Object.values(interfaces).flat()
    .filter((a) => a.family === 'IPv4' && !a.internal && PRIVATE.test(a.address));
  return [...new Set(own.map((a) => a.address.replace(/\d+$/, '')))];
}

function portOpen(host, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok) => { clearTimeout(timer); socket.destroy(); resolve(ok); };
    const timer = setTimeout(() => done(false), 2500);
    socket.once('connect', () => done(true));
    socket.on('error', () => done(false));
  });
}

/** So vale o aparelho que responde usando a chave da nossa lampada. */
async function isOurs(device, ip) {
  const probe = new Lamp({ ...device, ip });
  try { return !!(await probe.query()); } catch { return false; } finally { probe.close(); }
}

/** Devolve o IP atual da lampada ou null. */
async function findLamp(device, networks = localNetworks()) {
  for (const prefix of networks) {
    const hosts = Array.from({ length: 254 }, (_, i) => prefix + (i + 1));
    const open = await Promise.all(hosts.map((h) => portOpen(h, PORT)));
    for (const ip of hosts.filter((_, i) => open[i])) if (await isOurs(device, ip)) return ip;
  }
  return null;
}

module.exports = { findLamp, localNetworks };
