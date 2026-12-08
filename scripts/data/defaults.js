export function createLegacyCatalog() {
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

  return items;
}

export function createLegacyPools() {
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

  return pools;
}

export function createDefaultProfiles() {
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

  return profiles;
}
