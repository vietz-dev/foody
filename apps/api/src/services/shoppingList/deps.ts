import { Layer } from 'effect';
import type { ShoppingListRepository } from '../../repositories/shoppingList/repository.js';
import type { CatalogService } from '../catalog/service.js';
import { ShoppingListService, ShoppingListServiceLive } from './service.js';

export const makeShoppingListServiceDeps = (
  shoppingListRepository: Layer.Layer<ShoppingListRepository>,
  catalogService: Layer.Layer<CatalogService>
): Layer.Layer<ShoppingListService> =>
  ShoppingListServiceLive.pipe(Layer.provide(Layer.merge(shoppingListRepository, catalogService)));
