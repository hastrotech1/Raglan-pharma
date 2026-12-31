import type { RoleCode } from '@/src/types/domain';

export interface ScenarioStep {
  role: RoleCode;
  /** What the presenter does, as an instruction. */
  action: string;
  /** What the audience should notice. */
  outcome: string;
  path: string;
}

export interface Scenario {
  id: string;
  title: string;
  summary: string;
  steps: ScenarioStep[];
}
