import { Effect } from 'effect';
import type { RecipeInput } from '@foody/contracts';
import type { CatalogStore } from '../../repositories/catalog/store.js';
import type { RecipeIngredientRow } from '../../repositories/recipe/store.js';
import { normalizeIngredientName } from '../ingredient-name.js';
import { RecipeServiceError } from './errors.js';

export const mapRecipeServiceError = (error: { message: string }): RecipeServiceError =>
  new RecipeServiceError({ message: error.message, cause: error });

type ResolvedIngredient = { ingredientId: string; expressionId: string };

/** Finds or creates the catalog entry and expression for each ingredient wording. */
export const resolveIngredientIds = (store: CatalogStore, householdId: string, names: string[]) =>
  Effect.gen(function* () {
    const catalog = yield* store.listIngredients(householdId);
    const result = new Map<string, ResolvedIngredient>();

    for (const raw of names) {
      const key = normalizeIngredientName(raw);
      if (!key || result.has(raw)) continue;

      let match = catalog.find(
        (entry) =>
          normalizeIngredientName(entry.name) === key ||
          entry.aliases.some((alias) => normalizeIngredientName(alias) === key)
      );
      if (!match) {
        match = yield* store.createIngredient(householdId, raw.trim());
        catalog.push(match);
      }
      const expression = yield* store.upsertExpression(match.id, raw.trim());
      result.set(raw, { ingredientId: match.id, expressionId: expression.id });
    }

    return result;
  });

export const buildRecipeData = (data: RecipeInput) => ({
  name: data.name,
  bookTitle: data.bookTitle,
  bookPage: data.bookPage,
  declaredServings: data.servings,
  prepTimeMinutes: data.prepTimeMinutes,
  notes: data.notes
});

export const buildRecipeIngredients = (
  data: RecipeInput,
  ingredientIds: Map<string, ResolvedIngredient>
): RecipeIngredientRow[] =>
  data.ingredients.map((ingredient, index) => ({
    name: ingredient.name,
    quantity:
      ingredient.quantity === null ? null : ingredient.quantity / Math.max(1, data.servings),
    unit: ingredient.unit,
    sortOrder: index,
    ingredientId: ingredientIds.get(ingredient.name)?.ingredientId,
    expressionId: ingredientIds.get(ingredient.name)?.expressionId
  }));

export const buildRecipeSteps = (data: RecipeInput) =>
  data.steps.map((step, index) => ({ description: step.description, sortOrder: index }));
