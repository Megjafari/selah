import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Confirm } from '../layout/confirm';

export interface ApiKey {
  id: number;
  name: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  fullAccess: boolean;
}

// Keys for AI tools (such as Claude with Selah's MCP server). A key can read
// everything and add drawings to canvases; a full-access key can also change
// and delete. Never the account or keys. A key is shown once.
@Component({
  selector: 'app-api-keys',
  imports: [DatePipe],
  styleUrls: ['./profile.css', '../auth/auth-form.css'],
  template: `
    <div class="settings-card space-y-3">
      <div>
        <p class="font-semibold">Keys for AI tools</p>
        <p class="text-sm" style="color: var(--color-muted)">
          Let an AI tool such as Claude read your notes and boards and draw new maps on your
          canvases. With full access it can also write, change and delete notes, boards, drawings,
          highlights and plans. No key can touch your account. Changing your password removes all
          keys.
        </p>
      </div>

      @if (created(); as c) {
        <div class="space-y-2" role="status">
          <p class="text-sm font-semibold">
            Copy the key for “{{ c.name }}” now. It is not shown again.
          </p>
          <div class="flex gap-2">
            <input
              class="auth-input font-mono text-sm"
              readonly
              aria-label="New key"
              [value]="c.key"
              (focus)="$any($event.target).select()"
            />
            <button type="button" class="settings-button shrink-0" (click)="copy(c.key)">
              {{ copied() ? 'Copied' : 'Copy' }}
            </button>
          </div>
          <button type="button" class="settings-button" (click)="created.set(null)">Done</button>
        </div>
      }

      @if (keys().length > 0) {
        <ul class="space-y-2">
          @for (k of keys(); track k.id) {
            <li class="flex items-center justify-between gap-4">
              <div>
                <p>
                  {{ k.name }}
                  <span class="text-xs" style="color: var(--color-muted)">
                    · {{ k.fullAccess ? 'full access' : 'read and add' }}
                  </span>
                </p>
                <p class="text-xs" style="color: var(--color-muted)">
                  {{ expired(k) ? 'Expired' : 'Expires' }} {{ k.expiresAt | date: 'mediumDate' }}
                  ·
                  {{
                    k.lastUsedAt ? 'last used ' + (k.lastUsedAt | date: 'mediumDate') : 'never used'
                  }}
                </p>
              </div>
              <button
                type="button"
                class="settings-button settings-button-danger shrink-0"
                (click)="remove(k)"
              >
                Remove
              </button>
            </li>
          }
        </ul>
      }

      <form class="flex flex-wrap gap-2" novalidate (submit)="create($event)">
        <input
          class="auth-input"
          placeholder="Name, e.g. Claude Desktop"
          aria-label="Name for a new key"
          maxlength="50"
          [value]="name()"
          (input)="name.set($any($event.target).value)"
        />
        <select
          class="auth-input w-auto shrink-0"
          aria-label="How long the key lasts"
          (change)="days.set(+$any($event.target).value)"
        >
          @for (d of lifetimes; track d) {
            <option [value]="d" [selected]="d === days()">
              {{ d === 365 ? '1 year' : d + ' days' }}
            </option>
          }
        </select>
        <select
          class="auth-input w-auto shrink-0"
          aria-label="What the key may do"
          (change)="fullAccess.set($any($event.target).value === 'full')"
        >
          <option value="add" [selected]="!fullAccess()">Read and add</option>
          <option value="full" [selected]="fullAccess()">Full access</option>
        </select>
        <button
          type="submit"
          class="settings-button shrink-0"
          [disabled]="busy() || !name().trim()"
        >
          {{ busy() ? 'Making…' : 'Make key' }}
        </button>
      </form>

      @if (error()) {
        <p class="auth-error text-left" role="alert">{{ error() }}</p>
      }
    </div>
  `,
})
export class ApiKeys implements OnInit {
  private http = inject(HttpClient);
  private confirm = inject(Confirm);
  private base = `${environment.apiUrl}/api/apikeys`;

  keys = signal<ApiKey[]>([]);
  name = signal('');
  readonly lifetimes = [30, 90, 365];
  days = signal(90);
  fullAccess = signal(false);
  busy = signal(false);
  error = signal('');
  created = signal<(ApiKey & { key: string }) | null>(null);
  copied = signal(false);

  ngOnInit() {
    this.http.get<ApiKey[]>(this.base).subscribe({
      next: (keys) => this.keys.set(keys),
      error: () => this.error.set('Could not load your keys.'),
    });
  }

  create(event: Event) {
    event.preventDefault();
    const name = this.name().trim();
    if (!name || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.http
      .post<ApiKey & { key: string }>(this.base, {
        name,
        expiresInDays: this.days(),
        fullAccess: this.fullAccess(),
      })
      .subscribe({
        next: (created) => {
          const { key: _, ...listed } = created;
          this.keys.update((keys) => [...keys, { ...listed, lastUsedAt: null }]);
          this.created.set(created);
          this.copied.set(false);
          this.name.set('');
          this.busy.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.error.set(typeof err.error === 'string' ? err.error : 'Could not make the key.');
          this.busy.set(false);
        },
      });
  }

  expired(key: ApiKey): boolean {
    return new Date(key.expiresAt).getTime() <= Date.now();
  }

  async copy(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      this.copied.set(true);
    } catch {
      // The key stays in the box to copy by hand.
    }
  }

  async remove(key: ApiKey) {
    const ok = await this.confirm.ask({
      title: `Remove “${key.name}”?`,
      message: 'Tools using this key will stop working.',
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    this.http.delete(`${this.base}/${key.id}`).subscribe({
      next: () => {
        this.keys.update((keys) => keys.filter((k) => k.id !== key.id));
        if (this.created()?.id === key.id) this.created.set(null);
      },
      error: () => this.error.set('Could not remove the key.'),
    });
  }
}
