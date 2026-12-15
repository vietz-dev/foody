import { Effect } from 'effect';
import { getErrorMessage } from '../error-message.js';

type RepositoryErrorConstructor<E> = new (args: { message: string; cause: unknown }) => E;

export const tryRepositoryPromise = <A, E>(
  tryPromise: () => PromiseLike<A>,
  ErrorType: RepositoryErrorConstructor<E>
) =>
  Effect.tryPromise({
    try: tryPromise,
    catch: (cause) => new ErrorType({ message: getErrorMessage(cause), cause })
  });

/** Carries a failure of the transaction body out of Prisma's callback so it rolls back. */
class Rollback<E> extends Error {
  constructor(readonly failure: E) {
    super('transaction rolled back');
  }
}

/**
 * Runs `run` against a store bound to one database transaction. A failure of `run` rolls the
 * transaction back and is returned as-is, so the service decides what a rejected rule means.
 */
export const runInTransaction = <Tx, Store, A, E, RE>(
  transaction: <T>(body: (tx: Tx) => Promise<T>) => Promise<T>,
  makeStore: (tx: Tx) => Store,
  run: (store: Store) => Effect.Effect<A, E>,
  ErrorType: RepositoryErrorConstructor<RE>
): Effect.Effect<A, E | RE> =>
  Effect.tryPromise({
    try: () =>
      transaction(async (tx) => {
        const result = await Effect.runPromise(Effect.either(run(makeStore(tx))));
        if (result._tag === 'Left') throw new Rollback(result.left);
        return result.right;
      }),
    catch: (cause): E | RE =>
      cause instanceof Rollback
        ? (cause.failure as E)
        : new ErrorType({ message: getErrorMessage(cause), cause })
  });
