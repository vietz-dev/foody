import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { makeCatalogStore, type CatalogClient } from '../catalog/store.js';
import { tryRepositoryPromise } from '../utils.js';
import { RecipeRepositoryError } from './errors.js';

export type RecipeClient = CatalogClient & Pick<PrismaClient, 'recipeStep'>;

export const recipeDetails = {
  ingredients: { orderBy: { sortOrder: 'asc' as const } },
  steps: { orderBy: { sortOrder: 'asc' as const } }
};

export type RecipeIngredientRow = Omit<Prisma.RecipeIngredientUncheckedCreateInput, 'recipeId'>;
export type RecipeStepRow = Omit<Prisma.RecipeStepUncheckedCreateInput, 'recipeId'>;
export type RecipeFields = Pick<
  Prisma.RecipeUncheckedCreateInput,
  'name' | 'bookTitle' | 'bookPage' | 'declaredServings' | 'prepTimeMinutes' | 'notes'
>;

/** Recipe reads and writes, plus the ingredient catalog the recipe's ingredients link into. */
export const makeRecipeStore = (db: RecipeClient) => {
  const run = <A>(fn: () => PromiseLike<A>) => tryRepositoryPromise(fn, RecipeRepositoryError);
  return {
    ...makeCatalogStore(db),
    listRecipes: (householdId: string) =>
      run(() => db.recipe.findMany({ where: { householdId }, orderBy: { createdAt: 'desc' } })),
    getRecipe: (householdId: string, id: string) =>
      run(() => db.recipe.findFirst({ where: { id, householdId }, include: recipeDetails })),
    recipeExists: (householdId: string, id: string) =>
      run(async () => (await db.recipe.count({ where: { id, householdId } })) > 0),
    createRecipe: (
      householdId: string,
      fields: RecipeFields,
      ingredients: RecipeIngredientRow[],
      steps: RecipeStepRow[]
    ) =>
      run(() =>
        db.recipe.create({
          data: {
            householdId,
            ...fields,
            sourceType: 'book',
            servings: 1,
            ingredients: { create: ingredients },
            steps: { create: steps }
          },
          include: recipeDetails
        })
      ),
    replaceRecipe: (
      id: string,
      fields: RecipeFields,
      ingredients: RecipeIngredientRow[],
      steps: RecipeStepRow[]
    ) =>
      run(async () => {
        await db.recipe.update({ where: { id }, data: fields });
        await db.recipeIngredient.deleteMany({ where: { recipeId: id } });
        await db.recipeStep.deleteMany({ where: { recipeId: id } });
        await db.recipeIngredient.createMany({
          data: ingredients.map((ingredient) => ({ ...ingredient, recipeId: id }))
        });
        await db.recipeStep.createMany({ data: steps.map((step) => ({ ...step, recipeId: id })) });
      }),
    deleteRecipe: (householdId: string, id: string) =>
      run(async () => void (await db.recipe.deleteMany({ where: { id, householdId } })))
  };
};

export type RecipeStore = ReturnType<typeof makeRecipeStore>;
