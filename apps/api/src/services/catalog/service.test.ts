import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { CatalogRepository } from '../../repositories/catalog/repository.js';
import { RuleViolationError } from '../../rule-violation.js';
import { memoryCatalog } from './memory-catalog.js';
import { mergeIngredientAliases, mergeIngredientData } from './internal.js';
import { CatalogService, CatalogServiceLive } from './service.js';

const setup = (seed: Parameters<typeof memoryCatalog>[0]) => {
  const memory = memoryCatalog(seed);
  const layer = CatalogServiceLive.pipe(
    Layer.provide(Layer.succeed(CatalogRepository, memory.repository))
  );
  const run = <A, E>(call: (service: CatalogService['Type']) => Effect.Effect<A, E>) =>
    Effect.runPromise(
      Effect.flatMap(CatalogService, call).pipe(Effect.provide(layer), Effect.either)
    );
  return { ...memory, run };
};

const emptyMapping = {
  isStaple: false,
  picnicProductId: null,
  picnicProductName: null,
  picnicUnitQuantity: null
};

describe('mergeIngredientData', () => {
  it('keeps the target name and carries useful source settings into it', () => {
    expect(
      mergeIngredientData(
        { name: 'Tomate', aliases: [], ...emptyMapping },
        {
          name: 'Tomaten, passiert',
          aliases: ['Passata'],
          isStaple: true,
          picnicProductId: 'p1',
          picnicProductName: 'Passata',
          picnicUnitQuantity: '500 g'
        }
      )
    ).toMatchObject({
      status: 'confirmed',
      aliases: ['Tomaten, passiert', 'Passata'],
      isStaple: true,
      picnicProductId: 'p1',
      picnicProductName: 'Passata',
      picnicUnitQuantity: '500 g'
    });
  });

  it('keeps an existing target Picnic mapping', () => {
    expect(
      mergeIngredientData(
        {
          name: 'Öl',
          aliases: [],
          ...emptyMapping,
          picnicProductId: 'target',
          picnicProductName: 'Speiseöl',
          picnicUnitQuantity: '1 l'
        },
        {
          name: 'Öl 2',
          aliases: [],
          ...emptyMapping,
          picnicProductId: 'source',
          picnicProductName: 'Anderes'
        }
      )
    ).toMatchObject({ picnicProductId: 'target', picnicProductName: 'Speiseöl' });
  });
});

describe('mergeIngredientAliases', () => {
  it('retains the old name when an entry is renamed', () => {
    expect(
      mergeIngredientAliases(
        { name: 'Cashewnüsse, ungesalzen', aliases: [] },
        { name: 'Cashewnüsse, ungesalzen (veganer Parmesan)', aliases: [] }
      )
    ).toEqual(['Cashewnüsse, ungesalzen (veganer Parmesan)']);
  });
});

