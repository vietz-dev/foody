import { Context, Effect, Layer } from 'effect';
import { PrismaService } from '../../infrastructure/prisma.js';
import { tryRepositoryPromise } from '../utils.js';
import { PlanRepositoryError } from './errors.js';
import { addPlanState } from './internal.js';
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
      list: (householdId) =>
        tryRepositoryPromise(async () => {
          const [recipes, items] = await Promise.all([
            db.recipe.findMany({ where: { householdId }, orderBy: { name: 'asc' } }),
            db.weeklyPlanItem.findMany({ where: { householdId } })
          ]);
          return addPlanState(recipes, items);
        }, PlanRepositoryError),
      recipeExists: (householdId, recipeId) =>
        tryRepositoryPromise(
          async () => (await db.recipe.count({ where: { id: recipeId, householdId } })) > 0,
          PlanRepositoryError
        ),
      setPlanned: (householdId, recipeId, planned) =>
        tryRepositoryPromise(async () => {
          const key = { householdId_recipeId: { householdId, recipeId } };
          await db.weeklyPlanItem.upsert({
            where: key,
            create: {
              householdId,
              recipeId,
              selected: planned,
              selectedAt: planned ? new Date() : null
            },
            update: planned ? { selected: true, selectedAt: new Date() } : { selected: false }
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
