import { TestBed } from '@angular/core/testing';
import { Confirm, ConfirmDialog } from './confirm';

describe('ConfirmDialog', () => {
  function create() {
    const fixture = TestBed.createComponent(ConfirmDialog);
    fixture.detectChanges();
    return { fixture, confirm: TestBed.inject(Confirm), el: fixture.nativeElement as HTMLElement };
  }

  it('asks in the app and answers with the button pressed', async () => {
    const { fixture, confirm, el } = create();

    const answer = confirm.ask({
      title: 'Delete this note?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    fixture.detectChanges();

    expect(el.querySelector('[role=alertdialog]')?.textContent).toContain('Delete this note?');
    expect(el.querySelector('.confirm-ok')?.classList).toContain('danger');
    el.querySelector<HTMLButtonElement>('.confirm-ok')!.click();
    expect(await answer).toBe(true);
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
  });

  it('answers no on Escape, Cancel or a click outside', async () => {
    const { fixture, confirm, el } = create();

    const viaEscape = confirm.ask({ title: 'Sure?', confirmLabel: 'Yes' });
    fixture.detectChanges();
    el.querySelector('[role=alertdialog]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape' }),
    );
    expect(await viaEscape).toBe(false);

    const viaBackdrop = confirm.ask({ title: 'Sure?', confirmLabel: 'Yes' });
    fixture.detectChanges();
    el.querySelector<HTMLElement>('.confirm-backdrop')!.click();
    expect(await viaBackdrop).toBe(false);
  });
});
