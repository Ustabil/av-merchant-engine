(async () => {

    // AV Item Registry Manager v0.2a

    const FLAG = "avItemRegistryV1";
    const TITLE = "AV – Item Registry";
    const { DialogV2 } = foundry.applications.api;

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

    const check = (ok,msg) => {
        if (!ok) throw new Error(msg);
    };

        const key = n =>
        String(n).trim().toLowerCase();

        // Protect existing hardcoded registry entries.

        const legacy = new Set([
            "Potion of Healing",
            "Potion of Greater Healing",
            "Potion of Climbing",
            "Potion of Water Breathing",
            "Potion of Animal Friendship",
            "Bag of Cooling",
            "Buccaneer's Ring",
            "Bracers of Illumination",
            "Temperate Blanket",
            "Goodberry Hat",
            "Goblet of Confidence",
            "Extending Staff",
            "Lawmaker's Pen",
            "Starforged Trinket",
            "Vial of Spiders",
            "Amulet of Freshness",
            "Luminous Larvae",
            "Rope of Climbing",
            "Bag of Shared Holding",
            "Potion of Diminution",
            "Potion of Growth",
            "Potion of Gaseous Form",
            "Potion of Invisibility"
        ].map(key));

        const types = new Set([
            "weapon",
            "equipment",
            "consumable",
            "tool",
            "loot",
            "container"
        ]);

        // ========================================
        // 1. PERSISTENT STORAGE
        // ========================================

        function locate() {

            const matches = game.journal.filter(j =>
            j.getFlag("world", FLAG) !== undefined
            );

            check(
                matches.length <= 1,
                "Multiple registry journals found."
            );

            const journal = matches[0];

            const state =
            journal?.getFlag("world", FLAG) ??
            { schema:1, entries:[] };

            check(
                state.schema === 1 &&
                Array.isArray(state.entries),
                  "Unsupported registry schema."
            );

            return { journal, state };
        }

        try {

            check(
                game.user.isGM &&
                game.system.id === "dnd5e",
                "D&D5e GM only."
            );

            const { journal, state } = locate();
            const before = JSON.stringify(state);

            // ========================================
            // 2. SELECT COMPENDIUM
            // ========================================

            const packs = Array.from(game.packs.values())
            .filter(p => p.documentName === "Item")
            .sort((a,b) =>
            a.metadata.label.localeCompare(b.metadata.label)
            );

            const request = await DialogV2.prompt({

                window:{
                    title:"AV Item Registry v0.2a"
                },

                content:`
                <p>
                Registered additions: ${state.entries.length}
                </p>

                <div class="form-group">
                <label>Operation</label>
                <select name="op">
                <option value="add">
                Search &amp; add items
                </option>
                <option value="export">
                View / export registry JSON
                </option>
                </select>
                </div>

                <div class="form-group">
                <label>Compendium</label>
                <select name="pack">
                ${packs.map(p => `
                    <option value="${esc(p.collection)}">
                    ${esc(p.metadata.label)}
                    (${esc(p.collection)})
                    </option>
                    `).join("")}
                    </select>
                    </div>

                    <div class="form-group">
                    <label>Item name contains</label>
                    <input name="query"
                    placeholder="e.g. Potion of Renewal">
                    </div>
                    `,

                    ok:{
                        label:"Continue",
                        callback:(_e,b) => ({
                            op:b.form.elements.op.value,
                            pack:b.form.elements.pack.value,
                            query:b.form.elements.query.value.trim()
                        })
                    },

                    rejectClose:false
            });

            if (!request) return;

            // ========================================
            // 3. EXPORT REGISTRY
            // ========================================

            if (request.op === "export") {

                await DialogV2.prompt({

                    window:{
                        title:"AV Registry JSON"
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

            // ========================================
            // 4. SEARCH COMPENDIUM
            // ========================================

            check(
                request.query.length >= 2,
                "Enter at least two search characters."
            );

            const pack = game.packs.get(request.pack);

            check(
                pack?.documentName === "Item",
                "Select an Item compendium."
            );

            const index = await pack.getIndex();

            const matches = Array.from(index.values())
            .filter(r =>
            key(r.name).includes(key(request.query)) &&
            (!r.type || types.has(r.type))
            );

            check(
                matches.length > 0,
                "No matching supported items."
            );

            check(
                matches.length <= 50,
                `${matches.length} results. Narrow the search to at most 50.`
            );

            const known = new Set([
                ...legacy,
                ...state.entries.map(r => key(r.name))
            ]);

            const knownUUIDs = new Set(
                state.entries.map(r => r.uuid)
            );

            const rows = [];

            for (const r of matches) {

                const item = await pack.getDocument(r._id);

                if (!item || !types.has(item.type)) continue;

                const price = item.system.price;
                const gp = Number(price?.value);

                const rawRarities =
                item.toObject().system?.rarities;

                const rarities = Array.isArray(rawRarities)
                ? rawRarities
                : [];

                rows.push({

                    name:item.name,
                    uuid:item.uuid,
                    type:item.type,

                    rarity:String(item.system.rarity ?? ""),
                          rarities,

                          pack:pack.collection,

                          sourcePrice:
                          price?.value != null
                          ? `${price.value} ${price.denomination ?? "?"}`
                          : "Not set",

                          defaultPrice:
                              price?.denomination === "gp" &&
                              Number.isSafeInteger(gp) &&
                              gp > 0
                              ? gp
                              : "",

                              exists:
                              known.has(key(item.name)) ||
                              knownUUIDs.has(item.uuid) ||
                              ["__proto__","constructor","prototype"]
                              .includes(key(item.name))
                });
            }

            check(
                rows.length > 0,
                "No supported item documents found."
            );

            rows.sort((a,b) =>
            a.name.localeCompare(b.name)
            );

            // ========================================
            // 5. SELECT AND PRICE ITEMS
            // ========================================

            const chosen = await DialogV2.prompt({

                window:{
                    title:`AV – ${rows.length} search results`
                },

                content:`
                <p>
                Check the items to register and approve
                a positive whole-GP price.
                Existing names are locked.
                </p>

                <div style="max-height:420px;overflow:auto">
                <table>
                <thead>
                <tr>
                <th>Add</th>
                <th>Item</th>
                <th>Source price</th>
                <th>AV gp</th>
                </tr>
                </thead>

                <tbody>
                ${rows.map((r,i) => `
                    <tr>
                    <td>
                    <input type="checkbox"
                    name="pick${i}"
                    ${r.exists?"disabled":""}>
                    </td>

                    <td>
                    ${esc(r.name)}
                    <br>
                    <small>
                    ${esc(r.type)} |
                    ${esc(r.rarity || "—")}
                    ${r.exists
                        ?" | Already registered / reserved"
                        :""}
                        </small>
                        </td>

                        <td>
                        ${esc(r.sourcePrice)}
                        </td>

                        <td>
                        <input type="number"
                        min="1"
                        step="1"
                        name="price${i}"
                        value="${r.defaultPrice}"
                        style="width:85px"
                        ${r.exists?"disabled":""}>
                        </td>
                        </tr>
                        `).join("")}
                        </tbody>
                        </table>
                        </div>
                        `,

                        ok:{
                            label:"Review selection",

                            callback:(_e,b) =>
                            rows.flatMap((r,i) =>
                            b.form.elements[`pick${i}`].checked &&
                            !r.exists
                            ? [{
                                ...r,
                                price:Number(
                                    b.form.elements[`price${i}`].value
                                )
                            }]
                            : []
                            )
                        },

                        rejectClose:false
            });

            if (!chosen?.length) return;

            // ========================================
            // 6. VALIDATE REGISTRY ADDITIONS
            // ========================================

            const newEntries = [];

            for (const r of chosen) {

                check(
                    Number.isSafeInteger(r.price) &&
                    r.price > 0,
                    `Invalid whole-GP price: ${r.name}`
                );

                check(
                    !known.has(key(r.name)) &&
                    !knownUUIDs.has(r.uuid),
                      `Duplicate name or UUID: ${r.name}`
                );

                known.add(key(r.name));
                knownUUIDs.add(r.uuid);

                const item = await fromUuid(r.uuid);

                check(
                    item?.documentName === "Item" &&
                    item.name === r.name,
                    `Source changed: ${r.name}`
                );

                const {
                    exists,
                    defaultPrice,
                    ...entry
                } = r;

                newEntries.push(entry);
            }

            // ========================================
            // 7. PREVIEW AND SAVE
            // ========================================

            const yes = await DialogV2.confirm({

                window:{
                    title:"AV – Approve registry additions"
                },

                content:`
                <ul>
                ${newEntries.map(r => `
                    <li>
                    ${esc(r.name)} – ${r.price} gp
                    </li>
                    `).join("")}
                    </ul>

                    <p>
                    Only the registry is changed.
                    No merchant, item or RollTable is modified.
                    </p>
                    `,

                    yes:{label:"Save to registry"},
                    no:{label:"Cancel"},
                    rejectClose:false
            });

            if (!yes) return;

            const current = locate();

            check(
                current.journal?.id === journal?.id &&
                JSON.stringify(current.state) === before,
                  "Registry changed. Run again."
            );

            const next = {
                schema:1,
                entries:[
                    ...state.entries,
                    ...newEntries
                ]
            };

            const target = journal
            ? journal
            : await JournalEntry.create({
                name:TITLE,
                ownership:{default:0},
                flags:{
                    world:{
                        [FLAG]:next
                    }
                }
            });

            if (journal) {
                await target.setFlag("world",FLAG,next);
            }

            check(
                JSON.stringify(
                    target.getFlag("world",FLAG)?.entries
                ) === JSON.stringify(next.entries),
                  "Registry readback failed."
            );

            console.table(newEntries.map(r => ({
                name:r.name,
                uuid:r.uuid,
                price:r.price,
                rarity:r.rarity
            })));

            ui.notifications.info(
                `AV registry: ${newEntries.length} added, ` +
                `${next.entries.length} total additions.`
            );

        } catch(e) {

            console.error("[AV Registry]",e);

            ui.notifications.error(
                e.message,
                {permanent:true}
            );
        }

})();
