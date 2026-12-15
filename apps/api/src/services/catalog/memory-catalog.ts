import { Effect } from 'effect';
import type { ICatalogRepository } from '../../repositories/catalog/types.js';

export type MemIngredient = {
  id: string;
  householdId: string;
  name: string;
  status: 'pending' | 'confirmed';
  isStaple: boolean;
  aliases: string[];
  picnicProductId: string | null;
  picnicProductName: string | null;
  picnicUnitQuantity: string | null;
};
export type MemExpression = { id: string; ingredientId: string; name: string; createdAt: number };
export type MemRecipeIngredient = {
  id: string;
  householdId: string;
  name: string;
  ingredientId: string | null;
  expressionId: string | null;
};

/** In-memory stand-in for the catalog tables, for testing services without a database. */
export const memoryCatalog = (seed: {
  ingredients?: Array<Partial<MemIngredient> & { id: string; name: string }>;
  expressions?: Array<{ id: string; ingredientId: string; name: string }>;
  recipeIngredients?: Array<Partial<MemRecipeIngredient> & { id: string; name: string }>;
}) => {
  let clock = 0;
  let nextId = 0;
  const ingredients: MemIngredient[] = (seed.ingredients ?? []).map((entry) => ({
    householdId: 'home',
    status: 'pending',
    isStaple: false,
    aliases: [],
    picnicProductId: null,
    picnicProductName: null,
    picnicUnitQuantity: null,
    ...entry
  }));
  const expressions: MemExpression[] = (seed.expressions ?? []).map((entry) => ({
    ...entry,
    createdAt: clock++
  }));
  const recipeIngredients: MemRecipeIngredient[] = (seed.recipeIngredients ?? []).map((entry) => ({
    householdId: 'home',
    ingredientId: null,
    expressionId: null,
    ...entry
  }));
  const sync = <A>(fn: () => A) => Effect.sync(fn);
  const expressionOf = (ingredientId: string, name: string) =>
    expressions.find((e) => e.ingredientId === ingredientId && e.name === name);

  const store = {
    listEntries: (householdId: string) =>
      sync(() =>
        ingredients
          .filter((i) => i.householdId === householdId)
          .map((i) => ({
            ...i,
            expressions: expressions.filter((e) => e.ingredientId === i.id)
          }))
      ),
    listDefaultServingRecipes: () => sync(() => []),
    countPending: (householdId: string) =>
      sync(
        () =>
          ingredients.filter((i) => i.householdId === householdId && i.status === 'pending').length
      ),
    listIngredients: (householdId: string, ids?: string[]) =>
      sync(() =>
        ingredients.filter((i) => i.householdId === householdId && (!ids || ids.includes(i.id)))
      ),
    findIngredient: (householdId: string, id: string) =>
      sync(() => ingredients.find((i) => i.id === id && i.householdId === householdId) ?? null),
    createIngredient: (householdId: string, name: string) =>
      sync(() => {
        const entry: MemIngredient = {
          id: `new-${nextId++}`,
          householdId,
          name,
          status: 'pending',
          isStaple: false,
          aliases: [],
          picnicProductId: null,
          picnicProductName: null,
          picnicUnitQuantity: null
        };
        ingredients.push(entry);
        return entry;
      }),
    updateIngredient: (id: string, data: Partial<MemIngredient>) =>
      sync(
        () =>
          void Object.assign(
            ingredients.find((i) => i.id === id)!,
            data
          )
      ),
    deleteIngredient: (id: string) =>
      sync(
        () =>
          void ingredients.splice(
            ingredients.findIndex((i) => i.id === id),
            1
          )
      ),
    upsertExpression: (ingredientId: string, name: string) =>
      sync(() => {
        const existing = expressionOf(ingredientId, name);
        if (existing) return existing;
        const created = { id: `expr-new-${nextId++}`, ingredientId, name, createdAt: clock++ };
        expressions.push(created);
        return created;
      }),
    findExpression: (ingredientId: string, name: string) =>
      sync(() => expressionOf(ingredientId, name) ?? null),
    listExpressions: (ingredientId: string, exceptId?: string) =>
      sync(() =>
        expressions
          .filter((e) => e.ingredientId === ingredientId && e.id !== exceptId)
          .sort((a, b) => a.createdAt - b.createdAt)
      ),
    findHouseholdExpression: (householdId: string, id: string) =>
      sync(() => {
        const expression = expressions.find((e) => e.id === id);
        const ingredient = ingredients.find((i) => i.id === expression?.ingredientId);
        return expression && ingredient?.householdId === householdId
          ? { ...expression, ingredient }
          : null;
      }),
    moveExpression: (id: string, ingredientId: string) =>
      sync(() => void (expressions.find((e) => e.id === id)!.ingredientId = ingredientId)),
    deleteExpression: (id: string) =>
      sync(
        () =>
          void expressions.splice(
            expressions.findIndex((e) => e.id === id),
            1
          )
      ),
    listUnlinkedRecipeIngredients: (householdId: string) =>
      sync(() =>
        recipeIngredients
          .filter((r) => r.householdId === householdId && !r.ingredientId)
          .map(({ id, name }) => ({ id, name }))
      ),
    linkRecipeIngredient: (id: string, ingredientId: string, expressionId: string) =>
      sync(() => {
        Object.assign(
          recipeIngredients.find((r) => r.id === id)!,
          { ingredientId, expressionId }
        );
      }),
    moveRecipeIngredients: (from: string, to: string) =>
      sync(() =>
        recipeIngredients.forEach((r) => {
          if (r.ingredientId === from) r.ingredientId = to;
        })
      ),
    moveExpressionRecipeIngredients: (expressionId: string, ingredientId: string) =>
      sync(() =>
        recipeIngredients.forEach((r) => {
          if (r.expressionId === expressionId) r.ingredientId = ingredientId;
        })
      ),
    repointRecipeIngredients: (from: string, to: string) =>
      sync(() =>
        recipeIngredients.forEach((r) => {
          if (r.expressionId === from) r.expressionId = to;
        })
      )
  };

  // No rollback: the services under test fail before their first write.
  const repository = {
    ...store,
    transaction: (run: (store: unknown) => unknown) => run(store)
  } as unknown as ICatalogRepository;
  return { repository, ingredients, expressions, recipeIngredients };
};
