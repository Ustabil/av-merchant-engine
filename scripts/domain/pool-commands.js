import { assert as check } from './common.js';

export async function preparePoolEdit({edited,old,ids,catalog},data) {
  const {validate,checkProfiles,resolve} = data;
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
  return {p,total};
}

export async function savePool({journal,state,old,p,unchanged},data,createJournal) {
  const FLAG = "avItemPoolsV1";
  const TITLE = "AV – Item Pools";
  const {checkProfiles} = data;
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

  await createJournal({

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
}
