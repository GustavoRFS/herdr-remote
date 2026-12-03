'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const dns = require('node:dns/promises');
const net = require('node:net');
const path = require('node:path');

const PLUGIN_VERSION = '0.1.0';
const MAX_PAYLOAD_BYTES = 3500;

function fromBase64Url(value) {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function toBase64Url(value) {
  return Buffer.from(value).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function extract(salt, value) {
  return crypto.createHmac('sha256', salt).update(value).digest();
}

function expand(prk, info, length) {
  let output = Buffer.alloc(0);
  let block = Buffer.alloc(0);
  for (let counter = 1; output.length < length; counter += 1) {
    block = crypto.createHmac('sha256', prk).update(Buffer.concat([block, info, Buffer.from([counter])])).digest();
    output = Buffer.concat([output, block]);
  }
  return output.subarray(0, length);
}

function encryptWebPush(device, cleartext) {
  const receiverPublic = fromBase64Url(device.p256dh);
  const authSecret = fromBase64Url(device.auth);
  if (receiverPublic.length !== 65 || authSecret.length < 16 || authSecret.length > 32) throw new Error('invalid subscription keys');

  const sender = crypto.createECDH('prime256v1');
  sender.generateKeys();
  const senderPublic = sender.getPublicKey();
  const dh = sender.computeSecret(receiverPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), receiverPublic, senderPublic]);
  const ikm = expand(extract(authSecret, dh), keyInfo, 32);
  const salt = crypto.randomBytes(16);
  const prk = extract(salt, ikm);
  const cek = expand(prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = expand(prk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const padded = Buffer.concat([Buffer.from(cleartext), Buffer.from([2])]);
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header[20] = senderPublic.length;
  return Buffer.concat([header, senderPublic, encrypted]);
}

function createVapidToken(endpoint, device, config) {
  const url = new URL(endpoint);
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const subject = typeof config.vapidSubject === 'string' && /^(mailto:|https:\/\/)[^\r\n]{1,200}$/.test(config.vapidSubject)
    ? config.vapidSubject
    : 'mailto:herdr-remote@example.invalid';
  const body = toBase64Url(JSON.stringify({ aud: url.origin, exp: now + 3600, sub: subject }));
  const unsigned = `${header}.${body}`;
  const signature = crypto.sign('sha256', Buffer.from(unsigned), {
    key: device.vapidPrivateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${unsigned}.${toBase64Url(signature)}`;
}

function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0 && c === 0) ||
      (a === 198 && (b === 18 || b === 19));
  }
  if (family !== 6) return true;
  const value = address.toLowerCase();
  if (value === '::' || value === '::1' || /^(fc|fd|fe[89ab]|ff)/.test(value) || value.startsWith('2001:db8:') || value.startsWith('2002:')) return true;
  if (value.startsWith('::ffff:')) {
    const mapped = value.slice('::ffff:'.length);
    if (net.isIP(mapped) === 4) return isPrivateAddress(mapped);
    const parts = mapped.split(':');
    if (parts.length === 2) {
      const high = Number.parseInt(parts[0], 16);
      const low = Number.parseInt(parts[1], 16);
      return isPrivateAddress(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
    }
    return true;
  }
  return false;
}

async function resolveSafeEndpoint(endpoint, config) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('endpoint must use HTTPS');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const allowedHosts = Array.isArray(config.allowedPushHosts)
    ? config.allowedPushHosts.filter((item) => typeof item === 'string').map((item) => item.toLowerCase())
    : [];
  const explicitlyAllowed = allowedHosts.includes(host);
  const addresses = net.isIP(host)
    ? [{ address: host, family: net.isIP(host) }]
    : await dns.lookup(host, { all: true, verbatim: true });
  if (addresses.length === 0) throw new Error('endpoint host did not resolve');
  if (!explicitlyAllowed && addresses.some(({ address }) => isPrivateAddress(address))) throw new Error('private push endpoint is not allowed');
  return { url, address: addresses[0].address, family: addresses[0].family };
}

function postToResolvedEndpoint(endpoint, headers, body) {
  const { url, address, family } = endpoint;
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Length': body.length },
      timeout: 8000,
      lookup: (_hostname, _options, callback) => callback(null, address, family),
    }, (response) => {
      response.resume();
      response.on('end', () => {
        if ((response.statusCode ?? 500) >= 200 && (response.statusCode ?? 500) < 300) resolve(undefined);
        else reject(new Error('push provider rejected the notification'));
      });
    });
    request.on('timeout', () => request.destroy(new Error('push provider timed out')));
    request.on('error', () => reject(new Error('push provider request failed')));
    request.end(body);
  });
}

function eventPayload(event) {
  const status = event.agent_status ?? event.status;
  const paneId = event.pane_id ?? event.paneId;
  if (!['blocked', 'done'].includes(status) || typeof paneId !== 'string' || !/^[\w.:-]{1,160}$/.test(paneId)) return null;
  return {
    type: 'herdr.agent_status',
    status,
    paneId,
    workspaceId: typeof event.workspace_id === 'string' ? event.workspace_id : undefined,
    tabId: typeof event.tab_id === 'string' ? event.tab_id : undefined,
    eventId: typeof event.event_id === 'string' ? event.event_id : undefined,
  };
}

function updateDeviceRegistration(action) {
  const configDirectory = process.env.HERDR_PLUGIN_CONFIG_DIR;
  if (!configDirectory) throw new Error('missing plugin config directory');
  let registration = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => { registration += chunk; });
  process.stdin.on('end', () => {
    void commitDeviceRegistration(configDirectory, action, registration);
  });
}

async function acquireConfigLock(lockDirectory) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      fs.mkdirSync(lockDirectory, { mode: 0o700 });
      return;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      try {
        if (Date.now() - fs.statSync(lockDirectory).mtimeMs > 15000) fs.rmSync(lockDirectory, { recursive: true, force: true });
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error('plugin config is busy');
}

async function commitDeviceRegistration(configDirectory, action, registration) {
  const lockDirectory = path.join(configDirectory, 'config.lock');
  let locked = false;
  let temporary;
  try {
    const incoming = JSON.parse(registration);
    if (!incoming || typeof incoming.deviceId !== 'string' || !/^[\w-]{1,80}$/.test(incoming.deviceId)) throw new Error('invalid device id');
    fs.mkdirSync(configDirectory, { recursive: true, mode: 0o700 });
    if (process.platform !== 'win32') fs.chmodSync(configDirectory, 0o700);
    await acquireConfigLock(lockDirectory);
    locked = true;
    const file = path.join(configDirectory, 'config.json');
    let config = { version: PLUGIN_VERSION, devices: [] };
    try { config = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    if (config.version !== PLUGIN_VERSION || !Array.isArray(config.devices)) config = { version: PLUGIN_VERSION, devices: [] };
    config.devices = config.devices.filter((item) => item.id !== incoming.deviceId);
    if (action === 'register') {
      const device = normalizeDevice(incoming);
      config.devices.push(device);
    }
    temporary = `${file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    fs.writeFileSync(temporary, JSON.stringify(config), { mode: 0o600 });
    fs.renameSync(temporary, file);
    process.stdout.write('ok');
  } catch {
    process.exitCode = 1;
  } finally {
    if (temporary) {
      try { fs.rmSync(temporary, { force: true }); } catch {}
    }
    if (locked) {
      try { fs.rmSync(lockDirectory, { recursive: true, force: true }); } catch {}
    }
  }
}

function normalizeDevice(value) {
  if (typeof value.connectionId !== 'string' || !/^[\w.:-]{1,160}$/.test(value.connectionId)) throw new Error('invalid connection id');
  const language = value.language === 'en' ? 'en' : 'pt-BR';
  if (value.provider === 'fcm' && typeof value.expoPushToken === 'string' && value.expoPushToken.length <= 512 && value.expoPushToken.startsWith('ExponentPushToken[')) {
    return { id: value.deviceId, connectionId: value.connectionId, language, provider: 'fcm', expoPushToken: value.expoPushToken };
  }
  if (value.provider === 'unifiedpush' && typeof value.endpoint === 'string' && typeof value.p256dh === 'string' && typeof value.auth === 'string') {
    if (value.endpoint.length > 1000 || value.p256dh.length > 200 || value.auth.length > 100 ||
      typeof value.vapidPrivateKey !== 'string' || value.vapidPrivateKey.length > 2048 ||
      typeof value.vapidPublicKey !== 'string' || value.vapidPublicKey.length > 128) throw new Error('invalid UnifiedPush endpoint');
    return {
      id: value.deviceId,
      connectionId: value.connectionId,
      language,
      provider: 'unifiedpush',
      endpoint: value.endpoint,
      p256dh: value.p256dh,
      auth: value.auth,
      vapidPrivateKey: value.vapidPrivateKey,
      vapidPublicKey: value.vapidPublicKey,
    };
  }
  throw new Error('invalid device registration');
}

function notificationText(device, status) {
  const portuguese = device.language !== 'en';
  if (status === 'blocked') return {
    title: portuguese ? 'Herdr precisa da sua atenção' : 'Herdr needs your attention',
    body: portuguese ? 'Um terminal está aguardando uma ação.' : 'A terminal is waiting for an action.',
  };
  return {
    title: portuguese ? 'Turno do agente concluído' : 'Agent turn finished',
    body: portuguese ? 'Um agente terminou o turno.' : 'An agent finished a turn.',
  };
}

async function sendExpo(device, data) {
  if (typeof device.expoPushToken !== 'string' || !device.expoPushToken.startsWith('ExponentPushToken[')) throw new Error('missing Expo push token');
  const text = notificationText(device, data.status);
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      to: device.expoPushToken,
      title: text.title,
      body: text.body,
      data: { ...data, connectionId: device.connectionId },
      channelId: 'herdr-updates',
      sound: 'default',
      priority: 'high',
    }),
    signal: AbortSignal.timeout(8000),
  });
  let result;
  try { result = await response.json(); } catch { throw new Error('push provider returned an invalid receipt'); }
  if (!response.ok || result?.data?.status === 'error') throw new Error('push provider rejected the notification');
}

