/** An expected failure of the traceability scripts: printed without a stack, exit code 1. */
export class TraceabilityError extends Error {
  override readonly name = 'TraceabilityError';
}
