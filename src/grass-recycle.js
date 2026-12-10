// Visit only the strips that entered a moving square grid. Coordinates stay
// identical to a full-grid rebuild, including diagonal travel and teleports.
export function forEachEnteringGrassCell(side,x,z,previousX,previousZ,visit){
  const minX=x-side/2,minZ=z-side/2,maxX=minX+side,maxZ=minZ+side;
  const rectangle=(left,right,bottom,top)=>{
    for(let row=bottom;row<top;row++)for(let col=left;col<right;col++)visit(col,row);
  };
  if(!Number.isFinite(previousX)||!Number.isFinite(previousZ)||Math.abs(x-previousX)>=side||Math.abs(z-previousZ)>=side){
    rectangle(minX,maxX,minZ,maxZ);return;
  }
  const oldMinX=previousX-side/2,oldMaxX=oldMinX+side,oldMinZ=previousZ-side/2,oldMaxZ=oldMinZ+side;
  rectangle(minX,Math.min(maxX,oldMinX),minZ,maxZ);
  rectangle(Math.max(minX,oldMaxX),maxX,minZ,maxZ);
  const overlapMinX=Math.max(minX,oldMinX),overlapMaxX=Math.min(maxX,oldMaxX);
  rectangle(overlapMinX,overlapMaxX,minZ,Math.min(maxZ,oldMinZ));
  rectangle(overlapMinX,overlapMaxX,Math.max(minZ,oldMaxZ),maxZ);
}
