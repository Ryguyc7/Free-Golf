// Complete garments: selecting an item chooses its cut, trim and fabric.
// Colours remain independent, and old custom combinations can stay equipped.
export const SHIRT_ITEMS={
  everyday:{label:'Everyday tee',outfit:'plain',shirtPattern:'solid'},
  club:{label:'Club polo',outfit:'polo',shirtPattern:'solid'},
  striped:{label:'Striped tee',outfit:'striped',shirtPattern:'solid'},
  cuffed:{label:'Cuffed crew',outfit:'cuffed',shirtPattern:'solid'},
  pocket:{label:'Pocket polo',outfit:'camp',shirtPattern:'solid'},
  gingham:{label:'Gingham shirt',outfit:'camp',shirtPattern:'checks'},
  argyle:{label:'Argyle polo',outfit:'polo',shirtPattern:'argyle'},
  meadow:{label:'Meadow shirt',outfit:'camp',shirtPattern:'leaves'},
  dotted:{label:'Dotted crew',outfit:'cuffed',shirtPattern:'dots'},
};
export const SHORTS_ITEMS={
  everyday:{label:'Everyday shorts',pantsStyle:'classic',shortsPattern:'solid'},
  rolled:{label:'Cuffed shorts',pantsStyle:'rolled',shortsPattern:'solid'},
  chinos:{label:'Pocket chinos',pantsStyle:'chino',shortsPattern:'solid'},
  checked:{label:'Check chinos',pantsStyle:'chino',shortsPattern:'checks'},
  dotted:{label:'Dotted cuffs',pantsStyle:'rolled',shortsPattern:'dots'},
};
export const CLOTHING_ITEMS={shirt:SHIRT_ITEMS,shorts:SHORTS_ITEMS};
export function clothingItemId(kind,style){
  const fields=kind==='shirt'?['outfit','shirtPattern']:['pantsStyle','shortsPattern'];
  return Object.keys(CLOTHING_ITEMS[kind]).find(id=>fields.every(key=>CLOTHING_ITEMS[kind][id][key]===style[key]))??null;
}
export function selectClothingItem(kind,id,style){
  const item=CLOTHING_ITEMS[kind]?.[id];if(!item)return {...style};
  const {label,...selection}=item;return {...style,...selection};
}
const blend=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
export function clothingItemSvg(kind,id,item,color){
  const prefix=`garment-${kind}-${id}`,shirt=kind==='shirt',accent=blend(color,'#f2e2ba',.36),seam=blend(color,'#23392b',.46);
  let pattern=shirt?item.shirtPattern:item.shortsPattern;
  if(shirt&&item.outfit==='striped'&&pattern==='solid')pattern='stripes';
  const marks={
    stripes:`<path d="M0 5H16" stroke="${accent}" stroke-width="4"/>`,
    checks:`<path d="M0 0H8V8H0ZM8 8H16V16H8Z" fill="${accent}"/>`,
    argyle:`<path d="M8 1L14 8L8 15L2 8Z" fill="${accent}"/><path d="M0 0L16 16M16 0L0 16" stroke="${accent}" stroke-width=".6"/>`,
    leaves:`<ellipse cx="5" cy="6" rx="2" ry="4" fill="${accent}" transform="rotate(-28 5 6)"/><ellipse cx="10" cy="10" rx="2" ry="4" fill="${accent}" transform="rotate(28 10 10)"/>`,
    dots:`<circle cx="8" cy="8" r="1.2" fill="${accent}"/>`,
  };
  const outline=shirt?'M40 10Q50 5 60 10Q63 13 63 20L69 74Q50 82 31 74L37 20Q37 13 40 10Z':'M25 14Q50 8 75 14L78 73Q65 79 54 73L52 53Q50 47 48 53L46 73Q34 79 22 73Z';
  const fabric=marks[pattern]?`url(#${prefix}-print)`:color;
  let details='';
  if(shirt){
    if(['polo','camp'].includes(item.outfit))details+=`<path d="M40 11L50 17L44 25L37 17ZM60 11L50 17L56 25L63 17Z" fill="${accent}" stroke="${seam}" stroke-width=".5"/><path d="M50 19V34" stroke="${accent}" stroke-width="3"/><g fill="${seam}"><circle cx="50" cy="24" r=".7"/><circle cx="50" cy="30" r=".7"/></g>`;
    if(item.outfit==='camp')details+=`<rect x="53" y="36" width="10" height="12" rx="3" fill="${color}" stroke="${accent}" stroke-width="1"/>`;
    if(['cuffed','camp'].includes(item.outfit))details+=`<path d="M32 72Q50 79 68 72" fill="none" stroke="${accent}" stroke-width="4"/>`;
  }else{
    details+=`<path d="M51 19V43Q51 48 48 48" fill="none" stroke="${seam}" stroke-width=".8"/><rect x="49" y="22" width="2" height="5" rx="1" fill="${accent}"/>`;
    if(item.pantsStyle==='rolled')details+=`<path d="M23 71Q34 77 46 71M54 71Q65 77 77 71" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`;
    if(item.pantsStyle==='chino')details+=`<path d="M28 19Q30 29 35 34M72 19Q70 29 65 34" fill="none" stroke="${seam}" stroke-width=".8"/>`;
  }
  return `<svg viewBox="0 0 100 90" aria-hidden="true" focusable="false"><defs><clipPath id="${prefix}-clip"><path d="${outline}"/></clipPath><pattern id="${prefix}-print" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${color}"/>${marks[pattern]??''}</pattern><linearGradient id="${prefix}-light" x2="1" y2="1"><stop stop-color="#fff7df" stop-opacity=".18"/><stop offset="1" stop-color="#152c21" stop-opacity=".15"/></linearGradient></defs><ellipse cx="50" cy="82" rx="25" ry="3" fill="#172e22" opacity=".13"/><path d="${outline}" fill="${fabric}"/><g clip-path="url(#${prefix}-clip)">${details}<path d="${outline}" fill="url(#${prefix}-light)"/></g></svg>`;
}
