// Ease only the last slow roll on short turf. Faster shots retain their
// existing resistance; rough and sand still catch the ball firmly.
export function smoothRollResistance(speed,resistance,shortGrass=1,slopeForce=0){
  if(speed>=.7||shortGrass<=0)return resistance;
  const t=Math.max(0,speed/.7),ease=t*(2-t);
  // Preserve enough grip to balance gravity. Otherwise tapering friction
  // toward zero would leave slow downhill putts creeping indefinitely.
  const slopeGrip=Math.min(resistance,slopeForce);
  return slopeGrip+(resistance-slopeGrip)*(1-shortGrass+shortGrass*ease);
}

export function rollStopSpeed(shortGrass=1){return .055-.047*shortGrass;}
export function clubRollScale(ball,shortGrass=1){return 1+(Math.max(.4,Math.min(3,Number(ball.rollResistanceScale)||1))-1)*shortGrass;}
