import { Component, OnInit, AfterViewChecked, OnDestroy } from '@angular/core';
import { trigger, transition, style, animate } from '@angular/animations';
import { FormControl } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { constants, SalaryPaycheck } from 'dutch-tax-income-calculator';
import { fromEvent, interval, merge, Subject } from 'rxjs';
import { debounceTime, filter, takeUntil } from 'rxjs/operators';
import { CookieService } from 'ngx-cookie-service';
import { SwUpdate } from '@angular/service-worker';
import { environment } from '../environments/environment';
import {
  expatCohorts,
  expatTransitions,
  parseExpatCohort,
  type ExpatCohort,
  type RulingChoice,
} from './ruling/expat-transition';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styles: [`
    .output-results-table {
      width: 600px;
    }

    .partner-cta-content {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .partner-label {
      display: inline-block;
      margin-bottom: 6px;
      padding: 1px 6px;
      border: 1px solid #9e9e9e;
      border-radius: 4px;
      color: #757575;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .partner-cta-text {
      margin: 0;
    }
    .partner-cta-content a {
      white-space: nowrap;
      flex-shrink: 0;
    }
    
    @media (max-width: 600px) {
      :host ::ng-deep .mdc-data-table__cell {
        padding: 0 10px;
      }
    }
    
    @media (max-width: 960px) {
      :host ::ng-deep table {
        table-layout: fixed;
      }
      :host ::ng-deep td.mat-mdc-cell {
        word-break: break-word;
        white-space: normal;
      }
      :host ::ng-deep td.mat-mdc-cell.report-value {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 100%;
      }
      .support-message {
        display: none !important;
      }
      .output-results-table {
        width: 100% !important;
      }

      .results-container {
        flex-direction: column;
      }

      .partner-cta-content {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `],
    animations: [
        trigger('fadeInOut', [
            transition(':enter', [
                style({ opacity: 0 }),
                animate('300ms ease-in', style({ opacity: 1 }))
            ])
        ])
    ],
    standalone: false
})
export class AppComponent implements OnInit, AfterViewChecked, OnDestroy {
  showDonateButton = false;
  readonly showPartnerCta = environment.showPartnerCta;
  readonly partnerCtaUrl = environment.partnerCtaUrl;
  totalCalculations = 0;
  private calculationSubject = new Subject<void>();
  private destroy$ = new Subject<void>();
  private meaningfulCalculations = 0;
  private readonly CALCULATION_DEBOUNCE_TIME = 2000; // 2 seconds
  private readonly CALCULATIONS_BEFORE_DONATE = 2;
  readonly MINUTES_PER_CALCULATION = 23; // estimated minutes saved per calculation
  title = 'dutch-tax-income-calculator';
  selectedYear = new FormControl(constants.currentYear.toString());
  readonly currentYear = constants.currentYear;
  readonly years = [...constants.years].reverse().map((year) => year.toString());
  readonly expatCohorts = expatCohorts;
  hoursAmount = new FormControl(constants.defaultWorkingHours);
  income = new FormControl(60000);
  startFrom = new FormControl<'Year' | 'Month' | 'Week' | 'Day' | 'Hour'> ('Year');
  ruling = new FormControl(false);
  rulingChoice = new FormControl<RulingChoice>('normal', { nonNullable: true });
  rulingCohort = new FormControl<ExpatCohort | null>(null);
  allowance = new FormControl(false);
  holidayPayoutMay = new FormControl(false);
  older = new FormControl(false);
  paycheck!: any;

