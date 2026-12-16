import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, animate, motion } from 'motion/react';
import {
  Award,
  Calendar,
  Coffee,
  Radio,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  Volume2,
} from 'lucide-react';
import type { Auction, Player, Team } from '../engine/types';
import { formatScheduledAt, getInitials } from '../engine/auctionMath';
import { type PromoAudioMode, usePromoAudio } from '../utils/promoAudio';
import { ShareLinkButton } from './ShareLinkButton';
import { SoundToggleButton } from './SoundToggleButton';
import { parseSponsorList } from './SponsorsEditor';
import { ViewerCountBadge } from './ViewerCountBadge';

interface UpcomingAuctionPromoProps {
  auction: Auction;
  teams: Team[];
  players: Player[];
  soundEnabled: boolean;
  onToggleSound: (next: boolean) => void;
  variant?: 'screen' | 'mobile';
  mode?: PromoAudioMode;
  breakMessage?: string | null;
  viewerCount?: number;
}

type SceneId = 'intro' | 'sponsors' | 'teams-carousel' | 'teams-grid' | 'stakes' | 'finale';

interface SceneItem {
  id: SceneId;
  durationMs: number;
}

const TEAM_SPOTLIGHT_MS = 4000;
const TEAMS_GRID_MS = 5000;

const FLOATING_EMBERS = [
  { left: '8%', size: 4, duration: 7.5, delay: 0.2 },
  { left: '16%', size: 6, duration: 9.2, delay: 1.4 },
  { left: '25%', size: 3, duration: 6.8, delay: 0.8 },
  { left: '34%', size: 5, duration: 8.4, delay: 2.1 },
  { left: '43%', size: 4, duration: 7.1, delay: 0.4 },
  { left: '54%', size: 6, duration: 9.6, delay: 1.9 },
  { left: '63%', size: 3, duration: 6.5, delay: 1.1 },
  { left: '72%', size: 5, duration: 8.8, delay: 0.6 },
  { left: '81%', size: 4, duration: 7.9, delay: 2.4 },
  { left: '90%', size: 5, duration: 8.1, delay: 0.9 },
  { left: '21%', size: 4, duration: 10.2, delay: 3.1 },
  { left: '68%', size: 4, duration: 9.4, delay: 2.8 },
];

function AnimatedCounter({ value, delay = 0 }: { value: number; delay?: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    setDisplay(0);
    let stopAnim: (() => void) | undefined;
    const timeout = window.setTimeout(() => {
      const controls = animate(0, value, {
        duration: 0.95,
        ease: [0.16, 1, 0.3, 1],
        onUpdate: (latest) => setDisplay(Math.round(latest)),
      });
      stopAnim = () => controls.stop();
    }, delay * 1000);

    return () => {
      window.clearTimeout(timeout);
      stopAnim?.();
    };
  }, [value, delay]);

  return <>{display}</>;
}

const PRELOADED_LOGOS = new Map<string, HTMLImageElement>();

