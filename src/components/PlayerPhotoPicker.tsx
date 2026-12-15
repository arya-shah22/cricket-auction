import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Crop, Maximize2, RefreshCw, Upload, X } from 'lucide-react';
import {
  type CropDragHandle,
  type CropRect,
  DEFAULT_CROP_RECT,
  FULL_CROP_RECT,
  applyCropDrag,
  cropRectToPixels,
} from '../utils/cropMath';

interface PlayerPhotoPickerProps {
  photoUrl: string | null;
  uploading: boolean;
  onSelectFile: (file: File | undefined) => void;
  compact?: boolean;
}

function isTouchCameraDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

const CORNER_HANDLES: {
  handle: Exclude<CropDragHandle, 'move'>;
  label: string;
  posClass: string;
  bracketClass: string;
  cursorClass: string;
}[] = [
  {
    handle: 'nw',
    label: 'Drag top-left corner',
    posClass: '-top-4 -left-4',
    bracketClass: 'top-3 left-3 border-t-[3px] border-l-[3px] rounded-tl-sm',
    cursorClass: 'cursor-nwse-resize',
  },
  {
    handle: 'ne',
    label: 'Drag top-right corner',
    posClass: '-top-4 -right-4',
    bracketClass: 'top-3 right-3 border-t-[3px] border-r-[3px] rounded-tr-sm',
    cursorClass: 'cursor-nesw-resize',
  },
  {
    handle: 'sw',
    label: 'Drag bottom-left corner',
    posClass: '-bottom-4 -left-4',
    bracketClass: 'bottom-3 left-3 border-b-[3px] border-l-[3px] rounded-bl-sm',
    cursorClass: 'cursor-nesw-resize',
  },
  {
    handle: 'se',
    label: 'Drag bottom-right corner',
    posClass: '-bottom-4 -right-4',
    bracketClass: 'bottom-3 right-3 border-b-[3px] border-r-[3px] rounded-br-sm',
    cursorClass: 'cursor-nwse-resize',
  },
];

/**
 * Dual-mode player photo picker supporting gallery upload, direct camera capture
 * (in-app WebRTC modal so mobile browsers never kill the background tab),
 * and interactive 4-corner drag cropping before upload.
 */
