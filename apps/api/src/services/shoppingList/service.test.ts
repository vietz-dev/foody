import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { CatalogRepository } from '../../repositories/catalog/repository.js';
import { ShoppingListRepository } from '../../repositories/shoppingList/repository.js';
import { CatalogServiceLive } from '../catalog/service.js';
import { memoryCatalog } from '../catalog/memory-catalog.js';
import { ShoppingListService, ShoppingListServiceLive } from './service.js';

describe('ShoppingListService.get', () => {
  it('links legacy recipe ingredients before building the list', async () => {
    const memory = memoryCatalog({
      ingredients: [
        {
          id: 'tomato',
          name: 'Tomate',
          aliases: ['Tomaten'],
          status: 'confirmed',
          picnicProductId: 'picnic-tomato',
          picnicProductName: 'Tomaten',
          picnicUnitQuantity: '500 g'
        }
      ],
      recipeIngredients: [
        { id: 'row-1', name: 'Tomaten' },
        { id: 'row-2', name: ' tomaten ' },
        { id: 'row-3', name: 'Agavendicksaft' }
      ]
    });
    const quantities: Record<string, { quantity: number; unit: string }> = {
      'row-1': { quantity: 2, unit: 'Stück' },
      'row-2': { quantity: 1, unit: 'Stück' },
      'row-3': { quantity: 1, unit: 'EL' }
    };
    const shoppingRepository = {
      listPlannedRecipes: () =>
        Effect.succeed([
          {
            recipeId: 'recipe-1',
            portions: 1,
            recipe: {
              ingredients: memory.recipeIngredients.map((row) => ({
                ingredientId: row.ingredientId,
                name: row.name,
                ...quantities[row.id]
              }))
            }
          }
        ])
    };
    const catalogLayer = CatalogServiceLive.pipe(
      Layer.provide(Layer.succeed(CatalogRepository, memory.repository))
    );
    const layer = ShoppingListServiceLive.pipe(
      Layer.provide(
        Layer.mergeAll(Layer.succeed(ShoppingListRepository, shoppingRepository), catalogLayer)
      )
    );

    const list = await Effect.runPromise(
      Effect.flatMap(ShoppingListService, (service) => service.get('home')).pipe(
        Effect.provide(layer)
      )
    );

    expect(list.nichtZugeordnet).toEqual([]);
    expect(list.einkaufen).toMatchObject([
      { name: 'Agavendicksaft', quantities: [{ amount: 1, unit: 'EL' }] },
      {
        ingredientId: 'tomato',
        name: 'Tomate',
        quantities: [{ amount: 3, unit: 'Stück' }],
        picnic: { id: 'picnic-tomato' }
      }
    ]);
  });
});
