import {createTeeBall} from './ball-tee.js';

// Stroke-and-distance restores the lie, not the score or retry allowances.
// Never use the splash position to choose a closer point along the shore.
export function waterShotReplay(snapshot,terrain,tee){
  const source=snapshot?.ball;
  if(source&&[source.x,source.y,source.z].every(Number.isFinite)&&
    Array.isArray(snapshot.position)&&snapshot.position.length===3&&snapshot.position.every(Number.isFinite)){
    const saved=structuredClone(snapshot);
    return {
      ball:{...saved.ball,vx:0,vy:0,vz:0,sideSpin:0,moving:false,inWater:false,inCup:false,holed:false},
      position:saved.position,yaw:saved.yaw,pitch:saved.pitch,rotation:saved.rotation,
      clubId:saved.clubId,faceAngle:saved.faceAngle,teeEnabled:!!saved.teeEnabled,teeAvailable:!!saved.teeAvailable,
      source:'last-shot',
    };
  }
  return {ball:createTeeBall(terrain,tee),position:null,yaw:tee.yaw??0,pitch:null,rotation:[0,0,0,1],
    clubId:null,faceAngle:0,teeEnabled:true,teeAvailable:true,source:'tee'};
}
