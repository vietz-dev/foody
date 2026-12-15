import type { Effect } from 'effect';
import type { CatalogRepositoryError } from './errors.js';
import type { CatalogStore } from './store.js';

export type ICatalogRepository = CatalogStore & {
  /** Runs `run` in one database transaction; a failure of `run` rolls it back. */
  transaction: <A, E>(
    run: (store: CatalogStore) => Effect.Effect<A, E>
  ) => Effect.Effect<A, E | CatalogRepositoryError>;
};
