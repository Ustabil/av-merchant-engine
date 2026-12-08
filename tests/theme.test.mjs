import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const css = await readFile('styles/workspace-theme.css', 'utf8');
const luminance = (hex) => {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((pair) => {
      const v = parseInt(pair, 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
};
const contrast = (a, b) => {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
for (const theme of ['light', 'dark'])
  test(`${theme} palette maintains readable text and visible field boundaries`, () => {
    const block = css.match(new RegExp(`\\.theme-${theme}[^{]*\\{([^}]+)\\}`))[1];
    const colors = Object.fromEntries(
      [...block.matchAll(/--av-merchant-([\w-]+):\s*(#[\da-f]{6})/g)].map((match) => [
        match[1],
        match[2]
      ])
    );
    for (const background of ['bg', 'card', 'field', 'control', 'hover', 'row'])
      assert.ok(
        contrast(colors.text, colors[background]) >= 4.5,
        `${theme}: text on ${background}`
      );
    for (const background of ['bg', 'card', 'field', 'control'])
      assert.ok(
        contrast(colors.muted, colors[background]) >= 4.5,
        `${theme}: muted text on ${background}`
      );
    for (const background of ['accent', 'note', 'error', 'status'])
      assert.ok(
        contrast(colors[`on-${background}`], colors[background]) >= 4.5,
        `${theme}: text on ${background}`
      );
    assert.ok(contrast(colors.border, colors.field) >= 3, `${theme}: field boundary`);
  });
