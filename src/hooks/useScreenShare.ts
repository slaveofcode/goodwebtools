import { useCallback, useEffect, useRef, useState } from 'react';
import { connectSignal, type SignalClient } from '@/tools/webrtc/signal-client';
import { createPeer, type PeerHandles } from '@/tools/webrtc/peer';
import { makeRoomId } from '@/tools/webrtc/signal.lib';
import { encodeChat, decodeChat } from '@/tools/webrtc/chat.lib';
import { SCREEN_CAPTURE, screenScaleFor, videoCodecFromSdp } from '@/tools/webrtc/screen-share.lib';
import {
  verificationCode, encodeControl, decodeControl, SESSION_LIMIT_MS, type ControlKind,
  makeNonce, commitTo, encodeHandshake, decodeHandshake,
} from '@/tools/webrtc/screen-session.lib';
import { encodeInput, decodeInput, type RemoteInput } from '@/tools/webrtc/remote-input.lib';

/**
 * One-way screen sharing between two browsers.
 *
 * Sharer: picks a screen, gets a link, and waits. When a viewer opens the link
 * the two connect, both see the same verification code, and nothing is sent
 * until the sharer allows it. The sharer can stop at any time; the session ends
 * by itself after SESSION_LIMIT_MS.
 *
 * Viewer: opens the link, joins, reads the code to the sharer, and sees the
 * screen once allowed.
 *
 * Remote tab: when the shared stream is a tab the extension captured, the sharer
 * can also grant control. Only then is the viewer's input passed to `onInput`
 * (which hands it to the extension); taking control back, or the viewer going,
 * calls `onControl(false)`.
 */
export type ShareStatus =
  | 'idle'        // nothing started
  | 'waiting'     // sharer: link ready, no viewer yet · viewer: room joined, no sharer yet
  | 'connecting'  // a viewer and the sharer are connecting
  | 'request'     // connected, waiting for the sharer's decision
  | 'live'        // the screen is being shown
  | 'declined'    // viewer: the sharer said no
  | 'ended'       // sharing stopped
  | 'error';

export type ShareError = '' | 'unsupported' | 'blocked' | 'full' | 'lost';

export interface ChatMessage { id: string; mine: boolean; text: string; at: number }

const RECONNECT_MS = 1500;
const DISCONNECT_GRACE_MS = 5000;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

type DisplayMedia = MediaDevices & { getDisplayMedia?: (c: MediaStreamConstraints) => Promise<MediaStream> };

export interface ScreenShareOptions {
  /** Sharer: validated viewer input, delivered only while control is granted. */
  onInput?: (input: RemoteInput) => void;
  /** Sharer: control was granted or taken back (also when the viewer goes). */
  onControl?: (on: boolean) => void;
}

