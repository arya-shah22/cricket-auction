const MAX_UPLOAD_DIMENSION = 720;
const MAX_RAW_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB guard

/**
 * Resizes and compresses browser image uploads before sending to Supabase Storage
 * or saving locally, dramatically speeding up 77+ player photo uploads and viewer loads.
 */
export async function compressImageForUpload(file: File): Promise<File> {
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
    // Skip re-encoding small files that are already within target size and under 180 KB
    if (scale === 1 && file.size <= 180 * 1024) {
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

    // Prefer WebP for smaller logos (supports transparency cleanly), falling back to JPEG/PNG
    const targetMime =
      file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetMime, 0.84)
    );
    if (!blob || blob.size >= file.size) {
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
