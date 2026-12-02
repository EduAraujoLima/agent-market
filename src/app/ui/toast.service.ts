import { Injectable, signal } from '@angular/core';

export interface ToastAction {
  label: string;
  run: () => void;
}
export interface ToastMessage {
  id: number;
  message: string;
  action?: ToastAction;
}

const DURATION_MS = 4000;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly currentSig = signal<ToastMessage | null>(null);
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly current = this.currentSig.asReadonly();

  show(message: string, action?: ToastAction): void {
    clearTimeout(this.timer);
    const id = ++this.seq;
    this.currentSig.set({ id, message, ...(action ? { action } : {}) });
    this.timer = setTimeout(() => {
      if (this.currentSig()?.id === id) this.currentSig.set(null);
    }, DURATION_MS);
  }

  dismiss(): void {
    clearTimeout(this.timer);
    this.currentSig.set(null);
  }
}
