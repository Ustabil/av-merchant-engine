(async () => {
  // AV Item Pool Manager v0.3 | Foundry V14

  const FLAG = "avItemPoolsV1";
  const REG = "avItemRegistryV1";
  const TITLE = "AV – Item Pools";

  const {DialogV2} = foundry.applications.api;

  const own = (o,k) =>
    Object.prototype.hasOwnProperty.call(o,k);

  const check = (ok,msg) => {
    if (!ok) throw new Error(msg);
  };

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

  const reserved = new Set([
    "curiosities",
    "exoticPotions",
    "__proto__",
    "constructor",
    "prototype"
  ]);

  const validId = id =>
    typeof id === "string" &&
    /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) &&
    !reserved.has(id);

  // ========================================
  // 1. LEGACY ITEM CATALOG
  // ========================================

  const MM = "Compendium.wanderers-guide-2-merchants-n-magic.items.Item.";
  const EE = "Compendium.wanderers-guide-to-enchanted-emporiums.magic-items.Item.";

  const items = {
    "Potion of Healing": [MM+"TZVTpRLZxo02wXYJ",50],
    "Potion of Greater Healing": [MM+"UTwB1Yzn2AMyu2r1",100],
    "Potion of Climbing": [MM+"y3N1V5LltGVq8nqR",25],
    "Potion of Water Breathing": [MM+"CwrDgSMsnxnm7TWS",50],
    "Potion of Animal Friendship": [MM+"5Vuz1gc7i6JT1Jfv",50],
    "Bag of Cooling": [MM+"G6bg3HGTbtisTGLD",50],
    "Buccaneer's Ring": [EE+"JSrRgIA3qIyW0NYM",50],
    "Bracers of Illumination": [EE+"TItXv16oMmWY5lMM",50],
    "Temperate Blanket": [MM+"Lwo3ScVyRYGM0uza",75],
    "Goodberry Hat": [MM+"o6uclkBD9e9D3hgY",100],
    "Goblet of Confidence": [MM+"6GqGuR7fufiZH9dw",100],
    "Extending Staff": [MM+"w6ZE6K1WBkIWmt5K",100],
    "Lawmaker's Pen": [EE+"n6VFDqe3TyLvF4GJ",100],
    "Starforged Trinket": [EE+"zw6wCsyauFaMVNKm",100],
    "Vial of Spiders": [MM+"nonDwdALfKHImkP8",100],
    "Amulet of Freshness": [MM+"Dl8LyZjeR2ReNKY6",100],
    "Luminous Larvae": [EE+"oqvTiZsGgTY7f1Bu",100],
    "Rope of Climbing": [MM+"nZiLyiCm4i12xuqD",300],
    "Bag of Shared Holding": [MM+"x45ETREEiFRItaSd",800],
    "Potion of Diminution": [MM+"odhI2ZIR918cnqdU",50],
    "Potion of Growth": [MM+"Duf9Ui9ASoDE35i8",100],
    "Potion of Gaseous Form": [MM+"tX5uwXZS092tJrzF",200],
    "Potion of Invisibility": [MM+"jIB4CJYLRPAEkCNv",200]
  };

  // ========================================
  // 2. PERSISTENT STORAGE
  // ========================================

  function locate(flag,fallback) {

    const found = game.journal.filter(j =>
      j.getFlag("world",flag) !== undefined
    );

    check(
      found.length <= 1,
      `Multiple ${flag} journals.`
    );

    const journal = found[0];

    return {
      journal,
      state:journal
        ? journal.getFlag("world",flag)
        : fallback
    };
  }

  function loadCatalog() {

    const {state} = locate(
      REG,
      {schema:1,entries:[]}
    );

    check(
      state?.schema === 1 &&
      Array.isArray(state.entries),
      "Invalid item registry."
    );

    const catalog = Object.assign(
      Object.create(null),
      items
    );

    const names = new Set(
      Object.keys(catalog).map(n=>n.toLowerCase())
    );

    const uuids = new Set(
      Object.values(catalog).map(r=>r[0])
    );

    for (const r of state.entries) {

      const n = String(r.name ?? "").trim();

      check(
        n &&
        !names.has(n.toLowerCase()) &&
        !uuids.has(r.uuid) &&
        !["__proto__","constructor","prototype"]
          .includes(n.toLowerCase()) &&
        typeof r.uuid === "string" &&
        r.uuid.startsWith("Compendium.") &&
        Number.isSafeInteger(r.price) &&
        r.price > 0,
        `Invalid registry item: ${n}`
      );

      catalog[n] = [r.uuid,r.price];

      names.add(n.toLowerCase());
      uuids.add(r.uuid);
    }

    return catalog;
  }

  // ========================================
  // 3. VALIDATION
  // ========================================

  function validate(p,catalog) {

    check(
      validId(p?.id) &&
      typeof p.label === "string" &&
      p.label.trim() &&
      Array.isArray(p.entries) &&
      p.entries.length > 0,
      "Invalid pool."
    );

    const seen = new Set();

    for (const r of p.entries) {

      check(
        own(catalog,r.name) &&
        !seen.has(r.name) &&
        Number.isInteger(r.weight) &&
        r.weight >= 1 &&
        r.weight <= 1000,
        `Invalid pool entry: ${r.name}`
      );

      seen.add(r.name);
    }
  }

  function checkProfiles(p) {

    for (const a of game.actors.values()) {

      const profile = a.getFlag(
        "world","avMerchantEngineV1"
      )?.profile;

      const g = profile?.random?.find(
        r => r.pool === p.id
      );

      if (!g) continue;

      const excluded = new Set([
        ...Object.keys(profile.fixed),
        ...profile.showcase
      ]);

      check(
        p.entries.filter(
          r=>!excluded.has(r.name)
        ).length >= g.count,
        `${a.name}: pool would be too small for ${g.count} slots.`
      );
    }
  }

  async function resolve(p,catalog) {

    const out = new Map();

    for (const r of p.entries) {

      const i = await fromUuid(
        catalog[r.name][0]
      );

      check(
        i?.documentName === "Item" &&
        i.name === r.name,
        `Missing/renamed source: ${r.name}`
      );

      out.set(r.name,i);
    }

    return out;
  }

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

})();
