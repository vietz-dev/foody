import { Context, Effect, Layer } from 'effect';
import type { RecipeInput } from '@foody/contracts';
import { RecipeRepository } from '../../repositories/recipe/repository.js';
import { RecipeServiceError } from './errors.js';
import { RuleViolationError } from '../../rule-violation.js';
import {
  buildRecipeData,
  buildRecipeIngredients,
  buildRecipeSteps,
  mapRecipeServiceError,
  resolveIngredientIds
} from './internal.js';
import { mapRecipe, mapRecipeDetails } from './utils.js';

export type IRecipeService = {
  list: (householdId: string) => Effect.Effect<any[], RecipeServiceError>;
  get: (householdId: string, id: string) => Effect.Effect<any | null, RecipeServiceError>;
  create: (householdId: string, input: RecipeInput) => Effect.Effect<any, RecipeServiceError>;
  update: (
    householdId: string,
    id: string,
    input: RecipeInput
  ) => Effect.Effect<{ success: true }, RecipeServiceError | RuleViolationError>;
  delete: (householdId: string, id: string) => Effect.Effect<{ success: true }, RecipeServiceError>;
};

export class RecipeService extends Context.Tag('RecipeService')<RecipeService, IRecipeService>() {}

export const RecipeServiceLive = Layer.effect(
  RecipeService,
  Effect.gen(function* () {
    const repository = yield* RecipeRepository;
    const service: IRecipeService = {
      list: (householdId) =>
        repository.listRecipes(householdId).pipe(
          Effect.map((rows) => rows.map(mapRecipe)),
          Effect.mapError(mapRecipeServiceError)
        ),
      get: (householdId, id) =>
        repository.getRecipe(householdId, id).pipe(
          Effect.map((row) => (row ? mapRecipeDetails(row) : null)),
          Effect.mapError(mapRecipeServiceError)
        ),
      create: (householdId, input) =>
        repository
          .transaction((store) =>
            Effect.gen(function* () {
              const ingredientIds = yield* resolveIngredientIds(
                store,
                householdId,
                input.ingredients.map((ingredient) => ingredient.name)
              );
              return yield* store.createRecipe(
                householdId,
                buildRecipeData(input),
                buildRecipeIngredients(input, ingredientIds),
                buildRecipeSteps(input)
              );
            })
          )
          .pipe(Effect.map(mapRecipeDetails), Effect.mapError(mapRecipeServiceError)),
      update: (householdId, id, input) =>
        repository
          .transaction((store) =>
            Effect.gen(function* () {
              if (!(yield* store.recipeExists(householdId, id)))
                return yield* Effect.fail(new RuleViolationError('Rezept nicht gefunden.'));
              const ingredientIds = yield* resolveIngredientIds(
                store,
                householdId,
                input.ingredients.map((ingredient) => ingredient.name)
              );
              yield* store.replaceRecipe(
                id,
                buildRecipeData(input),
                buildRecipeIngredients(input, ingredientIds),
                buildRecipeSteps(input)
              );
            })
          )
          .pipe(
            Effect.as({ success: true as const }),
            Effect.mapError((error) =>
              error instanceof RuleViolationError ? error : mapRecipeServiceError(error)
            )
          ),
      delete: (householdId, id) =>
        repository
          .deleteRecipe(householdId, id)
          .pipe(Effect.as({ success: true as const }), Effect.mapError(mapRecipeServiceError))
    };

    return RecipeService.of(service);
  })
);
