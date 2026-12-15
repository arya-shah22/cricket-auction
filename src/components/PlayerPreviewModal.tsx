import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Gavel, Monitor, Smartphone, Sparkles, Volume2, X } from 'lucide-react';
import { formatCurrency } from '../engine/auctionMath';
import type { Auction, Player, Team } from '../engine/types';
import { AvatarBadge } from './AvatarBadge';
import { PlayerPortrait } from './PlayerPortrait';
import { RoleBadge } from './RoleBadge';

type PreviewMode = 'both' | 'screen' | 'mobile';

interface PlayerPreviewModalProps {
  player: Player | null;
  auction: Auction;
  buyerTeam?: Team | null;
  onClose: () => void;
}

/**
 * Displays a live-style preview of how a player card appears on both
 * Big Screen (/screen) and Player Mobile (/live) views before auctioning.
 */
export function PlayerPreviewModal({
  player,
  auction,
  buyerTeam,
  onClose,
}: PlayerPreviewModalProps) {
  const [mode, setMode] = useState<PreviewMode>('both');

  useEffect(() => {
    if (!player) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player, onClose]);

  if (!player || typeof document === 'undefined') return null;

  const isSold = player.status === 'sold' && buyerTeam;
  const displayBid = isSold ? (player.soldPrice ?? player.basePrice) : player.basePrice;

  const renderMetaDetails = (sizeClass: string) => {
    const hasMeta =
      Boolean(player.stats?.villageName) ||
      player.stats?.age !== undefined ||
      player.stats?.formNo !== undefined;
    if (!hasMeta) return null;
    return (
      <div className={`flex flex-wrap items-center justify-center gap-2 text-slate-300 ${sizeClass}`}>
        {player.stats?.villageName && <span>{player.stats.villageName}</span>}
        {player.stats?.age !== undefined && <span>• Age {player.stats.age}</span>}
        {player.stats?.formNo !== undefined && <span>• Form #{player.stats.formNo}</span>}
      </div>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${player.name}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl rounded-2xl bg-[#0b101b] border border-white/15 p-4 sm:p-5 space-y-4 shadow-2xl my-auto max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <Eye className="w-4 h-4 text-sky-400" />
            <span className="truncate">Preview: {player.name}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#070a10] border border-white/10 p-1 gap-1">
              {(
                [
                  ['both', 'Both Views', Eye],
                  ['screen', 'Screen View', Monitor],
                  ['mobile', 'Player Mobile', Smartphone],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                    mode === id
                      ? 'bg-red-600 text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Preview Stage */}
        <div
          className={`grid gap-5 items-start ${
            mode === 'both' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
          }`}
        >
          {/* BIG SCREEN (/screen) PREVIEW */}
          {(mode === 'both' || mode === 'screen') && (
            <div className={mode === 'both' ? 'lg:col-span-7 space-y-2' : 'max-w-4xl w-full mx-auto space-y-2'}>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
                <Monitor className="w-3.5 h-3.5" />
                Big Screen View (/screen)
              </div>

              <div className="broadcast-bg rounded-2xl border border-white/10 p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-black text-white truncate">
                        {auction.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {auction.tagline || 'Live Player Auction'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                      Set: {player.categorySet}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase bg-red-600/25 text-red-300 border border-red-500/50">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                      LIVE AUCTION
                    </span>
                  </div>
                </div>

                <div className="broadcast-panel-crimson rounded-2xl p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
                  <PlayerPortrait
                    src={player.photoUrl}
                    name={player.name}
                    size={mode === 'screen' ? 'xl' : 'lg'}
                  />

                  <div className="space-y-2">
                    <h3 className="text-2xl sm:text-4xl font-black text-white leading-tight">
                      {player.name}
                    </h3>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <RoleBadge
                        role={player.role}
                        secondaryRoles={player.stats?.secondaryRoles}
                        size="lg"
                      />
                      <span className="px-3 py-1 rounded-full text-sm font-bold bg-white/10 text-slate-200 border border-white/10">
                        {player.categorySet}
                      </span>
                      <span className="text-sm text-slate-300 tabular-nums">
                        Base:{' '}
                        <strong className="text-amber-300">
                          {formatCurrency(player.basePrice, auction.currencyLabel)}
                        </strong>
                      </span>
                    </div>
                    {renderMetaDetails('text-xs sm:text-sm')}
                  </div>

                  <div className="w-full rounded-xl bg-[#070a10]/90 border border-white/10 p-4 space-y-3">
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                      <Gavel className="w-3.5 h-3.5" />
                      {isSold ? 'Sold Price' : 'Base Bid'}
                    </div>
                    <div className="text-3xl sm:text-5xl font-black text-emerald-400 tabular-nums">
                      {formatCurrency(displayBid, auction.currencyLabel)}
                    </div>
                    <div
                      className="rounded-xl border px-4 py-2.5 inline-flex items-center justify-center gap-2.5 max-w-full"
                      style={{
                        borderColor: buyerTeam ? `${buyerTeam.colorHex}80` : 'rgba(255,255,255,0.1)',
                        backgroundColor: buyerTeam ? `${buyerTeam.colorHex}18` : 'rgba(255,255,255,0.03)',
                      }}
                    >
                      {isSold ? (
                        <>
                          <AvatarBadge
                            src={buyerTeam.logoUrl}
                            name={buyerTeam.shortCode}
                            colorHex={buyerTeam.colorHex}
                            size="sm"
                          />
                          <span className="text-sm font-black text-white truncate">
                            Sold to {buyerTeam.name}
                          </span>
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          Awaiting opening bid...
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PLAYER MOBILE (/live) PREVIEW */}
          {(mode === 'both' || mode === 'mobile') && (
            <div className={mode === 'both' ? 'lg:col-span-5 space-y-2' : 'max-w-sm w-full mx-auto space-y-2'}>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400 lg:justify-center">
                <Smartphone className="w-3.5 h-3.5" />
                Player Mobile View (/live)
              </div>

              <div className="max-w-[360px] mx-auto rounded-[28px] border-2 border-white/15 bg-[#070a10] p-3 shadow-2xl space-y-3">
                {/* Simulated Mobile Header */}
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
                    <span className="text-xs font-extrabold uppercase truncate text-white">
                      {auction.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      <Volume2 className="w-3 h-3" />
                      Sound On
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-red-600/20 text-red-300 border border-red-500/40">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                      live
                    </span>
                  </div>
                </div>

                {/* Simulated Mobile Player Card */}
                <div className="broadcast-panel-crimson rounded-2xl p-4 space-y-3 text-center flex flex-col items-center">
                  <PlayerPortrait src={player.photoUrl} name={player.name} size="md" />

                  <h4 className="text-xl font-black text-white leading-tight">{player.name}</h4>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <RoleBadge role={player.role} secondaryRoles={player.stats?.secondaryRoles} />
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/10 text-slate-200">
                      {player.categorySet}
                    </span>
                    <span className="text-xs text-slate-300 tabular-nums">
                      Base:{' '}
                      <strong className="text-amber-300">
                        {formatCurrency(player.basePrice, auction.currencyLabel)}
                      </strong>
                    </span>
                  </div>

                  {renderMetaDetails('text-xs')}

                  <div className="w-full rounded-xl bg-[#070a10]/90 border border-white/10 p-3 space-y-2">
                    <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      <Gavel className="w-3 h-3" />
                      {isSold ? 'Sold Price' : 'Opening Bid'}
                    </div>
                    <div className="text-3xl font-black text-emerald-400 tabular-nums">
                      {formatCurrency(displayBid, auction.currencyLabel)}
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#0b0f18] p-2.5 flex items-center justify-center gap-2 text-xs text-slate-400">
                      {isSold ? (
                        <>
                          <AvatarBadge
                            src={buyerTeam.logoUrl}
                            name={buyerTeam.shortCode}
                            colorHex={buyerTeam.colorHex}
                            size="sm"
                          />
                          <span className="font-bold text-white truncate">{buyerTeam.name}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          <span>Awaiting first bid...</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
