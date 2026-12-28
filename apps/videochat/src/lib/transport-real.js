/*
  The real transport: Trystero finds people through public Nostr relays, then carries WebRTC media and data between
  browsers directly (with a TURN relay as the fallback). No server of ours. A transport is the small interface the call
  store talks to; transport-demo.js implements the same one with synthetic people.

  Interface (both transports):
    selfId                      this browser's id
    sendState(state, target?)   {name, mic, cam, hand, blur}
    sendChat(message, target?)  {id, name, text, t}
    sendReaction(icon)
    setCamera(stream | null)    the stream sent as the camera; also sent to peers that join later
    replaceTrack(old, next)     swaps one track of the camera stream for every peer
    startScreen(stream)         sends a screen share to everyone
    stopScreen()                ends it for everyone
    peerIds()                   ids of connected peers
    sample()                    Promise<{relays, kinds: {id: 'direct'|'relay'|'connecting'}, bytes: {id: total}}>
    leave()
  Handlers given to connect: peerJoin(id), peerLeave(id), stream(id, stream, 'camera'|'screen'), screenOff(id),
  state(id, data), chat(id, data), reaction(id, data), joinError(text).
*/
// Needs Trystero 0.26.0 or newer: 0.25.x cannot connect a joiner to anyone who has waited in the room for more than 57 s (see README, Decisions).
import {joinRoom, getRelaySockets, selfId} from 'trystero';
import {connectionKind, transportBytes} from './stats.js';

export const APP_ID = 'PenguinSuite-call';
const RELAY_COUNT = 10;  // Trystero's default of 5 leaves discovery slow when a couple of relays are down
const STREAM_START_TIMEOUT_MS = 5000;  // a remote tile still has no picture after this: ask the peer to send again
// The username and credential below are a login of the FREE ExpressTURN relay tier and cannot be kept secret: every visitor's browser needs them, so they
// are in the public page bundle anyway. A fork should use its own TURN login and replace both values here and in apps/voxel/src/game/net/transport.js.
// TURN relay for networks where a direct connection fails. ExpressTURN's hostname round-robins across servers and one can be
// dead while still answering, so each server is listed and ICE tries them all. No ?transport=tcp variants: Safari rejects TURN URLs with a query.
const TURN_SERVER = {
  urls: ['turn:51.158.147.206:3478', 'turn:62.210.205.50:3478', 'turn:free.expressturn.com:3478'],
  username: '000000002102714863',
  credential: 'N7bwZqx8Q776diSA+rrvCrliDqs=',
};

/**
 * Command. Joins a room and returns the transport. Opens WebSockets to the relays and starts looking for peers.
 *
 * @param {{room: string, relayUrls?: string[], handlers: object}} options - relayUrls replaces the public relays (for tests)
 * @returns {object} the transport (see the interface above)
 */
export function connect({room: roomName, relayUrls, handlers}) {
  const relayConfig = relayUrls ? {urls: relayUrls} : {redundancy: RELAY_COUNT};
  const room = joinRoom({appId: APP_ID, turnConfig: [TURN_SERVER], relayConfig}, roomName,
    {onJoinError: ({error}) => handlers.joinError(`Could not connect to a peer: ${error}`)});
  const stateAction = room.makeAction('state'), chatAction = room.makeAction('chat'), reactionAction = room.makeAction('react');
  const screenOffAction = room.makeAction('screenoff'), resendAction = room.makeAction('resend');  // action names are at most 12 bytes
  let camera = null, screen = null;

  /** Command. Sends my camera and, if sharing, my screen to one peer. */
  function sendStreams(peer) {
    if (camera) room.addStream(camera, {target: peer, metadata: 'camera'});
    if (screen) room.addStream(screen, {target: peer, metadata: 'screen'});
  }

  room.onPeerJoin = peer => { handlers.peerJoin(peer); sendStreams(peer); };
  room.onPeerLeave = peer => handlers.peerLeave(peer);
  room.onPeerStream = (stream, peer, metadata) => {
    const kind = metadata === 'screen' ? 'screen' : 'camera';
    handlers.stream(peer, stream, kind);
    // Safari sometimes loses the renegotiation race: a stream arrives but never plays. A fresh send starts a new negotiation.
    setTimeout(() => { if (handlers.streamStalled(peer, kind)) resendAction.send(null, {target: peer}); }, STREAM_START_TIMEOUT_MS);
  };
  resendAction.onMessage = (_, {peerId}) => { if (camera) { room.removeStream(camera, {target: peerId}); room.addStream(camera, {target: peerId, metadata: 'camera'}); } };
  screenOffAction.onMessage = (_, {peerId}) => handlers.screenOff(peerId);
  stateAction.onMessage = (data, {peerId}) => handlers.state(peerId, data);
  chatAction.onMessage = (data, {peerId}) => handlers.chat(peerId, data);
  reactionAction.onMessage = (data, {peerId}) => handlers.reaction(peerId, data);

  return {
    selfId,
    sendState: (state, target) => stateAction.send(state, {target}),
    sendChat: (message, target) => chatAction.send(message, {target}),
    sendReaction: icon => reactionAction.send({icon}),
    setCamera(stream) { camera = stream; },
    replaceTrack(oldTrack, newTrack) { room.replaceTrack(oldTrack, newTrack); },
    startScreen(stream) { screen = stream; room.addStream(stream, {metadata: 'screen'}); },
    stopScreen() {
      if (!screen) return;
      room.removeStream(screen);
      screen = null;
      screenOffAction.send(null);
    },
    peerIds: () => Object.keys(room.getPeers()),
    async sample() {
      const kinds = {}, bytes = {};
      for (const [peer, connection] of Object.entries(room.getPeers())) {
        const stats = await connection.getStats();
        kinds[peer] = connectionKind(stats);
        bytes[peer] = transportBytes(stats);
      }
      const relays = Object.values(getRelaySockets()).filter(socket => socket.readyState === WebSocket.OPEN).length;
      return {relays, kinds, bytes};
    },
    // Trystero's room.leave() can stay pending once peers have dropped; the page does not wait for it.
    leave() { room.leave().catch(error => handlers.joinError(`Leaving the room failed: ${error}`)); },
  };
}
