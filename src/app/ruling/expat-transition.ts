import { constants } from 'dutch-tax-income-calculator';

export const expatCohorts = [
  { value: 'pre2024', label: 'Used in the final 2023 payroll period' },
  { value: '2024', label: 'First used in 2024' },
  { value: '2025Plus', label: 'First used in 2025 or later' },
] as const;

export type ExpatCohort = (typeof expatCohorts)[number]['value'];
export type RulingChoice = 'normal' | 'young' | 'research';
type ExpatTransition = {
  standardRate: number;
  pre2024Rate: number;
  oldThreshold: Record<RulingChoice, number>;
};

// The transition metadata is absent on releases before the 2027 core.
export const expatTransitions = (
  constants as typeof constants & {
    rulingTransition?: Partial<Record<string, ExpatTransition>>;
  }
).rulingTransition;

export function parseExpatCohort(value: unknown): ExpatCohort | null {
  return expatCohorts.find((cohort) => cohort.value === value)?.value ?? null;
}
