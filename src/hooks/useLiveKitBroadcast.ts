import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type LocalTrack,
  type RemoteTrack,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
} from 'livekit-client';
import { requestLiveKitToken } from '../services/streamService';

export type LiveKitConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'waiting-camera'
  | 'error';

export type CameraFacing = 'environment' | 'user';

interface UseLiveKitViewerOptions {
  auctionId: string | undefined;
  enabled: boolean;
  role: 'viewer' | 'director';
  adminPin?: string;
  disconnectDelayHiddenMs?: number;
}

/**
 * Subscribe-only WebRTC viewer / director preview hook.
 * Immediately disconnects LiveKit when disabled or tab is hidden to protect free 5,000-min quota.
 */
export function useLiveKitViewer({
  auctionId,
  enabled,
  role,
  adminPin,
  disconnectDelayHiddenMs = 12_000,
}: UseLiveKitViewerOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const roomRef = useRef<Room | null>(null);
  const activeVideoTrackRef = useRef<RemoteTrack | null>(null);
  const activeAudioTrackRef = useRef<RemoteTrack | null>(null);

  const [status, setStatus] = useState<LiveKitConnectionStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [userMuted, setUserMuted] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [tabPaused, setTabPaused] = useState(false);

  // Auto-disconnect backgrounded viewer tabs so locked phones don't consume LiveKit minutes
  useEffect(() => {
    if (role !== 'viewer' || typeof document === 'undefined') return;
    let timer: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        timer = window.setTimeout(() => setTabPaused(true), disconnectDelayHiddenMs);
      } else {
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        setTabPaused(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [role, disconnectDelayHiddenMs]);

  const shouldConnect = Boolean(auctionId && enabled && !tabPaused);

  useEffect(() => {
    if (!shouldConnect || !auctionId) {
      if (roomRef.current) {
        void roomRef.current.disconnect();
        roomRef.current = null;
      }
      setStatus('idle');
      setHasVideoTrack(false);
      setHasAudioTrack(false);
      setViewerCount(0);
      return;
    }

    let cancelled = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });
    roomRef.current = room;

    const refreshCounts = () => {
      let viewers = role === 'viewer' && room.state === 'connected' ? 1 : 0;
      let cameraFound = false;
      room.remoteParticipants.forEach((p) => {
        if (p.identity.startsWith('publisher-')) {
          cameraFound = true;
        } else if (p.identity.startsWith('viewer-')) {
          viewers += 1;
        }
      });
      setViewerCount(viewers);
      if (!cameraFound && room.state === 'connected') {
        setStatus((cur) => (cur === 'connected' ? 'waiting-camera' : cur));
      }
    };

    room
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Video) {
          activeVideoTrackRef.current = track;
          if (videoRef.current) {
            track.attach(videoRef.current);
          }
          setHasVideoTrack(true);
          setStatus('connected');
        } else if (track.kind === Track.Kind.Audio) {
          activeAudioTrackRef.current = track;
          setHasAudioTrack(true);
          if (audioRef.current) {
            track.attach(audioRef.current);
            audioRef.current.muted = userMuted;
            void audioRef.current.play().catch(() => {
              setSoundBlocked(true);
            });
          }
        }
      })
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        track.detach();
        if (track.kind === Track.Kind.Video) {
          activeVideoTrackRef.current = null;
          setHasVideoTrack(false);
          setStatus('waiting-camera');
        } else if (track.kind === Track.Kind.Audio) {
          activeAudioTrackRef.current = null;
          setHasAudioTrack(false);
        }
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => {
        if (!room.canPlaybackAudio) {
          setSoundBlocked(true);
        } else {
          setSoundBlocked(false);
        }
      })
      .on(RoomEvent.ParticipantConnected, refreshCounts)
      .on(RoomEvent.ParticipantDisconnected, refreshCounts)
      .on(RoomEvent.Disconnected, () => {
        if (!cancelled) {
          setHasVideoTrack(false);
          setHasAudioTrack(false);
        }
      });

    setStatus('connecting');
    setErrorMsg(null);

    void requestLiveKitToken({
      auctionId,
      role,
      adminPin,
    })
      .then(async ({ token, serverUrl }) => {
        if (cancelled) return;
        await room.connect(serverUrl, token);
        if (cancelled) {
          await room.disconnect();
          return;
        }
        refreshCounts();
        setStatus((prev) => (prev === 'connected' ? 'connected' : 'waiting-camera'));
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to connect to live stream');
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
      activeVideoTrackRef.current?.detach();
      activeAudioTrackRef.current?.detach();
      activeVideoTrackRef.current = null;
      activeAudioTrackRef.current = null;
      void room.disconnect();
      roomRef.current = null;
    };
  }, [auctionId, shouldConnect, role, adminPin]);

  useEffect(() => {
    if (hasVideoTrack && activeVideoTrackRef.current && videoRef.current) {
      activeVideoTrackRef.current.attach(videoRef.current);
    }
  }, [hasVideoTrack]);

  useEffect(() => {
    if (hasAudioTrack && activeAudioTrackRef.current && audioRef.current) {
      activeAudioTrackRef.current.attach(audioRef.current);
      audioRef.current.muted = userMuted;
      void audioRef.current.play().catch(() => {
        setSoundBlocked(true);
      });
    }
  }, [hasAudioTrack, userMuted]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = userMuted;
    }
  }, [userMuted]);

  const unlockSound = useCallback(async () => {
    setUserMuted(false);
    try {
      await roomRef.current?.startAudio();
      if (audioRef.current) {
        audioRef.current.muted = false;
        await audioRef.current.play().catch(() => {});
      }
      setSoundBlocked(false);
    } catch {
      // ignore if user hasn't interacted directly
    }
  }, []);

  const toggleUserMute = useCallback(async () => {
    if (userMuted || soundBlocked) {
      await unlockSound();
    } else {
      setUserMuted(true);
      if (audioRef.current) {
        audioRef.current.muted = true;
      }
    }
  }, [userMuted, soundBlocked, unlockSound]);

  return {
    videoRef,
    audioRef,
    status,
    errorMsg,
    hasVideoTrack,
    hasAudioTrack,
    soundBlocked,
    userMuted,
    viewerCount,
    unlockSound,
    toggleUserMute,
  };
}

