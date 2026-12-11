import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createMultiplayerApi} from './multiplayer-api.js';

const root=resolve(fileURLToPath(new URL('../dist/',import.meta.url))),api=createMultiplayerApi();
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer((req,res)=>api.middleware(req,res,async()=>{
  try{
    const url=new URL(req.url,'http://game.local'),path=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(path!==root&&!path.startsWith(root+sep))throw new Error('Invalid path');
    const file=await stat(path);if(!file.isFile())throw new Error('Not a file');
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream','Content-Length':file.size});createReadStream(path).pipe(res);
  }catch{res.writeHead(404);res.end('Not found. Run npm run build before starting the game server.');}
}));
server.listen(Number(process.env.PORT)||8787,'0.0.0.0',()=>console.log(`Free Golf multiplayer: http://localhost:${server.address().port} (other players use this computer’s LAN address)`));
server.on('close',()=>api.close());
