import type { Effect } from 'effect';
import type { PlanRepositoryError } from './errors.js';

export type PlanItemRow = {
  recipeId: string;
  selected: boolean;
  selectedAt: Date | null;
  portions: number;
};

export type PlanItemWrite = { selected: boolean; selectedAt?: Date | null };

export type IPlanRepository = {
  listRecipes: (householdId: string) => Effect.Effect<Array<{ id: string }>, PlanRepositoryError>;
  listItems: (householdId: string) => Effect.Effect<PlanItemRow[], PlanRepositoryError>;
  recipeExists: (
    householdId: string,
    recipeId: string
  ) => Effect.Effect<boolean, PlanRepositoryError>;
  /** Creates the plan item with `create`, or applies `update` to the existing one. */
  saveItem: (
    householdId: string,
    recipeId: string,
    create: PlanItemWrite,
    update: PlanItemWrite
  ) => Effect.Effect<void, PlanRepositoryError>;
  portions: (
    householdId: string,
    recipeId: string,
    portions: number
  ) => Effect.Effect<void, PlanRepositoryError>;
};
