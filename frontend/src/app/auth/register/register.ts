import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../auth';
import { environment } from '../../../environments/environment';
import { Logo } from '../../brand/logo';
import { GoogleSignIn } from '../google-sign-in';

@Component({
  selector: 'app-register',
  imports: [RouterLink, Logo, GoogleSignIn],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private auth = inject(Auth);
  private router = inject(Router);

  email = signal('');
  username = signal('');
  password = signal('');
  error = signal('');
  readonly googleEnabled = !!environment.googleClientId;

  onGoogleSignedIn() {
    this.router.navigate(['/']);
  }

  submit() {
    this.auth.register(this.email(), this.username(), this.password()).subscribe({
      next: () => this.router.navigate(['/']),
      error: () => this.error.set('Registration failed'),
    });
  }
}