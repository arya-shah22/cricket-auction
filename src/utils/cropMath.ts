export interface CropRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type CropDragHandle = 'nw' | 'ne' | 'sw' | 'se' | 'move';

export const DEFAULT_CROP_RECT: CropRect = {
  left: 0.08,
  top: 0.05,
  right: 0.92,
  bottom: 0.95,
};

export const FULL_CROP_RECT: CropRect = {
  left: 0,
  top: 0,
  right: 1,
  bottom: 1,
};

export const MIN_CROP_FRACTION = 0.12;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes the updated normalized crop box (0..1) from an active pointer drag
 * starting at `startBox` and shifted by normalized `(dx, dy)` delta.
 */
export function applyCropDrag(
  startBox: CropRect,
  handle: CropDragHandle,
  dx: number,
  dy: number,
  minSize = MIN_CROP_FRACTION
): CropRect {
  if (handle === 'move') {
    const w = startBox.right - startBox.left;
    const h = startBox.bottom - startBox.top;
    const nextLeft = clamp(startBox.left + dx, 0, Math.max(0, 1 - w));
    const nextTop = clamp(startBox.top + dy, 0, Math.max(0, 1 - h));
    return {
      left: nextLeft,
      top: nextTop,
      right: nextLeft + w,
      bottom: nextTop + h,
    };
  }

  let { left, top, right, bottom } = startBox;

  if (handle === 'nw' || handle === 'sw') {
    left = clamp(startBox.left + dx, 0, Math.max(0, startBox.right - minSize));
  }
  if (handle === 'ne' || handle === 'se') {
    right = clamp(startBox.right + dx, Math.min(1, startBox.left + minSize), 1);
  }
  if (handle === 'nw' || handle === 'ne') {
    top = clamp(startBox.top + dy, 0, Math.max(0, startBox.bottom - minSize));
  }
  if (handle === 'sw' || handle === 'se') {
    bottom = clamp(startBox.bottom + dy, Math.min(1, startBox.top + minSize), 1);
  }

  return { left, top, right, bottom };
}

/**
 * Converts a normalized CropRect (0..1) into natural source image pixel coordinates.
 */
export function cropRectToPixels(
  crop: CropRect,
  naturalWidth: number,
  naturalHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  const sx = clamp(Math.round(crop.left * naturalWidth), 0, Math.max(0, naturalWidth - 1));
  const sy = clamp(Math.round(crop.top * naturalHeight), 0, Math.max(0, naturalHeight - 1));
  const rightPx = clamp(Math.round(crop.right * naturalWidth), sx + 1, naturalWidth);
  const bottomPx = clamp(Math.round(crop.bottom * naturalHeight), sy + 1, naturalHeight);
  return {
    sx,
    sy,
    sw: Math.max(1, rightPx - sx),
    sh: Math.max(1, bottomPx - sy),
  };
}