describe('CatalogService.resolveGroup', () => {
  it('moves recipe links and preserves aliases, staple status and the target Picnic mapping', async () => {
    const { run, ingredients, expressions, recipeIngredients } = setup({
      ingredients: [
        {
          id: 'oil',
          name: 'Öl',
          picnicProductId: 'preferred',
          picnicProductName: 'Speiseöl',
          picnicUnitQuantity: '1 l'
        },
        { id: 'frying', name: 'Öl (zum Braten)', isStaple: true },
        { id: 'serving', name: 'Öl (zum Servieren)', aliases: ['Servieröl'] }
      ],
      expressions: [
        { id: 'expr-oil', ingredientId: 'oil', name: 'Öl' },
        { id: 'expr-frying', ingredientId: 'frying', name: 'Öl (zum Braten)' },
        { id: 'expr-serving', ingredientId: 'serving', name: 'Öl (zum Servieren)' },
        { id: 'expr-alias', ingredientId: 'serving', name: 'Servieröl' }
      ],
      recipeIngredients: [
        { id: 'r1', name: 'Öl (zum Braten)', ingredientId: 'frying', expressionId: 'expr-frying' },
        { id: 'r2', name: 'Servieröl', ingredientId: 'serving', expressionId: 'expr-alias' }
      ]
    });

    const result = await run((s) =>
      s.resolveGroup('home', {
        targetId: 'oil',
        sourceIds: ['frying', 'serving'],
        name: 'Öl',
        acceptPicnicConflict: false
      })
    );

    expect(result._tag).toBe('Right');
    expect(ingredients.map((entry) => entry.id)).toEqual(['oil']);
    expect(recipeIngredients.map((row) => row.ingredientId)).toEqual(['oil', 'oil']);
    expect(expressions.map((expression) => expression.ingredientId)).toEqual([
      'oil',
      'oil',
      'oil',
      'oil'
    ]);
    expect(ingredients[0]).toMatchObject({
      status: 'confirmed',
      name: 'Öl',
      aliases: ['Öl (zum Braten)', 'Öl (zum Servieren)', 'Servieröl'],
      isStaple: true,
      picnicProductId: 'preferred'
    });
  });

  it('rejects a duplicated or foreign entry before changing any links', async () => {
    const { run, recipeIngredients } = setup({
      ingredients: [{ id: 'oil', name: 'Öl' }],
      recipeIngredients: [{ id: 'r1', name: 'Öl', ingredientId: 'oil' }]
    });
    const request = { name: 'Öl', acceptPicnicConflict: false };

    const duplicate = await run((s) =>
      s.resolveGroup('home', { ...request, targetId: 'oil', sourceIds: ['oil'] })
    );
    const foreign = await run((s) =>
      s.resolveGroup('home', { ...request, targetId: 'oil', sourceIds: ['other'] })
    );

    expect(duplicate).toMatchObject({ _tag: 'Left', left: expect.any(RuleViolationError) });
    expect(String((duplicate as any).left.message)).toContain('nur einmal');
    expect(String((foreign as any).left.message)).toContain('gehört nicht mehr');
    expect(recipeIngredients[0].ingredientId).toBe('oil');
  });

  it('requires explicit approval for conflicting Picnic mappings', async () => {
    const { run, ingredients } = setup({
      ingredients: [
        { id: 'oil', name: 'Öl', picnicProductId: 'product-a' },
        { id: 'frying', name: 'Öl (zum Braten)', picnicProductId: 'product-b' }
      ]
    });

    const result = await run((s) =>
      s.resolveGroup('home', {
        targetId: 'oil',
        sourceIds: ['frying'],
        name: 'Öl',
        acceptPicnicConflict: false
      })
    );

    expect(String((result as any).left.message)).toContain('Unterschiedliche Picnic-Produkte');
    expect(ingredients.map((entry) => entry.id)).toEqual(['oil', 'frying']);
  });
});

describe('CatalogService.detachExpression', () => {
  it('detaches one expression and relinks only its recipes', async () => {
    const { run, ingredients, recipeIngredients, expressions } = setup({
      ingredients: [{ id: 'oil', name: 'Öl' }],
      expressions: [
        { id: 'base', ingredientId: 'oil', name: 'Öl' },
        { id: 'frying', ingredientId: 'oil', name: 'Öl (zum Braten)' }
      ],
      recipeIngredients: [
        { id: 'one', name: 'Öl', ingredientId: 'oil', expressionId: 'base' },
        { id: 'two', name: 'Öl (zum Braten)', ingredientId: 'oil', expressionId: 'frying' }
      ]
    });

    const result = await run((s) => s.detachExpression('home', 'base'));

    expect(result._tag).toBe('Right');
    const detached = ingredients.find((entry) => entry.id !== 'oil')!;
    expect(detached).toMatchObject({ name: 'Öl', status: 'pending' });
    expect(recipeIngredients.map((row) => row.ingredientId)).toEqual([detached.id, 'oil']);
    expect(expressions.map((expression) => expression.ingredientId)).toEqual([detached.id, 'oil']);
    expect(ingredients.find((entry) => entry.id === 'oil')).toMatchObject({
      name: 'Öl (zum Braten)',
      aliases: []
    });
  });

  it('refuses to detach the last wording of a group', async () => {
    const { run } = setup({
      ingredients: [{ id: 'oil', name: 'Öl' }],
      expressions: [{ id: 'base', ingredientId: 'oil', name: 'Öl' }]
    });

    const result = await run((s) => s.detachExpression('home', 'base'));

    expect(String((result as any).left.message)).toContain('letzte Zutat');
  });
});

describe('CatalogService.confirm', () => {
  it('answers an entry of another household as a rule violation', async () => {
    const { run } = setup({ ingredients: [{ id: 'oil', name: 'Öl', householdId: 'other' }] });

    const result = await run((s) => s.confirm('home', 'oil', {}));

    expect(result).toMatchObject({ _tag: 'Left', left: expect.any(RuleViolationError) });
  });
});
