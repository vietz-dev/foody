export const MAX_SCAN_IMAGES = 10;
export const MAX_SCAN_IMAGE_BYTES = 5 * 1024 * 1024;
// Claude accepts only these formats; HEIC from iPhones is not converted.
export const SCAN_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

type ScanImage = { type: string; size: number };

/** Returns a message for the first rule an upload breaks, or null when it may be scanned. */
export function checkScanImages(images: ScanImage[]): string | null {
	if (images.length === 0) return 'Keine Bilder hochgeladen';
	if (images.length > MAX_SCAN_IMAGES) return `Höchstens ${MAX_SCAN_IMAGES} Bilder pro Scan`;
	if (images.some((image) => !SCAN_IMAGE_TYPES.includes(image.type)))
		return 'Nur JPEG-, PNG-, GIF- und WebP-Bilder werden unterstützt';
	if (images.some((image) => image.size > MAX_SCAN_IMAGE_BYTES))
		return `Jedes Bild darf höchstens ${MAX_SCAN_IMAGE_BYTES / 1024 / 1024} MB groß sein`;
	return null;
}