export function PlayerPhotoPicker({
  photoUrl,
  uploading,
  onSelectFile,
  compact = false,
}: PlayerPhotoPickerProps) {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cropImgRef = useRef<HTMLImageElement | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const dragRef = useRef<{
    handle: CropDragHandle;
    startX: number;
    startY: number;
    startBox: CropRect;
    imgWidth: number;
    imgHeight: number;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalSource, setModalSource] = useState<'camera' | 'file'>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(() =>
    isTouchCameraDevice() ? 'environment' : 'user'
  );
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [showingCropper, setShowingCropper] = useState(false);
  const [cropRect, setCropRect] = useState<CropRect>(DEFAULT_CROP_RECT);
  const [confirmedSourceUrl, setConfirmedSourceUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [startingCamera, setStartingCamera] = useState(false);

  const replaceSourceUrl = useCallback((nextUrl: string | null) => {
    const prev = sourceUrlRef.current;
    if (prev && prev !== nextUrl) {
      URL.revokeObjectURL(prev);
    }
    sourceUrlRef.current = nextUrl;
    setSourceUrl(nextUrl);
  }, []);

  useEffect(() => {
    return () => {
      if (sourceUrlRef.current) {
        URL.revokeObjectURL(sourceUrlRef.current);
        sourceUrlRef.current = null;
      }
    };
  }, []);

  // Reset cached original photo URL when parent clears photoUrl (e.g. after Add Player submit)
  useEffect(() => {
    if (!photoUrl && !modalOpen && confirmedSourceUrl) {
      setConfirmedSourceUrl(null);
      replaceSourceUrl(null);
    }
  }, [photoUrl, modalOpen, confirmedSourceUrl, replaceSourceUrl]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startWebcam = useCallback(
    async (mode: 'environment' | 'user') => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera preview requires HTTPS. Use Choose File or Device Camera.');
        return;
      }
      stopStream();
      setCameraError(null);
      setStartingCamera(true);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 960, max: 1280 },
              height: { ideal: 960, max: 1280 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Camera access blocked or unavailable (${err.message}).`
            : 'Camera access blocked or unavailable.'
        );
      } finally {
        setStartingCamera(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!modalOpen || modalSource !== 'camera' || showingCropper) {
      if (!modalOpen || modalSource !== 'camera') stopStream();
      return;
    }
    void startWebcam(facingMode);
    return () => {
      stopStream();
    };
  }, [modalOpen, modalSource, facingMode, showingCropper, startWebcam, stopStream]);

  const closeModal = () => {
    stopStream();
    setShowingCropper(false);
    setCameraError(null);
    setModalOpen(false);
  };

  const openCropForFile = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    replaceSourceUrl(url);
    setModalSource('file');
    setCropRect(DEFAULT_CROP_RECT);
    setShowingCropper(true);
    setCameraError(null);
    setModalOpen(true);
  };

  const handleCameraClick = () => {
    if (uploading) return;
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setFacingMode(isTouchCameraDevice() ? 'environment' : 'user');
      setModalSource('camera');
      setShowingCropper(false);
      setCameraError(null);
      setModalOpen(true);
      return;
    }
    cameraInputRef.current?.click();
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopStream();

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        replaceSourceUrl(url);
        setCropRect(DEFAULT_CROP_RECT);
        setShowingCropper(true);
      },
      'image/jpeg',
      0.92
    );
  };

  const startCropDrag = (handle: CropDragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const img = cropImgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startBox: cropRect,
      imgWidth: rect.width,
      imgHeight: rect.height,
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();
    const dx = (e.clientX - drag.startX) / drag.imgWidth;
    const dy = (e.clientY - drag.startY) / drag.imgHeight;
    setCropRect(applyCropDrag(drag.startBox, drag.handle, dx, dy));
  };

  const handleCropPointerEnd = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleConfirmCropped = () => {
    const img = cropImgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return;

    const { sx, sy, sw, sh } = cropRectToPixels(cropRect, img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `player-${Date.now()}.jpg`, {
          type: 'image/jpeg',
          lastModified: Date.now(),
        });
        setConfirmedSourceUrl(sourceUrlRef.current);
        closeModal();
        onSelectFile(file);
      },
      'image/jpeg',
      0.92
    );
  };

  const heightCls = compact ? 'py-1.5 text-xs' : 'h-[38px] py-2 text-xs';
  const bgCls = 'bg-[#070a10] border border-white/15 hover:bg-white/5';

  const modalContent =
    modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={showingCropper ? 'Crop Player Photo' : 'Capture Player Photo'}
          >
            <div className="w-full max-w-md rounded-2xl bg-[#0b101b] border border-white/15 p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  {showingCropper ? (
                    <>
                      <Crop className="w-4 h-4 text-amber-400" />
                      <span>Crop Photo (Drag 4 Corners)</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4 text-amber-400" />
                      <span>Capture Player Photo</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative w-full min-h-[240px] max-h-[60vh] rounded-xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                {cameraError ? (
                  <div className="p-4 text-center space-y-3">
                    <p className="text-xs text-red-300">{cameraError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          closeModal();
                          galleryInputRef.current?.click();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                      >
                        Choose Image File
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeModal();
                          cameraInputRef.current?.click();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-semibold text-amber-300 cursor-pointer"
                      >
                        Open Device Camera
                      </button>
                    </div>
                  </div>
                ) : showingCropper && sourceUrl ? (
                  <div className="relative inline-block max-w-full max-h-[58vh] overflow-hidden select-none touch-none">
                    <img
                      ref={cropImgRef}
                      src={sourceUrl}
                      alt="Crop preview"
                      draggable={false}
                      className="block max-w-full max-h-[58vh] w-auto h-auto pointer-events-none select-none"
                    />
                    <div
                      style={{
                        left: `${cropRect.left * 100}%`,
                        top: `${cropRect.top * 100}%`,
                        width: `${(cropRect.right - cropRect.left) * 100}%`,
                        height: `${(cropRect.bottom - cropRect.top) * 100}%`,
                        boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.65)',
                      }}
                      onPointerDown={(e) => startCropDrag('move', e)}
                      onPointerMove={handleCropPointerMove}
                      onPointerUp={handleCropPointerEnd}
                      onPointerCancel={handleCropPointerEnd}
                      className="absolute border-2 border-amber-400 cursor-move touch-none"
                    >
                      <span className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-white/20" />
                      <span className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-white/20" />
                      <span className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-white/20" />
                      <span className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-white/20" />

                      {CORNER_HANDLES.map((c) => (
                        <div
                          key={c.handle}
                          role="slider"
                          aria-label={c.label}
                          aria-valuenow={Math.round(cropRect.right * 100)}
                          tabIndex={0}
                          onPointerDown={(e) => startCropDrag(c.handle, e)}
                          onPointerMove={handleCropPointerMove}
                          onPointerUp={handleCropPointerEnd}
                          onPointerCancel={handleCropPointerEnd}
                          className={`absolute w-11 h-11 ${c.posClass} ${c.cursorClass} touch-none z-10`}
                        >
                          <span
                            className={`absolute w-4 h-4 border-white ${c.bracketClass} drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={() => void videoRef.current?.play().catch(() => {})}
                      className="w-full h-full max-h-[58vh] object-cover"
                    />
                    {startingCamera && (
                      <span className="absolute text-xs text-slate-300 bg-black/60 px-3 py-1.5 rounded-full">
                        Starting camera...
                      </span>
                    )}
                  </>
                )}
              </div>

              {!cameraError && (
                <div className="flex items-center justify-between gap-2">
                  {showingCropper ? (
                    <>
                      {modalSource === 'camera' && (
                        <button
                          type="button"
                          onClick={() => setShowingCropper(false)}
                          className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                        >
                          Retake
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCropRect(FULL_CROP_RECT)}
                        className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        Full
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmCropped}
                        className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-black text-slate-950 cursor-pointer"
                      >
                        Crop &amp; Use Photo
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Switch Camera
                      </button>
                      <button
                        type="button"
                        disabled={startingCamera}
                        onClick={handleCaptureFrame}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-black text-white cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-4 h-4" />
                        Capture Photo
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div className="flex items-center gap-1.5 w-full">
        <label
          className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 font-semibold text-slate-200 cursor-pointer ${bgCls} ${heightCls} ${
            uploading ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          {uploading ? (
            <span className="text-amber-300 truncate">Uploading...</span>
          ) : photoUrl ? (
            <>
              <img
                src={photoUrl}
                alt="Preview"
                className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} rounded object-cover shrink-0`}
              />
              <span className="text-emerald-400 truncate">
                {compact ? 'Change' : 'Photo Ready'}
              </span>
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">Upload</span>
            </>
          )}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              openCropForFile(f);
            }}
            className="hidden"
          />
        </label>

        {confirmedSourceUrl && photoUrl && !uploading && (
          <button
            type="button"
            onClick={() => {
              replaceSourceUrl(confirmedSourceUrl);
              setModalSource('file');
              setShowingCropper(true);
              setModalOpen(true);
            }}
            title="Re-crop photo"
            aria-label="Re-crop photo"
            className={`inline-flex items-center justify-center rounded-lg px-2 font-semibold text-slate-200 bg-white/10 hover:bg-white/15 border border-white/15 cursor-pointer shrink-0 ${heightCls}`}
          >
            <Crop className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={uploading}
          onClick={handleCameraClick}
          title="Capture player photo with camera"
          aria-label="Capture photo with camera"
          className={`inline-flex items-center justify-center gap-1 rounded-lg px-2.5 font-semibold text-amber-300 border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer shrink-0 disabled:opacity-50 ${heightCls}`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Camera</span>
        </button>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            openCropForFile(f);
          }}
          className="hidden"
        />
      </div>

      {modalContent}
    </>
  );
}