interface UseLiveKitPublisherOptions {
  auctionId: string | undefined;
  adminPin: string;
  publishing: boolean;
  micEnabled: boolean;
  facingMode: CameraFacing;
}

/**
 * Mobile / stage camera publisher hook.
 * Encodes a single 540p WebRTC track without simulcast for cool battery usage & 0-lag playback.
 */
export function useLiveKitPublisher({
  auctionId,
  adminPin,
  publishing,
  micEnabled,
  facingMode,
}: UseLiveKitPublisherOptions) {
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const roomRef = useRef<Room | null>(null);
  const localVideoTrackRef = useRef<LocalTrack | null>(null);

  const [status, setStatus] = useState<'idle' | 'starting' | 'live' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  // Hold Screen Wake Lock while shooting video so mobile screens never dim/sleep mid-auction
  useEffect(() => {
    if (!publishing || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      setWakeLockActive(false);
      return;
    }
    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const requestLock = async () => {
      try {
        sentinel = await (
          navigator as unknown as {
            wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock.request('screen');
        if (!cancelled) setWakeLockActive(true);
      } catch {
        if (!cancelled) setWakeLockActive(false);
      }
    };
    void requestLock();
    return () => {
      cancelled = true;
      setWakeLockActive(false);
      void sentinel?.release().catch(() => {});
    };
  }, [publishing]);

  useEffect(() => {
    if (!publishing || !auctionId || !adminPin) {
      if (roomRef.current) {
        void roomRef.current.disconnect();
        roomRef.current = null;
      }
      localVideoTrackRef.current?.detach();
      localVideoTrackRef.current = null;
      setStatus('idle');
      return;
    }

    let cancelled = false;
    const room = new Room();
    roomRef.current = room;
    setStatus('starting');
    setErrorMsg(null);

    void requestLiveKitToken({
      auctionId,
      role: 'publisher',
      identity: `publisher-${auctionId}`,
      adminPin,
    })
      .then(async ({ token, serverUrl }) => {
        if (cancelled) return;
        await room.connect(serverUrl, token);
        if (cancelled) {
          await room.disconnect();
          return;
        }
        const camPub = await room.localParticipant.setCameraEnabled(
          true,
          {
            resolution: VideoPresets.h540.resolution,
            facingMode,
          },
          {
            simulcast: false,
            videoEncoding: {
              maxBitrate: 700_000,
              maxFramerate: 30,
            },
          }
        );
        await room.localParticipant.setMicrophoneEnabled(micEnabled);

        if (camPub?.track && previewVideoRef.current) {
          localVideoTrackRef.current = camPub.track;
          camPub.track.attach(previewVideoRef.current);
        }
        if (!cancelled) {
          setStatus('live');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to start mobile camera');
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
      localVideoTrackRef.current?.detach();
      localVideoTrackRef.current = null;
      void room.disconnect();
      roomRef.current = null;
    };
  }, [auctionId, adminPin, publishing]);

  // Ensure preview element always attaches if mounted slightly after publish resolves
  useEffect(() => {
    if (status === 'live' && localVideoTrackRef.current && previewVideoRef.current) {
      localVideoTrackRef.current.attach(previewVideoRef.current);
    }
  }, [status]);

  // Sync live mic mute/unmute remotely from Director or locally on phone without reconnecting
  useEffect(() => {
    const room = roomRef.current;
    if (!room || status !== 'live') return;
    void room.localParticipant.setMicrophoneEnabled(micEnabled).catch(() => {});
  }, [micEnabled, status]);

  // Flip front/back lens seamlessly while already live
  useEffect(() => {
    const room = roomRef.current;
    if (!room || status !== 'live') return;
    const videoPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const track = videoPub?.track as LocalTrack | undefined;
    if (!track || typeof (track as unknown as { restartTrack?: unknown }).restartTrack !== 'function') {
      return;
    }
    void (
      track as unknown as {
        restartTrack: (opts: { facingMode: CameraFacing; resolution: typeof VideoPresets.h540.resolution }) => Promise<void>;
      }
    )
      .restartTrack({
        facingMode,
        resolution: VideoPresets.h540.resolution,
      })
      .catch(() => {});
  }, [facingMode, status]);

  return {
    previewVideoRef,
    status,
    errorMsg,
    wakeLockActive,
  };
}
