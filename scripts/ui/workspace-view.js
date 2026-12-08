import { WORKSPACE_UI_VERSION } from './workspace-theme.js';
import { esc as escape, FLAG, SCOPE } from '../domain/common.js';
import { isStockItem } from '../domain/stock-items.js';
import { registryIdentity, itemKey } from '../domain/item-import.js';
const esc = (value) => escape(value ?? '');
const button = (action, label, value = '', extra = '') =>
  `<button type="button" data-av-action="${action}" data-value="${esc(value)}" ${extra}>${label}</button>`;
const field = (label, name, value, type = 'text', extra = '') =>
  `<label>${esc(label)}<input data-field="${esc(name)}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const list = (rows) =>
  rows.length
    ? `<ul>${rows.map((row) => `<li>${esc(row)}</li>`).join('')}</ul>`
    : '<p>No changes planned.</p>';
const table = (headers, rows) =>
  `<div class="av-scroll"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
export function workspaceBody(controller) {
  const state = controller.state;
  try {
    if (state.showBulkResult && state.bulkResult) {
      const report = state.bulkResult;
      return `<section class="av-card"><p class="av-eyebrow">BULK RESULT</p><h2>${report.failed ? 'Bulk stopped at first failure' : 'Bulk complete'}</h2><p>Completed: ${report.completed} · Failed: ${report.failed} · Skipped: ${report.skipped}</p>${table(
        ['Merchant', 'Result', 'Details'],
        report.rows.map(
          (row) =>
            `<tr><td>${esc(row.name)}</td><td>${row.status === 'completed' ? 'Completed' : row.status === 'failed' ? (row.possiblyPartial ? 'Failed — possibly partial' : 'Failed — no writes attempted') : 'Skipped'}</td><td>${row.status === 'completed' ? `+${row.planned.add} / ~${row.planned.update} / -${row.planned.remove}` : esc(`${row.phase ?? ''}${row.phase ? ' — ' : ''}${row.error}`)}</td></tr>`
        )
      )}<p class="av-notes">No automatic rollback. Inspect failed or possibly partial merchants before creating a new preview. This report stays available in this browser session.</p>${button('dismissBulkResult', 'Back to workspace')}</section>`;
    }
    if (state.export)
      return `<section class="av-card"><h2>${esc(state.export.title)}</h2><textarea aria-label="Export JSON" rows="18" readonly style="width:100%">${esc(JSON.stringify(state.export.data, null, 2))}</textarea>${button('back', 'Back to workspace')}</section>`;
    if (state.review)
      return `<section class="av-review"><p class="av-eyebrow">REVIEW CHANGES</p><h2>${esc(state.review.title)}</h2>${list(state.review.lines)}<div class="av-notes">${list(state.review.notes)}</div><p>Keep the merchant closed to players during inventory changes.</p><div class="av-toolbar">${button('back', 'Back to draft')}${state.review.apply ? button('apply', 'Apply reviewed changes', '', 'class="av-primary"') : ''}</div></section>`;
    if (state.tab === 'history') return historyView(controller);
    const { catalog, pools, access, data } = controller.data();
    if (state.tab === 'registry') return registry(controller, catalog);
    if (state.tab === 'pools') return poolEditor(controller, catalog, data);
    return merchants(controller, catalog, pools, access);
  } catch (error) {
    return `<p class="av-error" role="alert">${esc(error.message)}</p>`;
  }
}
export function renderWorkspace(controller) {
  const state = controller.state;
  return `<div class="av-workspace" data-av-theme="${state.resolvedTheme ?? 'light'}"><header class="av-heading"><div><p class="av-eyebrow">AV MERCHANT ENGINE</p><h1>Merchant workspace</h1><p>Manage stock, build item collections and prepare changes.</p></div><div class="av-appearance"><span class="av-badge">UI v${WORKSPACE_UI_VERSION} · ${state.resolvedTheme === 'dark' ? 'Dark' : 'Light'}</span><label>Appearance<select data-appearance="true"><option value="auto" ${state.appearance === 'auto' ? 'selected' : ''}>Foundry setting</option><option value="dark" ${state.appearance === 'dark' ? 'selected' : ''}>Dark</option><option value="light" ${state.appearance === 'light' ? 'selected' : ''}>Light</option></select></label></div></header><nav class="av-tabs" aria-label="Workspace">${[
    ['merchants', 'Merchants'],
    ['registry', 'Item registry'],
    ['pools', 'Pools'],
    ['history', 'History']
  ]
    .map(([id, label]) => button('tab', label, id, `aria-pressed="${state.tab === id}"`))
    .join(
      ''
    )}</nav><div class="av-status" role="status" aria-live="polite">${state.busy ? 'Working…' : esc(state.notice)}</div>${state.error ? `<p class="av-error" role="alert">${esc(state.error)}</p>` : ''}${state.historyWarning ? `<p class="av-error" role="alert">${esc(state.historyWarning)}</p>` : ''}<main>${workspaceBody(controller)}</main><footer>Drafts stay available while switching tabs and reopening this workspace in the current session.</footer></div>`;
}
function merchants(controller, catalog, pools, access) {
  const state = controller.state;
  const actors = [...controller.runtime.actors.values()]
    .filter((actor) => !actor.isToken && access.isMerchant(actor))
    .sort((a, b) => a.name.localeCompare(b.name));
  const selector = `<label>Merchant<select data-av-select="actor"><option value="">Choose a merchant…</option>${actors.map((actor) => `<option value="${esc(actor.id)}" ${actor.id === state.actorId ? 'selected' : ''}>${esc(actor.name)}</option>`).join('')}</select></label>`;
  const bulk = `<details class="av-card"><summary>Bulk merchant operations</summary><p>Select merchants, review the exact plan, then apply. Execution stops after the first failure.</p>${actors
    .filter((a) => a.getFlag(SCOPE, FLAG)?.schema === 1)
    .map(
      (a) =>
        `<label class="av-check"><input type="checkbox" data-field="bulk:${esc(a.id)}" ${state.bulkIds.has(a.id) ? 'checked' : ''}>${esc(a.name)}</label>`
    )
    .join('')}<div class="av-toolbar"><label>Operation<select data-field="bulkOperation">${[
    ['restock', 'Restock'],
    ['rotate', 'Rotate'],
    ['full', 'Restock & Rotate'],
    ['showcase', 'Populate showcase']
  ]
    .map(
      ([id, label]) =>
        `<option value="${id}" ${state.bulkOperation === id ? 'selected' : ''}>${label}</option>`
    )
    .join(
      ''
    )}</select></label>${button('reviewBulk', 'Preview selected merchants')}${state.bulkResult ? button('viewBulkResult', 'Last bulk result') : ''}</div></details>`;
  if (!state.actorId || !actors.some((actor) => actor.id === state.actorId))
    return `<section class="av-card"><h2>Your merchants</h2>${selector}<p>Select an Item Piles merchant to inspect stock or edit its profile.</p></section>${bulk}`;
  const actor = controller.actor(),
    draft = controller.actorDraft(),
    profile = draft.profile;
  const operations = draft.old
    ? [
        ['restock', 'Restock'],
        ['rotate', 'Rotate'],
        ['full', 'Restock & Rotate'],
        ['showcase', 'Populate missing showcase']
      ]
    : [
        [
          draft.operation,
          draft.operation === 'migrate'
            ? 'Migrate legacy Wrin (metadata only)'
            : 'Initialize merchant'
        ]
      ];
  const inventory = access.list(actor),
    stock = inventory.filter(isStockItem),
    other = inventory.filter((item) => !isStockItem(item)),
    managed = new Map(
      (draft.old?.managed ?? [])
        .filter((row) => stock.some((item) => item.id === row.id) && access.linked(actor, row))
        .map((row) => [row.id, row])
    );
  return `<div class="av-toolbar">${selector}${button('reloadActor', 'Discard draft & reload')}${button('exportProfile', 'Export saved profile', '', draft.old ? '' : 'disabled')}</div>${bulk}<div class="av-summary"><span><strong>${stock.length}</strong> stock items</span><span><strong>${managed.size}</strong> managed</span><span><strong>${stock.filter((item) => access.keep(item)).length}</strong> protected</span></div><section class="av-card"><h2>Stock operations</h2><div class="av-toolbar"><label>Operation<select data-field="operation">${operations.map(([id, label]) => `<option value="${id}" ${id === draft.operation ? 'selected' : ''}>${label}</option>`).join('')}</select></label>${button('reviewStock', 'Preview stock changes', '', 'class="av-primary"')}</div>${draft.dirty && draft.old ? '<p class="av-notes">You have a profile draft. Save or reload it before changing stock.</p>' : ''}</section><section class="av-card"><h2>Merchant profile</h2>${!draft.old && draft.operation === 'initialize' ? `<details><summary>Start from a template or profile JSON</summary><label>Template<select data-field="template"><option value="wrin" ${draft.template === 'wrin' ? 'selected' : ''}>Wrin</option><option value="alchemyTest" ${draft.template === 'alchemyTest' ? 'selected' : ''}>Alchemist (TEST)</option></select></label>${button('loadTemplate', 'Replace draft with template')}<label>Custom profile JSON<textarea data-field="profileJson" rows="5">${esc(draft.profileJson)}</textarea></label>${button('loadProfileJson', 'Replace draft with JSON')}</details>` : ''}<p>Profile ID: ${esc(profile.id)}</p>${field('Profile name', 'profile:name', profile.name)}<details><summary>Fixed stock & showcase (${Object.keys(catalog).length} registered items)</summary>${table(
    ['Item', 'GP', 'Fixed target', 'Showcase'],
    Object.keys(catalog)
      .sort()
      .map(
        (name) =>
          `<tr><td>${esc(name)}</td><td>${catalog[name][1]}</td><td><input aria-label="${esc(name)} fixed target" data-field="fixed:${esc(name)}" type="number" min="0" max="1000" step="1" value="${esc(profile.fixed[name] ?? 0)}"></td><td><input aria-label="${esc(name)} showcase" data-field="showcase:${esc(name)}" type="checkbox" ${profile.showcase.includes(name) ? 'checked' : ''}></td></tr>`
      )
  )}</details><details><summary>Random pools</summary>${table(
    ['Pool', 'Target unique items', 'Rotate per run'],
    Object.keys(pools).map((id) => {
      const group = profile.random.find((g) => g.pool === id);
      return `<tr><td>${esc(id)}</td><td><input aria-label="${esc(id)} target" data-field="random:count:${id}" type="number" min="0" max="50" value="${group?.count ?? 0}"></td><td><input aria-label="${esc(id)} rotate" data-field="random:rotate:${id}" type="number" min="0" max="50" value="${group?.rotate ?? 0}"></td></tr>`;
    })
  )}</details>${draft.old ? button('reviewProfile', 'Review profile changes') : '<p>Choose targets above, then preview Initialize merchant. No data is saved while editing.</p>'}</section><section class="av-card"><h2>Inventory & protection</h2><p>Stock items only. NPC abilities and other documents remain on the actor and are listed separately below.</p>${table(
    ['Item', 'Qty', 'Management', 'Protect', 'Selected item actions'],
    stock.map(
      (item) =>
        `<tr><td>${esc(item.name)}</td><td>${esc(access.qty(item))}</td><td>${esc(managed.get(item.id)?.kind ?? 'Unmanaged / detached')}${access.keep(item) ? ' · Protected' : ''}</td><td><input aria-label="Protect ${esc(item.name)}" type="checkbox" data-field="protect:${esc(item.id)}" ${draft.protection.has(item.id) ? 'checked' : ''}></td><td>${draft.old ? `<select data-management="${esc(item.id)}" aria-label="Action for ${esc(item.name)}"><option value="">Choose…</option><option value="adopt">Adopt</option><option value="release">Release (keep item)</option><option value="cleanup">Delete detached AV item</option></select>` : 'Initialize first'}</td></tr>`
    )
  )}${button('reviewProtection', 'Review protection changes', '', draft.old ? '' : 'disabled')}${
    other.length
      ? `<details><summary>NPC abilities & other documents (${other.length}) — read-only</summary><p>Excluded from this stock view. These documents are not deleted or changed by filtering.</p>${table(
          ['Name', 'Type'],
          other.map((item) => `<tr><td>${esc(item.name)}</td><td>${esc(item.type)}</td></tr>`)
        )}</details>`
      : ''
  }</section>`;
}
function registry(controller, catalog) {
  const state = controller.state,
    identity = registryIdentity(catalog);
  const packs = [...controller.runtime.packs.values()].filter(
    (pack) => pack.documentName === 'Item' && pack.visible !== false
  );
  const basket = [...state.basket.values()];
  return `<div class="av-columns"><section class="av-card"><h2>Find items</h2><p>Search Item compendia or drag a compendium Item onto this panel.</p><div class="av-dropzone" data-dropzone tabindex="0">Drop compendium items here to prepare an import</div><div class="av-search">${field('Item name', 'query', state.query)}<label>Compendium<select data-field="pack"><option value="">All accessible Item compendia</option>${packs.map((pack) => `<option value="${esc(pack.collection)}" ${state.pack === pack.collection ? 'selected' : ''}>${esc(pack.metadata.label)}</option>`).join('')}</select></label>${button('search', 'Search')}</div>${state.searched ? `<p>${state.results.length} match${state.results.length === 1 ? '' : 'es'} shown.</p>` : ''}${state.searchErrors.length ? `<div class="av-error">Some compendia could not be searched:${list(state.searchErrors)}</div>` : ''}${state.truncated ? '<p class="av-notes">First 100 matches shown. Refine your search.</p>' : ''}${table(
    ['Item', 'Source', ''],
    state.results.map((row) => {
      const known = identity.names.has(itemKey(row.name)) || identity.uuids.has(row.uuid),
        staged = basket.some(
          (entry) => entry.uuid === row.uuid || itemKey(entry.name) === itemKey(row.name)
        );
      return `<tr><td>${esc(row.name)}</td><td>${esc(row.label)}</td><td>${known ? 'Registered' : staged ? 'In basket' : button('stage', 'Add', row.uuid)}</td></tr>`;
    })
  )}</section><section class="av-card"><h2>Import basket <span class="av-badge">${basket.length}</span></h2><p>Approve a positive whole-GP price for each item. Preparing an import does not change inventory.</p>${table(
    ['Item', 'Source price', 'AV gp', ''],
    basket.map(
      (row) =>
        `<tr><td>${esc(row.name)}</td><td>${esc(row.sourcePrice)}</td><td><input aria-label="${esc(row.name)} price in GP" data-field="price:${esc(row.uuid)}" type="number" min="1" step="1" value="${esc(row.price)}"></td><td>${button('remove', 'Remove', row.uuid)}</td></tr>`
    )
  )}${button('reviewImport', 'Review import', '', 'class="av-primary" ' + (!basket.length ? 'disabled' : ''))}</section></div><section class="av-card"><div class="av-toolbar"><h2>Registered items (${Object.keys(catalog).length})</h2>${button('exportRegistry', 'Export registry')}</div><div class="av-toolbar">${field('Filter registered items', 'catalogQuery', state.catalogQuery)}${button('filter', 'Filter')}</div>${table(
    ['Item', 'GP', 'Details', 'Pool draft'],
    Object.entries(catalog)
      .filter(([name]) => itemKey(name).includes(itemKey(state.catalogQuery)))
      .map(
        ([name, row]) =>
          `<tr><td>${esc(name)}</td><td>${row[1]}</td><td>${button('inspectRegistry', 'Price & usage', name)}</td><td>${button('useInPool', 'Add to current pool draft', name)}</td></tr>`
      )
  )}</section>${registryEditor(controller, catalog)}`;
}
function registryEditor(controller, catalog) {
  const name = controller.state.registryItem;
  if (!name) return '';
  const draft = controller.registryDraft(),
    usage = controller.registryUsage();
  return `<section class="av-card" data-registry-editor tabindex="-1"><h2>${esc(name)} — Price & usage</h2><p>Source: ${esc(catalog[name][0])}</p>
    ${draft.editable ? `<div class="av-toolbar">${field('Registered price (GP)', 'registryPrice', draft.price, 'number', 'min="1" step="1"')}${button('reviewRegistryPrice', 'Review price change', '', 'class="av-primary"')}${button('reloadRegistryItem', 'Discard draft & reload')}</div><p>Only the registry price changes. Existing inventory keeps its current price; future additions use the saved registry price.</p>` : '<p class="av-notes">Built-in default: price is read-only. Imported registry items support price editing.</p>'}
    <h3>Saved pools (${usage.pools.length})</h3>${usage.pools.length ? list(usage.pools) : '<p>No saved pools reference this item.</p>'}
    <h3>Saved merchant profiles (${usage.profiles.length})</h3><p>World merchants only. Unsaved drafts and templates are excluded. Pool membership indicates eligibility, not guaranteed stock.</p>
    ${
      usage.profiles.length
        ? table(
            ['Merchant', 'Profile', 'Usage'],
            usage.profiles.map(
              (row) =>
                `<tr><td>${esc(row.actorName)}</td><td>${esc(row.profileName)}</td><td>${row.roles.map(esc).join('<br>')}</td></tr>`
            )
          )
        : '<p>No saved merchant profiles reference this item.</p>'
    }</section>`;
}
function poolEditor(controller, catalog, data) {
  const state = controller.state,
    draft = controller.poolDraft(),
    saved = controller.poolSnapshot(data).state.pools;
  return `<div class="av-toolbar"><label>Pool<select data-av-select="pool"><option value="">New pool…</option>${saved.map((pool) => `<option value="${esc(pool.id)}" ${pool.id === state.poolId ? 'selected' : ''}>${esc(pool.label)} (${esc(pool.id)})</option>`).join('')}</select></label>${button('reloadPool', 'Discard draft & reload')}${button('exportPools', 'Export pools')}</div><section class="av-card"><h2>Pool editor</h2><div class="av-toolbar">${field('Pool ID', 'pool:id', draft.edited.id, 'text', draft.old ? 'readonly' : '')}${field('Display name', 'pool:label', draft.edited.label)}</div><p>Weight 0 excludes an item. Weights 1–1000 set its relative chance.</p>${table(
    ['Item', 'GP', 'Weight'],
    Object.entries(catalog)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([name, row]) =>
          `<tr><td>${esc(name)}</td><td>${row[1]}</td><td><input aria-label="${esc(name)} weight" data-field="pool:weight:${esc(name)}" type="number" min="0" max="1000" step="1" value="${esc(draft.edited.entries.find((entry) => entry.name === name)?.weight ?? 0)}"></td></tr>`
      )
  )}<div class="av-toolbar">${button('reviewPool', 'Review pool changes', '', 'class="av-primary"')}${button('reviewTable', 'Preview RollTable snapshot', '', draft.old ? '' : 'disabled')}</div></section>`;
}

