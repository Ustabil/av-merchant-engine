import test from 'node:test';
import assert from 'node:assert/strict';
import { isStockItem } from '../scripts/domain/stock-items.js';

test('stock view accepts physical goods including consumable spell scrolls', () => {
  for (const type of ['weapon', 'equipment', 'consumable', 'tool', 'loot', 'container'])
    assert.equal(isStockItem({ type, system: { type: { value: 'scroll' } } }), true, type);
});
test('stock view excludes NPC abilities, spells and unknown document types', () => {
  for (const type of [
    'feat',
    'spell',
    'class',
    'subclass',
    'background',
    'race',
    'species',
    'renown',
    'unknown',
    undefined
  ])
    assert.equal(isStockItem({ type }), false, String(type));
});
test('natural attacks and natural armor are not stock; normal weapons and armor remain stock', () => {
  for (const type of ['weapon', 'equipment']) {
    assert.equal(isStockItem({ type, system: { type: { value: 'natural' } } }), false);
    assert.equal(isStockItem({ type, system: { type: { value: 'simpleM' } } }), true);
  }
});
