import { ApiProblemError } from '@/src/services/errors';
import type { ProblemDetailsError } from '@/src/types/domain';

let outage = false;
let latencyMs = 160;

/** Demo control: while on, every mock request fails the way an unreachable API would. */
export function setSimulatedOutage(on: boolean): void {
  outage = on;
}

export function setMockLatency(ms: number): void {
  latencyMs = ms;
}

export function problem(
  status: number,
  code: string,
  title: string,
  detail: string,
  extra: Pick<ProblemDetailsError, 'rule' | 'errors'> = {},
): ApiProblemError {
  return new ApiProblemError({
    type: `https://raglan-oms.example/problems/${code.toLowerCase().replace(/_/g, '-')}`,
    title,
    status,
    code,
    detail,
    correlationId: `demo-${code.toLowerCase()}`,
    ...extra,
  });
}

/** Stands in for the network: waits, then fails if an outage is being simulated. */
export async function request(): Promise<void> {
  if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
  if (outage) {
    throw problem(
      503,
      'SERVICE_UNAVAILABLE',
      'Service unavailable (simulated)',
      'The demo outage switch is on, so this request failed. Turn it off in Demo controls, then try again.',
    );
  }
}

/**
 * Returns the service with every result copied, as a network response would be. Screens can
 * never change the mock dataset by editing what they were given.
 */
export function asRemote<T extends object>(service: T): T {
  return new Proxy(service, {
    get(target, property, receiver) {
      const member: unknown = Reflect.get(target, property, receiver);
      if (typeof member !== 'function') return member;
      return async (...args: unknown[]) => structuredClone(await Reflect.apply(member, target, args));
    },
  });
}