function historyChange(change) {
  if (typeof change === 'string') return change;
  if (change.type === 'quantity') return `${change.name}: ${change.from} → ${change.to}`;
  if (change.type === 'create' || change.type === 'created')
    return `ADD ${change.quantity} × ${change.name}${change.price != null ? ` (${change.price} gp each)` : ''}`;
  if (change.type === 'delete' || change.type === 'deleted')
    return `REMOVE ${change.name}${change.quantity != null ? ` (quantity ${change.quantity})` : ''}`;
  return change.name ?? change.type ?? 'Metadata change';
}
function observedChange(change) {
  const before = change.before,
    after = change.after;
  if (!before) return `Appeared: ${after.quantity} × ${change.name}`;
  if (!after) return `Removed: ${before.quantity} × ${change.name}`;
  const changes = [];
  for (const key of ['quantity', 'price', 'denomination', 'role', 'protected'])
    if (before[key] !== after[key]) changes.push(`${key}: ${before[key]} → ${after[key]}`);
  return `${change.name} — ${changes.join(', ')}`;
}
function historyView(controller) {
  const records = controller.history.list(),
    query = controller.state.historyQuery.trim().toLowerCase();
  const filtered = records.filter((record) =>
    [
      record.title,
      record.operation,
      record.status,
      ...record.rows.flatMap((row) => [
        row.name,
        row.id,
        row.status,
        row.possiblyPartial ? 'partial' : '',
        ...(row.planned ?? []).map(historyChange)
      ])
    ]
      .join(' ')
      .toLowerCase()
      .includes(query)
  );
  return `<section class="av-card"><div class="av-toolbar"><h2>Operation history (${records.length})</h2>${button('exportHistory', 'Export history')}</div><p>GM-only records of new workspace operations. Preview, Back and navigation do not create records. History has no undo or repeat action.</p><div class="av-toolbar">${field('Filter by merchant, operation or result', 'historyQuery', controller.state.historyQuery)}${button('filter', 'Filter')}</div>${records.length ? '' : '<p>No operations recorded yet. History is created when you apply changes.</p>'}${filtered.map((record) => `<details class="av-card"><summary>${esc(new Date(record.startedAt).toLocaleString())} · ${esc(record.title)} · ${record.status === 'running' ? 'Unfinished / running' : esc(record.status)}</summary><p>ID: ${esc(record.id)} · ${esc(record.kind)}${record.finishedAt ? ` · Finished ${esc(new Date(record.finishedAt).toLocaleString())}` : ''}</p>${record.status === 'running' ? '<p class="av-notes">No final result was recorded. This operation may still be running or may have been interrupted. Do not assume its changes completed.</p>' : ''}${record.historyError ? `<p class="av-error">${esc(record.historyError)}</p>` : ''}${record.rows.map((row) => `<section class="av-card"><h3>${esc(row.name)} — ${esc(row.status)}${row.possiblyPartial ? ' (possibly partial)' : ''}</h3>${row.error ? `<p class="av-error">${esc(row.error)}</p>` : ''}<h4>Planned changes</h4>${list((row.planned ?? []).map(historyChange))}<h4>Confirmed changes</h4>${(row.confirmed ?? []).length ? list(row.confirmed.map(historyChange)) : '<p>No changes confirmed in this record.</p>'}${row.observed ? `<h4>Observed inventory / profile differences</h4><p>Comparison around the operation; may include changes by other clients.</p>${row.observed.unavailable ? '<p>Inventory comparison unavailable.</p>' : `${row.observed.profileChanged ? '<p>Saved profile changed.</p>' : ''}${list(row.observed.items.map(observedChange))}`}` : ''}</section>`).join('')}</details>`).join('')}</section>`;
}
