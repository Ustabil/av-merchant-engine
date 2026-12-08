(async () => {
  // AV Merchant Engine v0.1
  // Foundry V14 / dnd5e 6.x

  const SCOPE = "world";
  const FLAG = "avMerchantEngineV1";

  const MM = "Compendium.wanderers-guide-2-merchants-n-magic.items.Item.";
  const EE = "Compendium.wanderers-guide-to-enchanted-emporiums.magic-items.Item.";

  // ========================================
  // 1. ITEM REGISTRY
  // Name -> [UUID, price in gp]
  // ========================================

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

  // Load persistent item registry.

  try {

      const registryJournals = game.journal.filter(j =>
      j.getFlag("world","avItemRegistryV1") !== undefined
      );

      if (registryJournals.length > 1) {
          throw new Error("Multiple AV item registries.");
      }

      const registry = registryJournals[0]
      ?.getFlag("world","avItemRegistryV1");

      if (registry) {

          if (
              registry.schema !== 1 ||
              !Array.isArray(registry.entries)
          ) {
              throw new Error("Unsupported item registry.");
          }

          const names = new Set(
              Object.keys(items).map(n => n.toLowerCase())
          );

          const uuids = new Set(
              Object.values(items).map(r => r[0])
          );

          for (const r of registry.entries) {

              const name = String(r.name ?? "").trim();
              const k = name.toLowerCase();

              if (
                  !name ||
                  names.has(k) ||
                  uuids.has(r.uuid) ||
                  ["__proto__","constructor","prototype"].includes(k) ||
                  typeof r.uuid !== "string" ||
                  !r.uuid.startsWith("Compendium.") ||
                  !Number.isSafeInteger(r.price) ||
                  r.price <= 0
              ) {
                  throw new Error(
                      `Invalid or duplicate registry item: ${name}`
                  );
              }

              items[name] = [r.uuid,r.price];

              names.add(k);
              uuids.add(r.uuid);
          }
      }

      console.log(
          "[AV Merchant Engine] Registry size:",
          Object.keys(items).length
      );

  } catch(e) {
      console.error("[AV Registry]",e);
      ui.notifications.error(e.message);
      return;
  }
  // ========================================
  // 2. REUSABLE ITEM POOLS
  // Name -> relative probability weight
  // ========================================

  const pools = {
    curiosities: {
      "Bag of Cooling":3,
      "Buccaneer's Ring":2,
      "Bracers of Illumination":2,
      "Temperate Blanket":2,
      "Goodberry Hat":2,
      "Goblet of Confidence":2,
      "Extending Staff":2,
      "Lawmaker's Pen":1,
      "Starforged Trinket":1,
      "Vial of Spiders":1,
      "Amulet of Freshness":1,
      "Luminous Larvae":1
    },

    exoticPotions: {
      "Potion of Diminution":3,
      "Potion of Growth":3,
      "Potion of Gaseous Form":1,
      "Potion of Invisibility":1
    }
  };


  // Load persistent custom item pools.

  try {

      const journals = game.journal.filter(j =>
      j.getFlag("world","avItemPoolsV1") !== undefined
      );

      if (journals.length > 1) {
          throw new Error("Multiple AV pool registries.");
      }

      const registry = journals[0]
      ?.getFlag("world","avItemPoolsV1");

      const ownKey = (o,k) =>
      Object.prototype.hasOwnProperty.call(o,k);

      if (registry !== undefined) {

          if (
              registry?.schema !== 1 ||
              !Array.isArray(registry.pools)
          ) {
              throw new Error("Unsupported AV pool schema.");
          }

          for (const p of registry.pools) {

              if (
                  typeof p.id !== "string" ||
                  !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(p.id) ||
                  ["__proto__","constructor","prototype"].includes(p.id) ||
                  ownKey(pools,p.id) ||
                  !Array.isArray(p.entries) ||
                  !p.entries.length
              ) {
                  throw new Error(
                      `Invalid or duplicate pool: ${p.id}`
                  );
              }

              const weights = Object.create(null);

              for (const r of p.entries) {

                  if (
                      !ownKey(items,r.name) ||
                      ownKey(weights,r.name) ||
                      !Number.isInteger(r.weight) ||
                      r.weight < 1 ||
                      r.weight > 1000
                  ) {
                      throw new Error(
                          `Invalid pool entry: ${p.id} / ${r.name}`
                      );
                  }

                  weights[r.name] = r.weight;
              }

              pools[p.id] = weights;
          }
      }

      console.log(
          "[AV Merchant Engine] Pools:",
          Object.keys(pools)
      );

  } catch (e) {

      console.error("[AV Pools]",e);

      ui.notifications.error(
          e.message,
          {permanent:true}
      );

      return;
  }

  // ========================================
  // 3. MERCHANT PROFILES
  // ========================================

  const basicPotions = {
    "Potion of Healing":10,
    "Potion of Greater Healing":2,
    "Potion of Climbing":3,
    "Potion of Water Breathing":3,
    "Potion of Animal Friendship":2
  };

  const profiles = {
    wrin: {
      id:"wrin",
      name:"Wrin's Wonders",
      fixed:{...basicPotions},
      random:[
        {
          pool:"curiosities",
          count:4,
          rotate:2
        }
      ],
      showcase:[
        "Rope of Climbing",
        "Bag of Shared Holding"
      ]
    },

    alchemyTest: {
      id:"alchemyTest",
      name:"Alchemist (TEST)",
      fixed:{
        ...basicPotions,
        "Potion of Healing":12
      },
      random:[
        {
          pool:"exoticPotions",
          count:2,
          rotate:1
        }
      ],
      showcase:[]
    }
  };

  // ========================================
  // 4. UTILITY FUNCTIONS
  // ========================================

  const clone = x =>
    JSON.parse(JSON.stringify(x));

  const own = (o,k) =>
    Object.prototype.hasOwnProperty.call(o,k);

  const esc = x => String(x).replace(
    /[&<>"']/g,
    c => ({
      "&":"&amp;",
      "<":"&lt;",
      ">":"&gt;",
      '"':"&quot;",
      "'":"&#39;"
    })[c]
  );

  const assert = (ok,msg) => {
    if (!ok) throw new Error(msg);
  };

  const qty = i => Number(i.system.quantity);

  const isMerchant = a =>
    a.getFlag("item-piles","data")?.type === "merchant" ||
    a.prototypeToken?.flags?.["item-piles"]?.data?.type === "merchant";

  const list = a =>
    Array.from(a.items.values());

    const manualProtection = a =>
      a?.getFlag(SCOPE,"avMerchantProtectedIds") ?? [];

    const keep = i =>
      manualProtection(i.parent).includes(i.id) ||
    i.getFlag(SCOPE,"avMerchantKeep") === true ||
    [
      i.getFlag("item-piles","item"),
      i.getFlag("item-piles","system")
    ].some(f =>
      f?.keepOnMerchant ||
      f?.isService ||
      f?.service
    );

  function signature(i) {
    const d = i.toObject();

    delete d._stats;
    delete d.sort;

    return JSON.stringify(d);
  }

  function snapshot(a) {
    return JSON.stringify([
      a.getFlag(SCOPE,FLAG),
      manualProtection(a),
      list(a).map(signature)
    ]);
  }

  function validate(p) {

    assert(
      p &&
      typeof p.id === "string" && p.id &&
      typeof p.name === "string" && p.name,
      "Invalid profile ID/name."
    );

    assert(
      p.fixed &&
      typeof p.fixed === "object" &&
      !Array.isArray(p.fixed) &&
      Array.isArray(p.random) &&
      Array.isArray(p.showcase),
      "Invalid profile structure."
    );

    const names = [
      ...Object.keys(p.fixed),
      ...p.showcase
    ];

    assert(
      names.every(n =>
        typeof n === "string" && own(items,n)
      ),
      "Unknown fixed/showcase item."
    );

    assert(
      new Set(names).size === names.length,
      "Duplicate fixed/showcase item."
    );

    assert(
      Object.values(p.fixed).every(q =>
        Number.isInteger(q) &&
        q > 0 &&
        q <= 1000
      ),
      "Invalid fixed quantity."
    );

    const used = new Set();

    for (const g of p.random) {

      assert(
        g &&
        own(pools,g.pool) &&
        !used.has(g.pool),
        "Unknown or duplicate pool."
      );

      used.add(g.pool);

      assert(
        Number.isInteger(g.count) &&
        g.count >= 0 &&
        g.count <= 50 &&
        Number.isInteger(g.rotate) &&
        g.rotate >= 0 &&
        g.rotate <= g.count,
        "Invalid random count/rotate."
      );

      assert(
        Object.keys(pools[g.pool])
          .filter(n => !names.includes(n))
          .length >= g.count,
        "Not enough eligible items in pool."
      );
    }

    return clone(p);
  }

  function draw(pool,blocked) {

    const options = Object.entries(pools[pool])
      .filter(([n,w]) => !blocked.has(n) && w > 0);

    if (!options.length) return null;

    let r = Math.random() *
      options.reduce((s,[,w]) => s+w,0);

    return options.find(([,w]) =>
      (r -= w) < 0
    )?.[0] ?? options.at(-1)[0];
  }

  function linked(a,r) {

    const i = a.items.get(r.id);

    if (!i ||
        i.name !== r.name ||
        !own(items,r.name)) return null;

    const ownStock =
      i.getFlag(SCOPE,"avMerchantOwner") === a.uuid &&
      i.getFlag(SCOPE,"avMerchantSource") === items[r.name][0];

    const legacy =
      r.legacy === true &&
      i.getFlag(SCOPE,"avWrinSource") === items[r.name][0];

    return ownStock || legacy ? i : null;
  }

  // ========================================
  // 5. INVENTORY ENGINE
  // Plan all changes before applying them.
  // ========================================

  function plan(a,p,old,op) {

    const inventory = list(a);

    const byName = n =>
      inventory.filter(i => i.name === n);

    const managed = (old?.managed ?? [])
      .filter(r => linked(a,r))
      .map(clone);

    const add = [];
    const update = [];
    const remove = [];
    const notes = [];

    const blocked = new Set([
      ...inventory.map(i => i.name),
      ...Object.keys(p.fixed),
      ...p.showcase
    ]);

    const push = (name,quantity,kind,pool=null) =>
      add.push({name,quantity,kind,pool});

    // MIGRATE LEGACY WRIN INVENTORY

    if (op === "migrate") {

      for (const i of inventory) {

        const n = i.name;

        if (!own(items,n) ||
            i.getFlag(SCOPE,"avWrinSource") !== items[n][0]) {
          continue;
        }

        const g = p.random.find(g =>
          own(pools[g.pool],n)
        );

        const kind =
          own(p.fixed,n) ? "fixed" :
          p.showcase.includes(n) ? "showcase" :
          g ? "random" : null;

        if (!kind) continue;

        if (byName(n).length !== 1) {
          notes.push(`Not adopted: duplicate ${n}`);
          continue;
        }

        managed.push({
          id:i.id,
          name:n,
          kind,
          pool:kind === "random" ? g.pool : null,
          legacy:true,
          signature:signature(i)
        });
      }

      return {managed,add,update,remove,notes};
    }

    // FIXED STOCK

    if (["initialize","restock","full"].includes(op)) {

      for (const [name,target] of Object.entries(p.fixed)) {

        const matches = byName(name);

        const r = managed.find(r =>
          r.name === name &&
          r.kind === "fixed"
        );

        if (matches.length === 0) {
          push(name,target,"fixed");
          continue;
        }

        if (matches.length !== 1 ||
            !r ||
            matches[0].id !== r.id) {

          notes.push(`Protected conflict: ${name}`);
          continue;
        }

        const i = matches[0];
        const q = qty(i);

        if (!Number.isInteger(q) || q < 0) {
          notes.push(`Invalid quantity: ${name}`);
          continue;
        }

        if (keep(i)) {
          notes.push(`Protected fixed stock: ${name}`);
          continue;
        }

        if (q < target) {
          update.push({
            id:i.id,
            name,
            from:q,
            to:target
          });
        }
      }
    }

    // SHOWCASE ITEMS

    if (["initialize","showcase"].includes(op)) {

      for (const name of p.showcase) {

        if (!byName(name).length) {
          push(name,1,"showcase");
        } else {
          notes.push(`Existing showcase protected: ${name}`);
        }
      }
    }

    // RANDOM INVENTORY

    if (["initialize","rotate","full"].includes(op)) {

      for (const g of p.random) {

        // Remove sold-out managed random stock.

        const soldOut = managed.filter(r => {

        if (
            r.kind !== "random" ||
            r.pool !== g.pool
        ) return false;

        const i = linked(a,r);

        return i &&
            qty(i) === 0 &&
            !keep(i) &&
            byName(r.name).length === 1;
        });

        for (const r of soldOut) {
        remove.push({
            ...r,
            soldOut:true,
            signature:signature(linked(a,r))
        });
        }

        const present = managed.filter(r =>
          r.kind === "random" &&
          r.pool === g.pool &&
          qty(linked(a,r)) !== 0
        );

        // Fill empty stock slots.

        for (let k=present.length; k<g.count; k++) {

          const n = draw(g.pool,blocked);

          if (!n) {
            notes.push(`Pool exhausted: ${g.pool}`);
            break;
          }

          blocked.add(n);
          push(n,1,"random",g.pool);
        }

        if (op === "initialize" ||
            present.length > g.count) continue;

        // Only untouched managed items can be rotated.

        const candidates = present.filter(r => {

          const i = linked(a,r);

          return !keep(i) &&
            qty(i) === 1 &&
            byName(r.name).length === 1 &&
            signature(i) === r.signature;
        });

        for (let k=0; k<g.rotate && candidates.length; k++) {

          const n = draw(g.pool,blocked);

          if (!n) {
            notes.push(`No fresh replacement: ${g.pool}`);
            break;
          }

          const r = candidates.splice(
            Math.floor(Math.random()*candidates.length),
            1
          )[0];

          blocked.add(n);

          push(n,1,"random",g.pool);
          remove.push(r);
        }

        if (remove.filter(r =>
            r.pool === g.pool && !r.soldOut
        ).length < g.rotate) {

          notes.push(`Fewer eligible rotations: ${g.pool}`);
        }
      }
    }

    return {managed,add,update,remove,notes};
  }

  // ========================================
  // 6. GM USER INTERFACE
  // ========================================

  try {

    assert(game.user.isGM,"GM only.");

    assert(
      game.system.id === "dnd5e" &&
      game.modules.get("item-piles")?.active &&
      game.modules.get("itempilesdnd5e")?.active,
      "Activate Item Piles and D&D5e integration."
    );

    const {DialogV2} = foundry.applications.api;

    const actors = Array.from(game.actors.values())
      .sort((a,b) =>
        Number(isMerchant(b)) -
        Number(isMerchant(a)) ||
        a.name.localeCompare(b.name)
      );

    const options = actors.map(a => `
      <option value="${esc(a.uuid)}">
        ${isMerchant(a) ? "[Merchant] " : ""}
        ${esc(a.name)}
      </option>
    `).join("");

    // SELECT MERCHANT

    const uuid = await DialogV2.prompt({

      window:{
        title:"AV Merchant Engine v0.1"
      },

      content:`
        <div class="form-group">
          <label>Actor</label>
          <select name="actor">
            <option value="">Select...</option>
            <option value="__AV_BULK__">★ Bulk Merchant Manager</option>
            ${options}
          </select>
        </div>

        <div class="form-group">
          <label>Manual UUID (overrides list)</label>
          <input name="uuid" placeholder="Actor.xxxxx">
        </div>
      `,

      ok:{
        label:"Continue",
        callback:(_e,b) =>
          b.form.elements.uuid.value.trim() ||
          b.form.elements.actor.value
      },

      rejectClose:false
    });

    if (!uuid) return;


    // ========================================
    // BULK MERCHANT MANAGEMENT v0.5a
    // Preview only
    // ========================================

    if (uuid === "__AV_BULK__") {

      const merchants = actors.filter(m => {

        const s = m.getFlag(SCOPE,FLAG);

        return isMerchant(m) &&
        s?.schema === 1 &&
        Array.isArray(s.managed);
      });

      assert(
        merchants.length,
        "No initialized AV merchants found."
      );

      // ----------------------------------------
      // SELECT MERCHANTS
      // ----------------------------------------

      const request = await DialogV2.prompt({

        window:{
          title:"AV – Bulk Merchant Manager",
          resizable:true
        },

        position:{
          width:Math.min(1100,window.innerWidth-80)
        },

        content:`

        <p>
        Select initialized merchants.
        Preview only: no inventory changes.
        </p>

        <div class="form-group">
        <label>Operation</label>

        <select name="bulkOp">

        <option value="restock">
        Restock
        </option>

        <option value="rotate">
        Rotate
        </option>

        <option value="full">
        Restock &amp; Rotate
        </option>

        <option value="showcase">
        Populate Missing Showcase
        </option>

        </select>
        </div>

        <div style="max-height:440px;overflow:auto">

        <table>

        <thead>

        <tr>
        <th>Select</th>
        <th>Merchant</th>
        <th>Profile</th>
        <th>Managed / total</th>
        <th>Last engine operation</th>
        </tr>

        </thead>

        <tbody>

        ${merchants.map((m,k)=>{

          const s = m.getFlag(SCOPE,FLAG);
          const last = Number(s.lastRun);

          return `

          <tr>

          <td>
          <input type="checkbox" name="m${k}">
          </td>

          <td>${esc(m.name)}</td>

          <td>
          ${esc(s.profile?.name ?? "Invalid profile")}
          </td>

          <td>
          ${s.managed.filter(r=>linked(m,r)).length}
          / ${m.items.size}
          </td>

          <td>
          ${esc(s.lastOperation ?? "—")}

          <br>

          ${esc(
            last>0 && Number.isFinite(last)
            ? new Date(last).toLocaleString()
            : "—"
          )}
          </td>

          </tr>
          `;

        }).join("")}

        </tbody>

        </table>

        </div>
        `,

        ok:{
          label:"Preview selected merchants",

          callback:(_e,b)=>({

            op:b.form.elements
            .namedItem("bulkOp").value,

                            ids:merchants.filter((m,k)=>
                            b.form.elements.namedItem(`m${k}`).checked
                            ).map(m=>m.id)

          })
        },

        rejectClose:false
      });

      if (!request) return;

      assert(
        request.ids.length,
        "Select at least one merchant."
      );

      assert(
        ["restock","rotate","full","showcase"]
        .includes(request.op),
             "Invalid bulk operation."
      );

      // ----------------------------------------
      // PLAN EACH MERCHANT
      // ----------------------------------------

      const reports = [];

      for (const id of request.ids) {

        const m = game.actors.get(id);
        const name = m?.name ?? id;

        try {

          assert(
            m && isMerchant(m),
                 "Merchant unavailable."
          );

          const state = m.getFlag(SCOPE,FLAG);

          assert(
            state?.schema === 1 &&
            Array.isArray(state.managed),
                 "Invalid engine state."
          );

          const profile = validate(state.profile);

          const before = snapshot(m);

          const q = plan(
            m,
            profile,
            state,
            request.op
          );

          // Validate all required item sources.

          for (const r of q.add) {

            const source = await fromUuid(
              items[r.name][0]
            );

            assert(
              source?.documentName === "Item" &&
              source.name === r.name,
              `Source missing or renamed: ${r.name}`
            );
          }

          assert(
            snapshot(m) === before,
                 "Inventory changed during preview."
          );

          reports.push({
            name,
            q
          });

        } catch(e) {

          reports.push({
            name,
            error:e.message ?? String(e)
          });

        }
      }

      // ----------------------------------------
      // BUILD BULK REPORT
      // ----------------------------------------

      const good = reports.filter(r=>r.q);

      const total = k => good.reduce(
        (sum,r)=>sum+r.q[k].length,
                                     0
      );

      await DialogV2.prompt({

        window:{
          title:"AV – Bulk Preview (read only)",
                            resizable:true
        },

        position:{
          width:Math.min(1100,window.innerWidth-80)
        },

        content:`

        <h3>
        ${esc(request.op)} |
        ${good.length}/${reports.length} valid
        </h3>

        <p>
        Total:
        +${total("add")} /
        ~${total("update")} /
        -${total("remove")}
        </p>

        <div style="max-height:500px;overflow:auto">

        ${reports.map(r=>{

          if (r.error) return `

            <h4>${esc(r.name)}</h4>

            <p>ERROR: ${esc(r.error)}</p>

            `;

          const q = r.q;

          const lines = [

            ...q.add.map(x=>
            `ADD ${x.quantity} × ${x.name}`
            ),

            ...q.update.map(x=>
            `RESTOCK ${x.name}: ${x.from} → ${x.to}`
            ),

            ...q.remove.map(x=>
            `REMOVE ${x.name}`
            ),

            ...q.notes.map(n=>`NOTE: ${n}`)

          ];

          return `

          <details open>

          <summary>

          <b>${esc(r.name)}</b>

          — +${q.add.length} /
          ~${q.update.length} /
          -${q.remove.length}

          </summary>

          ${lines.length

            ? `<ul>${lines.map(l=>
              `<li>${esc(l)}</li>`
            ).join("")}</ul>`

            : "<p>No inventory changes planned.</p>"
          }

          </details>
          `;

        }).join("")}

        </div>

        <p>
        No changes applied.
        Random draws are illustrative and will be
        redrawn if you run another preview or
        an individual operation.
        </p>
        `,

        ok:{label:"Close"},

        rejectClose:false
      });

      return;
    }


    const a = await fromUuid(uuid);

    assert(
      a?.documentName === "Actor" &&
      !a.isToken &&
      game.actors.has(a.id),
      "Choose a world Actor."
    );

    assert(
      isMerchant(a),
      "Item Piles merchant flag not detected. Check merchant configuration."
    );

    const old = a.getFlag(SCOPE,FLAG);

    assert(
      !old ||
      (old.schema === 1 && Array.isArray(old.managed)),
      "Unsupported saved engine state."
    );

    const legacy = Boolean(
      a.getFlag(SCOPE,"avWrinShopSetupV1")
    );

    // SELECT OPERATION

    const actions = old
      ? [
          ["restock","Restock"],
          ["rotate","Rotate"],
          ["full","Restock & Rotate"],
          ["edit","Edit Profile / Inventory Status"],
          ["export","Export Profile"],
          ["protect","Inventory Audit & Protection"],
          ["manage","Manage Inventory"],
          ["showcase","Populate Missing Showcase"]
        ]
      : legacy
        ? [
            ["migrate","Migrate Wrin (no stock changes)"]
          ]
        : [
            ["initialize","Initialize"]
          ];

    const choice = await DialogV2.prompt({

      window:{
        title:`AV – ${a.name}`
      },

      content:`
        <p>
          ${
            old
            ? `Saved profile: ${esc(old.profile.name)}`
            : legacy
              ? "Existing Wrin setup detected."
              : "No saved profile."
          }
        </p>

        <div class="form-group">
          <label>Operation</label>
          <select name="op">
            ${actions.map(([v,l]) =>
              `<option value="${v}">${l}</option>`
            ).join("")}
          </select>
        </div>

        ${
          !old && !legacy
          ? `
            <div class="form-group">
              <label>Profile</label>
              <select name="profile">
                <option value="wrin">Wrin</option>
                <option value="alchemyTest">
                  Alchemist (TEST)
                </option>
              </select>
            </div>

            <label>
              Custom profile JSON
              (optional, overrides dropdown)
            </label>

            <textarea name="json" rows="6"></textarea>
          `
          : ""
        }
      `,

      ok:{
        label:"Continue",
        callback:(_e,b) => {

          const f = b.form.elements;

          return {
            op:f.op.value,
            profile:f.profile?.value,
            json:f.json?.value.trim()
          };
        }
      },

      rejectClose:false
    });

    if (!choice) return;

    assert(
      actions.some(([op]) => op === choice.op),
      "Invalid operation."
    );

    const p = validate(
      old
      ? old.profile
      : legacy
        ? profiles.wrin
        : choice.json
          ? JSON.parse(choice.json)
          : profiles[choice.profile]
    );


    // ========================================
    // MERCHANT PROFILE EDITOR v0.4a
    // ========================================

    if (choice.op === "edit") {

      const beforeEdit = snapshot(a);

      const validManaged = old.managed.filter(
        r => linked(a,r)
      );

      const byId = new Map(
        validManaged.map(r => [r.id,r])
      );

      const names = Object.keys(items)
      .sort((x,y) => x.localeCompare(y));

      const inventory = list(a);

      const groups = new Map(
        p.random.map(g => [g.pool,g])
      );

      const poolIds = [...new Set([
        ...groups.keys(),
                                  ...Object.keys(pools).sort()
      ])];

      const status = i => {

        const r = byId.get(i.id);

        if (!r) return "Unmanaged";

        return r.kind +
        (keep(i) ? " / protected" : "");
      };

      // ----------------------------------------
      // PROFILE EDITOR DIALOG
      // ----------------------------------------

      const edited = await DialogV2.prompt({

        window:{
          title:`AV – Edit ${a.name}`,
          resizable:true
        },

        position:{
          width:Math.min(1000,window.innerWidth - 80)
        },

        content:`

        <p>Profile ID: <b>${esc(p.id)}</b></p>

        <div class="form-group">
        <label>Profile name</label>
        <input name="profileName"
        value="${esc(p.name)}">
        </div>

        <h3>Fixed Stock &amp; Showcase</h3>

        <p>Fixed quantity 0 = not in fixed stock.</p>

        <div style="max-height:340px;overflow:auto">

        <table>
        <thead>
        <tr>
        <th>Item</th>
        <th>GP</th>
        <th>In stock</th>
        <th>Fixed qty</th>
        <th>Showcase</th>
        </tr>
        </thead>

        <tbody>

        ${names.map((n,k) => {

          const current = inventory.filter(
            i => i.name === n
          );

          return `
          <tr>

          <td>${esc(n)}</td>

          <td>${items[n][1]}</td>

          <td>
          ${current.length
            ? current.map(i =>
            `${esc(qty(i))} (${esc(status(i))})`
            ).join("<br>")
            : "—"}
            </td>

            <td>
            <input type="number"
            name="f${k}"
            min="0"
            max="1000"
            step="1"
            value="${own(p.fixed,n) ? p.fixed[n] : 0}"
            style="width:70px">
            </td>

            <td>
            <input type="checkbox"
            name="s${k}"
            ${p.showcase.includes(n)
              ? "checked"
              : ""}>
              </td>

              </tr>
              `;

        }).join("")}

        </tbody>
        </table>
        </div>

        <h3>Random Pools</h3>

        <p>
        Count 0 = pool disabled.
        Rotate = replacements per run.
        </p>

        <div style="max-height:220px;overflow:auto">

        <table>

        <thead>
        <tr>
        <th>Pool ID</th>
        <th>Items</th>
        <th>Count</th>
        <th>Rotate</th>
        </tr>
        </thead>

        <tbody>

        ${poolIds.map((id,k) => `

          <tr>

          <td>${esc(id)}</td>

          <td>${Object.keys(pools[id]).length}</td>

          <td>
          <input name="c${k}"
          type="number"
          min="0"
          max="50"
          step="1"
          value="${groups.get(id)?.count ?? 0}"
          style="width:65px">
          </td>

          <td>
          <input name="r${k}"
          type="number"
          min="0"
          max="50"
          step="1"
          value="${groups.get(id)?.rotate ?? 0}"
          style="width:65px">
          </td>

          </tr>

          `).join("")}

          </tbody>

          </table>

          </div>

          <details>

          <summary>
          Current inventory (${inventory.length} documents)
          </summary>

          <ul>
          ${inventory.map(i => `
            <li>
            ${esc(i.name)} —
            ${esc(Number.isFinite(qty(i)) ? qty(i) : "—")} —
            ${esc(status(i))}
            </li>
            `).join("")}
            </ul>

            </details>

            `,

            ok:{
              label:"Review profile",

              callback:(_e,b) => {

                const f = b.form.elements;

                return {

                  name:f.profileName.value.trim(),

                                           fixed:names.map((n,k) => [
                                             n,
                                             Number(f[`f${k}`].value)
                                           ]),

                                           showcase:names.filter(
                                             (n,k) => f[`s${k}`].checked
                                           ),

                                           random:poolIds.map((id,k) => ({

                                             pool:id,

                                             count:Number(f[`c${k}`].value),

                                                                         rotate:Number(f[`r${k}`].value)

                                           }))
                };
              }
            },

            rejectClose:false
      });

      if (!edited) return;

      // ----------------------------------------
      // VALIDATE EDITED PROFILE
      // ----------------------------------------

      assert(
        edited.fixed.every(([,q]) =>
        Number.isInteger(q) &&
        q >= 0 &&
        q <= 1000
        ),
        "Invalid fixed quantity."
      );

      assert(
        edited.random.every(g =>
        Number.isInteger(g.count) &&
        g.count >= 0 &&
        g.count <= 50 &&
        Number.isInteger(g.rotate) &&
        g.rotate >= 0 &&
        g.rotate <= 50
        ),
        "Invalid random settings."
      );

      const nextProfile = validate({

        ...p,

        name:edited.name,

        fixed:Object.fromEntries(
          edited.fixed.filter(([,q]) => q > 0)
        ),

        showcase:edited.showcase,

        random:edited.random.filter(
          g => g.count > 0
        )

      });

      // ----------------------------------------
      // RECLASSIFY MANAGED ITEMS
      // ----------------------------------------

      const retained = [];
      const changes = [];
      const warnings = [];

      for (const r of validManaged) {

        const matches = nextProfile.random.filter(
          g => own(pools[g.pool],r.name)
        );

        const group = matches.find(
          g => g.pool === r.pool
        ) ?? matches[0];

        const kind =
        own(nextProfile.fixed,r.name)
        ? "fixed"
        : nextProfile.showcase.includes(r.name)
        ? "showcase"
        : group
        ? "random"
        : null;

        if (!kind) {

          changes.push(
            `${r.name}: ${r.kind} → unmanaged (kept in shop)`
          );

          continue;
        }

        const pool =
        kind === "random" ? group.pool : null;

        if (kind !== r.kind || pool !== r.pool) {

          changes.push(
            `${r.name}: ` +
            `${r.kind}${r.pool ? `/${r.pool}` : ""} → ` +
            `${kind}${pool ? `/${pool}` : ""}`
          );
        }

        retained.push({
          ...clone(r),
                      kind,
                      pool
        });
      }

      const retainedIds = new Set(
        retained.map(r => r.id)
      );

      // ----------------------------------------
      // CHECK INVENTORY CONFLICTS
      // ----------------------------------------

      for (const n of Object.keys(nextProfile.fixed)) {

        const matches = inventory.filter(
          i => i.name === n
        );

        if (
          matches.length &&
          (
            matches.length !== 1 ||
            !retainedIds.has(matches[0].id)
          )
        ) {

          warnings.push(
            `${n}: existing unmanaged/duplicate stock may block restock.`
          );
        }
      }

      for (const g of nextProfile.random) {

        const active = retained.filter(r =>
        r.kind === "random" &&
        r.pool === g.pool &&
        qty(linked(a,r)) !== 0
        ).length;

        if (active > g.count) {

          warnings.push(
            `${g.pool}: ${active} existing managed items ` +
            `exceed target ${g.count}; reduce manually ` +
            `or let sales reduce stock.`
          );
        }

        if (
          nextProfile.random.some(h =>
          h.pool !== g.pool &&
          Object.keys(pools[g.pool]).some(
            n => own(pools[h.pool],n)
          )
          )
        ) {

          warnings.push(
            `${g.pool}: overlapping pools can limit unique draws.`
          );
        }
      }

      const missingShowcase =
      nextProfile.showcase.filter(
        n => !inventory.some(i => i.name === n)
      );

      if (missingShowcase.length) {

        warnings.push(
          `Missing showcase (not auto-added): ` +
          missingShowcase.join(", ")
        );
      }

      // ----------------------------------------
      // BUILD PROFILE DIFF
      // ----------------------------------------

      const lines = Object.keys({
        ...p.fixed,
        ...nextProfile.fixed
      })
      .filter(n =>
      (p.fixed[n] ?? 0) !==
      (nextProfile.fixed[n] ?? 0)
      )
      .map(n =>
      `${n}: ${p.fixed[n] ?? 0} → ` +
      `${nextProfile.fixed[n] ?? 0}`
      );

      const newGroups = new Map(
        nextProfile.random.map(g => [g.pool,g])
      );

      for (const id of poolIds) {

        const prev = groups.get(id);
        const next = newGroups.get(id);

        if (
          (prev?.count ?? 0) !== (next?.count ?? 0) ||
          (prev?.rotate ?? 0) !== (next?.rotate ?? 0)
        ) {

          lines.push(
            `${id}: count ${prev?.count ?? 0} → ` +
            `${next?.count ?? 0}, rotate ` +
            `${prev?.rotate ?? 0} → ${next?.rotate ?? 0}`
          );
        }
      }

      if (p.name !== nextProfile.name) {

        lines.push(
          `Name: ${p.name} → ${nextProfile.name}`
        );
      }

      for (const n of nextProfile.showcase.filter(
        n => !p.showcase.includes(n)
      )) {
        lines.push(`Showcase + ${n}`);
      }

      for (const n of p.showcase.filter(
        n => !nextProfile.showcase.includes(n)
      )) {
        lines.push(`Showcase - ${n}`);
      }

      const htmlList = rows => rows.length

      ? `<ul>${rows.map(n =>
        `<li>${esc(n)}</li>`
      ).join("")}</ul>`

      : "<p>None</p>";

      // ----------------------------------------
      // PREVIEW
      // ----------------------------------------

      const approved = await DialogV2.confirm({

        window:{
          title:"AV – Preview profile changes"
        },

        content:`

        <h3>${esc(a.name)}</h3>

        <p>Inventory: +0 / ~0 / -0</p>

        <h4>Profile changes</h4>
        ${htmlList(lines)}

        <h4>Management changes</h4>
        ${htmlList(changes)}

        <h4>Notes</h4>
        ${htmlList(warnings)}

        <p>
        Save Actor metadata only.
        Run Restock / Rotate separately.
        </p>

        `,

        yes:{label:"Save profile"},
        no:{label:"Cancel"},
        rejectClose:false
      });

      if (!approved) return;

      // ----------------------------------------
      // SAVE PROFILE
      // ----------------------------------------

      assert(
        snapshot(a) === beforeEdit,
             "Inventory or profile changed. Run again."
      );

      assert(
        typeof _replace === "function",
        "Foundry V14 replacement operator unavailable. Nothing saved."
      );

      const next = {

        ...clone(old),

 profile:nextProfile,

 managed:retained,

 lastOperation:"editProfile",

 lastRun:Date.now()

      };

      await a.update({
        [`flags.${SCOPE}.${FLAG}`]:_replace(next)
      });

      const saved = a.getFlag(SCOPE,FLAG);

      assert(
        JSON.stringify(saved?.profile) ===
        JSON.stringify(next.profile) &&
        JSON.stringify(saved?.managed) ===
        JSON.stringify(next.managed),
             "Profile verification failed. Inspect Actor flags before retry."
      );

      console.log("[AV Profile Editor]",{
        profile:saved.profile,
        managed:saved.managed,
        changes,
        warnings
      });

      ui.notifications.info(
        `AV: ${a.name} profile saved. Inventory unchanged.`
      );

      return;
    }


    // ========================================
    // INVENTORY AUDIT & PROTECTION v0.4b
    // ========================================

    if (choice.op === "protect") {

      const before = snapshot(a);

      const previous = new Set(
        manualProtection(a)
      );

      const records = old.managed.filter(
        r => linked(a,r)
      );

      const byId = new Map(
        records.map(r => [r.id,r])
      );

      const inventory = list(a).sort(
        (x,y) => x.name.localeCompare(y.name)
      );

      // ----------------------------------------
      // INVENTORY AUDIT
      // ----------------------------------------

      const audit = [

        ...Object.entries(p.fixed).map(([n,target]) => {

          const matches = inventory.filter(
            i => i.name === n
          );

          const r = records.find(
            r => r.kind === "fixed" && r.name === n
          );

          const i = r ? linked(a,r) : null;

          return `Fixed: ${n} — ` +
          `${i ? qty(i) : 0}/${target} managed` +
          (
            matches.length &&
            (!i || matches.length !== 1)
            ? " (unmanaged/duplicate conflict)"
            : ""
          );

        }),

        ...p.random.map(g => {

          const rows = records.filter(
            r => r.kind === "random" &&
            r.pool === g.pool
          );

          const active = rows.filter(
            r => qty(linked(a,r)) > 0
          ).length;

          const soldOut = rows.filter(
            r => qty(linked(a,r)) === 0
          ).length;

          return `Random: ${g.pool} — ` +
          `${active}/${g.count} active; ` +
          `${soldOut} sold out`;

        }),

        ...p.showcase.map(n =>

        `Showcase: ${n} — ` +

        (
          inventory.some(
            i => i.name === n && qty(i) > 0
          )
          ? "in stock"
          : "missing/sold out"
        )

        )

      ];

      // ----------------------------------------
      // PROTECTION EDITOR
      // ----------------------------------------

      const selected = await DialogV2.prompt({

        window:{
          title:`AV – Inventory audit: ${a.name}`
        },

        content:`

        <h3>Stock audit</h3>

        <ul>
        ${audit.map(s =>
          `<li>${esc(s)}</li>`
        ).join("")}
        </ul>

        <p>
        Managed: ${records.length} |
        Unmanaged: ${
          inventory.filter(
            i => !byId.has(i.id)
          ).length
        }
        </p>

        <p>
        Check items to protect from automatic
        restock and removal.
        Other keep flags are not changed.
        </p>

        <div style="max-height:420px;overflow:auto">

        <table>

        <thead>
        <tr>
        <th>Item</th>
        <th>Qty</th>
        <th>Role</th>
        <th>Protect</th>
        </tr>
        </thead>

        <tbody>

        ${inventory.map((i,k) => `

          <tr>

          <td>${esc(i.name)}</td>

          <td>${esc(qty(i))}</td>

          <td>
          ${esc(
            byId.get(i.id)?.kind ?? "unmanaged"
          )}

          ${
            keep(i) && !previous.has(i.id)
            ? " (other keep flag)"
            : ""
          }
          </td>

          <td>
          <input
          type="checkbox"
          name="protect${k}"
          ${previous.has(i.id) ? "checked" : ""}
          >
          </td>

          </tr>

          `).join("")}

          </tbody>

          </table>

          </div>
          `,

          ok:{
            label:"Review protection",

            callback:(_e,b) =>
            inventory.filter((i,k) =>
            b.form.elements[`protect${k}`].checked
            ).map(i => i.id)
          },

          rejectClose:false
      });

      if (!Array.isArray(selected)) return;

      // ----------------------------------------
      // PREVIEW
      // ----------------------------------------

      const next = new Set(selected);

      const added = inventory.filter(
        i => next.has(i.id) && !previous.has(i.id)
      );

      const removed = inventory.filter(
        i => previous.has(i.id) && !next.has(i.id)
      );

      const yes = await DialogV2.confirm({

        window:{
          title:"AV – Save protection?"
        },

        content:`

        <p>Inventory: +0 / ~0 / -0</p>

        <p>
        Protect:
        ${esc(
          added.map(i=>i.name).join(", ") || "None"
        )}
        </p>

        <p>
        Unprotect:
        ${esc(
          removed.map(i=>i.name).join(", ") || "None"
        )}
        </p>

        <p>Other keep flags remain active.</p>
        `,

        yes:{label:"Save"},
        no:{label:"Cancel"},
        rejectClose:false
      });

      if (!yes) return;

      // ----------------------------------------
      // SAVE ACTOR METADATA
      // ----------------------------------------

      assert(
        snapshot(a) === before,
             "Inventory or protection changed. Run again."
      );

      await a.setFlag(
        SCOPE,
        "avMerchantProtectedIds",
        selected
      );

      assert(
        JSON.stringify(manualProtection(a)) ===
        JSON.stringify(selected),
             "Protection readback failed."
      );

      ui.notifications.info(
        `AV: protection saved for ${selected.length} items. ` +
        `Inventory unchanged.`
      );

      return;
    }



    // ========================================
    // INVENTORY MANAGEMENT v0.4c
    // ========================================

    if (choice.op === "manage") {

      const before = snapshot(a);
      const inventory = list(a);

      const records = new Map(
        old.managed
        .filter(r => linked(a,r))
        .map(r => [r.id,r])
      );

      const tagged = i =>
      own(items,i.name) && (
        (
          i.getFlag(SCOPE,"avMerchantOwner") === a.uuid &&
          i.getFlag(SCOPE,"avMerchantSource") === items[i.name][0]
        ) ||
        (
          legacy &&
          i.getFlag(SCOPE,"avWrinSource") === items[i.name][0]
        )
      );

      const role = i =>
      records.get(i.id)?.kind ??
      (tagged(i) ? "Detached (AV)" : "Unmanaged");

      // ----------------------------------------
      // SELECT ITEM AND OPERATION
      // ----------------------------------------

      const request = await DialogV2.prompt({

        window:{
          title:`AV – Manage ${a.name}`
        },

        content:`

        <p>Only explicitly selected items are affected.</p>

        <div class="form-group">

        <label>Item</label>

        <select name="item">

        <option value="">Select item...</option>

        ${inventory.map(i=>`
          <option value="${esc(i.id)}">
          ${esc(i.name)} |
          Qty ${esc(qty(i))} |
          ${esc(role(i))}
          ${keep(i)?" | Protected":""}
          </option>
          `).join("")}

          </select>

          </div>

          <div class="form-group">

          <label>Action</label>

          <select name="action">

          <option value="adopt">
          Adopt
          </option>

          <option value="release">
          Release (keep item)
          </option>

          <option value="cleanup">
          Delete detached AV item
          </option>

          </select>

          </div>
          `,

          ok:{
            label:"Review",

            callback:(_e,b)=>({
              id:b.form.elements.namedItem("item")?.value,
              op:b.form.elements.namedItem("action")?.value
            })
          },

          rejectClose:false
      });

      if (!request) return;

      assert(
        request.id,
        "No item selected or item selector failed."
      );

      console.log("[AV Inventory Management]", request);

      const i = a.items.get(request.id);

      assert(
        i && snapshot(a) === before,
             "Inventory changed; reopen manager."
      );

      const r = records.get(i.id);

      const next = clone(old);

      let adopted = null;
      let message;

      // ----------------------------------------
      // ADOPT ITEM
      // ----------------------------------------

      if (request.op === "adopt") {

        assert(
          !r && own(items,i.name),
               "Select an unmanaged registered item."
        );

        assert(
          inventory.filter(x=>x.name===i.name).length === 1,
               "Duplicate name: resolve manually first."
        );

        const uuid = items[i.name][0];

        const source = await fromUuid(uuid);

        assert(
          source?.documentName === "Item" &&
          source.name === i.name,
          "Registry source missing or renamed."
        );

        const origin =
        i.toObject()._stats?.compendiumSource;

        assert(
          tagged(i) || origin === uuid,
               "Source UUID not verified. This item cannot be safely adopted."
        );

        const group = p.random.filter(
          g => own(pools[g.pool],i.name)
        );

        const kind =
        own(p.fixed,i.name)
        ? "fixed"
        : p.showcase.includes(i.name)
        ? "showcase"
        : group.length === 1
        ? "random"
        : null;

        assert(
          kind,
          "Item has no unique role in this profile. Edit profile first."
        );

        const pool =
        kind === "random"
        ? group[0].pool
        : null;

        if (kind === "random") {

          const count = [...records.values()]
          .filter(x =>
          x.kind === "random" &&
          x.pool === pool &&
          qty(linked(a,x)) > 0
          ).length;

          assert(
            qty(i) === 1 &&
            count < group[0].count,
            "Random adoption needs quantity 1 and a free pool slot."
          );
        }

        adopted = {
          id:i.id,
          name:i.name,
          kind,
          pool
        };

        message =
        `ADOPT ${i.name} as ${kind}` +
        `${pool ? ` / ${pool}` : ""}. ` +
        `Quantity and price unchanged. ` +
        `Record current item state as baseline.`;

        // ----------------------------------------
        // RELEASE ITEM
        // ----------------------------------------

      } else if (request.op === "release") {

        assert(
          r,
          "Item is not managed."
        );

        next.managed = next.managed.filter(
          x => x.id !== i.id
        );

        message =
        `RELEASE ${i.name}. ` +
        `Item stays in shop; it is no longer managed.`;

        // ----------------------------------------
        // CLEANUP DETACHED ITEM
        // ----------------------------------------

      } else if (request.op === "cleanup") {

        assert(
          !r && tagged(i) && !keep(i),
               "Cleanup requires an unprotected, detached AV item."
        );

        assert(
          i.type !== "container" &&
          !inventory.some(
            x => x.system?.container === i.id
          ),
          "Containers or items with contents must be handled manually."
        );

        next.managed = next.managed.filter(
          x => x.id !== i.id
        );

        message =
        `DELETE ${qty(i)} × ${i.name} from ${a.name}. ` +
        `This removes the embedded item document.`;

      } else {

        throw new Error("Unknown action.");

      }

      // ----------------------------------------
      // PREVIEW
      // ----------------------------------------

      const yes = await DialogV2.confirm({

        window:{
          title:"AV – Confirm inventory management"
        },

        content:`
        <p>${esc(message)}</p>
        <p>
        Keep shop closed to players during this operation.
        </p>
        `,

        yes:{
          label:request.op === "cleanup"
          ? "Delete selected item"
          : "Apply"
        },

        no:{
          label:"Cancel"
        },

        rejectClose:false
      });

      if (!yes) return;

      assert(
        snapshot(a) === before,
             "Inventory or profile changed. Run again."
      );

      assert(
        typeof _replace === "function",
        "Foundry replacement operator unavailable."
      );

      // ----------------------------------------
      // APPLY
      // ----------------------------------------

      if (adopted) {

        if (
          i.getFlag(SCOPE,"avMerchantOwner") !== a.uuid ||
          i.getFlag(SCOPE,"avMerchantSource") !== items[i.name][0]
        ) {

          await i.update({

            [`flags.${SCOPE}.avMerchantOwner`]:
            a.uuid,

            [`flags.${SCOPE}.avMerchantSource`]:
            items[i.name][0]

          });
        }

        const current = a.items.get(i.id);

        assert(
          linked(a,adopted),
               "Adoption flags not verified."
        );

        adopted.signature = signature(current);

        next.managed = next.managed
        .filter(x => x.id !== i.id)
        .concat(adopted);

      } else if (request.op === "cleanup") {

        await a.deleteEmbeddedDocuments(
          "Item",
          [i.id]
        );

        assert(
          !a.items.has(i.id),
               "Deletion failed."
        );
      }

      // ----------------------------------------
      // SAVE STATE
      // ----------------------------------------

      next.lastOperation = request.op;
      next.lastRun = Date.now();

      await a.update({
        [`flags.${SCOPE}.${FLAG}`]:_replace(next)
      });

      assert(
        JSON.stringify(
          a.getFlag(SCOPE,FLAG)?.managed
        ) === JSON.stringify(next.managed),
             "Management readback failed."
      );

      ui.notifications.info(
        `AV: ${request.op} complete – ${i.name}`
      );

      return;
    }


    // EXPORT PROFILE

    if (choice.op === "export") {

      await DialogV2.prompt({

        window:{
          title:"Copy Merchant Profile JSON"
        },

        content:`
          <textarea rows="18" style="width:100%">
${esc(JSON.stringify(p,null,2))}
          </textarea>
        `,

        ok:{label:"Close"},
        rejectClose:false
      });

      return;
    }

    // ========================================
    // 7. GENERATE CHANGE PLAN
    // ========================================

    const before = snapshot(a);
    const q = plan(a,p,old,choice.op);

    const sources = new Map();

    for (const r of q.add) {

      const i = await fromUuid(items[r.name][0]);

      assert(
        i?.documentName === "Item" &&
        i.name === r.name,
        `Source missing or renamed: ${r.name}`
      );

      sources.set(r.name,i);
    }

    const lines = [
      ...q.add.map(r =>
        `ADD ${r.quantity} × ${r.name} (${items[r.name][1]} gp each)`
      ),

      ...q.update.map(r =>
        `RESTOCK ${r.name}: ${r.from} → ${r.to}`
      ),

      ...q.remove.map(r =>
      r.soldOut
      ? `REMOVE ${r.name} (sold out)`
      : `REMOVE ${r.name} (rotation)`
      ),

      ...q.notes.map(n =>
        `NOTE: ${n}`
      )
    ];

    // PREVIEW

    const confirm = await DialogV2.confirm({

      window:{
        title:"AV – Preview changes"
      },

      content:`
        <h2>${esc(a.name)}</h2>

        <p>
          Profile: ${esc(p.name)} |
          ${esc(choice.op)}
        </p>

        <p>
          Add: ${q.add.length} |
          Update: ${q.update.length} |
          Remove: ${q.remove.length}
        </p>

        ${
          choice.op === "migrate"
          ? `
            <p>
              Adopt ${q.managed.length} existing items
              (Actor metadata only):
            </p>

            <ul>
              ${q.managed.map(r =>
                `<li>${esc(r.kind+": "+r.name)}</li>`
              ).join("")}
            </ul>
          `
          : ""
        }

        <ul>
          ${lines.map(l =>
            `<li>${esc(l)}</li>`
          ).join("")}
        </ul>

        <p>
          Keep merchant closed to players during changes.
          Unmanaged stock, gold, settings and RollTables
          are not changed.
        </p>
      `,

      yes:{label:"Apply changes"},
      no:{label:"Cancel"},
      rejectClose:false
    });

    if (!confirm) return;

    assert(
      snapshot(a) === before,
      "Inventory or profile changed. Run again."
    );

    // ========================================
    // 8. APPLY CHANGES
    // Create replacements before deleting stock.
    // ========================================

    if (q.add.length) {

      const payload = q.add.map(r => {

        const d = sources.get(r.name).toObject();

        for (const k of [
          "_id",
          "_stats",
          "folder",
          "sort",
          "ownership"
        ]) delete d[k];

        d.system.quantity = r.quantity;

        d.system.price = {
          value:items[r.name][1],
          denomination:"gp"
        };

        d.system.container = null;

        d.flags ??= {};
        d.flags.world ??= {};

        d.flags.world.avMerchantOwner = a.uuid;
        d.flags.world.avMerchantSource = items[r.name][0];

        return d;
      });

      const created = await a.createEmbeddedDocuments(
        "Item",
        payload
      );

      assert(
        created.length === q.add.length,
        "Partial item creation; inspect inventory before retry."
      );

      for (const r of q.add) {

        const i = created.find(i => i.name === r.name);

        assert(
          i &&
          qty(i) === r.quantity &&
          Number(i.system.price?.value) === items[r.name][1] &&
          i.system.price?.denomination === "gp" &&
          i.getFlag(SCOPE,"avMerchantOwner") === a.uuid &&
          i.getFlag(SCOPE,"avMerchantSource") === items[r.name][0],
          `Created item validation failed: ${r.name}`
        );

        q.managed.push({
          id:i.id,
          name:r.name,
          kind:r.kind,
          pool:r.pool,
          signature:signature(i)
        });
      }
    }

    // UPDATE FIXED STOCK

    if (q.update.length) {

      for (const r of q.update) {
        assert(
          a.items.get(r.id) &&
          qty(a.items.get(r.id)) === r.from,
          `Quantity changed: ${r.name}`
        );
      }

      await a.updateEmbeddedDocuments(
        "Item",
        q.update.map(r => ({
          _id:r.id,
          "system.quantity":r.to
        }))
      );

      for (const r of q.update) {
        assert(
          qty(a.items.get(r.id)) === r.to,
          `Restock failed: ${r.name}`
        );
      }
    }

    // REMOVE OLD ROTATING STOCK

    if (q.remove.length) {

      for (const r of q.remove) {

        const i = linked(a,r);

        assert(
          i &&
          !keep(i) &&
          signature(i) === r.signature &&
          list(a).filter(x => x.name === r.name).length === 1,
          `Protected item changed: ${r.name}`
        );
      }

      await a.deleteEmbeddedDocuments(
        "Item",
        q.remove.map(r => r.id)
      );

      for (const r of q.remove) {
        assert(
          !a.items.has(r.id),
          `Removal failed: ${r.name}`
        );
      }
    }

    // ========================================
    // 9. SAVE MERCHANT STATE
    // ========================================

    const managed = q.managed.filter(r =>
      linked(a,r)
    );

    await a.setFlag(SCOPE,FLAG,{
      schema:1,
      profile:p,
      managed,
      lastOperation:choice.op,
      lastRun:Date.now()
    });

    console.log("[AV Merchant Engine]",{
      actor:a.uuid,
      operation:choice.op,
      added:q.add,
      updated:q.update,
      removed:q.remove,
      notes:q.notes,
      managed
    });

    ui.notifications.info(
      `AV: ${a.name} – ${choice.op} complete. ` +
      `+${q.add.length} / ` +
      `~${q.update.length} / ` +
      `-${q.remove.length}.`
    );

  } catch(e) {

    console.error("[AV Merchant Engine]",e);

    ui.notifications.error(
      `${e.message} Inspect inventory before retry.`,
      {permanent:true}
    );
  }

})();
