import { SalaryPaycheck } from 'dutch-tax-income-calculator';

/**
 * Holiday allowance (vakantiebijslag), Wet minimumloon en minimumvakantiebijslag art. 15-17:
 * at least 8% of the gross wage, paid in June unless agreed otherwise. It is taxable wage.
 */
export const HOLIDAY_ALLOWANCE_RATE = 0.08;

export type Period = 'Year' | 'Month' | 'Week' | 'Day' | 'Hour';

export interface HolidayPayInput {
  income: number;
  startFrom: Period;
  year: number;
  hours: number;
  older: boolean;
  /** Entered income already contains the 8% holiday allowance (all-in salary). */
  allowanceIncluded: boolean;
  /** Holiday allowance is spread over the months instead of paid out once in June. */
  paidMonthly: boolean;
  ruling: { checked: boolean; choice: string };
}

/**
 * Wraps SalaryPaycheck so that the holiday allowance is always part of the yearly gross
 * and fully taxed, then splits gross and net into regular pay and holiday allowance.
 *
 * The library excludes the allowance from taxable income when `allowance: true` is passed
 * without an applicable 30% ruling, so we only use that flag when the ruling does apply.
 */
export function calculatePaycheck(input: HolidayPayInput): SalaryPaycheck {
  const factor = input.allowanceIncluded ? 1 : 1 + HOLIDAY_ALLOWANCE_RATE;
  const salary = {
    income: (input.income || 0) * factor,
    socialSecurity: true,
    older: input.older,
    hours: input.hours,
  };

  let paycheck: SalaryPaycheck | null = null;
  if (input.ruling.checked) {
    // The ruling is applied to the full gross including holiday allowance.
    paycheck = new SalaryPaycheck({ ...salary, allowance: true }, input.startFrom, input.year, input.ruling);
    if (!(paycheck.taxFreeYear > 0)) {
      paycheck = null; // ruling not applicable (income below threshold)
    }
  }
  if (!paycheck) {
    paycheck = new SalaryPaycheck({ ...salary, allowance: false }, input.startFrom, input.year, { checked: false });
  }

  const share = HOLIDAY_ALLOWANCE_RATE / (1 + HOLIDAY_ALLOWANCE_RATE);
  const round = (value: number) => Math.round(value * 100) / 100;

  const grossYear = paycheck.grossYear;
  const grossAllowance = round(grossYear * share);
  const netYear = round(paycheck.netYear);
  // Approximation: in practice the June payout is withheld at the special-payments rate
  // (bijzonder tarief), but over the year the allowance carries the same tax burden.
  const netAllowance = round(netYear * share);

  const grossPeriodBase = input.paidMonthly ? grossYear : grossYear - grossAllowance;
  const netPeriodBase = input.paidMonthly ? netYear : netYear - netAllowance;

  return {
    ...paycheck,
    grossYear,
    grossAllowance,
    grossMonth: SalaryPaycheck.getAmountMonth(grossPeriodBase),
    grossWeek: SalaryPaycheck.getAmountWeek(grossPeriodBase),
    grossDay: SalaryPaycheck.getAmountDay(grossPeriodBase),
    grossHour: SalaryPaycheck.getAmountHour(grossPeriodBase, input.hours),
    netYear,
    netAllowance,
    netMonth: SalaryPaycheck.getAmountMonth(netPeriodBase),
    netWeek: SalaryPaycheck.getAmountWeek(netPeriodBase),
    netDay: SalaryPaycheck.getAmountDay(netPeriodBase),
    netHour: SalaryPaycheck.getAmountHour(netPeriodBase, input.hours),
  };
}
