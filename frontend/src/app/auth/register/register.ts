import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../auth';
import { environment } from '../../../environments/environment';
import { Logo } from '../../brand/logo';
import { GoogleSignIn } from '../google-sign-in';
import { authErrorMessage } from '../auth-errors';

type Field = 'email' | 'username' | 'password';

@Component({
  selector: 'app-register',
  imports: [RouterLink, Logo, GoogleSignIn],
  templateUrl: './register.html',
  styleUrl: '../auth-form.css',
})
export class Register {
  private auth = inject(Auth);
  private router = inject(Router);

  readonly googleEnabled = !!environment.googleClientId;

  email = signal('');
  username = signal('');
  password = signal('');
  showPassword = signal(false);
  busy = signal(false);
  error = signal('');
  fieldError = signal<Field | null>(null);

  submit(event: Event) {
    event.preventDefault();
    if (this.busy()) return;

    const problem = this.check();
    if (problem) {
      this.fieldError.set(problem.field);
      this.error.set(problem.message);
      return;
    }

    this.busy.set(true);
    this.error.set('');
    this.fieldError.set(null);
    this.auth.register(this.email().trim(), this.username().trim(), this.password()).subscribe({
      next: () => this.onSignedIn(),
      error: (err) => {
        this.busy.set(false);
        const message = authErrorMessage(err, "Couldn't create the account. Try again.");
        this.error.set(message);
        this.fieldError.set(
          /email/i.test(message) ? 'email' : /username/i.test(message) ? 'username' : null,
        );
      },
    });
  }

  onSignedIn() {
    this.router.navigate(['/']);
  }

  private check(): { field: Field; message: string } | null {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email().trim())) {
      return { field: 'email', message: 'Enter a valid email address.' };
    }
    if (this.username().trim().length < 3) {
      return { field: 'username', message: 'Choose a username of at least 3 characters.' };
    }
    if (this.password().length < 8) {
      return { field: 'password', message: 'Use at least 8 characters for your password.' };
    }
    return null;
  }
}
