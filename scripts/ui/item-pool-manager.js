import { preparePoolEdit, savePool } from '../domain/pool-commands.js';
import { preparePoolTable, createPoolTable } from '../domain/table-commands.js';
import { createPoolData } from '../storage/pool-data.js';
import { assert as check } from '../domain/common.js';

export async function itemPools() {
 const FLAG = 'avItemPoolsV1';
 const {DialogV2} = foundry.applications.api;
 const poolData = createPoolData(game, uuid => fromUuid(uuid));
 const {locate,loadCatalog,validate,resolve} = poolData;
  const esc = s => String(s ?? "").replace(
    /[&<>"']/g,
    c => ({
      "&":"&amp;",
      "<":"&lt;",
      ">":"&gt;",
      '"':"&quot;",
      "'":"&#39;"
    })[c]
  );

  try {

    check(
      game.user.isGM &&
      game.system.id === "dnd5e",
      "D&D5e GM only."
    );

    const catalog = loadCatalog();

    const {journal,state} = locate(
      FLAG,
      {schema:1,pools:[]}
    );

    check(
      state?.schema === 1 &&
      Array.isArray(state.pools),
      "Invalid pool schema."
    );

    const ids = new Set();

    for (const p of state.pools) {

      validate(p,catalog);

      check(
        !ids.has(p.id),
        `Duplicate pool ID: ${p.id}`
      );

      ids.add(p.id);
    }

    const before = JSON.stringify(state);

    const unchanged = () => {

      const current = locate(
        FLAG,
        {schema:1,pools:[]}
      );

      check(
        current.journal?.id === journal?.id &&
        JSON.stringify(current.state) === before &&
        JSON.stringify(loadCatalog()) === JSON.stringify(catalog),
        "Pool/registry changed; reopen manager."
      );
    };

    // ========================================
    // 4. MAIN MENU
    // ========================================

    const request = await DialogV2.prompt({

      window:{
        title:"AV Item Pool Manager v0.3"
      },

      content:`
        <p>
          ${Object.keys(catalog).length} registered items |
          ${state.pools.length} custom pools
        </p>

        <div class="form-group">
          <label>Operation</label>
          <select name="op">
            <option value="edit">
              Create / Edit Pool
            </option>
            <option value="table">
              Generate RollTable
            </option>
            <option value="export">
              Export Pools JSON
            </option>
          </select>
        </div>

        <div class="form-group">
          <label>Pool</label>
          <select name="pool">
            <option value="">New pool...</option>

            ${state.pools.map(p=>`
              <option value="${esc(p.id)}">
                ${esc(p.label)} (${esc(p.id)})
              </option>
            `).join("")}
          </select>
        </div>

        <p>
          <small>
            Built-in curiosities and exoticPotions
            are unchanged.
          </small>
        </p>
      `,

      ok:{
        label:"Continue",
        callback:(_e,b)=>({
          op:b.form.elements.op.value,
          id:b.form.elements.pool.value
        })
      },

      rejectClose:false
    });

    if (!request) return;

    // ========================================
    // 5. EXPORT
    // ========================================

    if (request.op === "export") {

      await DialogV2.prompt({

        window:{
          title:"AV Pools JSON"
        },

        content:`
          <textarea rows="18" style="width:100%">
${esc(JSON.stringify(state,null,2))}
          </textarea>
        `,

        ok:{label:"Close"},
        rejectClose:false
      });

      return;
    }

    const old = state.pools.find(
      p=>p.id===request.id
    );

    check(
      !request.id || old,
      "Pool not found."
    );

    // ========================================
    // 6. GENERATE ROLLTABLE
    // ========================================

    if (request.op === "table") {

      const tablePlan = await preparePoolTable({old,catalog},{resolve,tables:game.tables,documentType:CONST.TABLE_RESULT_TYPES.DOCUMENT});
      const {name,max,results} = tablePlan;

      const yes = await DialogV2.confirm({

        window:{
          title:"Create RollTable snapshot?"
        },

        content:`
          <p>
            ${esc(name)} |
            1d${max} |
            ${results.length} results
          </p>

          <p>
            Without replacement.
            Compendium references;
            source prices are not changed.
          </p>
        `,

        yes:{label:"Create"},
        no:{label:"Cancel"},
        rejectClose:false
      });

      if (!yes) return;

      await createPoolTable(tablePlan,unchanged,game.tables,payload => RollTable.create(payload));

      ui.notifications.info(`Created ${name}`);

      return;
    }

    // ========================================
    // 7. POOL EDITOR
    // ========================================

    check(
      request.op === "edit",
      "Invalid operation."
    );

    const names = Object.keys(catalog)
      .sort((a,b)=>a.localeCompare(b));

    const weights = new Map(
      (old?.entries ?? []).map(
        r=>[r.name,r.weight]
      )
    );

    const edited = await DialogV2.prompt({

      window:{
        title:"AV – Pool Editor"
      },

      content:`
        <div class="form-group">
          <label>Pool ID</label>

          <input name="id"
                 value="${esc(old?.id ?? "")}"
                 ${old?"readonly":""}
                 placeholder="testPool">
        </div>

        <div class="form-group">
          <label>Display name</label>

          <input name="label"
                 value="${esc(old?.label ?? "")}">
        </div>

        <p>
          Weight 0 = excluded.
          Positive weights 1–1000.
        </p>

        <div style="max-height:430px;overflow:auto">

          <table>

            <thead>
              <tr>
                <th>Item</th>
                <th>GP</th>
                <th>Weight</th>
              </tr>
            </thead>

            <tbody>

              ${names.map((n,i)=>`

                <tr>
                  <td>${esc(n)}</td>
                  <td>${catalog[n][1]}</td>
                  <td>
                    <input type="number"
                           name="w${i}"
                           min="0"
                           max="1000"
                           step="1"
                           value="${weights.get(n) ?? 0}"
                           style="width:70px">
                  </td>
                </tr>

              `).join("")}

            </tbody>

          </table>

        </div>
      `,

      ok:{
        label:"Review",

        callback:(_e,b)=>({

          id:b.form.elements.id.value.trim(),

          label:b.form.elements.label.value.trim(),

          entries:names.map((name,i)=>({

            name,

            weight:Number(
              b.form.elements[`w${i}`].value
            )
          }))
        })
      },

      rejectClose:false
    });

    if (!edited) return;

    // ========================================
    // 8. VALIDATE EDITED POOL
    // ========================================

    const {p,total} = await preparePoolEdit({edited,old,ids,catalog},poolData);

    // ========================================
    // 9. PREVIEW
    // ========================================

    const yes = await DialogV2.confirm({

      window:{
        title:"Save AV pool?"
      },

      content:`
        <p>
          <b>${esc(p.label)}</b>
          (${esc(p.id)}) |
          Total weight: ${total}
        </p>

        <ul>
          ${p.entries.map(r=>`
            <li>
              ${esc(r.name)}:
              ${r.weight}
              (${(100*r.weight/total).toFixed(1)}%)
            </li>
          `).join("")}
        </ul>

        <p>
          Only pool data changes.
          Existing inventory and RollTables
          are untouched.
        </p>
      `,

      yes:{label:"Save Pool"},
      no:{label:"Cancel"},
      rejectClose:false
    });

    if (!yes) return;

    // ========================================
    // 10. SAVE
    // ========================================

    await savePool({journal,state,old,p,unchanged},poolData,payload => JournalEntry.create(payload));

    ui.notifications.info(
      `Saved ${p.label}: ${p.entries.length} items, weight ${total}.`
    );

  } catch(e) {

    console.error("[AV Pool Manager]",e);

    ui.notifications.error(
      e.message,
      {permanent:true}
    );
  }

}
