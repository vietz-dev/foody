import { Context, Effect, Layer } from 'effect';
import { PrismaService } from '../../infrastructure/prisma.js';
import { runInTransaction } from '../utils.js';
import { CatalogRepositoryError } from './errors.js';
import { makeCatalogStore, type CatalogClient } from './store.js';
import type { ICatalogRepository } from './types.js';

export class CatalogRepository extends Context.Tag('CatalogRepository')<
  CatalogRepository,
  ICatalogRepository
>() {}

export const CatalogRepositoryLive = Layer.effect(
  CatalogRepository,
  Effect.gen(function* () {
    const db = yield* PrismaService;
    return CatalogRepository.of({
      ...makeCatalogStore(db),
      transaction: (run) =>
        runInTransaction(
          (body) => db.$transaction(body),
          (tx: CatalogClient) => makeCatalogStore(tx),
          run,
          CatalogRepositoryError
        )
    });
  })
);
