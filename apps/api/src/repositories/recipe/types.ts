import type { Effect } from 'effect';
import type { RecipeRepositoryError } from './errors.js';
import type { CatalogRepositoryError } from '../catalog/errors.js';
import type { RecipeStore } from './store.js';

export type IRecipeRepository = Pick<RecipeStore, 'listRecipes' | 'getRecipe' | 'deleteRecipe'> & {
  /** Runs `run` in one database transaction; a failure of `run` rolls it back. */
  transaction: <A, E>(
    run: (store: RecipeStore) => Effect.Effect<A, E>
  ) => Effect.Effect<A, E | RecipeRepositoryError | CatalogRepositoryError>;
};
