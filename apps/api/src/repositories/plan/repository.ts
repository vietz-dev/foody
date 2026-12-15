import { Context, Effect, Layer } from 'effect';
import { PrismaService } from '../../infrastructure/prisma.js';
import { tryRepositoryPromise } from '../utils.js';
import { PlanRepositoryError } from './errors.js';
import type { IPlanRepository } from './types.js';

export class PlanRepository extends Context.Tag('PlanRepository')<
  PlanRepository,
  IPlanRepository
>() {}

export const PlanRepositoryLive = Layer.effect(
  PlanRepository,
  Effect.gen(function* () {
    const db = yield* PrismaService;
    const repository: IPlanRepository = {
      listRecipes: (householdId) =>
        tryRepositoryPromise(
          () => db.recipe.findMany({ where: { householdId }, orderBy: { name: 'asc' } }),
          PlanRepositoryError
        ),
      listItems: (householdId) =>
        tryRepositoryPromise(
          () => db.weeklyPlanItem.findMany({ where: { householdId } }),
          PlanRepositoryError
        ),
      recipeExists: (householdId, recipeId) =>
        tryRepositoryPromise(
          async () => (await db.recipe.count({ where: { id: recipeId, householdId } })) > 0,
          PlanRepositoryError
        ),
      saveItem: (householdId, recipeId, create, update) =>
        tryRepositoryPromise(async () => {
          await db.weeklyPlanItem.upsert({
            where: { householdId_recipeId: { householdId, recipeId } },
            create: { householdId, recipeId, ...create },
            update
          });
        }, PlanRepositoryError),
      portions: (householdId, recipeId, portions) =>
        tryRepositoryPromise(async () => {
          await db.weeklyPlanItem.updateMany({
            where: { householdId, recipeId },
            data: { portions }
          });
        }, PlanRepositoryError)
    };

    return PlanRepository.of(repository);
  })
);
