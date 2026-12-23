import { Component, Input } from '@angular/core';
import { constants } from 'dutch-tax-income-calculator';
import { expatTransitions } from './expat-transition';

@Component({
    selector: 'app-ruling',
    templateUrl: './ruling.component.html',
    standalone: false
})
export class RulingComponent {

  @Input() year!: number;
  readonly ruling = constants.rulingThreshold;
  get transition() {
    return expatTransitions?.[this.year];
  }

}
