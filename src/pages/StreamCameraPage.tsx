import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Camera,
  CameraOff,
  Lock,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { AvatarBadge } from '../components/AvatarBadge';
import { ExpiredLinkScreen } from '../components/ExpiredLinkScreen';
import { ViewerCountBadge } from '../components/ViewerCountBadge';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { type CameraFacing, useLiveKitPublisher } from '../hooks/useLiveKitBroadcast';
import { useStreamState } from '../hooks/useStreamState';
import { useStreamViewerCount } from '../hooks/useStreamViewerCount';

/**
 * Mobile Stage Camera Broadcaster (/stream-cam/:auctionId).
 * Keeps 1 single 540p WebRTC upstream track active so Laptop 2 Director can cut smoothly
 * between Screen View and Live Video (with Mic ON) without touching the phone.
 */
export function StreamCameraPage() {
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

  const [publishing, setPublishing] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacing>('environment');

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

  useEffect(() => {
    if (isCompleted && publishing) {
      setPublishing(false);
    }
  }, [isCompleted, publishing]);

  const { previewVideoRef, status, errorMsg, wakeLockActive } = useLiveKitPublisher({
    auctionId,
    adminPin: effectivePin || bundle?.auction.adminPin || '',
    publishing: Boolean(isUnlocked && publishing && !isCompleted),
    micEnabled: streamState.micEnabled,
    facingMode,
  });

  const viewerCount = useStreamViewerCount({
    auctionId,
    trackSelf: false,
    enabled: Boolean(isUnlocked && !isCompleted),
  });

  if (loading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading Stage Camera...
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

  const { auction } = bundle;

  if (auction.status === 'completed') {
    return (
      <ExpiredLinkScreen
        auctionName={auction.name}
        logoUrl={auction.logoUrl}
        message="This Stage Camera broadcast link has expired because the auction has ended. Camera feed has been disconnected."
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
              <h1 className="text-base font-extrabold text-white uppercase">Stage Camera Lock</h1>
              <p className="text-xs text-slate-400">{auction.name} • Mobile Broadcaster</p>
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
            Unlock Stage Camera
          </button>
        </form>
      </div>
    );
  }

  const handleToggleCamera = async () => {
    const next = !publishing;
    setPublishing(next);
    await patchStreamState({
      cameraLive: next,
      ...(next && streamState.viewMode === 'ended' ? { viewMode: 'live' } : {}),
    });
  };

  const directorLabel =
    streamState.viewMode === 'live'
      ? 'ON AIR: Director Showing Live Video'
      : streamState.viewMode === 'screen'
        ? 'STAND BY: Director Showing Screen View'
        : streamState.viewMode === 'break'
          ? 'PAUSED: Dinner Break Animation'
          : 'ENDED: Stream Closed';

  const directorBadgeCls =
    streamState.viewMode === 'live'
      ? 'bg-red-600 text-white border-red-400'
      : streamState.viewMode === 'screen'
        ? 'bg-sky-600/25 text-sky-200 border-sky-400/40'
        : streamState.viewMode === 'break'
          ? 'bg-amber-500/25 text-amber-200 border-amber-400/40'
          : 'bg-white/10 text-slate-300 border-white/20';

  return (
    <div className="min-h-screen broadcast-bg text-white flex flex-col justify-between p-4 gap-4">
      <header className="max-w-xl w-full mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
          <div className="min-w-0">
            <h1 className="text-sm font-black uppercase truncate">{auction.name} • Stage Cam</h1>
            <div className="text-[11px] text-slate-400 flex items-center gap-2">
              <span>{facingMode === 'environment' ? 'Back Camera' : 'Front Camera'}</span>
              {wakeLockActive && (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                  <ShieldCheck className="w-3 h-3" /> Screen Awake
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ViewerCountBadge count={viewerCount} compact tone="highlight" />
          <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold border ${directorBadgeCls}`}>
            {directorLabel}
          </span>
        </div>
      </header>

      <main className="max-w-xl w-full mx-auto flex-1 flex flex-col justify-center gap-4">
        <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#050811] border border-white/15 flex items-center justify-center">
          <video
            ref={previewVideoRef}
            muted
            playsInline
            autoPlay
            className={`w-full h-full object-cover ${status === 'live' ? 'opacity-100' : 'opacity-0'}`}
          />

          {!publishing && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-2">
              <Camera className="w-10 h-10 text-slate-400" />
              <div className="text-sm font-bold text-slate-200">Camera Ready</div>
              <div className="text-xs text-slate-400">
                Hold your phone horizontally and tap Start Camera below.
              </div>
            </div>
          )}

          {publishing && status === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-amber-300 bg-black/50">
              Starting camera &amp; connecting to LiveKit...
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-xs text-red-300 bg-black/80 space-y-1">
              <CameraOff className="w-7 h-7 text-red-400" />
              <div className="font-bold">{errorMsg || 'Camera failed to start'}</div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            className={`col-span-3 sm:col-span-1 py-3.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition ${
              publishing
                ? 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/30'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {publishing ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            {publishing ? 'Stop Camera' : 'Start Camera'}
          </button>

          <button
            type="button"
            onClick={() =>
              setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
            }
            className="col-span-3 sm:col-span-1 py-3.5 px-4 rounded-xl font-bold text-sm bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Flip Lens
          </button>

          <button
            type="button"
            onClick={() => void patchStreamState({ micEnabled: !streamState.micEnabled })}
            className={`col-span-3 sm:col-span-1 py-3.5 px-4 rounded-xl font-bold text-sm border flex items-center justify-center gap-2 cursor-pointer transition ${
              streamState.micEnabled
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-red-600/25 text-red-300 border-red-500/40'
            }`}
          >
            {streamState.micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            {streamState.micEnabled ? 'Mic On' : 'Mic Muted'}
          </button>
        </div>
      </main>
    </div>
  );
}
