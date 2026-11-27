import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('settings page layout', () => {
  const source = readFileSync('src/options/options.tsx', 'utf8');

  it('groups settings under linked sections', () => {
    for (const id of ['scoring', 'pages', 'data', 'help']) {
      expect(source).toContain(`id="${id}"`);
      expect(source).toContain(`'#${id}'`);
    }
  });

  it('explains every threshold in a line of help', () => {
    const fields = source.match(/\{ key: '[a-zA-Z]+', label: [^}]*\}/g) ?? [];
    expect(fields.length).toBe(11);
    for (const field of fields) expect(field).toMatch(/hint: '.{20,}'/);
  });
});
