import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { PlanRepository } from '../../repositories/plan/repository.js';
import type { IPlanRepository } from '../../repositories/plan/types.js';
import { PlanRecipeNotFoundError } from './errors.js';
import { PlanService, PlanServiceLive } from './service.js';

/** In-memory plan keyed by household, so a household can only see its own recipes. */
const setup = (recipesByHousehold: Record<string, string[]>) => {
  const planned = new Set<string>();
  const items = new Map<string, { selected: boolean; selectedAt?: Date | null }>();
  const portionCalls: number[] = [];
  const repository: IPlanRepository = {
    listRecipes: () => Effect.succeed([]),
    listItems: () => Effect.succeed([]),
    recipeExists: (householdId, recipeId) =>
      Effect.succeed((recipesByHousehold[householdId] ?? []).includes(recipeId)),
    saveItem: (householdId, recipeId, create, update) =>
      Effect.sync(() => {
        const key = `${householdId}/${recipeId}`;
        const existing = items.get(key);
        const next = existing ? { ...existing, ...update } : { ...create };
        items.set(key, next);
        if (next.selected) planned.add(key);
        else planned.delete(key);
      }),
    portions: (_householdId, _recipeId, portions) =>
      Effect.sync(() => void portionCalls.push(portions))
  };
  const layer = PlanServiceLive.pipe(Layer.provide(Layer.succeed(PlanRepository, repository)));
  const run = <A, E>(call: (service: PlanService['Type']) => Effect.Effect<A, E>) =>
    Effect.runPromise(Effect.flatMap(PlanService, call).pipe(Effect.provide(layer), Effect.either));
  return { planned, items, portionCalls, run };
};

describe('PlanService.setPlanned', () => {
  it('sets the state instead of flipping it, so repeating a request changes nothing', async () => {
    const { planned, run } = setup({ h1: ['r1'] });
    await run((s) => s.setPlanned('h1', 'r1', true));
    await run((s) => s.setPlanned('h1', 'r1', true));
    expect(planned.has('h1/r1')).toBe(true);
    await run((s) => s.setPlanned('h1', 'r1', false));
    await run((s) => s.setPlanned('h1', 'r1', false));
    expect(planned.has('h1/r1')).toBe(false);
  });

  it('keeps the planning stamp when a planned recipe is unplanned', async () => {
    const { items, run } = setup({ h1: ['r1'] });
    await run((s) => s.setPlanned('h1', 'r1', true));
    const stamp = items.get('h1/r1')!.selectedAt;
    await run((s) => s.setPlanned('h1', 'r1', false));
    expect(stamp).toBeInstanceOf(Date);
    expect(items.get('h1/r1')).toEqual({ selected: false, selectedAt: stamp });
  });

  it('refuses a recipe that belongs to another household and plans nothing', async () => {
    const { planned, run } = setup({ h1: ['r1'], h2: ['r2'] });
    const result = await run((s) => s.setPlanned('h1', 'r2', true));
    expect(result._tag).toBe('Left');
    if (result._tag === 'Left') expect(result.left).toBeInstanceOf(PlanRecipeNotFoundError);
    expect(planned.size).toBe(0);
  });
});

describe('PlanService.portions', () => {
  it('stores at least one whole portion', async () => {
    const { portionCalls, run } = setup({});
    await run((s) => s.portions('h1', 'r1', 0));
    await run((s) => s.portions('h1', 'r1', 3.7));
    expect(portionCalls).toEqual([1, 3]);
  });
});
