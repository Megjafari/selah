import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Auth } from '../auth/auth';
import { GoogleSignIn } from '../auth/google-sign-in';
import { authErrorMessage } from '../auth/auth-errors';
import { environment } from '../../environments/environment';
import { Account, AccountApi } from './account-api';
import { Theme, ThemePreference } from '../layout/theme';
import { Confirm } from '../layout/confirm';
import { ApiKeys } from './api-keys';

type Section = 'appearance' | 'reading' | 'account' | 'ai' | 'danger';

@Component({
  selector: 'app-profile',
  imports: [RouterLink, GoogleSignIn, ApiKeys],
  templateUrl: './profile.html',
  styleUrls: ['./profile.css', '../auth/auth-form.css'],
})
export class Profile implements OnInit {
  private confirm = inject(Confirm);
  private auth = inject(Auth);
  private api = inject(AccountApi);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly googleEnabled = !!environment.googleClientId;

  protected theme = inject(Theme);

  readonly themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'System' },
  ];

  readonly categories: { id: Section; label: string; icon: string }[] = [
    {
      id: 'appearance',
      label: 'Appearance',
      icon: 'M12 3a9 9 0 1 0 0 18 2 2 0 0 0 2-2 2 2 0 0 1 2-2h1a4 4 0 0 0 4-4 9 9 0 0 0-9-10zM7.5 11h.01M10.5 7h.01M15.5 8h.01',
    },
    {
      id: 'reading',
      label: 'Reading',
      icon: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5zM4 21.5V5.5',
    },
    {
      id: 'account',
      label: 'Account',
      icon: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
    },
    {
      id: 'ai',
      label: 'AI tools',
      icon: 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 10v4M8 21l4-7 4 7M5 14h14',
    },
    {
      id: 'danger',
      label: 'Delete account',
      icon: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',
    },
  ];

  // The open category, kept in the address (?section=account) so the back
  // button and links work.
  private sectionParam = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('section'))), {
    initialValue: null,
  });
  section = computed<Section>(() => {
    const value = this.sectionParam();
    return this.categories.some((c) => c.id === value) ? (value as Section) : 'appearance';
  });
  account = signal<Account | null>(null);
  loadError = signal('');

  // Password
  editingPassword = signal(false);
  currentPassword = signal('');
  newPassword = signal('');
  repeatPassword = signal('');
  passwordBusy = signal(false);
  passwordError = signal('');
  passwordDone = signal('');

  // Google
  googleBusy = signal(false);
  googleError = signal('');

  // Delete
  deleting = signal(false);
  deleteConfirm = signal('');
  deleteBusy = signal(false);
  deleteError = signal('');

  canDelete = computed(() => this.deleteConfirm().trim().length > 0 && !this.deleteBusy());

  ngOnInit() {
    this.api.get().subscribe({
      next: (account) => this.account.set(account),
      error: () => this.loadError.set("Couldn't load your account."),
    });
  }

  open(section: Section) {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { section: section === 'appearance' ? null : section },
      replaceUrl: true,
    });
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  // ---- Password ----

  startPassword() {
    this.editingPassword.set(true);
    this.passwordError.set('');
    this.passwordDone.set('');
  }

  cancelPassword() {
    this.editingPassword.set(false);
    this.currentPassword.set('');
    this.newPassword.set('');
    this.repeatPassword.set('');
    this.passwordError.set('');
  }

  savePassword(event: Event) {
    event.preventDefault();
    const account = this.account();
    if (!account || this.passwordBusy()) return;

    if (account.hasPassword && !this.currentPassword()) {
      this.passwordError.set('Enter your current password.');
      return;
    }
    if (this.newPassword().length < 8) {
      this.passwordError.set('Use at least 8 characters for your new password.');
      return;
    }
    if (this.newPassword() !== this.repeatPassword()) {
      this.passwordError.set("The new passwords don't match.");
      return;
    }

    this.passwordBusy.set(true);
    this.passwordError.set('');
    const firstPassword = !account.hasPassword;
    this.api
      .changePassword(account.hasPassword ? this.currentPassword() : null, this.newPassword())
      .subscribe({
        next: () => {
          this.passwordBusy.set(false);
          this.cancelPassword();
          this.account.set({ ...account, hasPassword: true });
          this.passwordDone.set(
            firstPassword
              ? 'Password set. You can now log in with it too.'
              : 'Password changed. Other devices have been signed out.',
          );
        },
        error: (err) => {
          this.passwordBusy.set(false);
          this.passwordError.set(authErrorMessage(err, "Couldn't change the password."));
        },
      });
  }

  // ---- Google ----

  connectGoogle(idToken: string) {
    this.googleBusy.set(true);
    this.googleError.set('');
    this.api.linkGoogle(idToken).subscribe({
      next: (account) => {
        this.googleBusy.set(false);
        this.account.set(account);
      },
      error: (err) => {
        this.googleBusy.set(false);
        this.googleError.set(authErrorMessage(err, "Couldn't connect Google."));
      },
    });
  }

  async disconnectGoogle() {
    const ok = await this.confirm.ask({
      title: 'Disconnect Google?',
      message: 'You will log in with your username or email and password instead.',
      confirmLabel: 'Disconnect',
    });
    if (!ok) return;
    this.googleBusy.set(true);
    this.googleError.set('');
    this.api.unlinkGoogle().subscribe({
      next: (account) => {
        this.googleBusy.set(false);
        this.account.set(account);
      },
      error: (err) => {
        this.googleBusy.set(false);
        this.googleError.set(authErrorMessage(err, "Couldn't disconnect Google."));
      },
    });
  }

  // ---- Delete ----

  deleteAccount(event: Event) {
    event.preventDefault();
    const account = this.account();
    if (!account || !this.canDelete()) return;

    this.deleteBusy.set(true);
    this.deleteError.set('');
    const confirmWith = account.hasPassword
      ? { password: this.deleteConfirm() }
      : { confirmUsername: this.deleteConfirm().trim() };
    this.api.delete(confirmWith).subscribe({
      next: () => {
        this.auth.logout();
        this.router.navigate(['/register']);
      },
      error: (err) => {
        this.deleteBusy.set(false);
        this.deleteError.set(authErrorMessage(err, "Couldn't delete the account."));
      },
    });
  }
}
