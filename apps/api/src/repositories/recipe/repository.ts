import { Context, Effect, Layer } from 'effect';
import { PrismaService } from '../../infrastructure/prisma.js';
import { runInTransaction } from '../utils.js';
import { RecipeRepositoryError } from './errors.js';
import { makeRecipeStore, type RecipeClient } from './store.js';
import type { IRecipeRepository } from './types.js';

export class RecipeRepository extends Context.Tag('RecipeRepository')<
  RecipeRepository,
  IRecipeRepository
>() {}

export const RecipeRepositoryLive = Layer.effect(
  RecipeRepository,
  Effect.gen(function* () {
    const db = yield* PrismaService;
    const store = makeRecipeStore(db);
    return RecipeRepository.of({
      listRecipes: store.listRecipes,
      getRecipe: store.getRecipe,
      deleteRecipe: store.deleteRecipe,
      transaction: (run) =>
        runInTransaction(
          (body) => db.$transaction(body),
          (tx: RecipeClient) => makeRecipeStore(tx),
          run,
          RecipeRepositoryError
        )
    });
  })
);
