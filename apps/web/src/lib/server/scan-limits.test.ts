import { describe, expect, it } from 'vitest';
import { MAX_SCAN_IMAGE_BYTES, MAX_SCAN_IMAGES, checkScanImages } from './scan-limits';

const photo = { type: 'image/jpeg', size: 1_000_000 };

describe('checkScanImages', () => {
	it('accepts a few ordinary photos', () => {
		expect(checkScanImages([photo, { type: 'image/png', size: 2_000_000 }])).toBeNull();
	});

	it('rejects an empty upload', () => {
		expect(checkScanImages([])).toMatch(/Keine Bilder/);
	});

	it('rejects more images than the limit', () => {
		expect(checkScanImages(Array(MAX_SCAN_IMAGES + 1).fill(photo))).toMatch(/Höchstens/);
		expect(checkScanImages(Array(MAX_SCAN_IMAGES).fill(photo))).toBeNull();
	});

	it('rejects oversized images', () => {
		expect(checkScanImages([{ ...photo, size: MAX_SCAN_IMAGE_BYTES + 1 }])).toMatch(/MB/);
		expect(checkScanImages([{ ...photo, size: MAX_SCAN_IMAGE_BYTES }])).toBeNull();
	});

	it('rejects formats Claude cannot read, such as HEIC and non-images', () => {
		expect(checkScanImages([{ type: 'image/heic', size: 1000 }])).toMatch(/Nur JPEG/);
		expect(checkScanImages([{ type: 'application/pdf', size: 1000 }])).toMatch(/Nur JPEG/);
		expect(checkScanImages([{ type: '', size: 1000 }])).toMatch(/Nur JPEG/);
	});
});
