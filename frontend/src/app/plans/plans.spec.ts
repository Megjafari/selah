import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Plans } from './plans';

describe('Plans', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Plans],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('starts a plan from a template and opens it', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Plans);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/api/plans')).flush([]);
    http
      .expectOne((r) => r.url.endsWith('/api/plans/templates'))
      .flush([
        {
          id: 'psalms-30',
          title: 'Psalms in a month',
          description: 'Five a day.',
          days: 30,
          chapters: 150,
        },
        {
          id: 'gospels-30',
          title: 'The Gospels in 30 days',
          description: '',
          days: 30,
          chapters: 89,
        },
      ]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Start a plan');
    const psalms = root.querySelector('[data-template="psalms-30"]')!;
    expect(psalms.textContent).toContain('30 days · 5 chapters a day');
    expect(root.querySelector('[data-template="gospels-30"]')!.textContent).toContain(
      'about 3 chapters a day',
    );

    (psalms.querySelector('button') as HTMLButtonElement).click();
    const req = http.expectOne((r) => r.url.endsWith('/api/plans/from-template'));
    expect(req.request.body.templateId).toBe('psalms-30');
    expect(req.request.body.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    req.flush({ id: 9 });

    expect(navigate).toHaveBeenCalledWith(['/bible/plans', 9]);
    http.verify();
  });

  it('shows an error with Try again when the plans cannot be loaded', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Plans);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.endsWith('/api/plans'))
      .flush('', { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Could not load your plans',
    );
  });
});