  extraOptions = [
    {
      name: 'grossAllowance',
      sign: '',
      title: 'Year Gross Holiday Allowance',
      label: 'Gross Holiday Allowance per year',
      checked: false,
    },
    {
      name: 'grossYear',
      sign: '',
      title: 'Year Gross Income',
      label: 'Annual Gross Income',
      checked: false,
    },
    {
      name: 'grossYearPlusAllowance',
      sign: '',
      title: 'Year Gross Income + Holiday Allowance',
      label: 'Annual gross income including holiday allowance',
      checked: false,
    },
    {
      name: 'grossMonth',
      sign: '',
      title: 'Month Gross Income',
      label: 'Monthly Gross Income',
      checked: false,
    },
    {
      name: 'grossWeek',
      sign: '',
      title: 'Week Gross Income',
      label: 'Gross Income per week',
      checked: false,
    },
    {
      name: 'grossDay',
      sign: '',
      title: 'Day Gross Income',
      label: 'Gross Income per day',
      checked: false,
    },
    {
      name: 'grossHour',
      sign: '',
      title: 'Hour Gross Income',
      label: 'Gross Income per hour',
      checked: false,
    },
    {
      name: 'taxFreeYear',
      sign: '-',
      title: 'Tax Free Income',
      label: 'Amount of income that goes tax free',
      checked: false,
    },
    {
      name: 'taxFree',
      sign: '',
      title: 'Ruling Real Percentage',
      label: 'Absolute Percentage calculated from ruling income and non ruling',
      checked: false,
    },
    {
      name: 'taxableYear',
      sign: '',
      title: 'Taxable Income',
      label: 'Taxable Income Amount',
      checked: true,
    },
    {
      name: 'payrollTax',
      sign: '',
      title: 'Payroll Tax',
      label:
        'Payroll tax is tax imposed on employers or employees, and is calculated as a percentage of the salary that employer pay their staff',
      checked: true,
    },
    {
      name: 'socialTax',
      sign: '',
      title: 'Social Security Tax',
      label:
        'Social Security tax is the tax levied on both employers and employees to fund the Social Security program',
      checked: true,
    },
    {
      name: 'generalCredit',
      sign: '+',
      title: 'General Tax Credit',
      label:
        'General tax credit (algemene heffingskorting) that everyone is entitled',
      checked: true,
    },
    {
      name: 'labourCredit',
      sign: '+',
      title: 'Labour Tax Credit',
      label:
        'Labour tax credit (arbeidskorting) that is given to those that are still in the labour force',
      checked: true,
    },
    {
      name: 'incomeTax',
      sign: '-',
      title: 'Total Income Tax',
      label: 'Total Amount of Taxes',
      checked: false,
    },
    {
      name: 'incomeTaxMonth',
      sign: '-',
      title: 'Month Total Income Tax',
      label: 'Total Amount of Taxes per Month',
      checked: false,
    },
    {
      name: 'netAllowance',
      sign: '',
      title: 'Year Net Holiday Allowance',
      label: 'Year Net Holiday Allowance',
      checked: false,
    },
    {
      name: 'netYear',
      sign: '',
      title: 'Year Net Income',
      label: 'Annual Net Income',
      checked: true,
    },
    {
      name: 'netMonth',
      sign: '',
      title: 'Month Net Income',
      label: 'Monthly Net Income',
      checked: true,
    },
    {
      name: 'netWeek',
      sign: '',
      title: 'Week Net Income',
      label: 'Weekly Net Income',
      checked: false,
    },
    {
      name: 'netDay',
      sign: '',
      title: 'Day Net Income',
      label: 'Daily Net Income',
      checked: false,
    },
    {
      name: 'netHour',
      sign: '',
      title: 'Hour Net Income',
      label: 'Hourly Net Income',
      checked: false,
    },
  ];

  dataSource!: { name: string; value: number }[];
  displayedColumns: string[] = ['name', 'value'];
  
  tooltipCell: string | null = null;
  tooltipPosition: { x: number; y: number } | null = null;
  tooltipValue: string = '';
  
  cellsWithOverflow: Set<string> = new Set();

  screenWidth: number;

  get usesExpatTransition(): boolean {
    return !!expatTransitions?.[this.selectedYear.value ?? String(this.currentYear)];
  }

  get requiresRulingCohort(): boolean {
    return this.ruling.value === true && this.usesExpatTransition;
  }

