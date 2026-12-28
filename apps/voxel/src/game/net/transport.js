/**
 * Transports for multiplayer. A transport joins one room and carries typed messages between the browsers in it.
 *
 * - `relay` (the real one): Trystero finds the other browsers through public Nostr relays, then carries the messages over WebRTC
 *   data channels, direct or through a TURN relay. No server of ours. Same library, app id scheme and TURN server as the suite's video chat.
 * - `local` (tests and development): browser tabs of one browser profile talk over a BroadcastChannel. Same interface, nothing leaves the machine.
 *
 * Interface of a transport: `selfId`, `send(type, payload, target?)` (everyone when no target), `peerIds()`, `relays()` (open relay
 * sockets, 0 for local), `leave()`. Handlers given to `connect`: `peerJoin(id)`, `peerLeave(id)`, `message(id, type, payload)`, `error(text)`.
 * One ordered channel carries every message type, so a sender's messages arrive in the order they were sent.
 */

/** Trystero app id: rooms of this game never mix with other apps on the same relays. */
export const APP_ID = "PenguinSuite-voxel";
/** Relays asked for at once; Trystero's default of 5 leaves discovery slow when a few are down (same choice as the video chat). */
const RELAY_COUNT = 10;
/**
 * TURN relay for networks where a direct connection fails (same server list as the video chat; no ?transport=tcp, Safari rejects TURN URLs with a query).
 * The username and credential are a login of the FREE ExpressTURN relay tier and cannot be kept secret: every visitor's browser needs them, so they are in the
 * public page bundle anyway. A fork should use its own TURN login (ExpressTURN or any TURN server) and replace both values here and in the video chat.
 */
const TURN_SERVER = {
  urls: ["turn:51.158.147.206:3478", "turn:62.210.205.50:3478", "turn:free.expressturn.com:3478"],
  username: "000000002102714863",
  credential: "N7bwZqx8Q776diSA+rrvCrliDqs=",
};
/** The one Trystero action all messages use (action names are at most 12 bytes). */
const ACTION = "m";

/**
 * Query. Why real multiplayer cannot start in this page, or "" when it can. Trystero needs `crypto.subtle`, which only exists on https and localhost.
 *
 * @returns {string}
 */
export function relayBlocker() {
  if (globalThis.isSecureContext && globalThis.crypto?.subtle) return "";
  return "Multiplayer through the public relays needs https or localhost. This page is on plain http, where the browser hides the encryption it needs. Open the https version of Penguin Voxel.";
}

/**
 * Command. Joins a room with the real transport.
 *
 * @param {{room: string, relayUrls?: string[], handlers: object}} options - relayUrls replaces the public relays (tests)
 * @returns {Promise<object>} the transport
 */
async function connectRelay({room: roomName, relayUrls, handlers}) {
  const blocked = relayBlocker();
  if (blocked) throw new Error(blocked);
  // trystero 0.26.0 or later, not 0.25.x: 0.25.3 sends an empty offer to anyone who joins more than 57 s after a peer entered the room, so
  // they never connect (agents/reports/callfix.md; the multiplayer test's third player failed on it every time, voxel23-crashfix.md)
  const {joinRoom, getRelaySockets, selfId} = await import("trystero");
  const relayConfig = relayUrls ? {urls: relayUrls} : {redundancy: RELAY_COUNT};
  const room = joinRoom({appId: APP_ID, turnConfig: [TURN_SERVER], relayConfig}, roomName, {onJoinError: ({error}) => handlers.error(`Could not connect to a player: ${error}`)});
  const action = room.makeAction(ACTION);
  room.onPeerJoin = id => handlers.peerJoin(id);
  room.onPeerLeave = id => handlers.peerLeave(id);
  action.onMessage = (data, {peerId}) => handlers.message(peerId, data.t, data.d);
  return {
    selfId,
    send: (type, payload, target) => action.send({t: type, d: payload}, {target}).catch(error => handlers.error(`Sending ${type} failed: ${error}`)),
    peerIds: () => Object.keys(room.getPeers()),
    relays: () => Object.values(getRelaySockets()).filter(socket => socket.readyState === WebSocket.OPEN).length,
    // Trystero's room.leave() can stay pending once peers have dropped; the page does not wait for it.
    leave() { room.leave().catch(error => handlers.error(`Leaving the room failed: ${error}`)); },
  };
}

/** Seconds between presence pings of the local transport, and how long a silent tab is kept. */
const LOCAL_PING_MS = 1000, LOCAL_TIMEOUT_MS = 4000;

/**
 * Command. Joins a room with the local (BroadcastChannel) transport.
 *
 * @param {{room: string, handlers: object}} options
 * @returns {Promise<object>} the transport
 */
async function connectLocal({room, handlers}) {
  const selfId = `local-${Math.random().toString(36).slice(2, 10)}`;
  const channel = new BroadcastChannel(`penguin-voxel-${room}`);
  const peers = new Map(); // id -> last seen ms
  const post = message => channel.postMessage({from: selfId, ...message});
  const seen = id => {
    const isNew = !peers.has(id);
    peers.set(id, performance.now());
    if (isNew) handlers.peerJoin(id);
    return isNew;
  };
  channel.onmessage = ({data}) => {
    if (data.from === selfId || (data.to && data.to !== selfId)) return;
    if (data.kind === "bye") { if (peers.delete(data.from)) handlers.peerLeave(data.from); return; }
    if (seen(data.from) && data.kind === "hi") post({kind: "hi-back", to: data.from});
    if (data.kind === "m") handlers.message(data.from, data.type, data.payload);
  };
  const ping = setInterval(() => {
    post({kind: "ping"});
    for (const [id, last] of peers) if (performance.now() - last > LOCAL_TIMEOUT_MS) { peers.delete(id); handlers.peerLeave(id); }
  }, LOCAL_PING_MS);
  post({kind: "hi"});
  return {
    selfId,
    send: (type, payload, target) => post({kind: "m", type, payload, to: target}),
    peerIds: () => [...peers.keys()],
    relays: () => 0,
    leave() { clearInterval(ping); post({kind: "bye"}); channel.close(); },
  };
}

/**
 * Command. Joins a room.
 *
 * @param {{kind: "relay"|"local", room: string, relayUrls?: string[], handlers: object}} options
 * @returns {Promise<object>} the transport
 */
export function connect(options) {
  if (options.kind === "local") return connectLocal(options);
  if (options.kind === "relay") return connectRelay(options);
  throw new Error(`unknown transport kind ${options.kind}`);
}
