import { Effect } from 'effect';
import type { CatalogStore } from '../../repositories/catalog/store.js';
import { RuleViolationError } from '../../rule-violation.js';
import { normalizeIngredientName } from '../ingredient-name.js';
import { CatalogServiceError } from './errors.js';
import type { CatalogBackfillResult, ResolveCatalogGroupRequest } from './types.js';

export const mapCatalogServiceError = (error: { message: string }): CatalogServiceError =>
  new CatalogServiceError({ message: error.message, cause: error });

export const mergeIngredientAliases = (
  target: { name: string; aliases: string[] },
  source: { name: string; aliases: string[] }
): string[] => {
  const knownAliases = new Set([
    normalizeIngredientName(target.name),
    ...target.aliases.map(normalizeIngredientName)
  ]);
  const aliases = [...target.aliases];

  for (const value of [source.name, ...source.aliases]) {
    const normalizedValue = normalizeIngredientName(value);
    if (normalizedValue && !knownAliases.has(normalizedValue)) {
      knownAliases.add(normalizedValue);
      aliases.push(value.trim());
    }
  }

  return aliases;
};

type MergeEntry = {
  name: string;
  aliases: string[];
  isStaple: boolean;
  picnicProductId: string | null;
  picnicProductName: string | null;
  picnicUnitQuantity: string | null;
};

export const mergeIngredientData = (target: MergeEntry, source: MergeEntry) => ({
  status: 'confirmed' as const,
  aliases: mergeIngredientAliases(target, source),
  isStaple: target.isStaple || source.isStaple,
  picnicProductId: target.picnicProductId ?? source.picnicProductId,
  picnicProductName: target.picnicProductId ? target.picnicProductName : source.picnicProductName,
  picnicUnitQuantity: target.picnicProductId ? target.picnicUnitQuantity : source.picnicUnitQuantity
});

/** The aliases of a group are the wordings of its expressions, minus its own name. */
const aliasesFromExpressions = (store: CatalogStore, ingredientId: string, name: string) =>
  Effect.map(store.listExpressions(ingredientId), (expressions) =>
    expressions.reduce(
      (aliases, expression) =>
        mergeIngredientAliases({ name, aliases }, { name: expression.name, aliases: [] }),
      [] as string[]
    )
  );

const rule = (message: string) => Effect.fail(new RuleViolationError(message));

/** Folds the source ingredients into the target; callers run it inside one transaction. */
export const resolveCatalogGroup = (
  store: CatalogStore,
  householdId: string,
  { targetId, sourceIds, name, acceptPicnicConflict }: ResolveCatalogGroupRequest
) =>
  Effect.gen(function* () {
    const ids = [targetId, ...sourceIds];
    if (new Set(ids).size !== ids.length)
      return yield* rule('Eine Zutat darf nur einmal in der Gruppe stehen.');
    const canonicalName = name.trim();
    if (!canonicalName) return yield* rule('Bitte einen Namen eingeben.');

    const entries = yield* store.listIngredients(householdId, ids);
    if (entries.length !== ids.length)
      return yield* rule('Mindestens eine Zutat gehört nicht mehr zu diesem Haushalt.');
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    let target = byId.get(targetId)!;
    const mappedProducts = new Set(
      entries.flatMap((entry) => (entry.picnicProductId ? [entry.picnicProductId] : []))
    );
    if (mappedProducts.size > 1 && (!acceptPicnicConflict || !target.picnicProductId))
      return yield* rule(
        'Unterschiedliche Picnic-Produkte: Bitte eine zugeordnete Zielzutat bestätigen.'
      );

    for (const sourceId of sourceIds) {
      const source = byId.get(sourceId)!;
      const expressions = yield* store.listExpressions(sourceId);
      yield* store.moveRecipeIngredients(sourceId, targetId);

      for (const expression of expressions) {
        const existing = yield* store.findExpression(targetId, expression.name);
        if (existing) {
          yield* store.repointRecipeIngredients(expression.id, existing.id);
          yield* store.deleteExpression(expression.id);
        } else {
          yield* store.moveExpression(expression.id, targetId);
        }
      }
      target = { ...target, ...mergeIngredientData(target, source) };
      yield* store.deleteIngredient(sourceId);
    }

    yield* store.upsertExpression(targetId, canonicalName);
    yield* store.updateIngredient(targetId, {
      status: 'confirmed',
      name: canonicalName,
      aliases: yield* aliasesFromExpressions(store, targetId, canonicalName),
      isStaple: target.isStaple,
      picnicProductId: target.picnicProductId,
      picnicProductName: target.picnicProductName,
      picnicUnitQuantity: target.picnicUnitQuantity
    });
  });

/** Splits one wording off its group into a new pending ingredient; run inside a transaction. */
export const detachCatalogExpression = (
  store: CatalogStore,
  householdId: string,
  expressionId: string
) =>
  Effect.gen(function* () {
    const expression = yield* store.findHouseholdExpression(householdId, expressionId);
    if (!expression) return yield* rule('Dieser Ausdruck gehört nicht zum Haushalt.');

    const remaining = yield* store.listExpressions(expression.ingredientId, expressionId);
    if (!remaining.length)
      return yield* rule('Die letzte Zutat einer Gruppe kann nicht entfernt werden.');
    if (
      remaining.some(
        (member) =>
          normalizeIngredientName(member.name) === normalizeIngredientName(expression.name)
      )
    )
      return yield* rule('Gleichlautende Ausdrücke können nicht getrennt zugeordnet werden.');

    const detached = yield* store.createIngredient(householdId, expression.name);
    yield* store.moveExpression(expressionId, detached.id);
    yield* store.moveExpressionRecipeIngredients(expressionId, detached.id);

    const originalName = expression.ingredient.name;
    const nameStillPresent = remaining.some(
      (member) => normalizeIngredientName(member.name) === normalizeIngredientName(originalName)
    );
    const remainingName = nameStillPresent ? originalName : remaining[0].name;
    yield* store.updateIngredient(expression.ingredientId, {
      name: remainingName,
      aliases: yield* aliasesFromExpressions(store, expression.ingredientId, remainingName)
    });
  });

/** Links recipe ingredients saved without a catalog entry, creating pending entries as needed. */
export const backfillCatalog = (store: CatalogStore, householdId: string) =>
  Effect.gen(function* () {
    const rows = yield* store.listUnlinkedRecipeIngredients(householdId);
    const all = yield* store.listIngredients(householdId);
    let linkedCount = 0;

    for (const row of rows) {
      const key = normalizeIngredientName(row.name);
      let match = all.find(
        (entry) =>
          normalizeIngredientName(entry.name) === key ||
          entry.aliases.some((alias) => normalizeIngredientName(alias) === key)
      );
      if (!match && key) {
        match = yield* store.createIngredient(householdId, row.name.trim());
        all.push(match);
      }
      if (match) {
        const name = row.name.trim();
        const expression = yield* store.upsertExpression(match.id, name);
        if (normalizeIngredientName(name) !== normalizeIngredientName(match.name)) {
          const aliases = mergeIngredientAliases(match, { name, aliases: [] });
          yield* store.updateIngredient(match.id, { aliases });
          match.aliases = aliases;
        }
        yield* store.linkRecipeIngredient(row.id, match.id, expression.id);
        linkedCount++;
      }
    }

    return {
      linkedCount,
      pendingCount: all.filter((entry) => entry.status === 'pending').length
    } satisfies CatalogBackfillResult;
  });
