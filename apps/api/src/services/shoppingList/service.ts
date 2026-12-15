import { Context, Effect, Layer } from 'effect';
import { ShoppingListRepository } from '../../repositories/shoppingList/repository.js';
import type { ShoppingList } from '../../repositories/shoppingList/types.js';
import { CatalogService } from '../catalog/service.js';
import { buildShoppingList } from './build-list.js';
import { ShoppingListServiceError } from './errors.js';
import { mapShoppingListServiceError } from './internal.js';

export type IShoppingListService = {
  get: (householdId: string) => Effect.Effect<ShoppingList, ShoppingListServiceError>;
};

export class ShoppingListService extends Context.Tag('ShoppingListService')<
  ShoppingListService,
  IShoppingListService
>() {}

export const ShoppingListServiceLive = Layer.effect(
  ShoppingListService,
  Effect.gen(function* () {
    const repository = yield* ShoppingListRepository;
    const catalog = yield* CatalogService;
    return ShoppingListService.of({
      get: (householdId) =>
        Effect.gen(function* () {
          let items = yield* repository.listPlannedRecipes(householdId);

          // Recipes saved before the catalog rollout have no ingredient IDs. Repair them
          // before grouping so they can use canonical names and Picnic mappings.
          if (
            items.some((item) =>
              item.recipe.ingredients.some((ingredient) => !ingredient.ingredientId)
            )
          ) {
            yield* catalog.backfill(householdId);
            items = yield* repository.listPlannedRecipes(householdId);
          }

          return buildShoppingList(items, yield* catalog.ingredients(householdId));
        }).pipe(Effect.mapError(mapShoppingListServiceError))
    });
  })
);
