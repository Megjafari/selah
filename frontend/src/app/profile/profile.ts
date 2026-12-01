import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../auth/auth';
import { GoogleSignIn } from '../auth/google-sign-in';
import { authErrorMessage } from '../auth/auth-errors';
import { environment } from '../../environments/environment';
import { Account, AccountApi } from './account-api';
import { Theme, ThemePreference } from '../layout/theme';

@Component({
  selector: 'app-profile',
  imports: [RouterLink, GoogleSignIn],
  templateUrl: './profile.html',
  styleUrls: ['./profile.css', '../auth/auth-form.css'],
})
export class Profile implements OnInit {
  private auth = inject(Auth);
  private api = inject(AccountApi);
  private router = inject(Router);

  readonly googleEnabled = !!environment.googleClientId;

  protected theme = inject(Theme);

  readonly themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'System' },
  ];

  readonly categories = [
    { id: 'appearance', label: 'Appearance' },
    { id: 'reading', label: 'Reading' },
    { id: 'account', label: 'Account' },
    { id: 'danger', label: 'Delete account' },
  ];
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

  jumpTo(id: string) {
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  disconnectGoogle() {
    if (!confirm('Disconnect Google? You will log in with your username or email and password.')) {
      return;
    }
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
