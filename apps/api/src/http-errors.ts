import { ORPCError } from '@orpc/server';
import { PicnicNotConnectedError, PicnicServiceError } from './services/picnic/errors.js';
import { PlanRecipeNotFoundError } from './services/plan/errors.js';
import { RuleViolationError } from './rule-violation.js';

// Service errors wrap repository errors, which wrap what was thrown: the rule violation sits
// somewhere along the `cause` chain.
const findInCauses = <T extends Error>(
  error: unknown,
  type: new (...args: never[]) => T
): T | undefined => {
  for (let current = error, depth = 0; current && depth < 8; depth++) {
    if (current instanceof type) return current;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
};

/**
 * Turns failures the caller can act on into the matching HTTP status. Anything else is returned
 * untouched, so oRPC answers it with a generic 500 and the details stay in the log.
 */
export const toOrpcError = <E>(error: E): E | ORPCError<string, undefined> => {
  if (error instanceof PlanRecipeNotFoundError)
    return new ORPCError('NOT_FOUND', { message: error.message });
  if (error instanceof PicnicNotConnectedError)
    return new ORPCError('PRECONDITION_FAILED', { message: error.message });
  if (error instanceof PicnicServiceError)
    return new ORPCError('BAD_GATEWAY', { message: error.message });
  const violation = findInCauses(error, RuleViolationError);
  if (violation) return new ORPCError('BAD_REQUEST', { message: violation.message });
  return error;
};

/**
 * Log line for a failed request. A rejected input carries the caller's data (e.g. a Picnic
 * password) in its cause, so only the code, message and the failing field paths are logged.
 */
export const describeErrorForLog = (error: unknown): string => {
  if (error instanceof ORPCError) {
    const issues = (error.data as { issues?: Array<{ path?: unknown[] }> } | undefined)?.issues;
    const fields = issues?.map((issue) => (issue.path ?? []).join('.')).filter(Boolean);
    return `${error.code} ${error.message}${fields?.length ? ` (fields: ${fields.join(', ')})` : ''}`;
  }
  return error instanceof Error ? (error.stack ?? error.message) : String(error);
};
