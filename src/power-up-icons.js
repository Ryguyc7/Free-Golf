// Shared, resolution-independent item illustrations in the game's palette.
const defs=`<defs>
<linearGradient id="green" x2="1" y2=".5"><stop stop-color="#70b784"/><stop offset=".48" stop-color="#32855f"/><stop offset="1" stop-color="#185d46"/></linearGradient>
<linearGradient id="gold" x2=".8" y2="1"><stop stop-color="#f3d38a"/><stop offset="1" stop-color="#bc8e47"/></linearGradient>
<linearGradient id="cream" x2="1" y2=".7"><stop stop-color="#fff0c9"/><stop offset="1" stop-color="#ceba8d"/></linearGradient>
<linearGradient id="tobacco" x2=".2" y2="1"><stop stop-color="#c99861"/><stop offset=".5" stop-color="#a7794d"/><stop offset="1" stop-color="#795235"/></linearGradient>
<linearGradient id="cap" x2=".6" y2="1"><stop stop-color="#db9779"/><stop offset=".5" stop-color="#c67c64"/><stop offset="1" stop-color="#9c584b"/></linearGradient>
<linearGradient id="sage" x2="1" y2=".6"><stop stop-color="#a8b28b"/><stop offset=".5" stop-color="#84966d"/><stop offset="1" stop-color="#5b7155"/></linearGradient>
<linearGradient id="leaf" x2="1" y2="1"><stop stop-color="#b0c773"/><stop offset=".5" stop-color="#88a759"/><stop offset="1" stop-color="#5f8448"/></linearGradient>
</defs>`;
const artwork={
  beer:`<g transform="rotate(12 48 48)">
    <path d="M38 14h20l1 21c0 7 13 11 13 23v20c0 6-4 9-10 9H34c-6 0-10-3-10-9V58c0-12 13-16 13-23z" fill="url(#green)"/>
    <rect x="36" y="8" width="24" height="9" rx="3" fill="url(#gold)"/>
    <path d="M40 21v13c0 11-11 13-11 24v16" fill="none" stroke="#b1d4a4" stroke-opacity=".65" stroke-width="4"/>
    <ellipse cx="48" cy="63" rx="17" ry="20" fill="url(#gold)"/>
    <ellipse cx="48" cy="63" rx="12" ry="15" fill="url(#cream)" stroke="none"/>
    <path d="m30 61 35-6 2 11-35 6z" fill="#34493b" stroke="none"/>
    <path d="m41 57 7-9 6 7-7 7z" fill="#f9e6aa" stroke="none"/>
    <path d="M39 11h15" stroke="#ffedb6" stroke-width="2"/>
  </g>`,
  cigar:`<g transform="translate(48 48) rotate(-32) scale(.88) translate(-48 -48)">
    <path d="M20 39h57c8 0 11 4 11 10s-3 10-11 10H20c-8 0-11-4-11-10s3-10 11-10Z" fill="url(#tobacco)"/>
    <path d="M21 43h50" stroke="#e3b784" stroke-opacity=".65" stroke-width="3"/>
    <path d="m24 57 11-16m24 17 11-17" stroke="#6c4b35" stroke-opacity=".45" stroke-width="1.8"/>
    <path d="M40 39h16v20H40z" fill="url(#gold)"/>
    <path d="M43 40h10v18H43z" fill="#f0dfb8" stroke="none"/>
    <ellipse cx="48" cy="49" rx="4" ry="5" fill="#738259" stroke="#b79855" stroke-width="1.5"/>
    <path d="M80 40c5 1 8 4 8 9s-3 8-8 9Z" fill="#817b6b"/>
    <path d="M80 43v12" stroke="#d78f59" stroke-width="2"/>
    <path d="M82 32c-9-9 7-10 1-21" fill="none" stroke="#e4dbc5" stroke-width="3.4"/>
  </g>`,
  cigarette:`<g transform="translate(48 48) rotate(-32) scale(.88) translate(-48 -48)">
    <rect x="10" y="43" width="76" height="15" rx="6.5" fill="url(#cream)"/>
    <path d="M17 43h14v15H17c-5 0-7-3-7-7.5s2-7.5 7-7.5Z" fill="url(#gold)"/>
    <path d="M30 44v13" stroke="#b88c52" stroke-width="1.5"/>
    <path d="M38 47h35" stroke="#fff8df" stroke-width="3"/>
    <path d="M79 43h2c4 0 6 3 6 7.5S85 58 81 58h-2Z" fill="#8d897c"/>
    <path d="M78 45v11" stroke="#d89065" stroke-width="2"/>
    <path d="M82 36c-9-9 7-12 1-23" fill="none" stroke="#e4dbc5" stroke-width="3.4"/>
  </g>`,
  mushroom:`
    <path d="M39 43h19c-3 12 1 21 6 32 3 9-4 13-17 13-12 0-20-3-17-11 5-13 9-21 9-34Z" fill="url(#cream)"/>
    <path d="M45 60c-2 9-7 16-7 20" stroke="#fff3d5" stroke-width="4" fill="none"/>
    <path d="M12 48C14 24 28 10 48 10s35 14 38 38c-16 13-56 15-74 0Z" fill="url(#cap)"/>
    <path d="M13 48c18 10 54 10 72 0-4 12-56 20-72 0Z" fill="#d6ba91"/>
    <path d="M21 32c5-9 12-14 21-16" fill="none" stroke="#edb495" stroke-width="3"/>
    <g fill="#f7e6bf" stroke="none"><ellipse cx="31" cy="36" rx="8" ry="6" transform="rotate(-20 31 36)"/><ellipse cx="52" cy="24" rx="6" ry="4.5"/><ellipse cx="67" cy="39" rx="7" ry="5.5"/><ellipse cx="49" cy="47" rx="4" ry="3"/></g>`,
  weed:`<g transform="translate(48 70)">
    <path d="M0 0c-16 2-28-5-36-19 18-2 30 6 36 19Z" fill="url(#leaf)"/>
    <path d="M0 0c-20-8-28-23-26-43 17 8 24 23 26 43Z" fill="url(#leaf)"/>
    <path d="M0 0c-13-15-13-40 0-61 13 21 13 46 0 61Z" fill="url(#leaf)"/>
    <path d="M0 0c2-20 9-35 26-43 2 20-6 35-26 43Z" fill="url(#leaf)"/>
    <path d="M0 0c6-13 18-21 36-19C28-5 16 2 0 0Z" fill="url(#leaf)"/>
    <path d="M0 0c-5 11-15 15-25 12C-18 3-10-1 0 0Zm0 0c10-1 18 3 25 12C15 15 5 11 0 0Z" fill="#78994f"/>
    <g fill="none" stroke="#c7d58c" stroke-width="1.7"><path d="M0-52V0m-22-35L0 0m22-35L0 0m-29-16L0 0m29-16L0 0"/></g>
    <path d="M0-1v17" fill="none" stroke="#a9b76e" stroke-width="4"/>
  </g>`,
  coffee:`
    <path d="M68 36h6c19 0 21 29 1 32h-8v-9h6c10-1 9-14 0-14h-5Z" fill="url(#sage)"/>
    <path d="M18 33h52l-4 41c-1 8-9 12-22 12s-22-4-23-12Z" fill="url(#sage)"/>
    <path d="M26 46l2 24c0 5 2 7 6 8" fill="none" stroke="#c6ceb0" stroke-width="3"/>
    <ellipse cx="44" cy="34" rx="26" ry="9" fill="url(#cream)"/>
    <ellipse cx="44" cy="34" rx="21" ry="5.5" fill="#624738" stroke="none"/>
    <path d="M34 33c3-4 17-2 17 1s-11 4-13 1c-1-2 5-3 7-1" fill="none" stroke="#d4b98d" stroke-width="1.7"/>
    <circle cx="44" cy="61" r="12" fill="url(#cream)" stroke="none"/>
    <ellipse cx="44" cy="61" rx="4.5" ry="7" transform="rotate(30 44 61)" fill="#8a6547" stroke="none"/>
    <path d="m46 55-4 12" stroke="#c9a47a" stroke-width="1.2"/>
    <path d="M34 19c-7-7 5-7 0-15m20 15c-7-7 5-7 0-15" fill="none" stroke="#e4dbc5" stroke-width="3.4"/>`,
};
const cache=new Map();
export function powerUpIcon(id){
  const key=Object.hasOwn(artwork,id)?id:'empty';
  if(!cache.has(key)){
    const art=artwork[key]??'<path d="M28 48h40M48 28v40" fill="none" stroke="#c7cbb8" stroke-width="5"/>';
    cache.set(key,`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">${defs}<g stroke="#383b30" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${art}</g></svg>`)}`);
  }
  return cache.get(key);
}
