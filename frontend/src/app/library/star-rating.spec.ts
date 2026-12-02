import { TestBed } from '@angular/core/testing';
import { StarRating } from './star-rating';

describe('StarRating', () => {
  function create(rating: number | null, readonly = false) {
    const fixture = TestBed.createComponent(StarRating);
    fixture.componentRef.setInput('rating', rating);
    fixture.componentRef.setInput('readonly', readonly);
    fixture.detectChanges();
    const emitted: (number | null)[] = [];
    fixture.componentInstance.rated.subscribe((v) => emitted.push(v));
    return { fixture, el: fixture.nativeElement as HTMLElement, emitted };
  }

  function clickStar(el: HTMLElement, index: number, half: 'left' | 'right') {
    const star = el.querySelectorAll<HTMLElement>('.star')[index];
    star.getBoundingClientRect = () => ({ left: 100, width: 20 }) as DOMRect;
    star.dispatchEvent(new MouseEvent('click', { clientX: half === 'left' ? 104 : 116 }));
  }

  it('gives a half star for the left half and a whole one for the right', () => {
    const { el, emitted } = create(null);
    clickStar(el, 3, 'left');
    clickStar(el, 3, 'right');
    expect(emitted).toEqual([3.5, 4]);
  });

  it('clears the rating when the current one is clicked', () => {
    const { el, emitted } = create(2.5);
    clickStar(el, 2, 'left');
    expect(emitted).toEqual([null]);
  });

  it('moves half a star with the arrow keys', () => {
    const { el, emitted } = create(3);
    const slider = el.querySelector<HTMLElement>('[role="slider"]')!;
    expect(slider.getAttribute('aria-valuetext')).toBe('3 of 5 stars');
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    expect(emitted).toEqual([3.5, 2.5, null]);
  });

  it('shows only the stars given when read-only, the last one half lit', () => {
    const { el } = create(3.5, true);
    const stars = el.querySelectorAll<HTMLElement>('.star');
    expect(stars.length).toBe(4);
    expect(stars[3].style.getPropertyValue('--fill')).toBe('0.5');
    expect(el.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('3.5 of 5 stars');
  });
});
