// Stop just short of the poles so mouse yaw stays stable without flipping.
export const CAMERA_PITCH_LIMIT=Math.PI/2-.001;
export const clampCameraPitch=pitch=>Math.max(-CAMERA_PITCH_LIMIT,Math.min(CAMERA_PITCH_LIMIT,pitch));

export function applyPlayerLook(player,camera,dx,dy,sensitivity=1){
  player.rotation.y-=dx*.0018*sensitivity;
  camera.rotation.x=clampCameraPitch(camera.rotation.x-dy*.0018*sensitivity);
}
