import { bindingColor, dominantColor, inkOn, spineAuthor, spineTitle, spineWidth } from './spine';

describe('book spines', () => {
  it('finds the main colour of a cover, favouring colourful pixels', () => {
    // 6 grey pixels and 4 red ones: the red ones count more.
    const grey = [128, 128, 128, 255];
    const red = [200, 30, 30, 255];
    const pixels = [...Array(6).fill(grey).flat(), ...Array(4).fill(red).flat()];

    expect(dominantColor(pixels)).toBe('#c81e1e');
    expect(dominantColor([])).toBeNull();
  });

  it('writes dark on light spines and light on dark ones', () => {
    expect(inkOn('#f4efe4')).toBe('#221c17');
    expect(inkOn('#1d2a44')).toBe('#f6efe2');
  });

  it('shortens the title and author to fit a spine', () => {
    expect(spineTitle('Les Misérables: A Novel')).toBe('Les Misérables');
    expect(spineTitle('Crime and Punishment (Unabridged)')).toBe('Crime and Punishment');
    expect(spineAuthor('J.R.R. Tolkien, Christopher Tolkien')).toBe('Tolkien');
    expect(spineAuthor(null)).toBeNull();
  });

  it('makes long books thicker, within limits', () => {
    const thin = spineWidth({ id: 1, pageCount: 90 });
    const thick = spineWidth({ id: 1, pageCount: 1200 });

    expect(thick).toBeGreaterThan(thin);
    expect(spineWidth({ id: 1, pageCount: 9000 })).toBeLessThanOrEqual(78);
    expect(spineWidth({ id: 1, pageCount: 1 })).toBeGreaterThanOrEqual(28);
  });

  it('gives every title the same binding colour each time', () => {
    expect(bindingColor('Orthodoxy')).toBe(bindingColor('Orthodoxy'));
    expect(bindingColor('Orthodoxy')).toMatch(/^#[0-9a-f]{6}$/);
  });
});
