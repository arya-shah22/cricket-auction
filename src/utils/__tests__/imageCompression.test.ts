import { describe, expect, it } from 'vitest';
import { compressImageForUpload } from '../imageCompression';

describe('compressImageForUpload', () => {
  it('rejects non-image files cleanly', async () => {
    const fakePdf = new File(['hello'], 'doc.pdf', { type: 'application/pdf' });
    await expect(compressImageForUpload(fakePdf)).rejects.toThrow(
      'Please choose a valid image file'
    );
  });

  it('passes valid small image files through in Node environment', async () => {
    const png = new File(['pngbytes'], 'logo.png', { type: 'image/png' });
    const result = await compressImageForUpload(png);
    expect(result).toBe(png);
  });
});
