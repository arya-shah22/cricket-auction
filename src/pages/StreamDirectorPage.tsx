import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Camera,
  Check,
  Coffee,
  Copy,
  ExternalLink,
  Lock,
  Mic,
  MicOff,
  Monitor,
  OctagonX,
  Radio,
  Video,
} from 'lucide-react';
import { AvatarBadge } from '../components/AvatarBadge';
import { ExpiredLinkScreen } from '../components/ExpiredLinkScreen';
import { ShareLinkButton } from '../components/ShareLinkButton';
import { ViewerCountBadge } from '../components/ViewerCountBadge';
import type { StreamViewMode } from '../engine/types';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { useLiveKitViewer } from '../hooks/useLiveKitBroadcast';
import { useStreamState } from '../hooks/useStreamState';
import { useStreamViewerCount } from '../hooks/useStreamViewerCount';

const BREAK_PRESETS = [
  'Dinner Break — Live Stream Resumes Shortly',
  'Tea Break — Live Stream Resumes Soon',
  'Short Strategic Break — Stay Tuned',
];

/**
 * 2nd Laptop Stream Director Console (/stream-admin/:auctionId).
 * Controls what public viewers on /stream/:auctionId see without touching Laptop 1 /admin bids.
 */
export function StreamDirectorPage() {
  const { auctionId } = useParams<{ auctionId: string }>();
  const { bundle, loading, error } = useAuctionBundle(auctionId, {
    skipBidsLog: true,
    skipWalletTransactions: true,
  });
  const { streamState, patchStreamState } = useStreamState(auctionId);

  const pinStorageKey = auctionId ? `cricbid_admin_pin_${auctionId}` : null;
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [breakDraft, setBreakDraft] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewEnabled, setPreviewEnabled] = useState(true);

  let storedPin: string | null = null;
  try {
    if (typeof sessionStorage !== 'undefined' && pinStorageKey) {
      storedPin = sessionStorage.getItem(pinStorageKey);
    }
  } catch {
    storedPin = null;
  }

  const effectivePin = unlocked ? pinInput.trim() || storedPin || '' : storedPin || '';
  const isUnlocked = Boolean(bundle && (unlocked || storedPin === bundle.auction.adminPin));
  const isCompleted = bundle?.auction.status === 'completed';

  const {
    videoRef,
    audioRef,
    status: lkStatus,
    errorMsg: lkError,
    hasVideoTrack,
    viewerCount: lkViewerCount,
  } = useLiveKitViewer({
    auctionId,
    enabled: Boolean(isUnlocked && previewEnabled && streamState.cameraLive && !isCompleted),
    role: 'director',
    adminPin: effectivePin || bundle?.auction.adminPin,
  });

  const viewerCount = useStreamViewerCount({
    auctionId,
    trackSelf: false,
    enabled: Boolean(isUnlocked && !isCompleted),
    liveKitViewerCount: lkViewerCount,
  });

  if (loading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading Stream Director Panel...
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-red-400">
        {error || 'Auction not found'}
      </div>
    );
  }

  const { auction, state } = bundle;

  if (auction.status === 'completed') {
    return (
      <ExpiredLinkScreen
        auctionName={auction.name}
        logoUrl={auction.logoUrl}
        message="This Stream Director control link has expired because the auction has ended. All public stream viewers have been disconnected."
      />
    );
  }

  if (!isUnlocked) {
    const handleUnlock = (e: React.FormEvent) => {
      e.preventDefault();
      if (pinInput.trim() === auction.adminPin) {
        try {
          if (typeof sessionStorage !== 'undefined' && pinStorageKey) {
            sessionStorage.setItem(pinStorageKey, auction.adminPin);
          }
        } catch {
          // ignore
        }
        setUnlocked(true);
        setPinError('');
      } else {
        setPinError('Incorrect Admin PIN');
      }
    };

    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm broadcast-panel-crimson rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white uppercase">
                Stream Director Lock
              </h1>
              <p className="text-xs text-slate-400">{auction.name} • 2nd Laptop Control</p>
            </div>
          </div>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Enter Admin PIN"
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a10] border border-white/15 text-white text-sm outline-none focus:border-red-500"
          />
          {pinError && <p className="text-xs text-red-400">{pinError}</p>}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm cursor-pointer transition"
          >
            Unlock Stream Director
          </button>
        </form>
      </div>
    );
  }

  const copyUrl = async (key: string, path: string) => {
    const full = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  const switchMode = async (viewMode: StreamViewMode) => {
    const patch: Parameters<typeof patchStreamState>[0] = { viewMode };
    if (viewMode === 'break' && breakDraft.trim()) {
      patch.breakMessage = breakDraft.trim();
    }
    await patchStreamState(patch);
  };

  const activeModeBadge =
    streamState.viewMode === 'live'
      ? { label: 'ON AIR: LIVE CAMERA', cls: 'bg-red-600/25 text-red-300 border-red-500/50' }
      : streamState.viewMode === 'screen'
        ? {
            label: 'SHOWING SCREEN VIEW (0 MINS USED)',
            cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
          }
        : streamState.viewMode === 'break'
          ? {
              label: 'DINNER BREAK ANIMATION (0 MINS USED)',
              cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
            }
          : { label: 'STREAM ENDED', cls: 'bg-white/10 text-slate-300 border-white/20' };

  return (
    <div className="min-h-screen broadcast-bg text-slate-100 pb-10">
      <header className="border-b border-white/10 bg-[#070a10]/90 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black uppercase text-white truncate">
                {auction.name} • Live Stream Director
              </h1>
              <p className="text-[11px] text-slate-400">
                Isolated 2nd-Laptop Control (zero effect on Laptop 1 bidding)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ViewerCountBadge count={viewerCount} tone="highlight" />
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${activeModeBadge.cls}`}
            >
              <Radio className="w-3.5 h-3.5" />
              {activeModeBadge.label}
            </span>
            <Link
              to={`/stream/${auction.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/15 text-white"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Viewer Link
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Stage Camera Preview & Quick Links */}
        <section className="lg:col-span-7 space-y-4">
          <div className="broadcast-panel rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-red-400" />
                <h2 className="text-sm font-bold text-white uppercase tracking-wide">
                  Mobile Stage Camera Feed
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold border ${
                    streamState.cameraLive
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-white/5 text-slate-400 border-white/10'
                  }`}
                >
                  {streamState.cameraLive ? 'Camera Online' : 'Camera Offline'}
                </span>
                <ViewerCountBadge count={viewerCount} />
                <button
                  type="button"
                  onClick={() => setPreviewEnabled((v) => !v)}
                  className="px-2.5 py-0.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
                >
                  {previewEnabled ? 'Mute Preview' : 'Enable Preview'}
                </button>
              </div>
            </div>

            <div className="relative aspect-video rounded-xl overflow-hidden bg-[#050811] border border-white/10 flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className={`w-full h-full object-contain ${
                  hasVideoTrack ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <audio ref={audioRef} autoPlay muted />

              {!streamState.cameraLive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <Camera className="w-9 h-9 text-slate-500" />
                  <p className="text-sm font-bold text-slate-300">
                    Open the Stage Camera link on your mobile phone and tap Start Camera.
                  </p>
                  <p className="text-xs text-slate-500">
                    When camera is live, preview shows here immediately.
                  </p>
                </div>
              )}

              {streamState.cameraLive && !hasVideoTrack && lkStatus !== 'error' && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-300">
                  Connecting director preview ({lkStatus})...
                </div>
              )}

              {lkStatus === 'error' && (
                <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-amber-300">
                  {lkError || 'Preview unavailable — check LIVEKIT_* keys in .env'}
                </div>
              )}
            </div>
          </div>

          {/* Share & Camera Links */}
          <div className="broadcast-panel rounded-2xl p-4 space-y-3 text-xs">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Live Stream Links
            </h3>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#070a10] border border-white/10 p-3">
              <div className="min-w-0">
                <div className="font-bold text-white">Public Live Stream Link (For Viewers)</div>
                <div className="text-slate-400 truncate">/stream/{auction.id}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ShareLinkButton
                  auctionName={auction.name}
                  tagline={auction.tagline}
                  logoUrl={auction.logoUrl}
                  scheduledAt={auction.scheduledAt}
                  auctionStatus={auction.status}
                  hammerStatus={state.hammerStatus}
                  breakMessage={streamState.breakMessage}
                  linkLabel="Live Video Stream"
                  pathOrUrl={`/stream/${auction.id}`}
                  variant="button"
                />
                <button
                  type="button"
                  onClick={() => void copyUrl('stream', `/stream/${auction.id}`)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                >
                  {copiedKey === 'stream' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'stream' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#070a10] border border-white/10 p-3">
              <div className="min-w-0">
                <div className="font-bold text-white">Mobile Stage Camera Link (Private)</div>
                <div className="text-slate-400 truncate">/stream-cam/{auction.id}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void copyUrl('cam', `/stream-cam/${auction.id}`)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/40 font-bold cursor-pointer transition"
                >
                  {copiedKey === 'cam' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'cam' ? 'Copied' : 'Copy Phone Link'}
                </button>
                <Link
                  to={`/stream-cam/${auction.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold"
                >
                  Open
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Broadcast Switcher Controls */}
        <section className="lg:col-span-5 space-y-4">
          <div className="broadcast-panel-crimson rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-black text-white uppercase">
                Switch Viewer Output (/stream)
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Switching to Screen View or Dinner Break automatically disconnects viewer video to
                save your free LiveKit minutes.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void switchMode('live')}
                className={`w-full p-4 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition ${
                  streamState.viewMode === 'live'
                    ? 'bg-red-600 text-white border-red-400 shadow-lg shadow-red-600/30'
                    : 'bg-[#070a10] text-slate-200 border-white/10 hover:border-red-500/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Video className="w-5 h-5 shrink-0" />
                  <div>
                    <div className="font-black text-sm">Show Live Video + Bid Bar</div>
                    <div className="text-xs opacity-80">
                      Streams mobile stage camera &amp; mic to viewers
                    </div>
                  </div>
                </div>
                {streamState.viewMode === 'live' && (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-white/20">
                    Active
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => void switchMode('screen')}
                className={`w-full p-4 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition ${
                  streamState.viewMode === 'screen'
                    ? 'bg-sky-600 text-white border-sky-400 shadow-lg shadow-sky-600/30'
                    : 'bg-[#070a10] text-slate-200 border-white/10 hover:border-sky-500/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Monitor className="w-5 h-5 shrink-0" />
                  <div>
                    <div className="font-black text-sm">Show Screen View (0 Mins Used)</div>
                    <div className="text-xs opacity-80">
                      Shows player card &amp; live bids; camera stays ready
                    </div>
                  </div>
                </div>
                {streamState.viewMode === 'screen' && (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-white/20">
                    Active
                  </span>
                )}
              </button>

              <div className="rounded-xl bg-[#070a10] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Coffee className="w-4 h-4 text-amber-300" />
                    <span className="text-sm font-black text-white">Pause / Dinner Break</span>
                  </div>
                  {streamState.viewMode === 'break' && (
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      Active
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={breakDraft || streamState.breakMessage}
                  onChange={(e) => setBreakDraft(e.target.value)}
                  placeholder="Dinner Break — Live Stream Resumes Shortly"
                  className="w-full px-3 py-2 rounded-lg bg-[#0d1220] border border-white/10 text-xs text-white outline-none focus:border-amber-400"
                />
                <div className="flex flex-wrap gap-1.5">
                  {BREAK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setBreakDraft(preset);
                        void patchStreamState({ viewMode: 'break', breakMessage: preset });
                      }}
                      className="px-2 py-1 rounded text-[10px] font-semibold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
                    >
                      {preset.split('—')[0].trim()}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void switchMode('break')}
                  className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer transition"
                >
                  Start Dinner Break Animation (0 Mins Used)
                </button>
              </div>

              <button
                type="button"
                onClick={() => void switchMode('ended')}
                className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition ${
                  streamState.viewMode === 'ended'
                    ? 'bg-slate-700 text-white border-slate-400'
                    : 'bg-[#070a10] text-red-300 border-red-500/30 hover:bg-red-600/20'
                }`}
              >
                <div className="flex items-center gap-3">
                  <OctagonX className="w-5 h-5 shrink-0" />
                  <div>
                    <div className="font-bold text-sm">End Live Stream</div>
                    <div className="text-xs opacity-75">Closes stream player cleanly</div>
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Remote Stage Microphone Toggle */}
          <div className="broadcast-panel rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {streamState.micEnabled ? (
                <Mic className="w-5 h-5 text-emerald-400" />
              ) : (
                <MicOff className="w-5 h-5 text-red-400" />
              )}
              <div>
                <div className="text-sm font-bold text-white">Stage Camera Microphone</div>
                <div className="text-xs text-slate-400">
                  {streamState.micEnabled
                    ? 'Mic is ON when Live Video is shown'
                    : 'Mic is remotely MUTED'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void patchStreamState({ micEnabled: !streamState.micEnabled })}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase cursor-pointer transition ${
                streamState.micEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                  : 'bg-red-600 text-white hover:bg-red-500'
              }`}
            >
              {streamState.micEnabled ? 'Mute Mic' : 'Turn Mic On'}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
