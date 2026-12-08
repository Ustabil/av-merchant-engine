import { createPoolData } from '../storage/pool-data.js';
import { own, assert as check } from '../domain/common.js';

export async function itemPools() {
 const FLAG = 'avItemPoolsV1';
 const TITLE = 'AV – Item Pools';
 const {DialogV2} = foundry.applications.api;
 const {locate,loadCatalog,validate,checkProfiles,resolve} = createPoolData(game, uuid => fromUuid(uuid));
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

      check(
        old,
        "Select a saved pool first."
      );

      const docs = await resolve(old,catalog);

      const name = `AV – Pool – ${old.id}`;

      check(
        !game.tables.some(t=>t.name===name),
        `Table already exists: ${name}. Rename it to preserve the old snapshot before generating another.`
      );

      let max = 0;

      const results = old.entries.map(r=>{

        const min = max+1;

        max += r.weight;

        return {

          type:CONST.TABLE_RESULT_TYPES.DOCUMENT,

          documentUuid:catalog[r.name][0],

          name:r.name,

          img:docs.get(r.name).img,

          range:[min,max],

          weight:r.weight,

          drawn:false,

          flags:{
            world:{
              avPoolId:old.id,
              avPriceGp:catalog[r.name][1]
            }
          }
        };
      });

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

      unchanged();

      check(
        !game.tables.some(t=>t.name===name),
        "Table name now exists."
      );

      const table = await RollTable.create({

        name,

        formula:`1d${max}`,

        description:
          `Snapshot of AV item pool ${old.id}. Not automatically synced.`,

        replacement:false,

        displayRoll:false,

        ownership:{default:0},

        results
      });

      check(
        table?.results.size===results.length &&
        results.every(r=>
          table.results.some(x=>
            x.documentUuid===r.documentUuid &&
            JSON.stringify(x.range)===JSON.stringify(r.range)
          )
        ),
        "Table verification failed; inspect created table."
      );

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

    check(
      edited.entries.every(r=>
        Number.isInteger(r.weight) &&
        r.weight>=0 &&
        r.weight<=1000
      ),
      "Weights must be integers 0–1000."
    );

    const p = {
      ...edited,
      entries:edited.entries.filter(
        r=>r.weight>0
      )
    };

    check(
      old
        ? p.id===old.id
        : !ids.has(p.id),
      "Pool ID already exists or changed."
    );

    validate(p,catalog);

    checkProfiles(p);

    await resolve(p,catalog);

    const total = p.entries.reduce(
      (s,r)=>s+r.weight,
      0
    );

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

    unchanged();

    checkProfiles(p);

    const next = {

      schema:1,

      pools:old

        ? state.pools.map(
            x=>x.id===p.id?p:x
          )

        : [...state.pools,p]
    };

    const target = journal ??

      await JournalEntry.create({

        name:TITLE,

        ownership:{default:0},

        flags:{
          world:{
            [FLAG]:next
          }
        }
      });

    if (journal) {

      await target.setFlag(
        "world",
        FLAG,
        next
      );
    }

    check(
      JSON.stringify(
        target.getFlag("world",FLAG)
      )===JSON.stringify(next),
      "Pool readback failed."
    );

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
