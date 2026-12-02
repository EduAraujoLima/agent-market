import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaService } from './platform/pwa.service';
import { ShoppingStore } from './state/shopping-store';
import { Toast } from './ui/toast';

@Component({
  imports: [RouterOutlet, Toast],
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly pwa = inject(PwaService);
  protected readonly store = inject(ShoppingStore);

  constructor() {
    this.pwa.init();
  }
}
