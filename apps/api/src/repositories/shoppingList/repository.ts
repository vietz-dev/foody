import { Context, Effect, Layer } from 'effect';
import { PrismaService } from '../../infrastructure/prisma.js';
import { tryRepositoryPromise } from '../utils.js';
import { ShoppingListRepositoryError } from './errors.js';
import type { IShoppingListRepository } from './types.js';

export class ShoppingListRepository extends Context.Tag('ShoppingListRepository')<
  ShoppingListRepository,
  IShoppingListRepository
>() {}

export const ShoppingListRepositoryLive = Layer.effect(
  ShoppingListRepository,
  Effect.gen(function* () {
    const db = yield* PrismaService;
    return ShoppingListRepository.of({
      listPlannedRecipes: (householdId) =>
        tryRepositoryPromise(
          () =>
            db.weeklyPlanItem.findMany({
              where: { householdId, selected: true },
              include: { recipe: { include: { ingredients: true } } }
            }),
          ShoppingListRepositoryError
        )
    });
  })
);
