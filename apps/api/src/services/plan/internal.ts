import { PlanServiceError } from './errors.js';

export const normalizePortions = (portions: number): number =>
  Math.max(1, Number.isFinite(Math.trunc(portions)) ? Math.trunc(portions) : 1);

export const mapPlanDate = (value: Date | null | undefined): string | null =>
  value?.toISOString() ?? null;

export const mapPlanServiceError = (error: { message: string }): PlanServiceError =>
  new PlanServiceError({ message: error.message, cause: error });

type PlanItem = { recipeId: string; selected: boolean; selectedAt: Date | null; portions: number };

const DEFAULT_PORTIONS = 2;

/** A recipe without a plan item counts as not planned, with the default portions. */
export const addPlanState = <Recipe extends { id: string }>(
  recipes: Recipe[],
  items: PlanItem[]
) => {
  const itemsByRecipeId = new Map(items.map((item) => [item.recipeId, item]));
  return recipes.map((recipe) => ({
    ...recipe,
    planned: itemsByRecipeId.get(recipe.id)?.selected ?? false,
    plannedAt: itemsByRecipeId.get(recipe.id)?.selectedAt ?? null,
    portions: itemsByRecipeId.get(recipe.id)?.portions ?? DEFAULT_PORTIONS
  }));
};

/** Planning stamps the time; unplanning keeps the last stamp on an existing item. */
export const planItemWrites = (planned: boolean, now: Date) =>
  planned
    ? { create: { selected: true, selectedAt: now }, update: { selected: true, selectedAt: now } }
    : { create: { selected: false, selectedAt: null }, update: { selected: false } };