async function sendUnifiedPush(device, data, config) {
  const endpoint = await resolveSafeEndpoint(device.endpoint, config);
  const { url } = endpoint;
  if (typeof device.vapidPrivateKey !== 'string' || typeof device.vapidPublicKey !== 'string') throw new Error('missing VAPID keys');
  const text = notificationText(device, data.status);
  const cleartext = Buffer.from(JSON.stringify({
    title: text.title,
    body: text.body,
    data: { ...data, connectionId: device.connectionId },
  }));
  if (cleartext.length > MAX_PAYLOAD_BYTES) throw new Error('notification payload is too large');
  const body = encryptWebPush(device, cleartext);
  const token = createVapidToken(url.toString(), device, config);
  await postToResolvedEndpoint(endpoint, {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: '60',
      Urgency: 'high',
      Authorization: `vapid t=${token}, k=${device.vapidPublicKey}`,
    }, body);
}

async function main() {
  const operation = process.argv[2];
  if (operation === 'register' || operation === 'unregister') {
    updateDeviceRegistration(operation);
    return;
  }
  if (operation) return;
  let event;
  try { event = JSON.parse(process.env.HERDR_PLUGIN_EVENT_JSON ?? '{}'); } catch { return; }
  const data = eventPayload(event);
  if (!data) return;

  const configPath = path.join(process.env.HERDR_PLUGIN_CONFIG_DIR ?? '', 'config.json');
  let config;
  try { config = JSON.parse(fs.readFileSync(configPath, 'utf8')); } catch { return; }
  if (config.version !== PLUGIN_VERSION || !Array.isArray(config.devices)) return;

  const outcomes = await Promise.allSettled(config.devices.map(async (device) => {
    if (!device || typeof device.id !== 'string' || !/^[\w-]{1,80}$/.test(device.id)) return;
    if (device.provider === 'fcm') await sendExpo(device, data);
    if (device.provider === 'unifiedpush') await sendUnifiedPush(device, data, config);
  }));
  if (outcomes.some((outcome) => outcome.status === 'rejected')) process.exitCode = 1;
}

main().catch(() => {
  // Keep status text, registration tokens and provider responses out of Herdr logs.
  process.exitCode = 1;
});
