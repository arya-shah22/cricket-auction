const MAX_UPLOAD_DIMENSION = 720;
const MAX_RAW_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB guard
const MAX_SHARE_SAFE_PNG_BYTES = 320 * 1024;

export interface CompressUploadOptions {
  /** Keep tournament logos in WhatsApp/social-preview-safe PNG/JPEG formats instead of WebP. */
  shareSafeFormat?: boolean;
}

/**
 * Resizes and compresses browser image uploads before sending to Supabase Storage
 * or saving locally, dramatically speeding up 77+ player photo uploads and viewer loads.
 */
export async function compressImageForUpload(
  file: File,
  options: CompressUploadOptions = {}
): Promise<File> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF)');
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new Error('Image is larger than 20 MB. Please choose a smaller photo.');
  }

  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif'
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return file;

    const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(srcW, srcH));
    const needsFormatConvert = Boolean(
      options.shareSafeFormat && file.type !== 'image/jpeg' && file.type !== 'image/png'
    );
    // Skip re-encoding small files that are already within target size and under 180 KB
    if (!needsFormatConvert && scale === 1 && file.size <= 180 * 1024) {
      return file;
    }

    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, dstW, dstH);

    let targetMime: 'image/webp' | 'image/jpeg' | 'image/png' =
      file.type === 'image/png' ? 'image/webp' : 'image/jpeg';

    if (options.shareSafeFormat) {
      if (file.type === 'image/png') {
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png')
        );
        if (pngBlob && pngBlob.size <= MAX_SHARE_SAFE_PNG_BYTES) {
          const baseName = file.name.replace(/\.[^.]+$/, '');
          return new File([pngBlob], `${baseName}.png`, {
            type: 'image/png',
            lastModified: Date.now(),
          });
        }
      }

      // Composite transparent logos onto dark broadcast background before JPEG encoding
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#070a10';
      ctx.fillRect(0, 0, dstW, dstH);
      ctx.globalCompositeOperation = 'source-over';
      targetMime = 'image/jpeg';
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetMime, 0.84)
    );
    if (!blob || (!needsFormatConvert && blob.size >= file.size)) {
      return file;
    }

    const ext = targetMime === 'image/webp' ? 'webp' : 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.${ext}`, {
      type: targetMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
