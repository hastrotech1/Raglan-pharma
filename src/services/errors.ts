import type { ProblemDetailsError } from '@/src/types/domain';

/**
 * One error shape for every service, mock or real (RFC 9457 problem details, SAD section 6).
 * A future HTTP adapter maps a failed response body straight onto this class.
 */
export class ApiProblemError extends Error {
  public readonly problem: ProblemDetailsError;

  constructor(problem: ProblemDetailsError) {
    super(problem.detail);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Try again.'): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
