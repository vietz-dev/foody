import { PlanServiceError } from './errors.js';

export const normalizePortions = (portions: number): number =>
  Math.max(1, Number.isFinite(Math.trunc(portions)) ? Math.trunc(portions) : 1);

export const mapPlanDate = (value: Date | null | undefined): string | null =>
  value?.toISOString() ?? null;

export const mapPlanServiceError = (error: { message: string }): PlanServiceError =>
  new PlanServiceError({ message: error.message, cause: error });
