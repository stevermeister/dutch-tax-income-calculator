import { SalaryPaycheck } from 'dutch-tax-income-calculator';
import { calculatePaycheck, type HolidayPayInput } from './holiday-pay';

describe('calculatePaycheck (holiday allowance)', () => {
  const base: HolidayPayInput = {
    income: 5000,
    startFrom: 'Month',
    year: 2026,
    hours: 40,
    older: false,
    allowanceIncluded: false,
    paidMonthly: false,
    ruling: { checked: false, choice: 'normal' },
  };

  const plainNetYear = (grossYear: number) =>
    new SalaryPaycheck(
      { income: grossYear, allowance: false, socialSecurity: true, older: false, hours: 40 },
      'Year',
      2026,
      { checked: false }
    ).netYear;

  it('adds 8% holiday allowance on top of a salary that excludes it', () => {
    const p = calculatePaycheck(base);
    expect(p.grossYear).toBeCloseTo(64800, 2);
    expect(p.grossAllowance).toBeCloseTo(4800, 2);
    expect(p.grossMonth).toBeCloseTo(5000, 2);
  });

  it('taxes the holiday allowance as regular wage', () => {
    const p = calculatePaycheck(base);
    expect(p.taxableYear).toBeCloseTo(64800, 2);
    expect(p.netYear).toBeCloseTo(plainNetYear(64800), 2);
  });

  it('splits net into regular monthly pay and a June payout', () => {
    const p = calculatePaycheck(base);
    expect(p.netAllowance).toBeCloseTo(p.netYear * 0.08 / 1.08, 1);
    expect(p.netMonth * 12 + p.netAllowance).toBeCloseTo(p.netYear, 1);
  });

  it('spreads the allowance over the months when paid monthly', () => {
    const p = calculatePaycheck({ ...base, paidMonthly: true });
    expect(p.grossMonth).toBeCloseTo(5400, 2);
    expect(p.netMonth).toBeCloseTo(p.netYear / 12, 1);
  });

  it('does not add 8% when the entered salary already includes it', () => {
    const p = calculatePaycheck({ ...base, income: 60000, startFrom: 'Year', allowanceIncluded: true });
    expect(p.grossYear).toBeCloseTo(60000, 2);
    expect(p.grossAllowance).toBeCloseTo(4444.44, 2);
    expect(p.taxableYear).toBeCloseTo(60000, 2);
    expect(p.netYear).toBeCloseTo(plainNetYear(60000), 2);
  });

  it('converts hourly input before adding the allowance', () => {
    const p = calculatePaycheck({ ...base, income: 30, startFrom: 'Hour' });
    expect(p.grossYear).toBeCloseTo(30 * 52 * 40 * 1.08, 2);
    expect(p.grossHour).toBeCloseTo(30, 2);
  });

  it('applies the 30% ruling to the gross including holiday allowance', () => {
    const excluded = calculatePaycheck({ ...base, ruling: { checked: true, choice: 'normal' } });
    const included = calculatePaycheck({
      ...base,
      income: 64800,
      startFrom: 'Year',
      allowanceIncluded: true,
      ruling: { checked: true, choice: 'normal' },
    });
    expect(excluded.grossYear).toBeCloseTo(64800, 2);
    expect(excluded.taxFreeYear).toBeGreaterThan(0);
    expect(excluded.taxableYear).toBeCloseTo(64800 - excluded.taxFreeYear, 2);
    expect(included.netYear).toBeCloseTo(excluded.netYear, 2);
  });

  it('falls back to regular taxation when the ruling threshold is not met', () => {
    const p = calculatePaycheck({ ...base, income: 2000, ruling: { checked: true, choice: 'normal' } });
    expect(p.taxFreeYear).toBe(0);
    expect(p.taxableYear).toBeCloseTo(25920, 2);
    expect(p.grossAllowance).toBeCloseTo(1920, 2);
  });
});
