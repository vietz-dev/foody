import { ORPCError } from '@orpc/server';
import { describe, expect, it } from 'vitest';
import { describeErrorForLog, toOrpcError } from './http-errors.js';
import { RuleViolationError } from './rule-violation.js';
import { PicnicNotConnectedError, PicnicServiceError } from './services/picnic/errors.js';
import { CatalogServiceError } from './services/catalog/errors.js';
import { PlanRecipeNotFoundError } from './services/plan/errors.js';

const codeOf = (error: unknown) => (error instanceof ORPCError ? error.code : null);

describe('toOrpcError', () => {
  it('answers domain failures with the status the caller can act on', () => {
    expect(codeOf(toOrpcError(new PlanRecipeNotFoundError({ message: 'x' })))).toBe('NOT_FOUND');
    expect(codeOf(toOrpcError(new PicnicNotConnectedError({ message: 'x' })))).toBe(
      'PRECONDITION_FAILED'
    );
    expect(codeOf(toOrpcError(new PicnicServiceError({ message: 'x', cause: 1 })))).toBe(
      'BAD_GATEWAY'
    );
  });

  it('keeps the user-facing message of a rule violation wrapped in service errors', () => {
    const violation = new RuleViolationError('Bitte einen Namen eingeben.');
    const wrapped = new CatalogServiceError({
      message: violation.message,
      cause: { message: violation.message, cause: violation }
    });
    const mapped = toOrpcError(wrapped);
    expect(codeOf(mapped)).toBe('BAD_REQUEST');
    expect((mapped as ORPCError<string, unknown>).message).toBe('Bitte einen Namen eingeben.');
  });

  it('leaves unexpected failures untouched so they stay a generic 500', () => {
    const failure = new CatalogServiceError({ message: 'connection refused', cause: null });
    expect(toOrpcError(failure)).toBe(failure);
  });
});

describe('describeErrorForLog', () => {
  it('never logs the submitted input of a rejected request', () => {
    const rejected = new ORPCError('BAD_REQUEST', {
      message: 'Input validation failed',
      data: { issues: [{ path: ['email'], message: 'Invalid email address' }] },
      cause: Object.assign(new Error('Input validation failed'), {
        data: { email: 'max@gmail', password: 'GEHEIMES-PASSWORT' }
      })
    });
    const line = describeErrorForLog(rejected);
    expect(line).toBe('BAD_REQUEST Input validation failed (fields: email)');
    expect(line).not.toContain('GEHEIMES-PASSWORT');
  });
});
