/** A request the household's data forbids; its message is written for the person using the app. */
export class RuleViolationError extends Error {
  override readonly name = 'RuleViolationError';
}