export function useScreenShare(options: ScreenShareOptions = {}) {
  const optsRef = useRef(options);
  useEffect(() => { optsRef.current = options; });
  const controlRef = useRef(false);
  const roleRef = useRef<'sharer' | 'viewer' | null>(null);
  const roomRef = useRef('');
  const iceRef = useRef<RTCIceServer[] | undefined>(undefined);
  const signalRef = useRef<SignalClient | null>(null);
  const peerRef = useRef<PeerHandles | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const displayRef = useRef<MediaStream | null>(null);
  const sendersRef = useRef<{ video: RTCRtpSender; audio: RTCRtpSender } | null>(null);
  const connectedRef = useRef(false);
  const stoppedRef = useRef(true);
  const timersRef = useRef<{ reconnect?: ReturnType<typeof setTimeout>; grace?: ReturnType<typeof setTimeout>; limit?: ReturnType<typeof setTimeout> }>({});

  const [status, setStatus] = useState<ShareStatus>('idle');
  const [error, setError] = useState<ShareError>('');
  const [code, setCode] = useState<string | null>(null);
  const [display, setDisplay] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [liveSince, setLiveSince] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [control, setControl] = useState(false);

  const clearTimer = (k: 'reconnect' | 'grace' | 'limit') => {
    const t = timersRef.current[k];
    if (t) clearTimeout(t);
    timersRef.current[k] = undefined;
  };

  const sendControl = (kind: ControlKind) => {
    const ch = channelRef.current;
    try { if (ch?.readyState === 'open') ch.send(encodeControl(kind)); } catch { /* */ }
  };

  const closePeer = useCallback(() => {
    if (controlRef.current) {
      controlRef.current = false;
      if (roleRef.current === 'sharer') optsRef.current.onControl?.(false);
    }
    setControl(false);
    clearTimer('grace');
    clearTimer('limit');
    peerRef.current?.close();
    peerRef.current = null;
    channelRef.current = null;
    sendersRef.current = null;
    connectedRef.current = false;
    setCode(null);
    setLiveSince(null);
    setRemoteStream(null);
  }, []);

  const closeAll = useCallback(() => {
    stoppedRef.current = true;
    clearTimer('reconnect');
    closePeer();
    signalRef.current?.close();
    signalRef.current = null;
    displayRef.current?.getTracks().forEach(t => t.stop());
    displayRef.current = null;
    setDisplay(null);
  }, [closePeer]);

  const openSignalingRef = useRef<() => void>(() => {});

  /** Sharer: after a viewer goes, re-enter the room so the next one starts afresh. */
  const backToWaiting = useCallback(() => {
    closePeer();
    if (stoppedRef.current) return;
    setStatus('waiting');
    signalRef.current?.close();
    signalRef.current = null;
    openSignalingRef.current();
  }, [closePeer]);

  /**
   * Verification code handshake on the data channel (see verificationCode):
   * sharer → commit(sharerNonce); viewer → its nonce; sharer → reveal. Each
   * side computes the code once it has both nonces; the viewer only after the
   * revealed nonce matches the commitment.
   */
  const handshakeRef = useRef<{ sharer?: string; viewer?: string; commit?: string; done?: boolean }>({});

  const finishHandshake = useCallback(async (pc: RTCPeerConnection, sharerNonce: string, viewerNonce: string) => {
    const c = await verificationCode(pc.localDescription?.sdp, pc.remoteDescription?.sdp, sharerNonce, viewerNonce);
    if (pc === peerRef.current?.pc) setCode(c);
  }, []);

  const onChannel = useCallback((channel: RTCDataChannel) => {
    channelRef.current = channel;
    handshakeRef.current = {};
    if (roleRef.current === 'sharer') {
      const begin = async () => {
        if (handshakeRef.current.sharer) return;
        const nonce = makeNonce();
        handshakeRef.current.sharer = nonce;
        const commit = await commitTo(nonce);
        try { channel.send(encodeHandshake('commit', commit)); } catch { /* */ }
      };
      if (channel.readyState === 'open') void begin(); else channel.onopen = () => { void begin(); };
    }
    channel.onmessage = async e => {
      if (typeof e.data !== 'string') return;
      const hs = decodeHandshake(e.data);
      if (hs) {
        const st = handshakeRef.current;
        // The sharer's channel is made inside createPeer, before peerRef is set: look it up now.
        const pc = peerRef.current?.pc;
        if (!pc || channelRef.current !== channel || st.done) return;
        if (roleRef.current === 'viewer' && hs.step === 'commit' && !st.commit) {
          st.commit = hs.value;
          st.viewer = makeNonce();
          channel.send(encodeHandshake('nonce', st.viewer));
        } else if (roleRef.current === 'viewer' && hs.step === 'reveal' && st.commit && st.viewer) {
          st.done = true;
          if ((await commitTo(hs.value)) !== st.commit) { lostRef.current(); return; }
          await finishHandshake(pc, hs.value, st.viewer);
        } else if (roleRef.current === 'sharer' && hs.step === 'nonce' && st.sharer && !st.viewer) {
          st.viewer = hs.value;
          st.done = true;
          channel.send(encodeHandshake('reveal', st.sharer));
          await finishHandshake(pc, st.sharer, hs.value);
        }
        return;
      }
      const kind = decodeControl(e.data);
      if (kind) {
        if (roleRef.current === 'viewer') {
          if (kind === 'allow') { setStatus('live'); setLiveSince(Date.now()); }
          else if (kind === 'control-on' || kind === 'control-off') { controlRef.current = kind === 'control-on'; setControl(controlRef.current); }
          else { closeAll(); setStatus(kind === 'deny' ? 'declined' : 'ended'); }
        } else if (kind === 'bye') {
          backToWaiting();
        }
        return;
      }
      if (roleRef.current === 'sharer') {
        // Input counts only while the sharer has granted control.
        const input = controlRef.current ? decodeInput(e.data) : null;
        if (input) { optsRef.current.onInput?.(input); return; }
      }
      const text = decodeChat(e.data);
      if (text) setMessages(m => [...m, { id: uid(), mine: false, text, at: Date.now() }]);
    };
  }, [closeAll, backToWaiting, finishHandshake]);

  const lostRef = useRef<() => void>(() => {});
  const lost = useCallback(() => {
    if (stoppedRef.current) return;
    if (roleRef.current === 'sharer') { backToWaiting(); return; }
    closeAll();
    setError('lost');
    setStatus('error');
  }, [backToWaiting, closeAll]);
  useEffect(() => { lostRef.current = lost; }, [lost]);

  const onState = useCallback((pc: RTCPeerConnection, state: RTCPeerConnectionState) => {
    if (pc !== peerRef.current?.pc) return; // a replaced connection
    if (state === 'connected') {
      clearTimer('grace');
      if (connectedRef.current) return;
      connectedRef.current = true;
      setStatus(s => (s === 'live' ? s : 'request'));
    } else if (state === 'disconnected') {
      clearTimer('grace');
      timersRef.current.grace = setTimeout(lost, DISCONNECT_GRACE_MS);
    } else if (state === 'failed') {
      lost();
    }
  }, [lost]);

  const startPeer = useCallback((initiator: boolean) => {
    closePeer();
    const signal = signalRef.current;
    if (!signal) return null;
    let pc: RTCPeerConnection | null = null;
    const peer = createPeer({
      initiator,
      iceServers: iceRef.current,
      sendSignal: msg => signal.send(msg),
      onState: s => { if (pc) onState(pc, s); },
      onChannel,
      onTrack: initiator ? undefined : stream => setRemoteStream(stream),
    });
    pc = peer.pc;
    peerRef.current = peer;
    if (initiator) {
      // Send-only slots, empty until the sharer allows the viewer: no
      // renegotiation is needed to start showing the screen.
      const stream = new MediaStream();
      sendersRef.current = {
        video: pc.addTransceiver('video', { direction: 'sendonly', streams: [stream] }).sender,
        audio: pc.addTransceiver('audio', { direction: 'sendonly', streams: [stream] }).sender,
      };
    }
    setStatus('connecting');
    return peer;
  }, [closePeer, onChannel, onState]);

  const openSignaling = useCallback(() => {
    if (stoppedRef.current) return;
    clearTimer('reconnect');
    const sharer = roleRef.current === 'sharer';
    const client = connectSignal(roomRef.current, {
      onMessage: msg => {
        if (signalRef.current !== client) return;
        switch (msg.type) {
          case 'welcome':
            if (sharer && msg.role === 'guest' && !connectedRef.current) startPeer(true); // a viewer is already there
            else if (!connectedRef.current) setStatus('waiting');
            break;
          case 'peer-joined':
            if (sharer && !connectedRef.current) startPeer(true);
            break;
          case 'peer-left':
            if (!connectedRef.current) { closePeer(); setStatus('waiting'); }
            break;
          case 'full':
            closeAll();
            setError('full');
            setStatus('error');
            break;
          case 'offer':
            // The viewer answers each new offer with a fresh connection.
            if (!sharer) startPeer(false)?.applySignal(msg);
            break;
          case 'answer':
          case 'ice':
            void peerRef.current?.applySignal(msg);
            break;
        }
      },
      onClose: () => {
        if (signalRef.current !== client || stoppedRef.current) return;
        signalRef.current = null;
        // A live viewer keeps its connection; otherwise rejoin the room.
        if (sharer || !connectedRef.current) {
          timersRef.current.reconnect = setTimeout(() => openSignalingRef.current(), RECONNECT_MS);
        }
      },
    });
    signalRef.current = client;
  }, [startPeer, closePeer, closeAll]);
  useEffect(() => { openSignalingRef.current = openSignaling; }, [openSignaling]);

  /** Sharer: pick a screen and open a room. Returns the room id, or null. */
  const startSharing = useCallback(async (iceServers?: RTCIceServer[], provided?: MediaStream): Promise<string | null> => {
    setError('');
    const md = (typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined) as DisplayMedia | undefined;
    if (!provided && !md?.getDisplayMedia) { setError('unsupported'); setStatus('error'); return null; }
    let stream: MediaStream;
    if (provided) stream = provided;
    else try {
      stream = await md!.getDisplayMedia!({ video: SCREEN_CAPTURE, audio: true });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'TypeError' || name === 'OverconstrainedError') {
        try { stream = await md!.getDisplayMedia!({ video: true }); } catch { return null; }
      } else {
        return null; // the picker was cancelled
      }
    }
    const video = stream.getVideoTracks()[0];
    if (!video) { stream.getTracks().forEach(t => t.stop()); return null; }
    if ('contentHint' in video) video.contentHint = 'detail';
    video.onended = () => { stop(); };
    displayRef.current = stream;
    setDisplay(stream);
    roleRef.current = 'sharer';
    roomRef.current = makeRoomId();
    iceRef.current = iceServers;
    stoppedRef.current = false;
    setMessages([]);
    setStatus('waiting');
    openSignaling();
    return roomRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignaling]);

  /** Sharer: show the screen to the connected viewer. */
  const allow = useCallback(async () => {
    const senders = sendersRef.current;
    const stream = displayRef.current;
    const pc = peerRef.current?.pc;
    if (!senders || !stream || !pc || !connectedRef.current) return;
    const video = stream.getVideoTracks()[0];
    try {
      await senders.video.replaceTrack(video ?? null);
      await senders.audio.replaceTrack(stream.getAudioTracks()[0] ?? null);
      const { width, height } = video?.getSettings() ?? {};
      const params = senders.video.getParameters();
      if (params.encodings?.length) {
        const scale = screenScaleFor(width, height, videoCodecFromSdp(pc.currentRemoteDescription?.sdp));
        params.encodings.forEach(e => { e.scaleResolutionDownBy = scale; });
        await senders.video.setParameters(params);
      }
    } catch { /* best effort: the browser keeps its own scaling */ }
    sendControl('allow');
    setStatus('live');
    setLiveSince(Date.now());
    clearTimer('limit');
    timersRef.current.limit = setTimeout(() => stop(), SESSION_LIMIT_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Sharer: refuse the connected viewer and wait for someone else. */
  const decline = useCallback(() => {
    sendControl('deny');
    // Let the message leave before the connection closes.
    setTimeout(backToWaiting, 150);
    setStatus('waiting');
  }, [backToWaiting]);

  /** Sharer: stop sharing for good. Viewer: leave. */
  const stop = useCallback(() => {
    if (stoppedRef.current && roleRef.current === null) return;
    sendControl('bye');
    const ch = channelRef.current;
    // Give the goodbye a moment to reach the other side.
    const finish = () => closeAll();
    if (ch?.readyState === 'open') { stoppedRef.current = true; setTimeout(finish, 150); } else finish();
    setStatus('ended');
  }, [closeAll]);

  /** Viewer: join the sharer's room. */
  const join = useCallback((roomId: string, iceServers?: RTCIceServer[]) => {
    roleRef.current = 'viewer';
    roomRef.current = roomId;
    iceRef.current = iceServers;
    stoppedRef.current = false;
    setError('');
    setMessages([]);
    setStatus('connecting');
    openSignaling();
  }, [openSignaling]);

  /** Sharer: let the viewer control the shared tab, or take control back. */
  const setRemoteControl = useCallback((on: boolean) => {
    if (roleRef.current !== 'sharer' || (on && !connectedRef.current)) return;
    controlRef.current = on;
    setControl(on);
    sendControl(on ? 'control-on' : 'control-off');
    optsRef.current.onControl?.(on);
  }, []);

  /** Viewer: send input to the shared tab (ignored unless control was granted). */
  const sendInput = useCallback((input: RemoteInput) => {
    const ch = channelRef.current;
    if (!controlRef.current || ch?.readyState !== 'open') return;
    try { ch.send(encodeInput(input)); } catch { /* */ }
  }, []);

  const sendChat = useCallback((text: string) => {
    const encoded = encodeChat(text);
    const ch = channelRef.current;
    if (!encoded || ch?.readyState !== 'open') return;
    ch.send(encoded);
    setMessages(m => [...m, { id: uid(), mine: true, text: text.trim(), at: Date.now() }]);
  }, []);

  useEffect(() => () => closeAll(), [closeAll]);

  return {
    status, error, code, display, remoteStream, liveSince, messages, control,
    startSharing, allow, decline, stop, join, sendChat, setRemoteControl, sendInput,
  };
}
