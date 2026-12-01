import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Login } from './login';
import { environment } from '../../../environments/environment';

describe('Login', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create() {
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    const form = (fixture.nativeElement as HTMLElement).querySelector('form')!;
    return { fixture, login: fixture.componentInstance, form };
  }

  it('signs in when the form is submitted (Enter works), with a trimmed name', () => {
    const { login, form } = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    login.username.set('  anna@example.com ');
    login.password.set('secret-pass');

    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(login.busy()).toBe(true);
    // A second submit while waiting sends nothing more.
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    const req = http.expectOne(`${environment.apiUrl}/api/auth/login`);
    expect(req.request.body).toEqual({ username: 'anna@example.com', password: 'secret-pass' });
    req.flush({ accessToken: 'a', refreshToken: 'r' });
    expect(navigate).toHaveBeenCalledWith(['/']);
  });

  it('asks for both fields before sending anything', () => {
    const { login, form } = create();
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(login.error()).toContain('Enter your username');
  });

  it('explains wrong credentials and too many attempts', () => {
    const { login, form } = create();
    login.username.set('anna');
    login.password.set('nope');

    form.dispatchEvent(new Event('submit', { cancelable: true }));
    http
      .expectOne(`${environment.apiUrl}/api/auth/login`)
      .flush('Invalid username or password.', { status: 401, statusText: 'Unauthorized' });
    expect(login.error()).toBe('Wrong username, email or password.');
    expect(login.busy()).toBe(false);

    form.dispatchEvent(new Event('submit', { cancelable: true }));
    http
      .expectOne(`${environment.apiUrl}/api/auth/login`)
      .flush('', { status: 429, statusText: 'Too Many Requests' });
    expect(login.error()).toContain('Too many attempts');
  });

  it('shows and hides the password', () => {
    const { fixture, login } = create();
    const input = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        'input[name="password"]',
      )!;
    expect(input().type).toBe('password');

    login.showPassword.set(true);
    fixture.detectChanges();
    expect(input().type).toBe('text');
  });
});
