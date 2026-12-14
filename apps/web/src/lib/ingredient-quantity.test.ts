import { describe, expect, it } from 'vitest';
import { parseQuantity } from './ingredient-quantity';

describe('parseQuantity', () => {
	it('keeps an ingredient without an amount as "nach Bedarf" instead of 0', () => {
		expect(parseQuantity('')).toBeNull();
		expect(parseQuantity('   ')).toBeNull();
		expect(parseQuantity('etwas')).toBeNull();
	});

	it('reads whole, decimal and German decimal-comma amounts', () => {
		expect(parseQuantity('200')).toBe(200);
		expect(parseQuantity('0.5')).toBe(0.5);
		expect(parseQuantity('1,5')).toBe(1.5);
	});

	it('keeps an explicitly typed 0', () => {
		expect(parseQuantity('0')).toBe(0);
	});
});
