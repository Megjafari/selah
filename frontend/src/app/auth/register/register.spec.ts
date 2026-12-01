import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Register } from './register';
import { environment } from '../../../environments/environment';

describe('Register', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create() {
    const fixture = TestBed.createComponent(Register);
    fixture.detectChanges();
    const form = (fixture.nativeElement as HTMLElement).querySelector('form')!;
    const page = fixture.componentInstance;
    page.email.set('anna@example.com');
    page.username.set('anna');
    page.password.set('long-enough');
    return { page, submit: () => form.dispatchEvent(new Event('submit', { cancelable: true })) };
  }

  it('checks the fields before sending anything', () => {
    const { page, submit } = create();

    page.email.set('not-an-email');
    submit();
    expect(page.fieldError()).toBe('email');

    page.email.set('anna@example.com');
    page.password.set('short');
    submit();
    expect(page.fieldError()).toBe('password');
    expect(page.error()).toContain('8 characters');
  });

  it("shows the server's reason, on the right field", () => {
    const { page, submit } = create();

    submit();
    http
      .expectOne(`${environment.apiUrl}/api/auth/register`)
      .flush('Email is already registered.', { status: 400, statusText: 'Bad Request' });

    expect(page.error()).toBe('Email is already registered.');
    expect(page.fieldError()).toBe('email');
  });

  it('creates the account', () => {
    const { submit } = create();

    submit();
    const req = http.expectOne(`${environment.apiUrl}/api/auth/register`);
    expect(req.request.body).toEqual({
      email: 'anna@example.com',
      username: 'anna',
      password: 'long-enough',
    });
    req.flush({ accessToken: 'a', refreshToken: 'r' });
    expect(localStorage.getItem('accessToken')).toBe('a');
  });
});
