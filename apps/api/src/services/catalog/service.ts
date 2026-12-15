import { Context, Effect, Layer } from 'effect';
import { CatalogRepository } from '../../repositories/catalog/repository.js';
import { RuleViolationError } from '../../rule-violation.js';
import type { CatalogServiceError } from './errors.js';
import {
  backfillCatalog,
  detachCatalogExpression,
  mapCatalogServiceError,
  mergeIngredientAliases,
  resolveCatalogGroup
} from './internal.js';
import type {
  CatalogBackfillResult,
  ConfirmCatalogEntryRequest,
  ResolveCatalogGroupRequest
} from './types.js';

type CatalogFailure = CatalogServiceError | RuleViolationError;

export type ICatalogService = {
  list: (householdId: string) => Effect.Effect<any, CatalogServiceError>;
  overview: (householdId: string) => Effect.Effect<any, CatalogServiceError>;
  /** Every catalog entry of the household, unsorted and unfiltered. */
  ingredients: (householdId: string) => Effect.Effect<any[], CatalogServiceError>;
  confirm: (
    householdId: string,
    id: string,
    data: ConfirmCatalogEntryRequest
  ) => Effect.Effect<{ success: true }, CatalogFailure>;
  merge: (
    householdId: string,
    sourceId: string,
    targetId: string
  ) => Effect.Effect<{ success: true }, CatalogFailure>;
  resolveGroup: (
    householdId: string,
    data: ResolveCatalogGroupRequest
  ) => Effect.Effect<{ success: true }, CatalogFailure>;
  detachExpression: (
    householdId: string,
    expressionId: string
  ) => Effect.Effect<{ success: true }, CatalogFailure>;
  backfill: (
    householdId: string
  ) => Effect.Effect<{ success: true } & CatalogBackfillResult, CatalogServiceError>;
};

export class CatalogService extends Context.Tag('CatalogService')<
  CatalogService,
  ICatalogService
>() {}

const success = { success: true as const };
// A broken rule stays itself so the API can answer it as a bad request.
const toFailure = (error: { message: string }): CatalogFailure =>
  error instanceof RuleViolationError ? error : mapCatalogServiceError(error);

export const CatalogServiceLive = Layer.effect(
  CatalogService,
  Effect.gen(function* () {
    const repository = yield* CatalogRepository;
    const notFound = () => Effect.fail(new RuleViolationError('Zutat nicht gefunden.'));

    const service: ICatalogService = {
      list: (householdId) =>
        repository.listEntries(householdId).pipe(
          Effect.map((all) => ({
            pending: all.filter((entry) => entry.status === 'pending'),
            confirmed: all.filter((entry) => entry.status === 'confirmed'),
            suggestions: {}
          })),
          Effect.mapError(mapCatalogServiceError)
        ),
      ingredients: (householdId) =>
        repository.listIngredients(householdId).pipe(Effect.mapError(mapCatalogServiceError)),
      overview: (householdId) =>
        Effect.all([
          repository.listDefaultServingRecipes(householdId),
          repository.countPending(householdId)
        ]).pipe(
          Effect.map(([defaultServingRecipes, pendingCount]) => ({
            defaultServingRecipes,
            pendingCount
          })),
          Effect.mapError(mapCatalogServiceError)
        ),
      confirm: (householdId, id, data) =>
        repository
          .transaction((store) =>
            Effect.gen(function* () {
              const entry = yield* store.findIngredient(householdId, id);
              if (!entry) return yield* notFound();
              const name = data.name?.trim() || entry.name;
              yield* store.upsertExpression(id, name);
              yield* store.updateIngredient(id, {
                status: 'confirmed',
                name,
                aliases: mergeIngredientAliases(
                  { name, aliases: entry.aliases },
                  { name: entry.name, aliases: [] }
                ),
                ...(data.isStaple === undefined ? {} : { isStaple: data.isStaple })
              });
            })
          )
          .pipe(Effect.as(success), Effect.mapError(toFailure)),
      merge: (householdId, sourceId, targetId) =>
        repository
          .transaction((store) =>
            Effect.gen(function* () {
              const target = yield* store.findIngredient(householdId, targetId);
              if (!target) return yield* notFound();
              yield* resolveCatalogGroup(store, householdId, {
                targetId,
                sourceIds: [sourceId],
                name: target.name,
                acceptPicnicConflict: false
              });
            })
          )
          .pipe(Effect.as(success), Effect.mapError(toFailure)),
      resolveGroup: (householdId, data) =>
        repository
          .transaction((store) => resolveCatalogGroup(store, householdId, data))
          .pipe(Effect.as(success), Effect.mapError(toFailure)),
      detachExpression: (householdId, expressionId) =>
        repository
          .transaction((store) => detachCatalogExpression(store, householdId, expressionId))
          .pipe(Effect.as(success), Effect.mapError(toFailure)),
      backfill: (householdId) =>
        backfillCatalog(repository, householdId).pipe(
          Effect.map((result) => ({ ...success, ...result })),
          Effect.mapError(mapCatalogServiceError)
        )
    };

    return CatalogService.of(service);
  })
);
