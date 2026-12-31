import { accountHold } from '@/src/mock/scenarios/account-hold';
import { existingClient } from '@/src/mock/scenarios/existing-client';
import { newClient } from '@/src/mock/scenarios/new-client';
import { rejectedCredit } from '@/src/mock/scenarios/rejected-credit';
import { warehouseRepick } from '@/src/mock/scenarios/warehouse-repick';
import type { Scenario } from '@/src/mock/scenarios/types';

export type { Scenario, ScenarioStep } from '@/src/mock/scenarios/types';
export const SCENARIOS: Scenario[] = [existingClient, newClient, rejectedCredit, warehouseRepick, accountHold];
