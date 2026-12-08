import { ITEM_TYPES } from './item-import.js';

// Presentation only: full actor inventory remains authoritative for execution/stale checks.
export function isStockItem(item) {
  return (
    ITEM_TYPES.has(item.type) &&
    !(['weapon', 'equipment'].includes(item.type) && item.system?.type?.value === 'natural')
  );
}
