import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth, hasSignedInBefore } from '../auth';
import { environment } from '../../../environments/environment';
import { Logo } from '../../brand/logo';
import { GoogleSignIn } from '../google-sign-in';
import { authErrorMessage } from '../auth-errors';

@Component({
  selector: 'app-login',
  imports: [RouterLink, Logo, GoogleSignIn],
  templateUrl: './login.html',
  styleUrl: '../auth-form.css',
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);

  readonly googleEnabled = !!environment.googleClientId;
  // Someone who has signed in on this browser before is welcomed back.
  readonly returning = hasSignedInBefore();

  username = signal('');
  password = signal('');
  showPassword = signal(false);
  busy = signal(false);
  error = signal('');

  submit(event: Event) {
    event.preventDefault();
    if (this.busy()) return;
    if (!this.username().trim() || !this.password()) {
      this.error.set('Enter your username or email and your password.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username().trim(), this.password()).subscribe({
      next: () => this.onSignedIn(),
      error: (err) => {
        this.busy.set(false);
        this.error.set(authErrorMessage(err, 'Wrong username, email or password.'));
      },
    });
  }

  onSignedIn() {
    this.router.navigate(['/']);
  }
}
