import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../auth';
import { Logo } from '../../brand/logo';

@Component({
  selector: 'app-register',
  imports: [RouterLink, Logo],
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

  submit() {
    this.auth.register(this.email(), this.username(), this.password()).subscribe({
      next: () => this.router.navigate(['/']),
      error: () => this.error.set('Registration failed'),
    });
  }
}