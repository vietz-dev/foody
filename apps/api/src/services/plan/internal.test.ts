import { describe, expect, it } from 'vitest';
import { addPlanState, planItemWrites } from './internal.js';

describe('addPlanState', () => {
  it('marks a recipe without a plan item as not planned with two portions', () => {
    const when = new Date('2026-01-05T10:00:00Z');
    const rows = addPlanState(
      [{ id: 'a' }, { id: 'b' }],
      [{ recipeId: 'b', selected: true, selectedAt: when, portions: 4 }]
    );
    expect(rows).toEqual([
      { id: 'a', planned: false, plannedAt: null, portions: 2 },
      { id: 'b', planned: true, plannedAt: when, portions: 4 }
    ]);
  });
});

describe('planItemWrites', () => {
  const now = new Date('2026-01-05T10:00:00Z');

  it('stamps the time when planning', () => {
    expect(planItemWrites(true, now)).toEqual({
      create: { selected: true, selectedAt: now },
      update: { selected: true, selectedAt: now }
    });
  });

  it('keeps the earlier stamp on an existing item when unplanning', () => {
    expect(planItemWrites(false, now).update).toEqual({ selected: false });
  });
});
