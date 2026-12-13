// Lanternmere field guide: every species that swims the mere, plus the tackle shop.
// rarity weights are relative; depth 0..1 says how deep the shadow cruises.
export const SPECIES = [
  { id:'minnow',   name:'Pale Minnow',    latin:'Phoxinus pallidus', rarity:34, minCm:7,  maxCm:14,  coins:3,   depth:.25, body:'#b9c9c2', belly:'#eef3e4', fin:'#7e9a8d', pattern:'stripe',  strength:.25, note:'Bold at dawn, gone by noon.' },
  { id:'perch',    name:'Ember Perch',    latin:'Perca favilla',     rarity:26, minCm:16, maxCm:34,  coins:9,   depth:.45, body:'#d98a3d', belly:'#f6d9a0', fin:'#a85a28', pattern:'bars',    strength:.45, note:'Wears the sunset on its flank.' },
  { id:'roach',    name:'Silver Roach',   latin:'Rutilus argenteus', rarity:22, minCm:15, maxCm:31,  coins:8,   depth:.4,  body:'#9fb6c4', belly:'#eef4f2', fin:'#d96a4a', pattern:'plain',   strength:.4,  note:'A coin that learned to swim.' },
  { id:'trout',    name:'Brook Trout',    latin:'Salvelinus rivus',  rarity:15, minCm:24, maxCm:48,  coins:18,  depth:.55, body:'#6d8f6a', belly:'#f2e3b3', fin:'#c96f3f', pattern:'spots',   strength:.65, note:'Speckled like wet granite.' },
  { id:'pike',     name:'Reed Pike',      latin:'Esox arundo',       rarity:9,  minCm:45, maxCm:92,  coins:34,  depth:.6,  body:'#5d7a4e', belly:'#dfe6bd', fin:'#425c38', pattern:'mottle',  strength:.9,  note:'An ambush with a long memory.' },
  { id:'carp',     name:'Lantern Carp',   latin:'Cyprinus lucerna',  rarity:8,  minCm:38, maxCm:78,  coins:30,  depth:.7,  body:'#c98f3f', belly:'#f4dc9e', fin:'#9a6426', pattern:'scales',  strength:.85, note:'Glows faintly after dark.' },
  { id:'catfish',  name:'Mud Catfish',    latin:'Silurus lutum',     rarity:6,  minCm:50, maxCm:110, coins:44,  depth:.9,  body:'#5b6178', belly:'#c9c4b2', fin:'#3f4459', pattern:'plain',   strength:1.05,note:'Whiskers first, questions later.' },
  { id:'koi',      name:'Moon Koi',       latin:'Cyprinus lunae',    rarity:3.2,minCm:35, maxCm:66,  coins:85,  depth:.5,  body:'#f2ead8', belly:'#fffaf0', fin:'#e8b4a0', pattern:'patch',   strength:.8,  note:'Only rises when the moon does.' },
  { id:'sturgeon', name:'Old Sturgeon',   latin:'Acipenser vetus',   rarity:1.6,minCm:90, maxCm:170, coins:150, depth:.95, body:'#707a84', belly:'#d8d5c4', fin:'#4c555e', pattern:'plates',  strength:1.35,note:'Older than the dock, and knows it.' },
  { id:'eellord',  name:'Glass Eel Lord', latin:'Anguilla vitrea',   rarity:.7, minCm:70, maxCm:140, coins:260, depth:.8,  body:'#a8d8d0', belly:'#eafff8', fin:'#6fb3a6', pattern:'glow',    strength:1.2, note:'A rumour with a heartbeat.' },
];

export const RARITY_LABEL = (r) => r >= 20 ? 'Common' : r >= 8 ? 'Uncommon' : r >= 3 ? 'Rare' : r >= 1.2 ? 'Epic' : 'Legendary';

// Four upgrade tracks, three tiers each beyond the starting kit.
export const SHOP = [
  { id:'rod',     name:'Rod',     icon:'rod',     tiers:['Hazel Rod','Ash Rod','Carbon Rod','Moonwood Rod'],
    costs:[0,60,160,380], blurb:['A trusty hazel switch.','Longer, truer casts.','Reaches the far shelf.','Casts clear to the mist.'] },
  { id:'line',    name:'Line',    icon:'line',    tiers:['Cotton Line','Braided Line','Silk Line','Spider-Silk Line'],
    costs:[0,55,150,340], blurb:['Honest, if frayed.','A wider safe tension.','Forgives a hard pull.','Nearly unbreakable.'] },
  { id:'lure',    name:'Lure',    icon:'lure',    tiers:['Bread Crust','Copper Spoon','Firefly Jig','Starlight Lure'],
    costs:[0,70,180,420], blurb:['The minnows approve.','Quicker bites, better fish.','Rare fish take notice.','Legends come to look.'] },
  { id:'lantern', name:'Lantern', icon:'lantern', tiers:['No Lantern','Tin Lantern','Brass Lantern','Mere-Light Lantern'],
    costs:[0,80,200,450], blurb:['Dusk is dark enough.','Night fish bite sooner.','A warm halo on the water.','The mere glows back.'] },
];

// Field-guide hints shown in the log for species not yet caught: where and when
// each one is likeliest, matching the weights rollSpecies actually uses.
const HINTS = {
  minnow: 'shallows at dawn', perch: 'anywhere, any hour', roach: 'mid-water, mild days',
  trout: 'far casts, cool light', pike: 'the reed edge, rain', carp: 'dusk, near lilies',
  catfish: 'deep water, rainy nights', koi: 'moonrise, lantern lit',
  sturgeon: 'the far shelf, deep', eellord: 'deep night, best lure',
};
for (const sp of SPECIES) sp.hint = HINTS[sp.id] ?? 'somewhere in the mere';

export function gearName(shopItem, level) { return shopItem.tiers[level]; }
export function nextCost(shopItem, level) { return level >= 3 ? null : shopItem.costs[level + 1]; }
