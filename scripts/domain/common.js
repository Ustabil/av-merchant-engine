export const SCOPE = 'world';
export const FLAG = 'avMerchantEngineV1';
export const clone = x => JSON.parse(JSON.stringify(x));
export const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const assert = (ok, message) => { if (!ok) throw new Error(message); };
export const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
