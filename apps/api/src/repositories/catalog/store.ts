import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { tryRepositoryPromise } from '../utils.js';
import { CatalogRepositoryError } from './errors.js';

export type CatalogClient = Pick<
  PrismaClient,
  'ingredient' | 'ingredientExpression' | 'recipeIngredient' | 'recipe'
>;

export const catalogEntrySelect = {
  id: true,
  name: true,
  isStaple: true,
  aliases: true,
  picnicProductId: true,
  picnicProductName: true,
  status: true,
  expressions: { select: { id: true, name: true }, orderBy: { createdAt: 'asc' as const } }
} as const;

/** Single-statement reads and writes on ingredients; callers decide what they mean. */
export const makeCatalogStore = (db: CatalogClient) => {
  const run = <A>(fn: () => PromiseLike<A>) => tryRepositoryPromise(fn, CatalogRepositoryError);
  return {
    listEntries: (householdId: string) =>
      run(() =>
        db.ingredient.findMany({
          where: { householdId },
          orderBy: { name: 'asc' },
          select: catalogEntrySelect
        })
      ),
    listDefaultServingRecipes: (householdId: string) =>
      run(() =>
        db.recipe.findMany({
          where: { householdId, OR: [{ declaredServings: null }, { declaredServings: 2 }] },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, declaredServings: true }
        })
      ),
    countPending: (householdId: string) =>
      run(() => db.ingredient.count({ where: { householdId, status: 'pending' } })),
    listIngredients: (householdId: string, ids?: string[]) =>
      run(() =>
        db.ingredient.findMany({ where: { householdId, ...(ids ? { id: { in: ids } } : {}) } })
      ),
    findIngredient: (householdId: string, id: string) =>
      run(() => db.ingredient.findFirst({ where: { id, householdId } })),
    createIngredient: (householdId: string, name: string) =>
      run(() =>
        db.ingredient.create({ data: { householdId, name, status: 'pending', aliases: [] } })
      ),
    updateIngredient: (id: string, data: Prisma.IngredientUncheckedUpdateInput) =>
      run(async () => void (await db.ingredient.update({ where: { id }, data }))),
    deleteIngredient: (id: string) =>
      run(async () => void (await db.ingredient.delete({ where: { id } }))),
    upsertExpression: (ingredientId: string, name: string) =>
      run(() =>
        db.ingredientExpression.upsert({
          where: { ingredientId_name: { ingredientId, name } },
          create: { ingredientId, name },
          update: {}
        })
      ),
    findExpression: (ingredientId: string, name: string) =>
      run(() =>
        db.ingredientExpression.findUnique({ where: { ingredientId_name: { ingredientId, name } } })
      ),
    /** Oldest first, optionally leaving one expression out. */
    listExpressions: (ingredientId: string, exceptId?: string) =>
      run(() =>
        db.ingredientExpression.findMany({
          where: { ingredientId, ...(exceptId ? { id: { not: exceptId } } : {}) },
          orderBy: { createdAt: 'asc' }
        })
      ),
    findHouseholdExpression: (householdId: string, id: string) =>
      run(() =>
        db.ingredientExpression.findFirst({
          where: { id, ingredient: { householdId } },
          include: { ingredient: true }
        })
      ),
    moveExpression: (id: string, ingredientId: string) =>
      run(
        async () =>
          void (await db.ingredientExpression.update({ where: { id }, data: { ingredientId } }))
      ),
    deleteExpression: (id: string) =>
      run(async () => void (await db.ingredientExpression.delete({ where: { id } }))),
    listUnlinkedRecipeIngredients: (householdId: string) =>
      run(() =>
        db.recipeIngredient.findMany({
          where: { ingredientId: null, recipe: { householdId } },
          select: { id: true, name: true }
        })
      ),
    linkRecipeIngredient: (id: string, ingredientId: string, expressionId: string) =>
      run(
        async () =>
          void (await db.recipeIngredient.update({
            where: { id },
            data: { ingredientId, expressionId }
          }))
      ),
    moveRecipeIngredients: (fromIngredientId: string, toIngredientId: string) =>
      run(
        async () =>
          void (await db.recipeIngredient.updateMany({
            where: { ingredientId: fromIngredientId },
            data: { ingredientId: toIngredientId }
          }))
      ),
    moveExpressionRecipeIngredients: (expressionId: string, ingredientId: string) =>
      run(
        async () =>
          void (await db.recipeIngredient.updateMany({
            where: { expressionId },
            data: { ingredientId }
          }))
      ),
    repointRecipeIngredients: (fromExpressionId: string, toExpressionId: string) =>
      run(
        async () =>
          void (await db.recipeIngredient.updateMany({
            where: { expressionId: fromExpressionId },
            data: { expressionId: toExpressionId }
          }))
      )
  };
};

export type CatalogStore = ReturnType<typeof makeCatalogStore>;