function preloadPromoImage(url: string) {
  if (typeof Image === 'undefined' || PRELOADED_LOGOS.has(url)) return;
  if (PRELOADED_LOGOS.size >= 40) {
    const oldest = PRELOADED_LOGOS.keys().next().value;
    if (oldest) PRELOADED_LOGOS.delete(oldest);
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  PRELOADED_LOGOS.set(url, img);
  void img.decode?.().catch(() => {});
}

function useIsCompactViewport(): boolean {
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsCompact(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return isCompact;
}

function PromoLogo({
  src,
  name,
  colorHex = '#ef4444',
  sizeClass,
  fallbackTextClass = 'text-2xl sm:text-4xl',
  useDropShadow = true,
}: {
  src?: string | null;
  name: string;
  colorHex?: string;
  sizeClass: string;
  fallbackTextClass?: string;
  useDropShadow?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={name}
        loading="eager"
        decoding="sync"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} aspect-square shrink-0 object-contain rounded-2xl ${
          useDropShadow ? 'drop-shadow-[0_12px_28px_rgba(0,0,0,0.65)]' : ''
        } select-none`}
      />
    );
  }

  const initials = getInitials(name);

  return (
    <div
      aria-label={name}
      style={{
        background: `radial-gradient(circle, ${colorHex}33 0%, ${colorHex}14 70%, transparent 100%)`,
        color: colorHex,
      }}
      className={`${sizeClass} aspect-square shrink-0 rounded-full flex items-center justify-center font-black tracking-wide select-none ${fallbackTextClass}`}
    >
      {initials || 'TM'}
    </div>
  );
}

export function UpcomingAuctionPromo({
  auction,
  teams,
  players,
  soundEnabled,
  onToggleSound,
  variant = 'screen',
  mode = 'upcoming',
  breakMessage,
  viewerCount,
}: UpcomingAuctionPromoProps) {
  const sponsors = useMemo(() => parseSponsorList(auction.mainSponsors), [auction.mainSponsors]);
  const scheduledDisplay = useMemo(
    () => formatScheduledAt(auction.scheduledAt),
    [auction.scheduledAt]
  );
  const isCompactViewport = useIsCompactViewport();
  const isMobile = variant === 'mobile' || isCompactViewport;
  const isBreak = mode === 'break';
  const breakLabel = breakMessage?.trim() || 'Dinner Break';

  const scenes = useMemo<SceneItem[]>(() => {
    const list: SceneItem[] = [{ id: 'intro', durationMs: 5000 }];
    if (sponsors.length > 0) {
      list.push({ id: 'sponsors', durationMs: 4600 });
    }
    if (teams.length > 0) {
      list.push({ id: 'teams-carousel', durationMs: TEAM_SPOTLIGHT_MS });
      list.push({ id: 'teams-grid', durationMs: TEAMS_GRID_MS });
    }
    list.push({ id: 'stakes', durationMs: 5200 });
    list.push({ id: 'finale', durationMs: 4000 });
    return list;
  }, [sponsors.length, teams.length]);

  const [sceneIndex, setSceneIndex] = useState(0);
  const [teamSpotlightIdx, setTeamSpotlightIdx] = useState(0);
  const [cycleCount, setCycleCount] = useState(0);

  const safeSceneIdx = sceneIndex % scenes.length;
  const activeScene = scenes[safeSceneIdx];
  const safeTeamIdx = teams.length > 0 ? teamSpotlightIdx % teams.length : 0;

  // Deterministic single timer for both regular scenes and 3D team carousel rotation
  useEffect(() => {
    const delay =
      activeScene.id === 'teams-carousel' ? TEAM_SPOTLIGHT_MS : activeScene.durationMs;

    const timer = window.setTimeout(() => {
      if (activeScene.id === 'teams-carousel' && safeTeamIdx + 1 < teams.length) {
        setTeamSpotlightIdx((t) => t + 1);
        return;
      }

      setTeamSpotlightIdx(0);
      setSceneIndex((prev) => {
        const next = prev + 1;
        if (next >= scenes.length) {
          setCycleCount((c) => c + 1);
          return 0;
        }
        return next;
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    safeSceneIdx,
    activeScene.id,
    activeScene.durationMs,
    safeTeamIdx,
    teams.length,
    scenes.length,
    cycleCount,
  ]);

  useEffect(() => {
    setSceneIndex(0);
    setTeamSpotlightIdx(0);
  }, [auction.id]);

  // Preload and decode tournament and team logos so carousel/grid transitions render without flash
  useEffect(() => {
    const urls = [auction.logoUrl, ...teams.map((t) => t.logoUrl)].filter(
      (u): u is string => Boolean(u)
    );
    urls.forEach(preloadPromoImage);
  }, [auction.logoUrl, teams]);

  const sceneCutKey = `${cycleCount}-${activeScene.id}`;
  const audioTriggerKey =
    activeScene.id === 'teams-carousel'
      ? `${cycleCount}-team-${safeTeamIdx}`
      : sceneCutKey;

  const { audioState, unlockAndPlay } = usePromoAudio(true, soundEnabled, audioTriggerKey, mode);

  return (
    <div
      onClick={() => {
        if (soundEnabled && audioState === 'blocked') {
          unlockAndPlay();
        }
      }}
      className="relative min-h-[100dvh] w-full broadcast-bg text-white flex flex-col justify-between overflow-hidden select-none"
    >
      {/* 1. Cinema Broadcast Atmosphere Layer (GPU-lightweight on mobile to avoid swipe jank) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {isMobile ? (
          <>
            <div className="absolute -top-28 -left-24 w-[360px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(220,38,38,0.22)_0%,transparent_70%)]" />
            <div className="absolute -bottom-28 -right-24 w-[380px] h-[380px] rounded-full bg-[radial-gradient(circle,rgba(245,158,11,0.18)_0%,transparent_70%)]" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full border border-white/[0.04]" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] rounded-full border border-dashed border-amber-400/[0.07]" />
          </>
        ) : (
          <>
            <motion.div
              animate={{ opacity: [0.35, 0.7, 0.35], scale: [1, 1.18, 1] }}
              transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -top-36 -left-24 w-[480px] h-[480px] rounded-full bg-red-600/20 blur-3xl"
            />
            <motion.div
              animate={{ opacity: [0.28, 0.62, 0.28], scale: [1.1, 0.92, 1.1] }}
              transition={{ duration: 7.8, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -bottom-36 -right-24 w-[520px] h-[520px] rounded-full bg-amber-500/20 blur-3xl"
            />

            {/* Dual Volumetric Sweeping Stadium Floodlight Cones */}
            <motion.div
              animate={{ rotate: [-14, 16, -14] }}
              transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -top-[40%] left-[12%] w-56 h-[160%] bg-gradient-to-b from-amber-300/[0.06] via-red-500/[0.03] to-transparent blur-xl origin-top"
            />
            <motion.div
              animate={{ rotate: [16, -14, 16] }}
              transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -top-[40%] right-[12%] w-56 h-[160%] bg-gradient-to-b from-red-400/[0.06] via-amber-400/[0.03] to-transparent blur-xl origin-top"
            />

            {/* Slow-Rotating Geometric Broadcast Radar Rings */}
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] sm:w-[760px] sm:h-[760px] rounded-full border border-white/[0.04]"
            />
            <motion.div
              animate={{ rotate: -360 }}
              transition={{ duration: 34, repeat: Infinity, ease: 'linear' }}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] sm:w-[540px] sm:h-[540px] rounded-full border border-dashed border-amber-400/[0.08]"
            />

            {/* Rising Golden Broadcast Embers */}
            {FLOATING_EMBERS.map((p, i) => (
              <motion.span
                key={i}
                style={{ left: p.left, width: p.size, height: p.size }}
                initial={{ y: '105vh', opacity: 0 }}
                animate={{ y: '-12vh', opacity: [0, 0.75, 0.4, 0] }}
                transition={{
                  duration: p.duration,
                  delay: p.delay,
                  repeat: Infinity,
                  ease: 'linear',
                }}
                className="absolute rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)]"
              />
            ))}

            {/* Scene-Cut Optical Flare Flash (only between distinct scenes, never per team swipe) */}
            <motion.div
              key={`flash-${sceneCutKey}`}
              initial={{ opacity: 0.36, scale: 0.78 }}
              animate={{ opacity: 0, scale: 1.45 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.22)_0%,rgba(239,68,68,0.1)_35%,transparent_70%)]"
            />
          </>
        )}

        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_32%,rgba(4,6,12,0.86)_100%)]" />
      </div>

      {/* 2. Minimal Top Broadcast HUD */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <PromoLogo
            src={auction.logoUrl}
            name={auction.name}
            colorHex="#ef4444"
            sizeClass="h-9 w-9 sm:h-11 sm:w-11"
            fallbackTextClass="text-xs sm:text-sm"
          />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black uppercase tracking-wider text-white truncate">
              {auction.name}
            </div>
            <div className="hidden sm:block text-xs text-amber-300/90 font-semibold uppercase tracking-widest truncate">
              {isBreak ? `${breakLabel} • Resuming Shortly` : 'Official Auction Broadcast'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-3 shrink-0">
          {soundEnabled && audioState === 'playing' && (
            <div
              className="hidden sm:flex items-end gap-0.5 h-5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30"
              title={isBreak ? 'Break Music Playing' : 'Stadium Audio Playing'}
            >
              {[0.45, 1, 0.6, 0.9, 0.5].map((peak, i) => (
                <motion.span
                  key={i}
                  animate={{ scaleY: [0.25, peak, 0.35] }}
                  transition={{
                    duration: 0.65 + i * 0.1,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="w-0.5 h-3 bg-emerald-400 rounded-full origin-bottom"
                />
              ))}
            </div>
          )}
          <ShareLinkButton
            auctionName={auction.name}
            tagline={auction.tagline}
            logoUrl={auction.logoUrl}
            scheduledAt={auction.scheduledAt}
            auctionStatus={auction.status}
            hammerStatus={isBreak ? 'break' : 'idle'}
            breakMessage={breakMessage}
            linkLabel={variant === 'mobile' ? 'Live Player Bids' : 'Live Big Screen'}
            pathOrUrl={variant === 'mobile' ? `/live/${auction.id}` : `/screen/${auction.id}`}
          />
          <SoundToggleButton
            enabled={soundEnabled}
            onToggle={(next) => {
              onToggleSound(next);
              if (next) unlockAndPlay();
            }}
          />
          {viewerCount !== undefined && <ViewerCountBadge count={viewerCount} tone="highlight" />}
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 whitespace-nowrap">
            {isBreak ? (
              <Coffee className="w-3.5 h-3.5" />
            ) : (
              <Radio className="w-3.5 h-3.5 animate-pulse" />
            )}
            {isBreak ? breakLabel : 'Upcoming'}
          </span>
        </div>
      </header>

      {/* 3. Main Cinema Broadcast Stage */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {/* SCENE 1: HERO TOURNAMENT REVEAL */}
          {activeScene.id === 'intro' && (
            <motion.section
              key={`intro-${cycleCount}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.08 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full flex flex-col items-center text-center space-y-5 sm:space-y-7"
            >
              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: [0, 1.15, 0.85], opacity: [0, 0.9, 0.25] }}
                transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute top-1/2 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300 to-transparent blur-[1px]"
              />

              <motion.div
                initial={{ opacity: 0, y: -22, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.12, type: 'spring', stiffness: 180, damping: 16 }}
                className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-gradient-to-r from-red-600/35 via-red-500/25 to-amber-500/25 border border-red-400/50 text-red-100 text-xs sm:text-sm font-black uppercase tracking-[0.26em] shadow-lg shadow-red-600/20"
              >
                {isBreak ? (
                  <>
                    <Coffee className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>{breakLabel} • Auction Paused</span>
                  </>
                ) : (
                  <>
                    <span className="h-2 w-2 rounded-full bg-red-400 animate-ping" />
                    <span>{scheduledDisplay ? 'Upcoming Live Auction' : 'Live Auction Today'}</span>
                  </>
                )}
              </motion.div>

              <div className="relative flex items-center justify-center py-2">
                <motion.div
                  animate={{ scale: [0.95, 1.08, 0.95], opacity: [0.4, 0.72, 0.4] }}
                  transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute -inset-8 rounded-full bg-[radial-gradient(circle,rgba(239,68,68,0.35)_0%,rgba(245,158,11,0.18)_45%,transparent_72%)] blur-2xl"
                />
                <motion.div
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 0.7, rotate: 360 }}
                  transition={{
                    scale: { duration: 0.6, ease: 'easeOut' },
                    rotate: { duration: 18, repeat: Infinity, ease: 'linear' },
                  }}
                  className="pointer-events-none absolute -inset-6 rounded-full border border-dashed border-amber-400/35"
                />
                <motion.div
                  initial={{ scale: 2, opacity: 0, rotate: -8 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 190, damping: 16, delay: 0.16 }}
                  className="relative"
                >
                  <PromoLogo
                    src={auction.logoUrl}
                    name={auction.name}
                    colorHex="#ef4444"
                    sizeClass={isMobile ? 'h-44 w-44' : 'h-52 w-52 sm:h-64 sm:w-64'}
                    fallbackTextClass="text-5xl sm:text-7xl"
                  />
                </motion.div>
              </div>

              <div className="space-y-3 max-w-4xl overflow-hidden px-2">
                <motion.div
                  initial={{ y: 50, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.36, duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                >
                  <motion.h2
                    initial={{ letterSpacing: '0.18em' }}
                    animate={{ letterSpacing: '0.02em' }}
                    transition={{ delay: 0.38, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                    className={`${
                      isMobile ? 'text-3xl sm:text-5xl' : 'text-4xl sm:text-6xl lg:text-7xl'
                    } font-black uppercase leading-tight bg-gradient-to-b from-white via-white to-amber-200 bg-clip-text text-transparent drop-shadow-[0_6px_28px_rgba(0,0,0,0.8)]`}
                  >
                    {auction.name}
                  </motion.h2>
                </motion.div>

                <motion.div
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 }}
                  transition={{ delay: 0.62, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  className="h-1 w-40 sm:w-64 mx-auto rounded-full bg-gradient-to-r from-transparent via-red-500 to-amber-400 origin-center"
                />

                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.78, duration: 0.5 }}
                  className="text-sm sm:text-xl font-extrabold text-amber-300 tracking-[0.18em] uppercase"
                >
                  {auction.tagline || 'Mega Player Auction'}
                </motion.p>

                {isBreak ? (
                  <motion.div
                    initial={{ opacity: 0, y: 14, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.94, type: 'spring', stiffness: 165, damping: 16 }}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/15 border border-amber-400/45 text-amber-200 text-xs sm:text-base font-extrabold uppercase tracking-wider shadow-lg shadow-amber-500/15"
                  >
                    <Coffee className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>{breakLabel} — Live Bidding Resumes Shortly</span>
                  </motion.div>
                ) : (
                  scheduledDisplay && (
                    <motion.div
                      initial={{ opacity: 0, y: 14, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: 0.94, type: 'spring', stiffness: 165, damping: 16 }}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/15 border border-amber-400/45 text-amber-200 text-xs sm:text-base font-extrabold uppercase tracking-wider shadow-lg shadow-amber-500/15"
                    >
                      <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>{scheduledDisplay}</span>
                    </motion.div>
                  )
                )}
              </div>
            </motion.section>
          )}

          {/* SCENE 2: LUXURY SPONSORS SPOTLIGHT */}
          {activeScene.id === 'sponsors' && (
            <motion.section
              key={`sponsors-${cycleCount}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.45 }}
              className="w-full max-w-4xl flex flex-col items-center text-center space-y-6"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.85, y: -14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: 0.08, type: 'spring', stiffness: 180, damping: 16 }}
                className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-amber-500/20 border border-amber-300/50 text-amber-200 text-xs sm:text-sm font-black uppercase tracking-[0.24em]"
              >
                <Award className="w-4 h-4 text-amber-300" />
                Proudly Presented By
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 20, letterSpacing: '0.14em' }}
                animate={{ opacity: 1, y: 0, letterSpacing: '0.02em' }}
                transition={{ delay: 0.16, duration: 0.6 }}
                className="text-2xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight bg-gradient-to-b from-white to-amber-200 bg-clip-text text-transparent"
              >
                {sponsors.length > 1 ? 'Our Main Sponsors' : 'Main Sponsor'}
              </motion.h2>

              <div
                className={`w-full grid gap-4 sm:gap-5 ${
                  sponsors.length === 1
                    ? 'grid-cols-1 max-w-lg'
                    : sponsors.length === 2
                      ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {sponsors.map((sponsor, idx) => (
                  <motion.div
                    key={`${sponsor}-${idx}`}
                    initial={{ opacity: 0, y: 36, scale: 0.86, rotateX: 22 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
                    transition={{
                      delay: 0.24 + idx * 0.16,
                      type: 'spring',
                      stiffness: 155,
                      damping: 15,
                    }}
                    className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500/22 via-[#0e1523] to-red-600/18 border border-amber-300/45 p-6 sm:p-9 shadow-[0_18px_50px_rgba(245,158,11,0.2)]"
                  >
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ delay: 0.38 + idx * 0.16, duration: 0.5 }}
                      className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-300 via-yellow-200 to-red-500 origin-left"
                    />
                    <motion.div
                      animate={{ x: ['-130%', '230%'] }}
                      transition={{
                        delay: 0.45 + idx * 0.25,
                        duration: 1.9,
                        repeat: Infinity,
                        repeatDelay: 2.2,
                        ease: 'easeInOut',
                      }}
                      className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-amber-100/20 to-transparent skew-x-[-22deg]"
                    />
                    <div className="relative flex flex-col items-center justify-center gap-2.5">
                      <Sparkles className="w-5 h-5 text-amber-300" />
                      <div
                        className={`${
                          sponsors.length === 1
                            ? 'text-2xl sm:text-4xl'
                            : 'text-xl sm:text-2xl'
                        } font-black uppercase tracking-wide text-white`}
                      >
                        {sponsor}
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300/85">
                        Official Tournament Partner
                      </span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>
          )}

          {/* SCENE 3A: 3D CIRCULAR ORBITAL TEAM SPOTLIGHT (FRONT CLOSE-UP + BACKGROUND BLUR) */}
          {activeScene.id === 'teams-carousel' && teams.length > 0 && (
            <motion.section
              key={`teams-carousel-${cycleCount}`}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-5xl flex flex-col items-center text-center space-y-5"
            >
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-white/10 border border-white/25 text-slate-100 text-xs sm:text-sm font-black uppercase tracking-[0.22em]"
              >
                <Shield className="w-4 h-4 text-red-400" />
                Meet The Team Owners
              </motion.div>

              {/* Orbital Circular Carousel Viewport (No 3D plane clipping) */}
              <div className="relative w-full h-[380px] sm:h-[460px] flex items-center justify-center overflow-visible">
                {/* Decorative orbital ellipse track */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 sm:inset-x-16 bottom-6 h-16 rounded-[100%] border border-amber-400/20 bg-gradient-to-b from-amber-500/[0.04] to-transparent"
                />

                {teams.map((team, idx) => {
                  const n = teams.length;
                  let diff = idx - safeTeamIdx;
                  if (n > 2) {
                    if (diff > n / 2) diff -= n;
                    if (diff < -n / 2) diff += n;
                  } else if (n === 2 && diff === -1) {
                    diff = 1;
                  }

                  const absDiff = Math.abs(diff);
                  const isFront = diff === 0;
                  const isNeighbor = absDiff === 1;
                  const radiusX = isMobile ? 168 : 370;

                  const x = isFront ? 0 : isNeighbor ? Math.sign(diff) * radiusX : 0;
                  const y = isFront ? 0 : isNeighbor ? (isMobile ? -12 : -18) : -36;
                  const scale = isFront ? (isMobile ? 1 : 1.04) : isNeighbor ? (isMobile ? 0.66 : 0.76) : 0.46;
                  const opacity = isFront ? 1 : isNeighbor ? (isMobile ? 0.34 : 0.42) : 0;
                  const zIndex = isFront ? 40 : isNeighbor ? 20 : 5;

                  return (
                    <motion.div
                      key={team.id}
                      initial={false}
                      animate={{
                        x,
                        y,
                        scale,
                        opacity,
                      }}
                      transition={{
                        duration: isMobile ? 0.48 : 0.6,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{
                        zIndex,
                        willChange: isFront || isNeighbor ? 'transform, opacity' : 'auto',
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        borderColor: isFront ? `${team.colorHex}aa` : `${team.colorHex}35`,
                        ...(isMobile
                          ? {}
                          : {
                              boxShadow: isFront
                                ? `0 20px 56px -12px ${team.colorHex}65`
                                : `0 8px 20px -8px ${team.colorHex}20`,
                            }),
                      }}
                      className="pointer-events-none absolute w-[272px] sm:w-[380px] rounded-3xl bg-[#0a0f1d] border-2 p-6 sm:p-8 flex flex-col items-center text-center gap-4 overflow-hidden"
                    >
                      {/* Depth dimming overlay for side cards instead of GPU-stalling CSS blur */}
                      <div
                        aria-hidden="true"
                        style={{ opacity: isFront ? 0 : 0.35 }}
                        className="pointer-events-none absolute inset-0 rounded-3xl bg-[#04060c] transition-opacity duration-300"
                      />

                      {/* Top Neon Franchise Strip */}
                      <div
                        style={{ backgroundColor: team.colorHex }}
                        className="absolute top-0 left-0 right-0 h-1.5 rounded-t-3xl"
                      />

                      {/* Large Frameless Team Logo */}
                      <div className="relative mt-1 flex items-center justify-center">
                        <div
                          aria-hidden="true"
                          style={{
                            background: `radial-gradient(circle, ${team.colorHex}45 0%, ${team.colorHex}14 45%, transparent 72%)`,
                            opacity: isFront ? 1 : 0,
                          }}
                          className="pointer-events-none absolute -inset-6 rounded-full transition-opacity duration-300"
                        />
                        <div className="relative">
                          <PromoLogo
                            src={team.logoUrl}
                            name={team.shortCode}
                            colorHex={team.colorHex}
                            sizeClass={isMobile ? 'h-32 w-32' : 'h-40 w-40 sm:h-44 sm:w-44'}
                            fallbackTextClass="text-4xl sm:text-5xl"
                            useDropShadow={false}
                          />
                        </div>
                      </div>

                      {/* Below Logo: Team Name -> Below Team Name: Owner Name */}
                      <div className="w-full space-y-2">
                        <h3 className="text-xl sm:text-3xl font-black uppercase tracking-tight text-white leading-snug">
                          {team.name}
                        </h3>

                        {team.ownerName ? (
                          <div className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1 rounded-full bg-white/8 border border-white/15 text-xs sm:text-sm font-bold text-amber-300">
                            <UserCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span>Owner: {team.ownerName}</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-center px-3 py-0.5 rounded-full bg-white/5 text-xs font-bold uppercase tracking-widest text-slate-400">
                            {team.shortCode}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.section>
          )}

          {/* SCENE 3B: ALL TEAMS TOGETHER IN CLEAN ROW & COLUMN GRID (LOGOS + TEAM NAMES) */}
          {activeScene.id === 'teams-grid' && teams.length > 0 && (
            <motion.section
              key={`teams-grid-${cycleCount}`}
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, y: -24 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-5xl flex flex-col items-center text-center space-y-5 sm:space-y-6"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.08, type: 'spring', stiffness: 180 }}
                className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-red-600/25 border border-red-400/45 text-red-200 text-xs sm:text-sm font-black uppercase tracking-[0.22em]"
              >
                <Shield className="w-4 h-4 text-red-400" />
                {teams.length} Contending Teams
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 18, letterSpacing: '0.12em' }}
                animate={{ opacity: 1, y: 0, letterSpacing: '0.02em' }}
                transition={{ delay: 0.14, duration: 0.55 }}
                className="text-2xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight bg-gradient-to-b from-white to-amber-100 bg-clip-text text-transparent"
              >
                All Teams Ready For Action
              </motion.h2>

              <div
                className={`w-full grid gap-3 sm:gap-4 ${
                  teams.length <= 2
                    ? 'grid-cols-2 max-w-2xl'
                    : teams.length === 3
                      ? 'grid-cols-1 sm:grid-cols-3 max-w-4xl'
                      : teams.length === 4
                        ? 'grid-cols-2 lg:grid-cols-4'
                        : 'grid-cols-2 sm:grid-cols-3 max-w-5xl'
                }`}
              >
                {teams.map((team, idx) => (
                  <motion.div
                    key={team.id}
                    initial={{ opacity: 0, scale: 0.78, y: 24 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{
                      delay: 0.18 + Math.min(idx, 12) * 0.07,
                      type: 'spring',
                      stiffness: 185,
                      damping: 16,
                    }}
                    style={{
                      ...(isMobile ? {} : { boxShadow: `0 12px 34px -8px ${team.colorHex}55` }),
                      borderColor: `${team.colorHex}66`,
                    }}
                    className={`relative overflow-hidden rounded-2xl border p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-3 ${
                      isMobile ? 'bg-[#0a0f1b]' : 'bg-[#0a0f1b]/95 backdrop-blur-md'
                    }`}
                  >
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ delay: 0.25 + Math.min(idx, 12) * 0.07, duration: 0.45 }}
                      style={{ backgroundColor: team.colorHex }}
                      className="absolute top-0 left-0 right-0 h-1 origin-left"
                    />
                    <PromoLogo
                      src={team.logoUrl}
                      name={team.shortCode}
                      colorHex={team.colorHex}
                      sizeClass={
                        isMobile || teams.length > 6 ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-24 w-24 sm:h-28 sm:w-28'
                      }
                      fallbackTextClass="text-2xl sm:text-3xl"
                      useDropShadow={false}
                    />
                    <div className="w-full font-black text-sm sm:text-lg text-white uppercase tracking-tight leading-snug">
                      {team.name}
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>
          )}

          {/* SCENE 4: THE STAKES — X TEAMS, Y PLAYERS, 1 TROPHY (NO GROUP NUMBERS) */}
          {activeScene.id === 'stakes' && (
            <motion.section
              key={`stakes-${cycleCount}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              transition={{ duration: 0.45 }}
              className="w-full max-w-4xl flex flex-col items-center text-center space-y-6 sm:space-y-7"
            >
              <div className="relative flex items-center justify-center">
                <motion.div
                  animate={{ scale: [1, 1.35, 1], opacity: [0.55, 0, 0.55] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-0 rounded-full border-2 border-amber-400/50"
                />
                <motion.div
                  initial={{ scale: 1.9, rotate: -14, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 185, damping: 14 }}
                  className="relative p-4 sm:p-6 rounded-full bg-gradient-to-br from-amber-400/30 to-red-600/25 border border-amber-300/60 shadow-[0_0_70px_rgba(245,158,11,0.38)]"
                >
                  <Trophy className="w-12 h-12 sm:w-16 sm:h-16 text-amber-300" />
                </motion.div>
              </div>

              <motion.h2
                initial={{ opacity: 0, y: 14, letterSpacing: '0.22em' }}
                animate={{ opacity: 1, y: 0, letterSpacing: '0.12em' }}
                transition={{ delay: 0.14, duration: 0.55 }}
                className="text-xl sm:text-3xl lg:text-4xl font-black uppercase text-amber-300"
              >
                Fighting For One Crown
              </motion.h2>

              <div className="w-full grid grid-cols-3 gap-2.5 sm:gap-5">
                {[
                  {
                    value: teams.length,
                    label: teams.length === 1 ? 'Team' : 'Teams',
                    accent: 'text-red-400',
                    bar: 'from-red-500 to-rose-400',
                    icon: Shield,
                    delay: 0.2,
                  },
                  {
                    value: players.length,
                    label: players.length === 1 ? 'Player' : 'Players',
                    accent: 'text-emerald-400',
                    bar: 'from-emerald-400 to-teal-300',
                    icon: Users,
                    delay: 0.35,
                  },
                  {
                    value: 1,
                    label: 'Trophy',
                    accent: 'text-amber-300',
                    bar: 'from-amber-400 to-yellow-200',
                    icon: Trophy,
                    delay: 0.5,
                  },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 28, scale: 0.85 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        delay: stat.delay,
                        type: 'spring',
                        stiffness: 170,
                        damping: 15,
                      }}
                      className="relative overflow-hidden rounded-2xl bg-[#0a0f1c]/95 border border-white/15 p-4 sm:p-7 flex flex-col items-center gap-1.5 shadow-xl"
                    >
                      <div
                        className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${stat.bar}`}
                      />
                      <Icon className={`w-5 h-5 sm:w-6 sm:h-6 ${stat.accent}`} />
                      <div
                        className={`text-3xl sm:text-6xl font-black tabular-nums ${stat.accent}`}
                      >
                        <AnimatedCounter value={stat.value} delay={stat.delay} />
                      </div>
                      <div className="text-[11px] sm:text-sm font-extrabold uppercase tracking-widest text-slate-200">
                        {stat.label}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.section>
          )}

          {/* SCENE 5: FINALE / SEAMLESS LOOP BRIDGE */}
          {activeScene.id === 'finale' && (
            <motion.section
              key={`finale-${cycleCount}`}
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-3xl flex flex-col items-center text-center space-y-6"
            >
              <motion.div
                initial={{ scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 165, damping: 14 }}
                className="relative flex items-center justify-center"
              >
                <div className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(239,68,68,0.32)_0%,transparent_70%)] blur-xl" />
                <div className="relative">
                  <PromoLogo
                    src={auction.logoUrl}
                    name={auction.name}
                    colorHex="#ef4444"
                    sizeClass="h-28 w-28 sm:h-40 sm:w-40"
                    fallbackTextClass="text-4xl sm:text-5xl"
                  />
                </div>
              </motion.div>

              <div className="space-y-4">
                <motion.h2
                  initial={{ opacity: 0, y: 18, letterSpacing: '0.14em' }}
                  animate={{ opacity: 1, y: 0, letterSpacing: '0.02em' }}
                  transition={{ delay: 0.16, duration: 0.55 }}
                  className="text-3xl sm:text-5xl lg:text-6xl font-black uppercase bg-gradient-to-r from-white via-amber-100 to-amber-300 bg-clip-text text-transparent"
                >
                  {isBreak ? breakLabel : 'Auction Starting Soon'}
                </motion.h2>

                {isBreak ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.26, type: 'spring', stiffness: 170, damping: 15 }}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-sm sm:text-lg font-extrabold uppercase tracking-wider shadow-lg shadow-amber-500/20"
                  >
                    <Coffee className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 shrink-0" />
                    <span>Auction Will Resume Shortly</span>
                  </motion.div>
                ) : (
                  scheduledDisplay && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.26, type: 'spring', stiffness: 170, damping: 15 }}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-red-600/25 border border-amber-400/50 text-amber-200 text-sm sm:text-lg font-extrabold uppercase tracking-wider shadow-lg shadow-red-600/20"
                    >
                      <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 shrink-0" />
                      <span>{scheduledDisplay}</span>
                    </motion.div>
                  )
                )}

                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.36 }}
                  className="text-sm sm:text-lg text-slate-300 max-w-xl mx-auto"
                >
                  {isBreak
                    ? "We're currently on a short break. Stay tuned — live bidding resumes on this screen soon!"
                    : 'Get your strategy and paddles ready. Live bidding begins on this screen any moment!'}
                </motion.p>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* 4. Minimal Floating Audio Unlock Prompt Only */}
      <footer className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-8 pb-5">
        <AnimatePresence>
          {soundEnabled && audioState === 'blocked' && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="flex justify-center"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  unlockAndPlay();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-amber-500/30 cursor-pointer animate-pulse"
              >
                <Volume2 className="w-4 h-4" />
                {isBreak ? 'Tap Anywhere for Break Music' : 'Tap Anywhere for Stadium Music'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </footer>
    </div>
  );
}
