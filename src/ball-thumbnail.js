import {ballType} from './ball-types.js';
import {ballTypeSvg} from './ball-patterns.js';

const thumbnails=new Map();
// Static portraits avoid creating a second renderer or reading pixels back
// from the GPU just to open the pause menu or receive a different ball.
export function createBallThumbnail(typeId='standard'){
  const id=ballType(typeId).id;
  if(!thumbnails.has(id))thumbnails.set(id,`data:image/svg+xml;charset=utf-8,${encodeURIComponent(ballTypeSvg(id))}`);
  return thumbnails.get(id);
}
