import { Context, Effect, Layer } from 'effect';
import { PlanRepository } from '../../repositories/plan/repository.js';
import { mapRecipe } from '../recipe/utils.js';
import { PlanRecipeNotFoundError, type PlanServiceError } from './errors.js';
import {
  addPlanState,
  mapPlanDate,
  mapPlanServiceError,
  normalizePortions,
  planItemWrites
} from './internal.js';

export type IPlanService = {
  list: (householdId: string) => Effect.Effect<any[], PlanServiceError>;
  /** Sets the plan state to `planned`; repeating the call changes nothing. */
  setPlanned: (
    householdId: string,
    recipeId: string,
    planned: boolean
  ) => Effect.Effect<{ planned: boolean }, PlanServiceError | PlanRecipeNotFoundError>;
  portions: (
    householdId: string,
    recipeId: string,
    portions: number
  ) => Effect.Effect<{ portions: number }, PlanServiceError>;
};

export class PlanService extends Context.Tag('PlanService')<PlanService, IPlanService>() {}

export const PlanServiceLive = Layer.effect(
  PlanService,
  Effect.gen(function* () {
    const repository = yield* PlanRepository;
    const service: IPlanService = {
      list: (householdId) =>
        Effect.all([repository.listRecipes(householdId), repository.listItems(householdId)]).pipe(
          Effect.map(([recipes, items]) =>
            addPlanState(recipes, items).map((row: any) => ({
              ...mapRecipe(row),
              planned: row.planned,
              plannedAt: mapPlanDate(row.plannedAt),
              portions: row.portions
            }))
          ),
          Effect.mapError(mapPlanServiceError)
        ),
      setPlanned: (householdId, recipeId, planned) =>
        Effect.gen(function* () {
          const exists = yield* repository.recipeExists(householdId, recipeId);
          if (!exists)
            return yield* new PlanRecipeNotFoundError({ message: 'Rezept nicht gefunden.' });
          const writes = planItemWrites(planned, new Date());
          yield* repository.saveItem(householdId, recipeId, writes.create, writes.update);
          return { planned };
        }).pipe(
          Effect.mapError((error) =>
            error instanceof PlanRecipeNotFoundError ? error : mapPlanServiceError(error)
          )
        ),
      portions: (householdId, recipeId, value) =>
        Effect.succeed(normalizePortions(value)).pipe(
          Effect.tap((portions) => repository.portions(householdId, recipeId, portions)),
          Effect.map((portions) => ({ portions })),
          Effect.mapError(mapPlanServiceError)
        )
    };

    return PlanService.of(service);
  })
);
