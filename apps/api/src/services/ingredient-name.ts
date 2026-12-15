export const normalizeIngredientName = (value: string): string =>
  value.trim().toLowerCase().replace(/\s+/g, ' ');
