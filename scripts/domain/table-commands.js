import { assert as check } from './common.js';

export async function preparePoolTable({old,catalog}, {resolve,tables,documentType}) {
  check(
    old,
    "Select a saved pool first."
  );

  const docs = await resolve(old,catalog);

  const name = `AV – Pool – ${old.id}`;

  check(
    !tables.some(t=>t.name===name),
    `Table already exists: ${name}. Rename it to preserve the old snapshot before generating another.`
  );

  let max = 0;

  const results = old.entries.map(r=>{

    const min = max+1;

    max += r.weight;

    return {

      type:documentType,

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
  return {name,max,results,poolId:old.id};
}

export async function createPoolTable({name,max,results,poolId}, unchanged,tables,createTable) {
  unchanged();

  check(
    !tables.some(t=>t.name===name),
    "Table name now exists."
  );

  const table = await createTable({

    name,

    formula:`1d${max}`,

    description:
      `Snapshot of AV item pool ${poolId}. Not automatically synced.`,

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
  return table;
}
