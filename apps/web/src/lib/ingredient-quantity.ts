/**
 * Reads a quantity field. Empty or non-numeric input means "nach Bedarf" (null), never 0:
 * a stored 0 would scale to nothing on the shopping list. Accepts the German decimal comma.
 */
export function parseQuantity(text: string): number | null {
	const value = Number.parseFloat(text.trim().replace(',', '.'));
	return Number.isFinite(value) ? value : null;
}
