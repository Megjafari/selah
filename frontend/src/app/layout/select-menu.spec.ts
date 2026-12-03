import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SelectMenu, SelectOption } from './select-menu';

@Component({
  imports: [SelectMenu],
  template: `<app-select
    label="Status"
    [options]="options"
    [value]="value()"
    (changed)="value.set($event)"
  />`,
})
class Host {
  options: SelectOption[] = [
    { value: 'a', label: 'Apples', group: 'Fruit' },
    { value: 'b', label: 'Bananas', group: 'Fruit' },
    { value: 'c', label: 'Carrots', group: 'Vegetables' },
  ];
  value = signal('a');
}

describe('SelectMenu', () => {
  function create() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>('.select-trigger')!;
    return { fixture, el, trigger };
  }

  it('shows the choice and lists the options under their groups', () => {
    const { fixture, el, trigger } = create();
    expect(trigger.textContent?.trim()).toBe('Apples');

    trigger.click();
    fixture.detectChanges();
    expect([...el.querySelectorAll('.select-group')].map((g) => g.textContent?.trim())).toEqual([
      'Fruit',
      'Vegetables',
    ]);
    el.querySelectorAll<HTMLElement>('[role=option]')[2].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('c');
    expect(el.querySelector('[role=listbox]')).toBeNull();
    expect(trigger.textContent?.trim()).toBe('Carrots');
  });

  it('works with the keyboard', () => {
    const { fixture, el, trigger } = create();
    const key = (target: Element, k: string) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      fixture.detectChanges();
    };

    key(trigger, 'ArrowDown');
    const list = el.querySelector('[role=listbox]')!;
    key(list, 'ArrowDown');
    key(list, 'Enter');
    expect(fixture.componentInstance.value()).toBe('b');

    key(trigger, 'ArrowDown');
    key(el.querySelector('[role=listbox]')!, 'c');
    key(el.querySelector('[role=listbox]')!, 'Escape');
    expect(fixture.componentInstance.value()).toBe('b');
    expect(el.querySelector('[role=listbox]')).toBeNull();
  });
});
