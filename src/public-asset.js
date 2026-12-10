// Runtime-loaded public files need the same base as Vite's bundled assets.
// Relative bases also keep query-string world changes inside the published app.
export function publicAsset(path,base=import.meta.env?.BASE_URL??'/'){
  return `${base.endsWith('/')?base:base+'/'}${path.replace(/^\/+/, '')}`;
}
