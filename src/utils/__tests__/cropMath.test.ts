import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CROP_RECT,
  FULL_CROP_RECT,
  MIN_CROP_FRACTION,
  applyCropDrag,
  cropRectToPixels,
} from '../cropMath';

describe('cropMath', () => {
  it('resizes each of the 4 corners cleanly without crossing min crop size or bounds', () => {
    // Drag top-left (nw) inward beyond min limit -> clamps safely
    const nw = applyCropDrag(DEFAULT_CROP_RECT, 'nw', 2, 2);
    expect(nw.right - nw.left).toBeCloseTo(MIN_CROP_FRACTION);
    expect(nw.bottom - nw.top).toBeCloseTo(MIN_CROP_FRACTION);

    // Drag top-right (ne) outward past edge -> clamps to right=1, top=0
    const ne = applyCropDrag(DEFAULT_CROP_RECT, 'ne', 0.5, -0.5);
    expect(ne.right).toBe(1);
    expect(ne.top).toBe(0);
    expect(ne.left).toBe(DEFAULT_CROP_RECT.left);
    expect(ne.bottom).toBe(DEFAULT_CROP_RECT.bottom);

    // Drag bottom-left (sw)
    const sw = applyCropDrag(DEFAULT_CROP_RECT, 'sw', -0.2, 0.2);
    expect(sw.left).toBe(0);
    expect(sw.bottom).toBe(1);

    // Drag bottom-right (se) inward
    const se = applyCropDrag(FULL_CROP_RECT, 'se', -0.3, -0.4);
    expect(se.right).toBeCloseTo(0.7);
    expect(se.bottom).toBeCloseTo(0.6);
  });

  it('moves crop rectangle while preserving dimensions inside 0..1 bounds', () => {
    const box = { left: 0.2, top: 0.2, right: 0.6, bottom: 0.7 };
    const moved = applyCropDrag(box, 'move', 0.8, 0.8);
    expect(moved.right).toBe(1);
    expect(moved.bottom).toBe(1);
    expect(moved.right - moved.left).toBeCloseTo(0.4);
    expect(moved.bottom - moved.top).toBeCloseTo(0.5);
  });

  it('maps normalized crop box to accurate source pixel bounds', () => {
    const px = cropRectToPixels(
      { left: 0.1, top: 0.25, right: 0.9, bottom: 0.75 },
      1000,
      800
    );
    expect(px).toEqual({ sx: 100, sy: 200, sw: 800, sh: 400 });
  });
});