  get missingRulingCohort(): boolean {
    return this.requiresRulingCohort && this.rulingCohort.value === null;
  }

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private cookieService: CookieService,
    private swUpdate: SwUpdate
  ) {
    // set screenWidth on page load
    this.screenWidth = window.innerWidth;
    window.onresize = () => {
      // set screenWidth on screen size change
      this.screenWidth = window.innerWidth;
    };
    
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(queryParams => {
      const silent = { emitEvent: false };
      if (queryParams['income']) this.income.setValue(Number(queryParams['income']), silent);
      if (queryParams['startFrom']) this.startFrom.setValue(queryParams['startFrom'], silent);
      const year = queryParams['selectedYear'];
      this.selectedYear.setValue(this.years.includes(year) ? year : String(this.currentYear), silent);
      if (queryParams['older']) this.older.setValue(queryParams['older'] === 'true', silent);
      if (queryParams['allowance']) this.allowance.setValue(queryParams['allowance'] === 'true', silent);
      if (queryParams['hoursAmount']) this.hoursAmount.setValue(Number(queryParams['hoursAmount']), silent);
      this.ruling.setValue(queryParams['ruling'] === 'true', silent);
      const choice = queryParams['rulingChoice'];
      this.rulingChoice.setValue(choice === 'young' || choice === 'research' ? choice : 'normal', silent);
      this.rulingCohort.setValue(parseExpatCohort(queryParams['rulingCohort']), silent);
      if (queryParams['holidayPayoutMay']) this.holidayPayoutMay.setValue(queryParams['holidayPayoutMay'] === 'true', silent);
      this.recalculate();
    });


    merge(
      this.income.valueChanges,
      this.startFrom.valueChanges,
      this.selectedYear.valueChanges,
      this.older.valueChanges,
      this.allowance.valueChanges,
      this.holidayPayoutMay.valueChanges,
      this.hoursAmount.valueChanges,
      this.rulingChoice.valueChanges,
      this.rulingCohort.valueChanges,
      this.ruling.valueChanges
    ).pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateRouter();
      this.recalculate();
    });
  }

  ngOnInit(): void {
    this.recalculate();

    // Load total calculations from cookie
    const savedCalculations = this.cookieService.get('totalCalculations');
    this.totalCalculations = savedCalculations ? parseInt(savedCalculations, 10) : 0;

    // Setup calculation tracking
    this.calculationSubject.pipe(
      debounceTime(this.CALCULATION_DEBOUNCE_TIME),  // Wait for user to stop making changes
    ).subscribe(() => {
      this.meaningfulCalculations++;
      if (this.meaningfulCalculations >= this.CALCULATIONS_BEFORE_DONATE) {
        this.showDonateButton = true;
        // Increment and save total calculations
        this.totalCalculations++;
        this.cookieService.set('totalCalculations', this.totalCalculations.toString(), 365); // store for 1 year
      }
    });

    if (this.swUpdate.isEnabled) {
      // Activate new version as soon as it's ready, then reload
      this.swUpdate.versionUpdates.pipe(
        filter(evt => evt.type === 'VERSION_READY'),
        takeUntil(this.destroy$)
      ).subscribe(() => {
        this.swUpdate.activateUpdate().then(() => document.location.reload());
      });

      // Check on tab becoming visible (catches returning users with stale SW)
      fromEvent(document, 'visibilitychange').pipe(
        filter(() => document.visibilityState === 'visible'),
        takeUntil(this.destroy$)
      ).subscribe(() => this.swUpdate.checkForUpdate());

      // Periodic check every 6 hours for long-running tabs
      interval(6 * 60 * 60 * 1000).pipe(
        takeUntil(this.destroy$)
      ).subscribe(() => this.swUpdate.checkForUpdate());
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }


  ngAfterViewChecked(): void {
    const isMobile = this.screenWidth <= 600;
    const hasData = this.dataSource && this.dataSource.length > 0;
    
    if (!isMobile || !hasData) {
      return;
    }

    requestAnimationFrame(() => {
      this.dataSource.forEach(element => {
        const cellSelector = `td.report-value[data-cell-id="${element.name}"]`;
        const cell = document.querySelector(cellSelector) as HTMLElement;
        
        if (cell) {
          const hasOverflow = cell.scrollWidth > cell.clientWidth;
          if (hasOverflow) {
            this.cellsWithOverflow.add(element.name);
          } else {
            this.cellsWithOverflow.delete(element.name);
          }
        }
      });
    });
  }

  recalculate(): void {
    if (this.missingRulingCohort) {
      this.paycheck = undefined;
      this.dataSource = [];
      this.cellsWithOverflow.clear();
      this.hideTooltip();
      return;
    }
    this.calculationSubject.next();
    const salary = {
      income: this.income.getRawValue() ?? 0,
      allowance: this.allowance.getRawValue() ?? false,
      socialSecurity: true,
      older: this.older.getRawValue() ?? false,
      hours: this.hoursAmount.getRawValue() ?? 0,
    };
    this.paycheck = new SalaryPaycheck(
      salary,
      this.startFrom.getRawValue()!,
      +(this.selectedYear.getRawValue() ?? constants.currentYear),
      {
        checked: this.ruling.getRawValue() ?? false,
        choice: this.rulingChoice.getRawValue(),
        ...(this.requiresRulingCohort && this.rulingCohort.value
          ? { cohort: this.rulingCohort.value }
          : {}),
      }
    );

    const mayPayout = this.holidayPayoutMay.getRawValue() && this.allowance.getRawValue();
    const netAllowance = this.paycheck.netAllowance || 0;

    this.dataSource = this.extraOptions
      .filter((option) => option.checked)
      .map((option) => {
        let value =
          option.name === 'grossYearPlusAllowance'
            ? this.paycheck.grossYear + (this.paycheck.grossAllowance || 0)
            : this.paycheck[option.name];

        // When May payout is selected, exclude holiday from period amounts
        if (mayPayout && netAllowance > 0) {
          const netYearWithoutHoliday = this.paycheck.netYear - netAllowance;
          switch (option.name) {
            case 'netMonth':
              value = netYearWithoutHoliday / 12;
              break;
            case 'netWeek':
              value = netYearWithoutHoliday / 52;
              break;
            case 'netDay':
              value = netYearWithoutHoliday / 255;
              break;
            case 'netHour':
              value = netYearWithoutHoliday / (52 * (this.hoursAmount.getRawValue() || 40));
              break;
          }
        }

        return { name: option.title, value };
      });
    

    this.cellsWithOverflow.clear();
  }


  showTooltip(cellId: string, element: { name: string; value: number }, event: MouseEvent): void {
    const isMobile = this.screenWidth <= 600;
    if (!isMobile) {
      return;
    }

    const cell = event.currentTarget as HTMLElement;
    const hasOverflow = cell.scrollWidth > cell.clientWidth;
    
    if (!hasOverflow) {
      return;
    }

    // Toggle: if tooltip is already showing for this cell, hide it
    if (this.tooltipCell === cellId) {
      this.hideTooltip();
      return;
    }

    // Show tooltip with formatted value
    this.tooltipCell = cellId;
    this.tooltipValue = this.formatValueForTooltip(element);
    
    // Position tooltip above the cell, centered
    const cellRect = cell.getBoundingClientRect();
    this.tooltipPosition = {
      x: cellRect.left + cellRect.width / 2,
      y: cellRect.top - 10
    };
  }

  private formatValueForTooltip(element: { name: string; value: number }): string {
    if (element.name === 'Ruling Real Percentage') {
      return `${element.value} %`;
    }
    
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2
    }).format(element.value);
  }


  hideTooltip(): void {
    this.tooltipCell = null;
    this.tooltipPosition = null;
    this.tooltipValue = '';
  }

  updateRouter() {
    const raw: Record<string, unknown> = {
      income: this.income.getRawValue(),
      startFrom: this.startFrom.getRawValue(),
      selectedYear: this.selectedYear.getRawValue(),
      older: this.older.getRawValue(),
      allowance: this.allowance.getRawValue(),
      socialSecurity: true,
      hoursAmount: this.hoursAmount.getRawValue(),
      ruling: this.ruling.getRawValue(),
      rulingChoice: this.ruling.value ? this.rulingChoice.value : null,
      rulingCohort: this.requiresRulingCohort ? this.rulingCohort.value : null,
      holidayPayoutMay: this.holidayPayoutMay.getRawValue(),
    };

    // Map invalid values to null so Angular Router removes them from the URL.
    // Filtering them out entirely would leave stale values in the URL when
    // using queryParamsHandling: 'merge'.
    const params = Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [
        k,
        v === null || v === undefined || v === '' || Number.isNaN(v) ? null : v,
      ])
    );

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
