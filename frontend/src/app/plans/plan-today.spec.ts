import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PlanToday } from './plan-today';
import { PlanEntry, groupDays } from './plans-api';

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00:00Z`;
}

describe('PlanToday', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlanToday],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it("shows today's reading and checks the whole day off", () => {
    const entry: PlanEntry = {
      plan: {
        id: 4,
        title: 'The Gospels in 30 days',
        description: null,
        startDate: today(),
        createdAt: '',
      },
      days: groupDays([
        {
          id: 1,
          planId: 4,
          book: 'MAT',
          startChapter: 27,
          endChapter: 28,
          dayNumber: 1,
          isRead: false,
          readAt: null,
        },
        {
          id: 2,
          planId: 4,
          book: 'MRK',
          startChapter: 1,
          endChapter: 1,
          dayNumber: 1,
          isRead: false,
          readAt: null,
        },
        {
          id: 3,
          planId: 4,
          book: 'MRK',
          startChapter: 2,
          endChapter: 4,
          dayNumber: 2,
          isRead: false,
          readAt: null,
        },
      ]),
    };
    const fixture = TestBed.createComponent(PlanToday);
    fixture.componentRef.setInput('entry', entry);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);

    expect(root.querySelector('.plan-meta')!.textContent).toContain('Day 1 of 2');
    expect(root.querySelector('.today-reading')!.textContent).toBe('Matthew 27–28 · Mark 1');
    expect(root.querySelector('.today a')!.getAttribute('href')).toBe('/reader/MAT/27');

    const button = root.querySelector('.today button') as HTMLButtonElement;
    button.click();
    http
      .expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/readings/1/toggle'))
      .flush(null);
    http
      .expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/readings/2/toggle'))
      .flush(null);
    http.verify();
    fixture.detectChanges();

    expect(button.textContent!.trim()).toBe('✓ Done');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.plan-percent')!.textContent!.trim()).toBe('50%');
  });
});
