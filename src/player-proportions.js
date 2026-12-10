// Shorten only the legs in model space. Above the hips, the existing torso,
// head and clothing keep their shape and move downward together.
export const PLAYER_LEG_SCALE=.78;
export const PLAYER_BIND_HIP_HEIGHT=.6;
export const PLAYER_BIND_LEG_DROP=PLAYER_BIND_HIP_HEIGHT*(1-PLAYER_LEG_SCALE);
export function golferModelHeight(y){return y<=PLAYER_BIND_HIP_HEIGHT?y*PLAYER_LEG_SCALE:y-PLAYER_BIND_LEG_DROP;}

// World-space proportions, measured from the soles. The body/head retain
// their previous scale; the lost height comes from the shorter leg chains.
export const PLAYER_HEIGHT=1.397;
export const PLAYER_EYE_HEIGHT=1.183;
export const PLAYER_LEG_HEIGHT_LOSS=1.5-PLAYER_HEIGHT;
