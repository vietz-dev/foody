import type { Effect } from 'effect';
import type { PlanRepositoryError } from './errors.js';

export type IPlanRepository = {
  list: (householdId: string) => Effect.Effect<unknown[], PlanRepositoryError>;
  recipeExists: (
    householdId: string,
    recipeId: string
  ) => Effect.Effect<boolean, PlanRepositoryError>;
  setPlanned: (
    householdId: string,
    recipeId: string,
    planned: boolean
  ) => Effect.Effect<void, PlanRepositoryError>;
  portions: (
    householdId: string,
    recipeId: string,
    portions: number
  ) => Effect.Effect<void, PlanRepositoryError>;
};
