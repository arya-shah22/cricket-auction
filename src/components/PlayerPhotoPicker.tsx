import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';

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

/**
 * Dual-mode player photo picker supporting gallery/file upload plus direct camera capture.
 * Uses in-app WebRTC camera preview whenever available so mobile browsers (Android/iOS)
 * never background-kill the tab while opening an external camera app.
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

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(() =>
    isTouchCameraDevice() ? 'environment' : 'user'
  );
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [startingCamera, setStartingCamera] = useState(false);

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
    if (!cameraOpen || capturedPreview) {
      if (!cameraOpen) stopStream();
      return;
    }
    void startWebcam(facingMode);
    return () => {
      stopStream();
    };
  }, [cameraOpen, facingMode, capturedPreview, startWebcam, stopStream]);

  const closeModal = () => {
    stopStream();
    if (capturedPreview) URL.revokeObjectURL(capturedPreview);
    setCapturedPreview(null);
    setCapturedBlob(null);
    setCameraError(null);
    setCameraOpen(false);
  };

  const handleCameraClick = () => {
    if (uploading) return;
    // Prefer in-browser getUserMedia so Android Chrome / iOS Safari never suspend & kill the tab
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setFacingMode(isTouchCameraDevice() ? 'environment' : 'user');
      setCapturedPreview(null);
      setCapturedBlob(null);
      setCameraOpen(true);
      return;
    }
    // Fallback on insecure HTTP LAN URLs where getUserMedia is unavailable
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
        setCapturedBlob(blob);
        setCapturedPreview(url);
      },
      'image/jpeg',
      0.9
    );
  };

  const handleConfirmCaptured = () => {
    if (!capturedBlob) return;
    const file = new File([capturedBlob], `camera-${Date.now()}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
    closeModal();
    onSelectFile(file);
  };

  const heightCls = compact ? 'py-1.5 text-xs' : 'h-[38px] py-2 text-xs';
  const bgCls = 'bg-[#070a10] border border-white/15 hover:bg-white/5';

  const modalContent =
    cameraOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Capture Player Photo"
          >
            <div className="w-full max-w-md rounded-2xl bg-[#0b101b] border border-white/15 p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Camera className="w-4 h-4 text-amber-400" />
                  Capture Player Photo
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close camera"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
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
                ) : capturedPreview ? (
                  <img
                    src={capturedPreview}
                    alt="Captured player"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={() => void videoRef.current?.play().catch(() => {})}
                      className="w-full h-full object-cover"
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
                  {capturedPreview ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(capturedPreview);
                          setCapturedPreview(null);
                          setCapturedBlob(null);
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                      >
                        Retake
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmCaptured}
                        className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-black text-slate-950 cursor-pointer"
                      >
                        Use Photo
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
                {compact ? 'Change Photo' : 'Photo Ready'}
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
              onSelectFile(f);
            }}
            className="hidden"
          />
        </label>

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

        {/* Native mobile camera fallback (for non-HTTPS local LAN URLs or denied WebRTC) */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            onSelectFile(f);
          }}
          className="hidden"
        />
      </div>

      {modalContent}
    </>
  );
}
