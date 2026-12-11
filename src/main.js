import * as THREE from 'three';
import {publicAsset} from './public-asset.js';
import { applyPlayerLook } from './camera-look.js';
import { createTabCloseGuard } from './tab-close-guard.js';
import { bindFullscreenToggle } from './fullscreen.js';
import {bindCredits} from './credits.js';
import {bindPauseAdmin,adminHoleUrl,isAdminHoleVisit,adminRoundStorage} from './admin-holes.js';
import {createAdminEquipment} from './admin-equipment.js';
import './shot-corner.css';
import { createPlayerAvatar } from './player-avatar.js';
import { PlayerImpacts } from './player-impacts.js';
import { createGolferCustomization } from './golfer-customization.js';
import { GolfCartFleet } from './golf-cart-fleet.js';
import { playGolfCartHorn } from './golf-cart-horn.js';
import './golf-cart.css';
import { createCartParkingLayout } from './cart-parking.js';
import { createReferenceSceneryAsync } from './reference-tree.js';
import {createCliffOutcrops} from './cliff-outcrops.js';
import { DayNightCycle, formatWorldTime } from './day-night-cycle.js';
import { WeatherCycle, WEATHER_TYPES, sampleWeatherWind, applyWeatherLighting, weatherFog } from './weather.js';
import { createRainEffects } from './rain-effects.js';
import { createWetGround } from './wet-ground.js';
import { BallAimRing } from './ball-aim-ring.js';
import './style.css';
import './pause-menu.css';
import {createPauseLayout} from './pause-layout.js';
import {createPauseEquipment} from './pause-equipment.js';
import { createGameHud } from './game-ui.js';
import { GolfAchievements } from './achievements.js';
import { createAchievementPanel } from './achievement-ui.js';
import { createAchievementCelebration } from './achievement-celebration.js';
import { createClubUnlocks } from './club-unlocks.js';
import { forgivingClubContact, golfStrikeHeight, strikeArcadeGolf } from './arcade-golf.js';
import { golfSwingPath } from './shot-path.js';
import { createClubCollider, sweepClubBall, separateClubBall, CONTACT_SKIN } from './club-collision.js';
import { BALL_RADIUS, FIXED_STEP, CLUBS, CLUB_ORDER, BALL_OFFSET_Z, createBall, strikeBall, stepBall } from './physics.js';
import { ShotCamera } from './shot-camera.js';
import { createCameraReturnFade } from './camera-return-fade.js';
import { startShotFollow, handleShotFollowKey } from './shot-follow-controls.js';
import { FreeLookCamera } from './free-look-camera.js';
import {FreeLookGuide} from './free-look-guide.js';
import { PlayerMovement, BASE_FOV } from './player-movement.js';
import { PlayerWater } from './player-water.js';
import {DrowningFade,drowningBlackout} from './drowning-fade.js';
import {WaterRecovery} from './water-recovery.js';
import {waterShotReplay} from './water-shot-replay.js';
import {playWaterSplash} from './water-splash.js';
import { createWaterMeter } from './water-meter.js';
import { runUpPower } from './run-up.js';
import { ClubMotion } from './club-motion.js';
import { ClubPose, EYE_HEIGHT, STANCE_PITCH } from './club-pose.js';
import { createClubGrounding } from './club-ground.js';
import { createContactShadow } from './contact-shadow.js';
import { BallTrail } from './ball-trail.js';
import { createBallMarker,ballMarkerVisible } from './ball-marker.js';
import {createHoleMarker} from './hole-marker.js';
import { BallDistance } from './ball-distance.js';
import { ShotRetries } from './shot-retries.js';
import './ball-marker.css';
import { createBallTee, createTeeBall, setBallTee } from './ball-tee.js';
import { createTeeBoxMarkers } from './tee-box-markers.js';
import { createBallGeometry, createBallMaterial, BallRotation } from './ball-visuals.js';
import { createClubRig } from './club-rig.js';
import { createClubMaterials } from './club-materials.js';
import { createGrassGround, recenterGrassGround } from './grass.js';
import { TurfDivots } from './turf-divots.js';
import { createSky, HORIZON_COLOR } from './sky.js';
import { createPostProcessing } from './post-processing.js';
import { sampleWind, windDirection, applyWindToBall } from './wind.js';
import { WindWisps } from './wind-visuals.js';
import { createWindIndicator } from './wind-indicator.js';
import { interactWithCup, stepCupBall } from './cup.js';
import { updateFlagsticks, resetFlagsticks } from './flagstick-state.js';
import { createCourse } from './course.js';
import { islandHoleFromUrl, islandHoleUrl, islandRoundLength, islandRoundStart, loadIslandRound, saveIslandRound, ISLAND_ROUND_KEY } from './island-round.js';
import { createCourseRoundUI } from './course-round-ui.js';
import { createFlagHole } from './flag-hole.js';
import { VISUAL_PRESETS } from './visual-presets.js';
import { resolveSceneryBall, createSceneryIndex } from './scenery-collision.js';
import { resolvePlayerScenery } from './player-scenery.js';
import { COURSE_MAPS, courseMapId, ballTouchesWater } from './maps.js';
import { createOcean } from './ocean.js';
import './wind-ui.css';
import { createRangeSign, createRangeLabelTexture } from './range-signs.js';
import { FpsCounter } from './fps-counter.js';
import { SlopeView } from './slope-view.js';
import { createSlopeMeter } from './slope-meter.js';
import './slope-view.css';
import { createTeeTitleSign, applyOpeningTeeSignView } from './tee-title-sign.js';
import { placeGroundskeeperChair } from './groundskeeper-chair.js';
import { placeGroundskeeperShack,gearRackAvailable,gearRackPreviewPose } from './groundskeeper-shack.js';
import { placeCourseMapSign } from './course-map-sign.js';
import {placeRoundLeaderboardSign,roundLeaderboardInReach} from './round-leaderboard-sign.js';
import {createRoundHistoryUI} from './round-history-ui.js';
import {archiveSavedRound,recordRoundHistory,ROUND_HISTORY_KEY} from './round-history.js';
import {PowerUpSlot,powerUpAim} from './power-ups.js';
import {BeerControls} from './beer-controls.js';
import {createPowerUpStand} from './power-up-stand.js';
import {createPowerUpUI} from './power-up-ui.js';
import {createPowerUpUseAnimation} from './power-up-use.js';
import {createMouthSmoking} from './power-up-smoking.js';
import {BALL_TYPE_IDS} from './ball-types.js';
import {createResetConfirmation} from './reset-confirmation.js';
import {multiplayerClient as resetRoomClient} from './multiplayer-client.js';
import './reset-confirmation.css';
import {multiplayerClient} from './multiplayer-client.js';
import {createMultiplayerUI} from './pause-room-panel.js';
import {createMultiplayerWorld} from './multiplayer-world.js';
import {RoomEnvironmentTimeline} from './multiplayer-environment.js';
import {createMultiplayerCarts} from './multiplayer-carts.js';
import {roomProximityVoice} from './multiplayer-voice.js';
import {createProximityVoiceUI} from './proximity-voice-ui.js';
import { createSleepingGroundskeeper } from './groundskeeper.js';
import { createGroundskeeperDialogue } from './groundskeeper-dialogue.js';
import { createGroundskeeperServices } from './groundskeeper-services.js';
import { StartingClubs } from './starting-clubs.js';
import { STARTER_CLUB_IDS,applyClubVariantAppearance,rollStarterClubSet } from './club-variants.js';
import { createClubLoanUI } from './club-loan-ui.js';
import { createClubVariantPicker } from './club-variant-picker.js';
import { createGroundskeeperObjective } from './groundskeeper-objective.js';
import './groundskeeper-dialogue.css';
import { createCourseShadows } from './course-shadows.js';
import { createRenderDistance } from './render-distance.js';
import {createMinimap} from './minimap.js';
import { DroneRangefinder } from './rangefinder.js';
import { createRangefinderHud } from './rangefinder-ui.js';
import {createLoadingStages,trackLoadingAssets,yieldLoadingWork} from './loading-work.js';
import {AdaptiveResolution} from './adaptive-resolution.js';
import {createGraphicsSettings,GraphicsFramePacer} from './graphics-settings.js';
import {createGraphicsSettingsUI} from './graphics-settings-ui.js';
import {collectWorldResources,disposeWorldResources,disposeWorldResourcesAsync} from './world-runtime.js';
import {prepareWorldFocus} from './world-focus.js';
import {warmSpawnViews,waitForGpu} from './render-warmup.js';
import './rangefinder.css';

export async function startGame({renderer:sharedRenderer=null,navigate,trackCanvas=()=>{},loading,onReady=()=>{}}={}){
const cleanups=[],onCleanup=callback=>cleanups.push(callback);
const tabCloseGuard=createTabCloseGuard(window);
const loadingStages=createLoadingStages({loading}),loadingAssets=trackLoadingAssets(THREE.DefaultLoadingManager);
const multiplayer=multiplayerClient();await multiplayer.restore();
const multiplayerRoom=multiplayer.state;
const multiplayerRound=multiplayer.playing?multiplayerRoom:null;
const roomEnvironment=multiplayerRoom?new RoomEnvironmentTimeline():null;
let multiplayerUI=null,multiplayerWorld=null,multiplayerCarts=null;
let roomDiagnosticsElapsed=0;
let lastNetworkBallState='';
let voiceUI=null,roomVoice=null;
const voiceHead=new THREE.Vector3(),voiceForward=new THREE.Vector3(),voiceUp=new THREE.Vector3(0,1,0),voiceFacing=new THREE.Quaternion();
let gameReady=false;
let recordResumeFrame=false;
let spawnFrameCount=0,spawnMaxCpuMs=0,spawnMaxIntervalMs=0,spawnLatePrograms=0,spawnLastPrograms=0;
tabCloseGuard.setEnabled(true);
onCleanup(()=>tabCloseGuard.destroy());
let loadingFramePresented=false;
let animationFrame;
const $ = (id) => document.getElementById(id);
const fpsCounter=new FpsCounter(),fpsLabel=$('fps-counter');
let clubStorage;try{clubStorage=localStorage;}catch{}
const clubUnlocks=createClubUnlocks(clubStorage);
const updateWindIndicator = createWindIndicator(document.querySelector('.wind'));
let gameHud,clubVariantPicker;
const canvas = $('game');canvas.tabIndex=-1;
let renderer=sharedRenderer;
try {
  renderer ??= new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  $('error').hidden = false;
  $('error').textContent = 'This range needs WebGL. Enable hardware acceleration in your browser, then reload.';
  throw new Error('WebGL unavailable');
}
trackCanvas();renderer.worldAssets??=new Map();
const graphics=createGraphicsSettings({storage:clubStorage,hardware:{cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory,
  maxTextureSize:renderer.capabilities.maxTextureSize,maxSamples:renderer.capabilities.maxSamples,width:innerWidth,height:innerHeight},onChange:value=>applyGraphics(value)});
let graphicsOptions=graphics.value,graphicsUI=null;
const graphicsPacer=new GraphicsFramePacer();
const graphicsRatio=value=>Math.max(.5,Math.min(1.5,Math.min(devicePixelRatio,1)*value.resolutionScale));
const adaptiveResolution=new AdaptiveResolution(graphicsRatio(graphicsOptions),{minRatio:.5,targetFps:graphicsOptions.frameLimit===30?30:60});
renderer.setPixelRatio(adaptiveResolution.ratio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(HORIZON_COLOR);
scene.fog = new THREE.Fog(HORIZON_COLOR, 260, 750);
const sky = createSky();
scene.add(sky);
const skyPosition = new THREE.Vector3();
const ambientLight=new THREE.HemisphereLight('#efdce0','#626746',1.10);scene.add(ambientLight);
const player = new THREE.Group();
if(multiplayerRoom)player.uuid=multiplayer.auth.playerId;
scene.add(player);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.025, 950);
camera.position.y = EYE_HEIGHT;
camera.rotation.x = STANCE_PITCH;
player.add(camera);
const courseShadows=createCourseShadows(scene,camera,renderer.capabilities.maxTextureSize);
const postProcessing=createPostProcessing(renderer,scene,camera);
const dayNight=new DayNightCycle();
let savedWeather={};try{savedWeather=JSON.parse(clubStorage?.getItem('free-golf-weather')??'{}')??{};}catch{}
const weather=new WeatherCycle({type:savedWeather.type,automatic:savedWeather.automatic!==false});

let roundStorage;try{roundStorage=sessionStorage;}catch{}
const adminEquipment=createAdminEquipment(new StartingClubs({storage:roundStorage}),{storage:roundStorage});
const startingClubs=adminEquipment.equipment;
if(multiplayerRoom&&!startingClubs.collected){startingClubs.variants=rollStarterClubSet();startingClubs.collected=true;startingClubs.save();}
const adminCourse=!multiplayerRoom&&isAdminHoleVisit(location.href);
const courseRoundStorage=multiplayerRoom?null:adminCourse?adminRoundStorage(roundStorage):roundStorage;
archiveSavedRound(roundStorage,clubStorage,ISLAND_ROUND_KEY);
const requestedMap=multiplayerRoom?(multiplayerRound?'course18':'island'):courseMapId(new URL(location.href).searchParams.get('map')??'island');
const selectedMap=requestedMap==='course18'&&!startingClubs.collected&&!adminCourse?'island':requestedMap;
if(selectedMap!==requestedMap){
  const url=new URL(location.href);url.searchParams.set('map',selectedMap);url.searchParams.delete('hole');history.replaceState(history.state,'',url.href);
}
await loadingStages.next('Building the course…');
const course=createCourse(multiplayerRoom?.seed,selectedMap,{holeIndex:multiplayerRound?.holeIndex??islandHoleFromUrl(location.href),roundLength:multiplayerRound?.holes??islandRoundLength(location.href),roundStart:multiplayerRound?0:islandRoundStart(location.href)}),terrain=course.terrain,cups=course.holes;
const roundHoles=course.roundHoles??cups,roundIndex=course.roundIndex??course.holeIndex??0;
const round=course.round?loadIslandRound(roundHoles,courseRoundStorage):null;
let roundUI=null,roundPractice=false,adminMenu=null;
const slopeView=new SlopeView(terrain,cups);scene.add(slopeView.mesh);
const slopeMeter=createSlopeMeter($('hud'),slopeView);
await loadingStages.next('Preparing the clubhouse…');
function toggleSlopeView(){ $('slope-toggle').setAttribute('aria-pressed',String(slopeView.toggle())); }
$('slope-toggle').addEventListener('click',toggleSlopeView);
const teeTitleSign=course.round?null:createTeeTitleSign(scene,terrain);
const groundskeeperChair=placeGroundskeeperChair(scene,teeTitleSign,terrain);
const groundskeeperShack=placeGroundskeeperShack(scene,groundskeeperChair,terrain);
const courseMapSign=placeCourseMapSign(scene,groundskeeperChair,course,{renderer});
const roundLeaderboardSign=placeRoundLeaderboardSign(scene,groundskeeperChair,course,{renderer,storage:clubStorage});
onCleanup(()=>roundLeaderboardSign?.userData.dispose());
onCleanup(()=>{courseMapSign?.userData.dispose();groundskeeperShack?.userData.dispose();});
const groundskeeper=createSleepingGroundskeeper(groundskeeperChair);
startingClubs.required=(!!groundskeeper||!!course.round)&&!(adminCourse&&!startingClubs.collected);
const powerUpSlot=new PowerUpSlot({storage:roundStorage});
const powerUpStand=groundskeeperShack?createPowerUpStand({scene,terrain,shack:groundskeeperShack}):null;
const clubAccess={has:id=>startingClubs.has(id)&&(adminEquipment.enabled||clubUnlocks.has(id))};
const availableClubOrder=()=>adminEquipment.enabled?CLUB_ORDER:startingClubs.required?STARTER_CLUB_IDS:CLUB_ORDER.filter(id=>clubUnlocks.has(id));
const clubDisplayName=id=>{const variant=startingClubs.variant(id);return variant?`${variant.name} ${CLUBS[id].name}`:CLUBS[id].name;};
document.body.classList.toggle('needs-clubs',!startingClubs.available);
terrain.propClearings=[groundskeeperChair?.userData.clearing,groundskeeperShack?.userData.clearing,courseMapSign?.userData.clearing,roundLeaderboardSign?.userData.clearing,powerUpStand?.clearing].filter(Boolean);
terrain.cartParking=createCartParkingLayout({sign:teeTitleSign,tee:course.round?cups[0].tee:undefined});
await loadingStages.next('Preparing trees and scenery…');
const scenery=await createReferenceSceneryAsync(terrain,cups,course.seed,{rocks:course.scenery,renderer,deferAtlas:true});
if(scenery)scene.add(scenery);
const cliffOutcrops=createCliffOutcrops(terrain);scene.add(cliffOutcrops);
onCleanup(()=>cliffOutcrops.userData.dispose());
const sceneryObstacles=createSceneryIndex([...(scenery?[...scenery.userData.layout.trees,...scenery.userData.layout.rocks]:[]),...cliffOutcrops.userData.obstacles,...(groundskeeperChair?.userData.obstacles??[]),...(groundskeeperShack?.userData.obstacles??[]),...(courseMapSign?.userData.obstacles??[]),...(roundLeaderboardSign?.userData.obstacles??[]),...(powerUpStand?.obstacles??[])]);
const ocean=Number.isFinite(course.waterLevel)?createOcean(terrain,course.waterLevel):null;
if(ocean)scene.add(ocean);
postProcessing.setWaterSurface(ocean?.userData.surfaceHeight);
let targetHole=0;
const turf=new TurfDivots(terrain);scene.add(turf);
await loadingStages.next('Preparing the ground…');
const ground = createGrassGround(renderer,cups,turf.uniforms,terrain,{deferGrass:true});
scene.add(ground);
const wetGround=createWetGround(ground),rainEffects=createRainEffects(scene,terrain,course.waterLevel);
onCleanup(()=>{wetGround.destroy();rainEffects.destroy();});
turf.grassMaterial.map=ground.material.map;
turf.grassMaterial.bumpMap=ground.material.bumpMap;
turf.grassMaterial.bumpScale=.001;
turf.grassMaterial.color.set('#ffffff');
const flagHoles=cups.map(cup=>createFlagHole(cup));
for(const flagHole of flagHoles){
  scene.add(flagHole.root);
  flagHole.loadModel(publicAsset('models/golf-flag.glb')).catch(error=>console.warn('Custom flag unavailable; using the range flag.',error));
}
const windWisps=new WindWisps();
scene.add(windWisps);
let windTime=0,windSpeed=10,windHeading=115;
let wind=sampleWind(0,windSpeed,windHeading);
const windFocus=new THREE.Vector3(),windView=new THREE.Vector3();
await loadingStages.next('Preparing your equipment…');

function rangeLabel(distance,x,z){
  const labelTexture=createRangeLabelTexture(distance,renderer);
  const sign=createRangeSign(distance,{x,z,terrain,labelTexture});
  scene.add(sign);
}
if(course.mapId==='fairway'){
  for(const d of [25,50,75,100,150,200])rangeLabel(String(d),-d,-13);
}
// Red markers frame the teeing area.
if(course.round)for(const cup of cups)scene.add(createTeeBoxMarkers(terrain,cup.tee));
else scene.add(createTeeBoxMarkers(terrain));

let teeEnabled=true,teeAvailable=true;
let ball = createTeeBall(terrain,course.round?cups[0].tee:undefined);
ball.ownerId=player.uuid;
ball.ballTypeId=startingClubs.ball.id;
const ballTee=createBallTee();ballTee.position.set(ball.x,ball.groundHeight,ball.z);
scene.add(ballTee);
const networkBallSkins=multiplayerRoom?new Map(BALL_TYPE_IDS.map(id=>[id,createBallMaterial(id)])):null;
const ballMesh = new THREE.Mesh(createBallGeometry(), networkBallSkins?.get(startingClubs.ball.id)??createBallMaterial());
onCleanup(()=>{if(networkBallSkins)for(const material of networkBallSkins.values()){material.map.dispose();material.dispose();}});
const ballRotation=new BallRotation();
ballMesh.castShadow = ballMesh.receiveShadow = true; scene.add(ballMesh);
const ballShadow = createContactShadow();
const shadowMaterial = ballShadow.material;
scene.add(ballShadow);
const ballHalo = new THREE.Mesh(new THREE.RingGeometry(.115,.123,32),new THREE.MeshBasicMaterial({color:'#eef4c4',transparent:true,opacity:.45,depthWrite:false}));
ballHalo.rotation.x = -Math.PI/2; scene.add(ballHalo);
const ballAimRing=new BallAimRing();scene.add(ballAimRing);

const club = new THREE.Group(); player.add(club);
const clubMaterials=createClubMaterials(renderer);
const clubRigs=Object.fromEntries(CLUB_ORDER.map(id=>[id,createClubRig(CLUBS[id],clubMaterials)]));
for(const [id,rig] of Object.entries(clubRigs))applyClubVariantAppearance(rig,startingClubs.variant(id));
for(const rig of Object.values(clubRigs)){
  rig.collider=createClubCollider(rig);rig.grounding=createClubGrounding(rig);
}
for(const rig of Object.values(clubRigs))club.add(rig.root);
const playerImpacts=new PlayerImpacts({terrain});
const playerAvatar=createPlayerAvatar(player,{clubRigs,clubUnlocks:clubAccess,impacts:playerImpacts,id:player.uuid});
groundskeeperShack?.userData.setOutfit(playerAvatar.character);
playerAvatar.setEquipmentAvailable(startingClubs.available);club.visible=startingClubs.available;
// Future peer avatars pass this registry to createPlayerAvatar({isLocal:false}).
scene.userData.playerImpacts=playerImpacts;
let clubId='driver', clubRig=clubRigs.driver, clubHead=clubRig.head;
const shotCamera = new ShotCamera(scene, player, camera, club,terrain);
const cameraReturnFade=createCameraReturnFade();
onCleanup(()=>cameraReturnFade.destroy());
let playWithCarts=true;try{playWithCarts=clubStorage?.getItem('free-golf-carts-enabled')!=='false';}catch{}
if(multiplayerRoom)playWithCarts=multiplayerRoom.environment.cartsEnabled;
shotCamera.setReturnToShot(playWithCarts);
const freeLook=new FreeLookCamera(scene,player,camera,club,terrain);
const freeLookGuide=new FreeLookGuide();scene.add(freeLookGuide);
onCleanup(()=>freeLookGuide.dispose());
const clubMotion = new ClubMotion();
const beerControls=new BeerControls({seed:Math.random()*1000});
const clubPose = new ClubPose(clubMotion);
let clubGroundOffset=0;
let previousSwingAngle=clubMotion.swingAngle;
const headLocal = new THREE.Vector3(), previousHead = new THREE.Vector3(), currentHead = new THREE.Vector3();
const previousHeadRotation=new THREE.Quaternion(),currentHeadRotation=new THREE.Quaternion();

let faceAngle=0, targetFaceAngle=0;
let swinging=false, active=false, started=false;
let capturedMouse = document.pointerLockElement===canvas;
let sensitivity=1, strength=1, shot=0, shotOrigin=null, cooldown=0;
let waterShot=null;
const waterRecovery=new WaterRecovery(recoverWaterBall);
const drowningFade=new DrowningFade(drownPlayer);
let accumulator=0, lastTime=performance.now(), toastTimer, soundContext;
const keys=new Set();
let golfCart=null;
const locomotion=new PlayerMovement();
const ballTrail=new BallTrail();
scene.add(ballTrail);
const ballMarker=createBallMarker($('hud'));
const holeMarker=createHoleMarker($('hud'));
onCleanup(()=>holeMarker.destroy());
const keeperObjective=createGroundskeeperObjective($('hud')),keeperObjectiveTarget=new THREE.Vector3();
const ballDistance=new BallDistance(player.position);
const rangefinder=new DroneRangefinder(scene,camera,club,terrain,course.waterLevel);
const rangefinderHud=createRangefinderHud($('hud'),cups,delta=>rangefinder.zoomBy(delta));
const playerWater=new PlayerWater(terrain,course.waterLevel,player.position,{obstacles:sceneryObstacles,surfaceHeight:ocean?.userData.surfaceHeight});
shotCamera.onRelocate=()=>{
  keys.clear();locomotion.reset();movement.set(0,0,0);
  playerWater.reset(player.position);ballDistance.reset(player.position);
};
const waterMeter=createWaterMeter($('hud'));
const keeperDialogue=createGroundskeeperDialogue({onAdvance:advanceKeeperDialogue,onClose:closeKeeperDialogue,onInteract:startKeeperConversation});
const clubLoan=createClubLoanUI({
  onOpen:()=>{keys.clear();locomotion.stop();swinging=false;clubMotion.returnHome();setActive(false);setMenu(false);if(document.pointerLockElement)document.exitPointerLock();},
  onClose:()=>enterRange(),
});
onCleanup(()=>clubLoan.destroy());
const keeperServices=createGroundskeeperServices({
  onOpen:()=>{keys.clear();locomotion.stop();swinging=false;clubMotion.returnHome();setActive(false);setMenu(false);club.visible=false;if(document.pointerLockElement)document.exitPointerLock();},
  onClose:()=>{club.visible=startingClubs.available;enterRange();},
  onSelect:(service,{nine='front'}={})=>{
    if(service==='multiplayer'){club.visible=startingClubs.available;multiplayerUI.open();return;}
    if(service==='gear'){
      if(!startingClubs.renew()){enterRange();return;}
      newBall({preservePlayer:true});refreshEquipment();
      powerUpSlot.giveRandom({replace:true});clubLoan.open(startingClubs.variants,{bonus:powerUpSlot.item?.name});return;
    }
    if(service==='range'&&selectedMap==='fairway'){newBall();enterRange();return;}
    switchMap(service==='range'?'fairway':'course18',{roundLength:service==='nine'?9:18,nine});
  },
});
onCleanup(()=>keeperServices.destroy());
const keeperLook=new THREE.Vector3();
function showKeeperDialogue(){keeperDialogue.show(groundskeeper.state,{needsClubs:!startingClubs.available,canTrade:startingClubs.required});}
function keeperInteractionEnabled(){
  return active&&!waterRecovery.active&&!customization.active&&!rangefinder.active&&!shotCamera.active&&!golfCart?.driving&&!ball.moving&&locomotion.grounded&&!playerWater.wet;
}
function gearRackInReach(){return gearRackAvailable(groundskeeperShack,groundskeeperChair,player.position,keeperInteractionEnabled()&&!groundskeeper?.state.active);}
function powerUpInReach(){return powerUpStand?.nearest(camera,player.position,keeperInteractionEnabled()&&!groundskeeper?.state.active&&!powerUpSlot.active&&!gearRackInReach())??null;}
let powerUseSample=null;
function usePowerUp(){
  if(!keeperInteractionEnabled()||groundskeeper?.state.active||!startingClubs.available||clubMotion.canStrike||powerUpUse.active||freeLook.active)return;
  if(powerUpSlot.activate()){
    powerUseSample={id:powerUpSlot.id,elapsed:0,frames:0,maxCpuMs:0,maxIntervalMs:0,newPrograms:0,lastPrograms:renderer.info.programs.length};
    swinging=false;clubMotion.returnHome();club.visible=false;powerUpUse.play(powerUpSlot.id);
    toast(`${powerUpSlot.item.name} · ${powerUpSlot.item.benefit} · ${powerUpSlot.item.duration}s`);
  }
}
function pickPowerUp(){
  const pickup=powerUpInReach();if(!pickup)return false;
  const previous=powerUpSlot.item?.name;
  if(!powerUpSlot.pick(pickup.id))return false;
  powerUpStand?.take(pickup);toast(`${pickup.model.name} equipped${previous?` · replaced ${previous}`:''} · U to use`);return true;
}
function startKeeperConversation(){
  if(!groundskeeper?.interact(player.position,{enabled:keeperInteractionEnabled()}))return false;
  keys.clear();locomotion.stop();swinging=false;freeLook.reset();clubMotion.stop();club.visible=false;
  if(startingClubs.collected){groundskeeper.state.close();keeperServices.open();}
  else showKeeperDialogue();
  return true;
}
function closeKeeperDialogue(){
  if(!groundskeeper?.state.active)return;
  groundskeeper.state.close();keeperDialogue.hide();keys.clear();locomotion.stop();swinging=false;clubMotion.returnHome();club.visible=startingClubs.available;
}
function advanceKeeperDialogue(){
  if(groundskeeper?.state.phase!=='talking')return;
  if(keeperDialogue.finishReveal())return;
  const event=groundskeeper.state.advance();
  if(event==='close'){
    const received=startingClubs.available?startingClubs.trade(groundskeeper.state):startingClubs.receive(groundskeeper.state);
    if(received){
      playerAvatar.setEquipmentAvailable(true);document.body.classList.remove('needs-clubs');
      $('club-select').disabled=false;$('ball-tee').disabled=!!round;
      refreshEquipment();
    }
    keeperDialogue.hide();keys.clear();club.visible=startingClubs.available;clubMotion.returnHome();
    if(received){const gifted=powerUpSlot.giveRandom();clubLoan.open(startingClubs.variants,{bonus:gifted?powerUpSlot.item.name:null});}
  }
  else if(event)showKeeperDialogue();
}
function updateGroundskeeper(dt){
  if(!groundskeeper)return;
  const enabled=keeperInteractionEnabled()&&!gearRackInReach()&&!powerUpInReach();
  const event=groundskeeper.update(dt,player.position,{enabled});
  keeperDialogue.setAvailable(groundskeeper.canInteract(player.position,{enabled}),!startingClubs.available,startingClubs.required);
  if(event)showKeeperDialogue();
  if(active&&groundskeeper.state.active){
    groundskeeper.head.getWorldPosition(keeperLook);keeperLook.y-=.045;camera.getWorldPosition(windFocus);
    keeperLook.sub(windFocus);const yaw=Math.atan2(-keeperLook.x,-keeperLook.z),blend=1-Math.exp(-5*dt);
    player.rotation.y+=Math.atan2(Math.sin(yaw-player.rotation.y),Math.cos(yaw-player.rotation.y))*blend;
    camera.rotation.x=THREE.MathUtils.damp(camera.rotation.x,Math.atan2(keeperLook.y,Math.hypot(keeperLook.x,keeperLook.z)),5,dt);
  }
}
onCleanup(()=>{keeperDialogue.destroy();keeperObjective.destroy();groundskeeper?.destroy();});

function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2300);}
const fullscreenToggle=bindFullscreenToggle($('fullscreen-toggle'),{onError:toast});
onCleanup(()=>fullscreenToggle.destroy());
const achievements=new GolfAchievements({storage:clubStorage,holeIds:cups.map(cup=>cup.id)});
const shotRetries=new ShotRetries(round?.retryState);
const achievementPanel=createAchievementPanel(achievements);
const achievementCelebration=createAchievementCelebration();
achievements.onUnlock=earned=>{
  achievementPanel.render();
  achievementCelebration.show(earned);
};
const pauseEquipment=createPauseEquipment({root:$('pause-menu'),getState:()=>({
  order:availableClubOrder(),access:clubAccess,equipment:startingClubs,clubId,powerUpSlot,
})});
onCleanup(()=>pauseEquipment.destroy());
const pauseLayout=createPauseLayout({pause:$('pause-menu'),hud:$('hud'),settings:$('settings'),onResume:()=>enterRange()});
onCleanup(()=>pauseLayout.destroy());
function setMenu(open){
  if(!open)adminMenu?.close();
  if(open){renderShotRetries();pauseEquipment.refresh();}else pauseEquipment.hideDetails();
  const paused=open,pause=$('pause-menu');
  $('menu').hidden=true;
  pause.classList.toggle('is-open',paused);pause.setAttribute('aria-hidden',String(!paused));pause.inert=!paused;
  document.body.classList.toggle('menu-open',open);canvas.style.cursor=open?'default':'none';
  if(started)$('play-label').textContent='Resume';
  if(paused&&!$('settings').open)$('pause-resume').focus({preventScroll:true});
}
function setActive(value){
  if(!value){closeKeeperDialogue();keeperDialogue.setAvailable(false);}
  active=value;
  if(active)recordResumeFrame=true;
  if(active){started=true;tabCloseGuard.setEnabled(true);setMenu(false);$('play').blur();$('pause-resume').blur();soundContext?.resume();}
  else{freeLook.reset();closeRangefinder();keys.clear();locomotion.stop();swinging=false;clubMotion.stop();beerControls.clearAim();setMenu(true);}
  accumulator=0;lastTime=performance.now();
}
setActive(true);
function closeRangefinder(){
  if(!rangefinder.close())return;
  keys.clear();locomotion.stop();swinging=false;clubMotion.returnHome();
  updateClub();previousHead.copy(currentHead);
}
function toggleRangefinder(){
  if(!active||golfCart?.driving)return;
  if(rangefinder.active){closeRangefinder();return;}
  if(waterRecovery.active||ball.inWater||shotCamera.active||ball.moving||!locomotion.grounded||playerWater.wet){toast('Land and let the ball stop before launching');return;}
  freeLook.reset();
  keys.clear();locomotion.stop();swinging=false;clubMotion.stop();
  rangefinder.open(player.position,cups[targetHole]);$('rangefinder-toggle').blur();
}
$('rangefinder-toggle').addEventListener('click',toggleRangefinder);
function updateClub(){
  clubPose.update(clubMotion,clubPose.pitch,0,faceAngle,-1e6);
  player.updateMatrixWorld(true);
  headLocal.set(clubPose.head.x,clubPose.head.y,clubPose.head.z).applyMatrix4(player.matrixWorld);
  clubGroundOffset=terrain.height(headLocal.x,headLocal.z)-player.position.y;
  clubPose.update(clubMotion,clubPose.pitch,0,faceAngle,clubGroundOffset);
  clubRig.grounding.apply(clubPose,clubMotion,terrain,player.matrixWorld);
  const head = clubPose.head;
  headLocal.set(head.x, head.y, head.z);
  clubRig.root.position.copy(headLocal);
  clubRig.root.quaternion.copy(clubPose.rotation);
  player.updateMatrixWorld(true);currentHead.copy(headLocal).applyMatrix4(player.matrixWorld);
  clubHead.getWorldQuaternion(currentHeadRotation);
}
function setClub(id,{initialize=false}={}){
  if(!startingClubs.available&&!initialize)return;
  if(groundskeeper?.state.active)return;
  if(golfCart?.driving)return;
  const profile=CLUBS[id];
  if(!profile||(!initialize&&!clubAccess.has(id)))return;
  freeLook.reset();
  player.updateMatrixWorld(true);
  const localBall=player.worldToLocal(new THREE.Vector3(ball.x,ball.y,ball.z));
  const atAddress=!started||(!ball.moving&&!shotCamera.active&&player.position.y-terrain.height(player.position.x,player.position.z)<.05&&Math.abs(localBall.x)<.3&&Math.abs(localBall.z+clubPose.addressDistance)<.25);
  const oldPitch=clubPose.stancePitch;
  clubId=id;clubRig=clubRigs[id];clubHead=clubRig.head;
  for(const [key,rig] of Object.entries(clubRigs))rig.root.visible=key===id;
  swinging=false;clubMotion.setProfile(profile.motion,profile.length);faceAngle=targetFaceAngle=0;
  clubPose.setProfile(profile);
  shotCamera.setStance(clubPose.addressDistance,clubPose.stancePitch);
  if(atAddress){standAtBall();camera.rotation.x+=clubPose.stancePitch-oldPitch;}
  if(!started)camera.rotation.x=clubPose.stancePitch;
  $('club-name').textContent=clubDisplayName(id);$('club-select').value=id;
  gameHud?.setClub(id);
  clubVariantPicker?.refresh();
  clubPose.update(clubMotion,clubPose.pitch,0);updateClub();previousHead.copy(currentHead);
}
function standAtBall(){
  const forward=new THREE.Vector3(0,0,-1).applyQuaternion(player.quaternion);
  player.position.set(ball.x-forward.x*clubPose.addressDistance,0,ball.z-forward.z*clubPose.addressDistance);
  player.position.y=terrain.height(player.position.x,player.position.z);
  playerWater.reset(player.position);
}
function refreshClubChoices(){
$('club-select').replaceChildren(...availableClubOrder().map((id,index)=>{
  const profile=CLUBS[id],option=new Option(`${index+1} · ${profile.name} · ${profile.loft}°${profile.unlock?' · Unlocked':''}`,id);
  option.textContent=`${index+1} · ${clubDisplayName(id)}`;option.disabled=!clubAccess.has(id);return option;
}));
}
function refreshEquipment(){
  for(const [id,rig] of Object.entries(clubRigs)){
    const variant=startingClubs.variant(id);applyClubVariantAppearance(rig,variant);
    const copy=playerAvatar.bag.clubs.get(id);if(copy)applyClubVariantAppearance({root:copy},variant);
  }
  refreshClubChoices();gameHud?.refreshClubs({order:availableClubOrder(),variants:startingClubs.displayVariants});
  setClub(clubAccess.has(clubId)?clubId:'driver',{initialize:true});playerAvatar.bag.setHeldClub(clubId);
}
refreshClubChoices();
$('club-select').addEventListener('change',e=>setClub(e.target.value));
$('club-select').disabled=!startingClubs.available;
setClub(adminEquipment.enabled?adminEquipment.currentClub:'driver',{initialize:true});
gameHud=createGameHud({onSelectClub:setClub,clubUnlocks:clubAccess,clubOrder:availableClubOrder(),variants:startingClubs.displayVariants});
gameHud.setClub(clubId);
const minimap=createMinimap({course,scenery:scenery?.userData.layout,rocks:cliffOutcrops.userData.obstacles,storage:clubStorage,yieldWork:yieldLoadingWork});
onCleanup(()=>minimap.destroy());
clubVariantPicker=createClubVariantPicker({anchor:$('club-select'),equipment:startingClubs,access:clubAccess,getClub:()=>clubId,onChange:refreshEquipment});
onCleanup(()=>clubVariantPicker.destroy());
function showPlaygroundEntrance(){
  const view=applyOpeningTeeSignView(teeTitleSign,terrain,player,camera);
  if(!view)return;
  clubMotion.reset();clubPose.reset(clubMotion,view.pitch);
  playerWater.reset(player.position);ballDistance.reset(player.position);
  updateClub();previousHead.copy(currentHead);previousHeadRotation.copy(currentHeadRotation);
}
function newBall({tee=true,preservePlayer=false}={}){
  if(multiplayerWorld?.enabled){toast('Your ball is controlled by the multiplayer turn.');return;}
  if(!startingClubs.available)tee=true;
  playerImpacts.reset();
  shotRetries.clearLastShot();
  waterShot=null;
  golfCart?.exit({force:true});
  roundPractice=false;
  if(round){round.clear(roundIndex);saveIslandRound(round,courseRoundStorage);roundUI?.setHole(roundIndex);}
  freeLook.reset();
  closeRangefinder();
  resetFlagsticks(cups);
  waterRecovery.reset();drowningFade.reset();
  achievements.beginHole();
  shotCamera.reset();
  locomotion.reset();camera.fov=BASE_FOV;camera.updateProjectionMatrix();
  const teePosition=course.round?cups[targetHole].tee:{x:0,z:BALL_OFFSET_Z};
  if(!preservePlayer){player.position.set(teePosition.x,0,teePosition.z);player.rotation.y=teePosition.yaw??0;camera.rotation.x=clubPose.stancePitch;}
  teeEnabled=tee;teeAvailable=tee;$('ball-tee').checked=teeEnabled;
  ball=tee?createTeeBall(terrain,teePosition):createBall(teePosition.x,teePosition.z,terrain);ballMesh.quaternion.identity();
  ball.ownerId=player.uuid;ball.ballTypeId=startingClubs.ball.id;
  ballTee.position.set(ball.x,ball.groundHeight,ball.z);
  if(!preservePlayer)standAtBall();
  ballTee.visible=teeEnabled&&teeAvailable;shotOrigin=null;cooldown=0;
  ballDistance.reset(player.position);
  shot=0;$('shot-number').textContent='0';
  clubMotion.reset();swinging=false;ballTrail.reset();
  turf.resetStroke();
  clubPose.reset(clubMotion,camera.rotation.x);
  faceAngle=targetFaceAngle=0;$('shot-shape').textContent='';
  updateClub();previousHead.copy(currentHead);
  if(!preservePlayer)golfCart?.spawnNear(player.position,player.rotation.y);
  toast(course.round?`Hole ${cups[targetHole].id} · ${cups[targetHole].name} · Par ${cups[targetHole].par}`:'New ball');
}
function practicePutt(){
  if(multiplayerWorld?.enabled){toast('Practice is unavailable during a shared round.');return;}
  if(round)return;
  if(!startingClubs.available){toast('Pick up clubs from the groundskeeper');return;}
  newBall({tee:false});setClub('putter');
  roundPractice=true;
  achievements.beginHole({practice:true});
  const cup=cups[targetHole];ball=createBall(cup.x+.75,cup.z,terrain);
  standAtBall();camera.rotation.x=clubPose.stancePitch;clubPose.reset(clubMotion,camera.rotation.x);
  ballDistance.reset(player.position);
  updateClub();previousHead.copy(currentHead);toast('Putting practice');
}
function practiceBunker(){
  if(multiplayerWorld?.enabled){toast('Practice is unavailable during a shared round.');return;}
  if(round)return;
  if(!startingClubs.available){toast('Pick up clubs from the groundskeeper');return;}
  newBall({tee:false});setClub('wedge');achievements.beginHole({practice:true});
  roundPractice=true;
  const bunker=terrain.bunkers.find(b=>b.hole===cups[targetHole].id)??terrain.bunkers[0],cup=cups[targetHole];ball=createBall(bunker.x,bunker.z,terrain);
  player.rotation.y=Math.atan2(cup.z-ball.z,ball.x-cup.x);
  standAtBall();camera.rotation.x=clubPose.stancePitch;clubPose.reset(clubMotion,camera.rotation.x);
  ballDistance.reset(player.position);playerWater.reset(player.position);
  updateClub();previousHead.copy(currentHead);toast('Bunker practice');
}
function followBall(){
  if(ball.inWater)return;
  if(ball.moving){toast('Ball still moving');return;}
  freeLook.reset();shotCamera.reset();
  locomotion.reset();camera.fov=BASE_FOV;camera.updateProjectionMatrix();
  standAtBall();
  camera.rotation.x=clubPose.stancePitch;clubMotion.reset();clubPose.reset(clubMotion,camera.rotation.x);swinging=false;cooldown=0;updateClub();previousHead.copy(currentHead);
  ballDistance.reset(player.position);
}

function recoverWaterBall(){
  const tee=course.round?cups[targetHole].tee:{x:0,z:BALL_OFFSET_Z};
  const replay=waterShotReplay(waterShot,terrain,tee);
  golfCart?.exit({force:true});
  freeLook.reset();
  shotCamera.reset();locomotion.reset();swinging=false;clubMotion.reset();
  keys.clear();movement.set(0,0,0);playerImpacts.reset();
  camera.fov=BASE_FOV;camera.updateProjectionMatrix();
  ball=replay.ball;ballMesh.quaternion.fromArray(replay.rotation);
  teeEnabled=replay.teeEnabled;teeAvailable=replay.teeAvailable;$('ball-tee').checked=teeEnabled;
  ballTee.position.set(ball.x,ball.groundHeight,ball.z);ballTee.visible=teeEnabled&&teeAvailable&&!!ball.onTee;
  shotOrigin=null;cooldown=.3;
  shot++;achievements.recordPenalty();$('shot-number').textContent=shot;$('shot-shape').textContent='Water +1';
  if(replay.clubId)setClub(replay.clubId);
  player.rotation.set(0,replay.yaw,0);
  if(replay.position)player.position.fromArray(replay.position);else standAtBall();
  camera.rotation.set(replay.pitch??clubPose.stancePitch,0,0);clubPose.reset(clubMotion,camera.rotation.x);
  faceAngle=targetFaceAngle=replay.faceAngle;
  playerWater.reset(player.position);
  ballDistance.reset(player.position);
  updateClub();previousHead.copy(currentHead);previousHeadRotation.copy(currentHeadRotation);
  ballTrail.reset();turf.resetStroke();toast(`Water · +1 stroke · ${replay.source==='last-shot'?'replay your last shot':'back to the tee'}`);
  return true;
}

function drownPlayer(){
  const shore=playerWater.recoveryPosition(player.position);
  if(!shore)return false;
  freeLook.reset();
  shotCamera.reset();locomotion.reset();keys.clear();movement.set(0,0,0);
  playerImpacts.reset();
  player.position.set(shore.x,shore.y,shore.z);
  camera.rotation.x=clubPose.stancePitch;
  swinging=false;clubMotion.reset();clubPose.reset(clubMotion,camera.rotation.x);
  playerWater.reset(player.position);ballDistance.reset(player.position);
  updateClub();previousHead.copy(currentHead);
  toast('You drowned');
  return true;
}

function selectHole(index,reset=false){
  targetHole=(index+cups.length)%cups.length;
  $('hole-select').value=String(round?roundIndex:targetHole);
  const parLine=document.querySelector('.par-line');
  parLine.textContent=`H${cups[targetHole].id}${course.round?(roundHoles.length===9?` · ${course.roundStart?'BACK':'FRONT'} 9`:'/18'):''} · PAR ${cups[targetHole].par}`;
  parLine.setAttribute('aria-label',`Hole ${cups[targetHole].id}, par ${cups[targetHole].par}`);
  if(reset)newBall();
}
function nextHole(){
  if(multiplayer.playing){
    if(multiplayer.state.hostId!==multiplayer.auth.playerId||multiplayer.state.status!=='hole-complete'){toast('Wait for everyone to finish; the host starts the next hole.');return;}
    multiplayer.send({type:'next'}).catch(error=>toast(error.message));return;
  }
  if(!ball.holed||roundPractice)return;
  if(round){
    if(roundIndex===roundHoles.length-1){roundUI.open();return;}
    playIslandHole(roundIndex+1);return;
  }
  selectHole(targetHole+1,true);
}
function playIslandHole(index){
  if(multiplayerWorld?.enabled){toast('Finish this hole together before moving on.');return;}
  if(index===roundIndex){selectHole(0,true);enterRange();return;}
  saveIslandRound(round,courseRoundStorage);
  keys.clear();locomotion.stop();swinging=false;tabCloseGuard.setEnabled(false);
  navigate(islandHoleUrl(location.href,index+(course.roundStart??0)));
}
if(round&&!multiplayerRoom)roundUI=createCourseRoundUI({holes:roundHoles,round,onNext:nextHole,onSelectHole:playIslandHole,
  onRestart:()=>{round.reset();saveIslandRound(round,courseRoundStorage);playIslandHole(0);},
  onOpen:()=>{if(document.pointerLockElement)document.exitPointerLock();setActive(false);}});
onCleanup(()=>roundUI?.destroy());
$('hole-select').replaceChildren(...roundHoles.map((cup,index)=>new Option(`${cup.id}${cup.name?` · ${cup.name}`:''} · ${Math.round(cup.length??Math.hypot(cup.x,cup.z-BALL_OFFSET_Z))} m · Par ${cup.par}`,String(index))));
$('hole-select').disabled=!!round;
$('hole-select').addEventListener('change',event=>{if(!round)selectHole(Number(event.target.value),true);});
selectHole(0,!!round);
golfCart=new GolfCartFleet({scene,terrain,waterLevel:course.waterLevel,obstacles:sceneryObstacles,player,camera,avatar:playerAvatar,toast,parkingSpots:terrain.cartParking,enabled:playWithCarts,
  onEnter:()=>{freeLook.reset();closeRangefinder();shotCamera.reset();keys.clear();locomotion.reset();swinging=false;clubMotion.stop();club.visible=false;},
  onExit:()=>{keys.clear();locomotion.reset();club.visible=startingClubs.available;playerAvatar.body.visible=true;playerAvatar.bag.root.visible=startingClubs.available;
    playerWater.reset(player.position);ballDistance.reset(player.position);clubMotion.reset();clubPose.reset(clubMotion,camera.rotation.x);updateClub();previousHead.copy(currentHead);},
});
const customization=createGolferCustomization({scene,player,camera,avatar:playerAvatar,storage:clubStorage,
  onChange:()=>groundskeeperShack?.userData.setOutfit(playerAvatar.character),
  getPreviewPose:({atGearRack})=>{
    if(!groundskeeperShack)return null;
    const local=groundskeeperShack.worldToLocal(player.getWorldPosition(new THREE.Vector3()));
    if(!atGearRack&&(Math.abs(local.x)>2.5||local.z< -1.25||local.z>3))return null;
    return gearRackPreviewPose(groundskeeperShack);
  },
  onOpen:()=>{golfCart.exit({force:true});keys.clear();locomotion.stop();freeLook.reset();closeRangefinder();shotCamera.reset();setActive(false);setMenu(false);
    club.visible=false;if(document.pointerLockElement)document.exitPointerLock();canvas.style.cursor='default';},
  onClose:()=>{club.visible=startingClubs.available;clubMotion.returnHome();enterRange();},
});
$('pause-customize').addEventListener('click',()=>customization.open());
const gearPrompt=document.createElement('button');gearPrompt.className='game-interact keeper-interact';gearPrompt.type='button';gearPrompt.textContent='E · Gear up';gearPrompt.hidden=true;
document.body.append(gearPrompt);gearPrompt.addEventListener('click',()=>{if(gearRackInReach())customization.open({atGearRack:true});});
onCleanup(()=>{customization.destroy();gearPrompt.remove();});
const roundHistoryUI=createRoundHistoryUI({storage:clubStorage,
  onOpen:()=>{keys.clear();locomotion.stop();freeLook.reset();closeRangefinder();swinging=false;clubMotion.returnHome();setActive(false);setMenu(false);if(document.pointerLockElement)document.exitPointerLock();canvas.style.cursor='default';},
  onClose:()=>enterRange(),
});
const leaderboardPrompt=document.createElement('button');leaderboardPrompt.type='button';leaderboardPrompt.className='game-interact keeper-interact';leaderboardPrompt.textContent='E · Round leaderboard';leaderboardPrompt.hidden=true;document.body.append(leaderboardPrompt);
function leaderboardInReach(){return roundLeaderboardInReach(roundLeaderboardSign,player.position,keeperInteractionEnabled()&&!groundskeeper?.state.active);}
function openRoundHistory(){if(!leaderboardInReach())return;roundLeaderboardSign.userData.refresh();roundHistoryUI.open();}
leaderboardPrompt.addEventListener('click',openRoundHistory);
const historyStorageChanged=event=>{if(event.key===ROUND_HISTORY_KEY)roundLeaderboardSign?.userData.refresh();};window.addEventListener('storage',historyStorageChanged);
onCleanup(()=>{roundHistoryUI.destroy();leaderboardPrompt.remove();window.removeEventListener('storage',historyStorageChanged);});
const powerUpUI=createPowerUpUI(powerUpSlot,{onUse:usePowerUp,onPick:pickPowerUp});
const powerUpUse=createPowerUpUseAnimation(camera);
const mouthSmoking=createMouthSmoking({camera,character:playerAvatar.character});
onCleanup(()=>{powerUpUI.destroy();powerUpStand?.destroy();powerUpUse.destroy();mouthSmoking.destroy();});
let resetWasActive=false;
const resetConfirmation=createResetConfirmation({client:resetRoomClient(),
  onOpen:()=>{resetWasActive=active;setActive(false);setMenu(false);if(document.pointerLockElement)document.exitPointerLock();},
  onClose:()=>{if(resetWasActive)enterRange();else setActive(false);},
  onCancelled:message=>toast(message),
  onReset:({multiplayer,version})=>{
    newBall();
    if(multiplayer){
      // Reload the same hole for every consenting client, retaining the room
      // connection. The new world sends fresh ready/tee state to the server.
      const url=new URL(location.href);url.searchParams.set('reset',String(version));
      tabCloseGuard.setEnabled(false);return navigate(url.href);
    }
  },
});
onCleanup(()=>resetConfirmation.destroy());
function playHit(speed){
  try{
    soundContext??=new AudioContext();
    const oscillator=soundContext.createOscillator(),gain=soundContext.createGain();
    oscillator.type='triangle';oscillator.frequency.setValueAtTime(750+speed*12,soundContext.currentTime);oscillator.frequency.exponentialRampToValueAtTime(190,soundContext.currentTime+.05);
    gain.gain.setValueAtTime(Math.min(.13,.025+speed*.003),soundContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,soundContext.currentTime+.09);
    oscillator.connect(gain);gain.connect(soundContext.destination);oscillator.start();oscillator.stop(soundContext.currentTime+.1);
  }catch{/* Audio is optional; the simulation does not depend on it. */}
}
let lastPoleSound=-Infinity;
function playPoleHit(speed){
  if(windTime-lastPoleSound<.08)return;
  lastPoleSound=windTime;
  try{
    soundContext??=new AudioContext();
    const now=soundContext.currentTime;
    for(const [frequency,volume,duration] of [[1420,.08,.24],[2680,.035,.12]]){
      const oscillator=soundContext.createOscillator(),gain=soundContext.createGain();
      oscillator.type='sine';oscillator.frequency.setValueAtTime(frequency,now);
      gain.gain.setValueAtTime(Math.min(1,speed/8)*volume,now);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      oscillator.connect(gain);gain.connect(soundContext.destination);
      oscillator.start(now);oscillator.stop(now+duration);
    }
  }catch{/* Pole collision remains functional when audio is unavailable. */}
}
function hit(contact){
  if(multiplayerWorld&&!multiplayerWorld.canHit)return false;
  if(!startingClubs.available||powerUpUse.active)return false;
  if(contact.part!=='head')return false;
  const faceNormal=new THREE.Vector3(-Math.cos(faceAngle),0,-Math.sin(faceAngle)).applyQuaternion(player.quaternion);
  const bodyVelocity=movement.clone().divideScalar(FIXED_STEP);
  const runningPower=runUpPower(bodyVelocity,contact.velocity,faceNormal,{x:ball.x-player.position.x,z:ball.z-player.position.z});
  const path=golfSwingPath({contact,pose:clubPose,fromAngle:previousSwingAngle,toAngle:clubMotion.swingAngle,
    headRotation:clubHead.quaternion,playerRotation:player.quaternion,bodyVelocity});
  const strikeHeight=golfStrikeHeight({contact,addressHeight:clubPose.addressHeight,groundDepth:clubPose.groundDepth,groundLift:clubPose.groundLift});
  const retrySnapshot={ball:{...ball},shot,shotOrigin,teeEnabled,teeAvailable,clubId,faceAngle,
    position:player.position.toArray(),yaw:player.rotation.y,pitch:camera.rotation.x,
    rotation:ballMesh.quaternion.toArray(),attempt:{...achievements.attempt,clubs:[...achievements.attempt.clubs]}};
  const openingTee=ball.onTee&&shot===0&&targetHole===0&&(!round||roundIndex===0);
  const poweredAim=powerUpAim(powerUpSlot,faceNormal,path);
  const result=strikeArcadeGolf(ball,contact.velocity,clubId,strength*powerUpSlot.modifiers.power,{faceNormal:poweredAim.face,pathVelocity:poweredAim.path,runUpPower:runningPower,strikeHeight,
    sand:ball.onTee?0:(terrain.sandWeight?.(ball.x,ball.z)??0),variantId:startingClubs.variant(clubId)?.id,
    loftBoost:powerUpSlot.modifiers.loftBoost,flightGravityScale:powerUpSlot.modifiers.flightGravityScale});
  if(!result)return false;
  waterShot=structuredClone(retrySnapshot);
  ball.ownerId=player.uuid;
  if(!roundPractice){
    shotRetries.recordShot(retrySnapshot,{openingTee});
    if(round)saveIslandRound(round,courseRoundStorage);
  }
  ballRotation.launch(ball);
  shot++;shotOrigin={x:ball.x,z:ball.z};cooldown=.28;
  ballDistance.hold(player.position);
  achievements.recordStroke(clubId);
  ballTrail.reset(ball);playHit(result);
  multiplayerWorld?.shot();
  $('shot-number').textContent=shot;
  $('shot-shape').textContent=ball.shotShape;
  $('swing-hint').hidden=true;
  startShotFollow({follow:shotCamera,ball,keys,locomotion,movement});
  return true;
}
function renderShotRetries(){
  const usable=!round&&!ball.inCup&&!roundPractice;
  pauseLayout.updateRetries({allowed:!multiplayerRoom&&startingClubs.available,scoredRound:!!round,
    breakfastAvailable:usable&&shotRetries.canUse('breakfast'),mulliganAvailable:usable&&shotRetries.canUse('mulligan'),
    breakfastUsed:shotRetries.state.breakfastUsed,mulliganUsed:shotRetries.state.mulliganUsed});
}
function retryLastShot(kind){
  if(multiplayerWorld?.enabled){toast('Shot retries are unavailable during multiplayer.');return;}
  if(round||ball.inCup||roundPractice)return;
  const saved=shotRetries.use(kind);
  if(!saved)return;
  waterShot=null;
  golfCart?.exit({force:true});freeLook.reset();closeRangefinder();shotCamera.reset();
  keys.clear();movement.set(0,0,0);locomotion.reset();swinging=false;
  ball=saved.ball;shot=saved.shot;shotOrigin=saved.shotOrigin;waterRecovery.reset();drowningFade.reset();cooldown=.3;
  achievements.attempt={...saved.attempt,clubs:new Set(saved.attempt.clubs)};
  setClub(saved.clubId);
  player.position.fromArray(saved.position);player.rotation.set(0,saved.yaw,0);
  playerWater.reset(player.position);ballDistance.reset(player.position);
  camera.rotation.set(saved.pitch,0,0);camera.fov=BASE_FOV;camera.updateProjectionMatrix();
  teeEnabled=saved.teeEnabled;teeAvailable=saved.teeAvailable;$('ball-tee').checked=teeEnabled;
  ballTee.position.set(ball.x,ball.groundHeight,ball.z);ballTee.visible=teeEnabled&&teeAvailable&&!!ball.onTee;
  ballMesh.position.set(ball.x,ball.y,ball.z);ballMesh.quaternion.fromArray(saved.rotation);
  clubMotion.reset();clubPose.reset(clubMotion,saved.pitch);faceAngle=targetFaceAngle=saved.faceAngle;
  previousSwingAngle=clubMotion.swingAngle;updateClub();previousHead.copy(currentHead);previousHeadRotation.copy(currentHeadRotation);
  ballTrail.reset();turf.resetStroke();resetFlagsticks(cups);
  $('shot-number').textContent=shot;$('shot-shape').textContent='';$('swing-hint').hidden=false;
  if(round)saveIslandRound(round,courseRoundStorage);
  renderShotRetries();toast(kind==='breakfast'?'Breakfast ball · take that first shot again':'Mulligan · shot restored');
  enterRange();
}
async function enterRange(){
  if(!gameReady)return;
  if(!matchMedia('(pointer: fine)').matches){toast('A mouse and keyboard are needed to play.');return;}
  if(typeof canvas.requestPointerLock!=='function'){
    capturedMouse=false;setActive(true);return;
  }
  // A captured clubhouse cursor is already on this canvas. Enter explicitly;
  // requesting the same lock again does not emit another pointerlockchange.
  if(document.pointerLockElement===canvas){capturedMouse=true;setActive(true);return;}
  try{await canvas.requestPointerLock();capturedMouse=document.pointerLockElement===canvas;setActive(true);}catch{capturedMouse=false;setActive(true);}
}
$('play').addEventListener('click',enterRange);
$('pause-resume').addEventListener('click',enterRange);
$('retry-breakfast').addEventListener('click',()=>retryLastShot('breakfast'));
$('retry-mulligan').addEventListener('click',()=>retryLastShot('mulligan'));
$('pause-home').addEventListener('click',async()=>{
  golfCart.exit({force:true});
  if(multiplayer.playing){
    $('pause-home').disabled=true;
    try{
      await multiplayer.leave();
      const url=new URL(location.href);url.searchParams.set('map','island');
      for(const key of ['mp','join','hole','holes','nine','admin'])url.searchParams.delete(key);
      tabCloseGuard.setEnabled(false);navigate(url.href);
    }catch(error){$('pause-home').disabled=false;toast(error.message);}
    return;
  }
  if(selectedMap!=='island'){switchMap('island');return;}
  showPlaygroundEntrance();enterRange();
});
canvas.addEventListener('click',()=>{if(groundskeeper?.state.active){advanceKeeperDialogue();return;}if(!capturedMouse&&!$('settings').open&&!customization.active)enterRange();});
document.addEventListener('pointerlockchange',()=>{
  capturedMouse=document.pointerLockElement===canvas;
  canvas.dataset.pointerLocked=String(capturedMouse);
  if(!gameReady)return;
  if(resetConfirmation.active||clubLoan.active||keeperServices.active||roundHistoryUI.active||multiplayerUI?.active){setActive(false);setMenu(false);return;}
  if(customization.active)return;
  setActive(capturedMouse);
});
document.addEventListener('pointerlockerror',()=>{capturedMouse=false;if(!gameReady||resetConfirmation.active)return;if(!customization.active&&!keeperServices.active&&!clubLoan.active&&!roundHistoryUI.active)setActive(true);});
document.addEventListener('mousedown',e=>{
  if(!gameReady)return;
  if(waterRecovery.active||drowningFade.active)return;
  if(groundskeeper?.state.active)return;
  if(powerUpUse.active)return;
  if(!active||rangefinder.active||golfCart?.driving||e.target!==canvas)return;
  if(e.button===0&&!startingClubs.available){toast('Pick up clubs from the groundskeeper');return;}
  if(e.button===0&&multiplayerWorld&&!multiplayerWorld.canHit){toast('Wait for your turn. You can still walk around.');return;}
  if(e.button===2&&!shotCamera.active){
    e.preventDefault();swinging=false;clubMotion.stop();freeLook.open();return;
  }
  if(e.button===0&&!freeLook.active&&(!shotCamera.active||shotCamera.phase==='delay')){beerControls.clearAim();swinging=true;clubMotion.grab();soundContext?.resume();}
});
document.addEventListener('mouseup',e=>{
  if(e.button===2&&freeLook.held){freeLook.release();clubMotion.returnHome();}
  if(e.button===0){beerControls.clearAim();swinging=false;clubMotion.release();}
});
document.addEventListener('mousemove',e=>{
  if(!gameReady)return;
  if(waterRecovery.active||drowningFade.active)return;
  if(groundskeeper?.state.active)return;
  if(!active)return;
  if(golfCart?.driving){golfCart.look(e.movementX,e.movementY,sensitivity);return;}
  if(rangefinder.active){rangefinder.look(e.movementX,e.movementY,sensitivity);return;}
  if(freeLook.active){freeLook.look(e.movementX,e.movementY,sensitivity);return;}
  if(shotCamera.active&&!(shotCamera.phase==='delay'&&swinging)){
    swinging=false;
    clubMotion.returnHome();
    shotCamera.look(-e.movementX*.0018*sensitivity,-e.movementY*.0018*sensitivity);
    return;
  }
  if(swinging){
    if(powerUpSlot.modifiers.aimDelay)beerControls.queue('swing',e.movementX,e.movementY,sensitivity,e.altKey);
    else clubMotion.move(e.movementX,e.movementY,sensitivity,e.altKey);
  }else if(powerUpSlot.modifiers.aimDelay)beerControls.queue('look',e.movementX,e.movementY,sensitivity);
  else applyPlayerLook(player,camera,e.movementX,e.movementY,sensitivity);
});
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('wheel',e=>{
  if(!gameReady)return;
  if(waterRecovery.active||drowningFade.active){e.preventDefault();return;}
  if(groundskeeper?.state.active){e.preventDefault();return;}
  if(!active)return;
  e.preventDefault();
  if(golfCart?.driving)return;
  if(rangefinder.active){rangefinder.zoomBy(e.deltaY);return;}
  const direction=Math.sign(e.deltaY);
  const order=availableClubOrder();if(direction)setClub(order[(order.indexOf(clubId)+direction+order.length)%order.length]);
},{passive:false});
document.addEventListener('keydown',e=>{
  if(!gameReady)return;
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyW')e.preventDefault();
  if(active&&groundskeeper?.state.active){
    e.preventDefault();if(e.repeat)return;
    if(e.code==='Escape')closeKeeperDialogue();
    else if(['KeyE','Space','Enter'].includes(e.code))advanceKeeperDialogue();
    return;
  }
  if(e.code==='Escape'&&active){
    e.preventDefault();if(document.pointerLockElement)document.exitPointerLock();setActive(false);return;
  }
  if(!active)return;
  if(e.code==='KeyR'&&!e.repeat){e.preventDefault();resetConfirmation.open();return;}
  if((e.code==='KeyB'||e.code==='KeyM')&&!e.repeat&&!multiplayerRoom&&!round){e.preventDefault();retryLastShot(e.code==='KeyB'?'breakfast':'mulligan');return;}
  if(drowningFade.active){e.preventDefault();return;}
  if(waterRecovery.active){e.preventDefault();if(e.code==='Space'&&!e.repeat)waterRecovery.skip();return;}
  if(roundUI?.handleKey(e))return;
  if(e.code==='KeyU'&&!e.repeat){e.preventDefault();usePowerUp();return;}
  if(e.code==='KeyE'&&!e.repeat&&leaderboardInReach()){e.preventDefault();openRoundHistory();return;}
  if(e.code==='KeyE'&&!e.repeat&&pickPowerUp()){e.preventDefault();return;}
  if(e.code==='KeyE'&&!e.repeat&&gearRackInReach()){e.preventDefault();customization.open({atGearRack:true});return;}
  if(e.code==='KeyE'&&!e.repeat&&startKeeperConversation()){e.preventDefault();return;}
  if(e.code==='KeyC'&&!e.repeat&&!rangefinder.active&&!shotCamera.active&&golfCart?.interact()){e.preventDefault();return;}
  if(golfCart?.driving){
    if(e.code==='KeyH'){
      e.preventDefault();
      if(!e.repeat){multiplayerCarts?.honk();try{soundContext??=new AudioContext();playGolfCartHorn(soundContext);}catch{/* Driving remains available without audio. */}}
      return;
    }
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    keys.add(e.code);return;
  }
  if(e.code==='KeyV'){e.preventDefault();if(!e.repeat)toggleRangefinder();return;}
  if(rangefinder.active){
    if(['Space','ControlLeft','ControlRight','Tab'].includes(e.code))e.preventDefault();
    if(['Equal','NumpadAdd','Minus','NumpadSubtract'].includes(e.code)){rangefinder.zoomBy(e.code==='Equal'||e.code==='NumpadAdd'?-100:100);return;}
    keys.add(e.code);return;
  }
  const followInput=handleShotFollowKey(e,{follow:shotCamera,keys,locomotion,clubMotion});
  if(followInput){swinging=false;if(followInput==='consume')return;}
  keys.add(e.code);
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab','AltLeft','AltRight'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  if(e.code==='Space')locomotion.jump();
  if(e.code==='KeyN')nextHole();
  if(e.code==='KeyQ'||e.code==='KeyE')targetFaceAngle=THREE.MathUtils.clamp(targetFaceAngle+(e.code==='KeyE'?1:-1)*THREE.MathUtils.degToRad(2),-.49,.49);
  if(e.code==='KeyX')targetFaceAngle=0;
  if(e.code==='KeyG')toggleSlopeView();
  const clubIndex=Number(e.code.replace('Digit',''))-1;
  const order=availableClubOrder();
  if(e.code.startsWith('Digit')&&order[clubIndex])setClub(order[clubIndex]);
  if(e.code==='BracketLeft'||e.code==='BracketRight')setClub(order[(order.indexOf(clubId)+(e.code==='BracketRight'?1:-1)+order.length)%order.length]);
});
document.addEventListener('keyup',e=>{keys.delete(e.code);roundUI?.handleKeyUp(e);});
window.addEventListener('blur',()=>{roundUI?.releaseTab();freeLook.reset();keys.clear();swinging=false;clubMotion.stop();if(gameReady&&active&&!capturedMouse)setActive(false);});
canvas.addEventListener('mouseleave',()=>{if(active&&!capturedMouse){freeLook.release();swinging=false;clubMotion.stop();}});
function openOptions(){if(document.pointerLockElement)document.exitPointerLock();setActive(false);$('settings').showModal();}
onCleanup(bindCredits({dialog:$('credits'),buttons:[$('menu-credits'),$('pause-credits'),$('options-credits')],
  onOpen:()=>{if(document.pointerLockElement)document.exitPointerLock();setActive(false);}}).destroy);
$('menu-options').addEventListener('click',openOptions);
$('pause-options').addEventListener('click',openOptions);
$('club-name').addEventListener('click',openOptions);
const mapSelect=$('course-map');
const cartsToggle=$('play-with-carts');cartsToggle.checked=playWithCarts;
cartsToggle.addEventListener('change',()=>{
  if(multiplayerRoom){changeSharedEnvironment({cartsEnabled:cartsToggle.checked});return;}
  playWithCarts=cartsToggle.checked;golfCart.setEnabled(playWithCarts);
  shotCamera.setReturnToShot(playWithCarts);
  try{clubStorage?.setItem('free-golf-carts-enabled',String(playWithCarts));}catch{}
});
mapSelect.replaceChildren(...Object.entries(COURSE_MAPS).filter(([id])=>id==='island'||id===selectedMap).map(([id,map])=>new Option(id===selectedMap&&course.round?course.name:map.name,id)));
mapSelect.value=selectedMap;
function switchMap(mapId,{roundLength=18,nine='front'}={}){
  if(multiplayer.playing){toast('Leave the multiplayer room before changing courses.');return;}
  const id=courseMapId(mapId);if(id===selectedMap)return;
  if(id==='course18'&&!startingClubs.collected){mapSelect.value=selectedMap;toast('Pick up your clubs from the groundskeeper before starting a round');return;}
  try{localStorage.setItem('free-golf-map',id);}catch{}
  if(id==='course18')try{roundStorage?.removeItem(ISLAND_ROUND_KEY);}catch{}
  const url=new URL(location.href);url.searchParams.set('map',id);url.searchParams.delete('hole');
  if(id==='course18'&&roundLength===9)url.searchParams.set('holes','9');else url.searchParams.delete('holes');
  if(id==='course18'&&roundLength===9){url.searchParams.set('nine',nine==='back'?'back':'front');url.searchParams.set('hole',nine==='back'?'10':'1');}
  else url.searchParams.delete('nine');
  url.searchParams.delete('admin');
  tabCloseGuard.setEnabled(false);navigate(url.href);
}
mapSelect.addEventListener('change',()=>switchMap(mapSelect.value));
$('pause-course').textContent=course.round?'Playground':'18 Hole Course';
$('pause-course').hidden=!course.round;
$('pause-course').addEventListener('click',()=>switchMap(course.round?'island':'course18'));
adminMenu=bindPauseAdmin({trigger:$('pause-admin'),panel:document.querySelector('.pause-panel'),main:$('pause-main'),currentHole:course.round?course.holeIndex:null,
  equipment:{
    getState:()=>({clubId,variantId:startingClubs.variant(clubId)?.id,ballId:startingClubs.ball.id,powerId:powerUpSlot.id}),
    onClub:(id,variant)=>{
      if(!adminEquipment.selectClub(id,variant))return;
      refreshEquipment();setClub(id,{initialize:true});
      document.body.classList.remove('needs-clubs');$('club-select').disabled=false;
      playerAvatar.setEquipmentAvailable(true);club.visible=true;pauseEquipment.refresh();
    },
    onBall:id=>{if(adminEquipment.selectBall(id))pauseEquipment.refresh();},
    onResetBall:()=>{newBall();pauseEquipment.refresh();},
    onPower:(id,activate)=>{
      powerUpUse.cancel();powerUpSlot.clear();
      if(id!=='none'&&powerUpSlot.pick(id)&&activate)powerUpSlot.activate();
      pauseEquipment.refresh();
    },
    onClear:()=>{
      adminEquipment.clear();refreshEquipment();
      document.body.classList.toggle('needs-clubs',!startingClubs.available);$('club-select').disabled=!startingClubs.available;
      playerAvatar.setEquipmentAvailable(startingClubs.available);club.visible=startingClubs.available;pauseEquipment.refresh();
    },
  },
  onSelectHole:index=>{
    if(round)saveIslandRound(round,courseRoundStorage);
    keys.clear();locomotion.stop();swinging=false;tabCloseGuard.setEnabled(false);
    navigate(adminHoleUrl(location.href,index));
  },
});
onCleanup(()=>adminMenu.destroy());
const visualSelect=$('visual-preset');
visualSelect.replaceChildren(...Object.entries(VISUAL_PRESETS).map(([id,preset])=>new Option(preset.name,id)));
let savedVisualPreset;try{savedVisualPreset=localStorage.getItem('free-golf-visual-preset');}catch{}
visualSelect.value=postProcessing.setPreset(savedVisualPreset);
const renderDistance=createRenderDistance({scene,camera,sky,storage:clubStorage});
const renderDistanceInput=$('render-distance');
function syncRenderDistance(){
  renderDistanceInput.value=String(renderDistance.value);
  $('render-distance-output').value=`${renderDistance.value} m`;
}
renderDistanceInput.addEventListener('input',()=>graphics.set('renderDistance',Number(renderDistanceInput.value)));
syncRenderDistance();
function applyGraphics(value){
  const previous=graphicsOptions;graphicsOptions=value;
  courseShadows.setQuality(value.shadowQuality);ground.userData.setGrassQuality(value.grassQuality);
  scenery?.userData.setDetailQuality?.(value.treeQuality);postProcessing.setBloom(value.bloom);rainEffects.setQuality(value.weatherEffects);
  renderDistance.set(value.renderDistance);syncRenderDistance();
  if(adaptiveResolution.max!==graphicsRatio(value)||previous.frameLimit!==value.frameLimit||previous.dynamicResolution!==value.dynamicResolution){
    adaptiveResolution.reset(graphicsRatio(value),{minRatio:.5,targetFps:value.frameLimit===30?30:60});
    postProcessing.requestResolution(adaptiveResolution.ratio,innerWidth,innerHeight);
  }
  graphicsUI?.sync(value);
}
graphicsUI=createGraphicsSettingsUI({root:visualSelect.closest('.option-section-content'),graphics});
applyGraphics(graphicsOptions);onCleanup(()=>graphicsUI.destroy());
const cycleInput=$('day-night-cycle'),timeInput=$('time-of-day'),timeOutput=$('time-of-day-output');
function changeSharedEnvironment(patch){
  if(!multiplayerRoom)return false;
  multiplayer.send({type:'environment',patch}).catch(error=>toast(error.message));return true;
}
cycleInput.addEventListener('change',()=>{if(!changeSharedEnvironment({dayAutomatic:cycleInput.checked}))dayNight.automatic=cycleInput.checked;});
timeInput.addEventListener('change',()=>{if(multiplayerRoom)changeSharedEnvironment({hours:Number(timeInput.value)});});
timeInput.addEventListener('input',()=>{if(multiplayerRoom)return;dayNight.setTime(timeInput.value);timeOutput.value=formatWorldTime(dayNight.state.hours);});
const weatherSelect=$('weather-type'),weatherCycleInput=$('weather-cycle');
weatherSelect.replaceChildren(...Object.entries(WEATHER_TYPES).map(([id,preset])=>new Option(preset.name,id)));
weatherSelect.value=weather.type;weatherCycleInput.checked=weather.automatic;
function saveWeather(){try{clubStorage?.setItem('free-golf-weather',JSON.stringify({type:weather.type,automatic:weather.automatic}));}catch{}}
weatherSelect.addEventListener('change',()=>{if(changeSharedEnvironment({weatherType:weatherSelect.value}))return;weather.setType(weatherSelect.value);weather.automatic=false;weatherCycleInput.checked=false;saveWeather();});
weatherCycleInput.addEventListener('change',()=>{if(!changeSharedEnvironment({weatherAutomatic:weatherCycleInput.checked})){weather.automatic=weatherCycleInput.checked;saveWeather();}});
visualSelect.addEventListener('change',()=>{
  visualSelect.value=postProcessing.setPreset(visualSelect.value);
  renderDistance.refreshFog();
  try{localStorage.setItem('free-golf-visual-preset',visualSelect.value);}catch{}
});
$('practice-putt').hidden=$('practice-bunker').hidden=!!round;
$('practice-putt').addEventListener('click',()=>{if(round)return;$('settings').close();practicePutt();enterRange();});
$('practice-bunker').addEventListener('click',()=>{if(round)return;$('settings').close();practiceBunker();enterRange();});
$('ball-tee').checked=teeEnabled;
$('ball-tee').disabled=!!round||!startingClubs.available;
$('ball-tee').addEventListener('change',e=>{
  if(round)return;
  teeEnabled=e.target.checked;
  if(teeAvailable&&!shotOrigin)setBallTee(ball,teeEnabled);
  ballTee.visible=teeEnabled&&teeAvailable;
});
$('wind-strength').disabled=$('wind-direction').disabled=!!round;
$('wind-strength').addEventListener('input',e=>{if(round)return;if(changeSharedEnvironment({windSpeed:Number(e.target.value)}))return;windSpeed=Number(e.target.value);$('wind-strength-output').value=`${windSpeed} km/h`;});
$('wind-direction').addEventListener('input',e=>{if(round)return;if(changeSharedEnvironment({windHeading:Number(e.target.value)}))return;windHeading=Number(e.target.value);$('wind-direction-output').value=windDirection(windHeading);});
for(const [id,set] of [['sensitivity',v=>sensitivity=v],['strength',v=>strength=v]]){
  let saved;try{saved=Number(localStorage.getItem(`free-golf-${id}`));}catch{}
  const input=$(id);if(saved>=Number(input.min)&&saved<=Number(input.max))input.value=saved;
  const locked=!!round&&id==='strength';if(locked){input.value='1';input.disabled=true;}
  const sync=()=>{const value=locked?1:Number(input.value);set(value);$(`${id}-output`).value=value.toFixed(1);if(!locked)try{localStorage.setItem(`free-golf-${id}`,value);}catch{}};
  input.addEventListener('input',sync);sync();
}

const movement=new THREE.Vector3();
const playerBeforeMove=new THREE.Vector3();
const previousBall={x:0,y:0,z:0,vy:0};

function placeClub(position,rotation){
  clubRig.root.position.copy(club.worldToLocal(position.clone()));
  const parentRotation=club.getWorldQuaternion(new THREE.Quaternion()).invert();
  clubRig.root.quaternion.copy(parentRotation).multiply(rotation).multiply(clubHead.quaternion.clone().invert());
  // Ball overlap correction must obey the same shallow ground limit.
  clubRig.grounding.apply({head:clubRig.root.position,hand:new THREE.Vector3(),rotation:clubRig.root.quaternion},clubMotion,terrain,club.matrixWorld);
  currentHead.copy(clubRig.root.position).applyMatrix4(club.matrixWorld);currentHeadRotation.copy(rotation);
  player.updateMatrixWorld(true);
}
function separateContact(moveBall){
  const position=currentHead.clone();
  separateClubBall({collider:clubRig.collider,position,rotation:currentHeadRotation,ball,moveBall,terrain});
  if(!position.equals(currentHead))placeClub(position,currentHeadRotation.clone());
}
function resolveClubContact(dt){
  if(multiplayerWorld&&!multiplayerWorld.canHit)return;
  if(!startingClubs.available)return;
  // Released/idle clubs are non-interactive, including the smooth return.
  // A clean launch gets one impulse; the follow-through cannot re-hit it and
  // replace its predictable loft with an accidental edge deflection.
  if(!club.visible||!clubMotion.held||cooldown>0||shotCamera.active)return;
  const sweep={collider:clubRig.collider,from:previousHead,to:currentHead,
    fromRotation:previousHeadRotation,toRotation:currentHeadRotation,ballFrom:previousBall,ballTo:ball,dt};
  const physical=sweepClubBall(sweep);
  const forgiving=cooldown===0&&!shotCamera.active?forgivingClubContact(sweep):null;
  const contact=forgiving&&(!physical||forgiving.time<=physical.time)?forgiving:physical;
  if(!contact)return;
  const closing=(contact.velocity.x-ball.vx)*contact.normal.x+(contact.velocity.y-ball.vy)*contact.normal.y+(contact.velocity.z-ball.vz)*contact.normal.z;
  if(multiplayerWorld?.enabled&&(contact.part!=='head'||!clubMotion.canStrike||closing<=.18))return;
  const position=contact.forgiving?contact.ballPosition:contact.point.clone().addScaledVector(contact.normal,BALL_RADIUS+CONTACT_SKIN);
  ball.x=position.x;ball.groundHeight=terrain.height(position.x,position.z);ball.y=Math.max(ball.groundHeight+BALL_RADIUS,position.y);ball.z=position.z;
  if(contact.part==='head'&&clubMotion.canStrike&&cooldown===0&&closing>.18&&!shotCamera.active){hit(contact);}
  else if(strikeBall(ball,contact.velocity,0,1.12,{contactNormal:contact.normal,isFace:false}))ballRotation.launch(ball);
  const remaining=dt*(1-contact.time);
  ball.x+=ball.vx*remaining;ball.z+=ball.vz*remaining;ball.groundHeight=terrain.height(ball.x,ball.z);
  ball.y=Math.max(ball.groundHeight+BALL_RADIUS,ball.y+ball.vy*remaining);
  separateContact(true);
}
function simulate(dt){
  if(drowningFade.active)return;
  playerImpacts.step(dt);
  golfCart?.step(dt,keys);
  if((!multiplayerWorld||multiplayerWorld.simulateBall)&&(ball.inWater||waterRecovery.active)){
    if(ball.inWater&&!waterRecovery.active)waterRecovery.start(shotCamera.fadeOpacity);
    return;
  }
  cooldown=Math.max(0,cooldown-dt);
  const beer=beerControls.step(dt,{delay:powerUpSlot.modifiers.aimDelay,stagger:powerUpSlot.modifiers.bodyStagger,weave:powerUpSlot.modifiers.walkWeave,swinging,
    bodyEnabled:!shotCamera.active&&!golfCart?.driving&&!groundskeeper?.state.active&&!powerUpUse.active&&locomotion.grounded&&!playerWater.wet});
  if(!shotCamera.active&&!golfCart?.driving&&!groundskeeper?.state.active&&!rangefinder.active&&!freeLook.active){
    if(beer.lookX||beer.lookY)applyPlayerLook(player,camera,beer.lookX,beer.lookY,1);
    if(swinging){if(beer.swingX||beer.swingY)clubMotion.move(beer.swingX,beer.swingY,1);if(beer.liftY)clubMotion.move(0,beer.liftY,1,true);}
  }else beerControls.clearAim();
  movement.set(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),0,Number(keys.has('KeyS'))-Number(keys.has('KeyW')));
  if(shotCamera.active||groundskeeper?.state.active)movement.set(0,0,0);
  const walking=movement.lengthSq()>0;
  if(golfCart?.driving){movement.set(0,0,0);locomotion.reset();ballDistance.update(player.position,{walking:golfCart.physics.speed>.05});}
  else if(!shotCamera.active){
    playerBeforeMove.copy(player.position);
    const previousHeight=locomotion.height,wasGrounded=locomotion.grounded;
    locomotion.step(dt,{x:movement.x,z:movement.z,run:keys.has('ShiftLeft')||keys.has('ShiftRight'),externalGround:true,swim:playerWater.floatState(player.position)});
    const moveX=locomotion.dx*powerUpSlot.modifiers.moveRate,moveZ=locomotion.dz*powerUpSlot.modifiers.moveRate;
    const veerCos=Math.cos(beer.veer),veerSin=Math.sin(beer.veer);
    movement.set(moveX*veerCos-moveZ*veerSin+beer.dx,0,moveX*veerSin+moveZ*veerCos+beer.dz).applyQuaternion(player.quaternion);
    locomotion.view.roll+=beer.roll;
    player.position.add(movement);
    if(!terrain.infinite){
      player.position.x=THREE.MathUtils.clamp(player.position.x,-380,380);player.position.z=THREE.MathUtils.clamp(player.position.z,-380,380);
    }
    player.position.y=playerBeforeMove.y+locomotion.height-previousHeight;
    resolvePlayerScenery(player.position,playerBeforeMove,locomotion,sceneryObstacles,
      (x,z)=>playerWater.floorHeight(x,z),{wasGrounded,followFloor:!playerWater.deepAt(player.position.x,player.position.z)});
    golfCart?.separatePlayer(player.position);
    ballDistance.update(player.position,{walking});
  }else locomotion.reset();
  if(playerWater.step(dt,player.position,{enabled:!shotCamera.active&&!golfCart?.driving,grounded:locomotion.grounded})){
    keys.clear();movement.set(0,0,0);locomotion.stop();swinging=false;clubMotion.returnHome();freeLook.reset();
    drowningFade.start(drowningBlackout(playerWater.remaining));return;
  }
  previousHead.copy(currentHead);
  previousHeadRotation.copy(currentHeadRotation);
  if(shotCamera.active&&shotCamera.phase!=='delay'){swinging=false;clubMotion.returnHome();}
  previousSwingAngle=clubMotion.swingAngle;
  clubMotion.step(dt*powerUpSlot.modifiers.swingRate);
  clubPose.update(clubMotion,freeLook.active?freeLook.aimPitch:camera.parent===player?camera.rotation.x:clubPose.pitch,dt,faceAngle,clubGroundOffset);
  const smoothing=1-Math.exp(-dt/(powerUpSlot.modifiers.aimDelay||.014));
  targetFaceAngle=THREE.MathUtils.clamp(targetFaceAngle+(Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))*THREE.MathUtils.degToRad(28)*dt,-.49,.49);
  faceAngle+=(targetFaceAngle-faceAngle)*smoothing;
  updateClub();
  // Visual turf cutting samples the free swing; only ball impact loses power.
  playerImpacts.swing({collider:clubRig.collider,from:previousHead,to:currentHead,
    fromRotation:previousHeadRotation,toRotation:currentHeadRotation,dt},
  {ownerId:player.uuid,canStrike:startingClubs.available&&club.visible&&clubMotion.held&&clubMotion.canStrike&&!shotCamera.active});
  turf.cut({from:{x:previousHead.x,y:terrain.height(previousHead.x,previousHead.z),z:previousHead.z},
    to:{x:currentHead.x,y:terrain.height(currentHead.x,currentHead.z),z:currentHead.z},
    depth:clubPose.groundDepth,rotation:currentHeadRotation,
    canStrike:startingClubs.available&&club.visible&&!shotCamera.active&&clubPose.turfActive,profile:CLUBS[clubId],dt,cup:cups,groundHeight:terrain.height(currentHead.x,currentHead.z)});
  if(!startingClubs.available||multiplayerWorld&&!multiplayerWorld.simulateBall){
    // The opening ball waits on its tee while the golfer collects equipment.
  }else if(ball.inCup){
    if(stepCupBall(ball,dt,cups.find(cup=>cup.id===ball.cupId)??cups[targetHole])){
      $('shot-shape').textContent='Holed';
      toast(`Hole ${ball.cupId} · ${shot} ${shot===1?'stroke':'strokes'} · N next`);
      playHit(2);
      achievements.finishHole(ball.cupId);
      if(round&&!multiplayerRoom&&!roundPractice&&ball.cupId===cups[targetHole].id){
        round.record(roundIndex,shot);saveIslandRound(round,courseRoundStorage);roundUI.finishHole({defer:shotCamera.active});shotCamera.beginReturn();
        if(round.complete){
          if(!adminCourse)recordRoundHistory(round,clubStorage);
          toast(`Round complete · ${round.total} strokes`);
        }
      }
    }
  }else{
    Object.assign(previousBall,{x:ball.x,y:ball.y,z:ball.z,vy:ball.vy});
    applyWindToBall(ball,wind,dt);
    stepBall(ball,dt,ball.restitution,terrain);
    resolveClubContact(dt);
    const cartContact=golfCart?.resolveBall(ball,previousBall,terrain,dt);
    // A cart already changed this trajectory; do not hit a golfer along the
    // original path on the far side of its bodywork.
    playerImpacts.resolveBall(ball,cartContact?ball:previousBall,dt,{ownerId:ball.ownerId??player.uuid});
    resolveSceneryBall(ball,previousBall,sceneryObstacles,terrain,dt);
    const waterSurface=ocean?.userData.surfaceHeight(ball.x,ball.z)??course.waterLevel;
    if(ballTouchesWater(ball,terrain,waterSurface)){
      const impact={vx:ball.vx,vy:ball.vy,vz:ball.vz};
      ball.inWater=true;ball.moving=false;ball.vx=ball.vy=ball.vz=0;ball.sideSpin=0;
      ball.y=waterSurface;clubMotion.returnHome();swinging=false;keys.clear();locomotion.reset();
      ballTee.visible=false;ballTrail.reset();
      waterRecovery.start(shotCamera.fadeOpacity);
      ocean?.userData.splash(ball.x,ball.z,impact);
      try{soundContext??=new AudioContext();playWaterSplash(soundContext,Math.hypot(impact.vx,impact.vy,impact.vz));}catch{/* Water recovery remains available without audio. */}
      $('shot-shape').textContent='Water';return;
    }
    if(ball.moving)ball.onTee=false;
    for(let index=0;index<cups.length;index++){
      const result=interactWithCup(ball,previousBall,cups[index],dt);
      if(result==='pole'){playPoleHit(ball.poleImpactSpeed);toast('Flagstick');achievements.recordPoleHit();break;}
      if(result==='captured'){
        if(!round||index===targetHole)selectHole(index);
        else toast('Wrong hole · R to return to your tee');
        break;
      }
    }
    ballRotation.update(ballMesh,previousBall,ball,dt,terrain);
  }
  turf.step(dt,wind,{collider:clubRig.collider,from:previousHead,to:currentHead,
    fromRotation:previousHeadRotation,toRotation:currentHeadRotation,canStrike:clubMotion.canStrike,visible:club.visible});
  if(!ball.inCup&&shotOrigin)ballTrail.sample(ball);
}
function updateVisuals(dt){
  renderShotRetries();
  freeLookGuide.update(dt,{visible:active&&freeLook.held&&startingClubs.available&&!ball.moving&&!ball.inWater&&!ball.inCup,
    player,pose:clubPose,motion:clubMotion,profile:CLUBS[clubId],faceAngle,terrain,rig:clubRig});
  roundUI?.update({ready:active&&!shotCamera.active&&!customization.active&&!rangefinder.active&&!golfCart?.driving});
  const powerEnabled=keeperInteractionEnabled()&&!groundskeeper?.state.active;
  const pickup=powerUpInReach();
  powerUpUI.update({canUse:powerEnabled&&startingClubs.available&&!clubMotion.canStrike,using:powerUpUse.caption,pickup:pickup?{name:pickup.model.name}:null,visible:active&&!customization.active&&!groundskeeper?.state.active&&!rangefinder.active&&!golfCart?.driving});
  gearPrompt.hidden=!gearRackInReach();
  leaderboardPrompt.hidden=!leaderboardInReach();
  cameraReturnFade.update(Math.max(shotCamera.fadeOpacity,waterRecovery.opacity,
    drowningFade.active?drowningFade.opacity:drowningBlackout(playerWater.remaining)));
  if(waterRecovery.active&&!waterRecovery.recovered)club.visible=false;
  if(!startingClubs.available||powerUpUse.active)club.visible=false;
  playerAvatar.update({camera,rig:clubRig,clubId:customization.active?null:clubId,clubVisible:club.visible,
    showWorldClub:startingClubs.available&&!customization.active&&!powerUpUse.active,dt:active||customization.active?dt:0,
    moving:active&&!waterRecovery.active&&!drowningFade.active&&!rangefinder.active&&!shotCamera.active&&!golfCart?.driving,grounded:locomotion.grounded,verticalSpeed:locomotion.vy});
  waterMeter.update(playerWater,!shotCamera.active&&!rangefinder.active);
  updateFlagsticks(ball,cups,terrain);
  if(terrain.infinite){
    const focus=shotCamera.active?ball:player.position;
    recenterGrassGround(ground,terrain,focus);
  }
  // Show the drop into the cup, then remove the ball once it reaches the bottom.
  const showNetworkBall=!multiplayerWorld||multiplayerWorld.ballVisible;
  if(multiplayerWorld?.enabled){
    const key=JSON.stringify({localId:player.uuid,ownerId:ball.ownerId,turnId:multiplayer.state.turnId,visible:showNetworkBall,canHit:multiplayerWorld.canHit,onTee:!!ball.onTee});
    if(key!==lastNetworkBallState){lastNetworkBallState=key;canvas.dataset.multiplayerBall=key;}
  }
  ballMesh.visible=showNetworkBall&&!ball.inWater&&!ball.holed;
  ballMesh.position.set(ball.x,ball.y,ball.z);
  ballShadow.visible=showNetworkBall&&!ball.inCup&&!ball.inWater;
  const surface=terrain.sample(ball.x,ball.z),normal=new THREE.Vector3(surface.nx,surface.ny,surface.nz);
  const ballHeight=Math.max(0,ball.y-surface.height-BALL_RADIUS);
  ballShadow.position.set(ball.x,surface.height+.006,ball.z);ballShadow.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
  ballShadow.scale.setScalar(1+Math.min(2,ballHeight)*.3);shadowMaterial.opacity=.34/(1+ballHeight*6);
  ballHalo.position.set(ball.x,surface.height+.012,ball.z);ballHalo.quaternion.copy(ballShadow.quaternion);
  ballHalo.visible=showNetworkBall&&!ball.inCup&&!ball.inWater&&!ball.moving&&Math.hypot(player.position.x-ball.x,player.position.z-ball.z)<5;
  if(multiplayerWorld?.enabled){ballTee.visible=showNetworkBall&&!!ball.onTee;ballTee.position.set(ball.x,ball.groundHeight,ball.z);}
  ballAimRing.update({camera,ball,player,pose:clubPose,motion:clubMotion,profile:CLUBS[clubId],rig:clubRig,terrain,faceAngle,
    visible:active&&(!multiplayerWorld||multiplayerWorld.canHit)&&club.visible&&!shotCamera.active&&!rangefinder.active&&!freeLook.active});
  ballTrail.visible=$('trace').checked;ballTrail.update(dt,{inCup:ball.inCup});
  const shotDistance=shotOrigin?Math.hypot(ball.x-shotOrigin.x,ball.z-shotOrigin.z):0;
  if(shotOrigin){achievements.recordDistance(shotDistance);if(!ball.moving)achievements.save();}
  ballDistance.update(player.position);
  const distance=ballDistance.distanceTo(ball);
  $('distance').textContent=`${distance.toFixed(1)} m`;
  ballMarker.update({camera,ball,distance,visible:showNetworkBall&&ballMarkerVisible(ball,cups),width:innerWidth,height:innerHeight});
  holeMarker.update({camera,cup:cups[targetHole],origin:player.position,
    visible:active&&!!course.round&&!customization.active&&!groundskeeper?.state.active&&!rangefinder.active&&!clubLoan.active,
    width:innerWidth,height:innerHeight});
  groundskeeper?.head.getWorldPosition(keeperObjectiveTarget);keeperObjectiveTarget.y+=.45;
  keeperObjective.update({camera,target:keeperObjectiveTarget,visible:active&&!startingClubs.available&&!groundskeeper?.state.active&&!customization.active&&!rangefinder.active&&!golfCart?.driving,width:innerWidth,height:innerHeight});
  rangefinderHud.update({rangefinder,camera,visible:active&&rangefinder.active,width:innerWidth,height:innerHeight,targetId:cups[targetHole].id});
  const faceDegrees=Math.round(THREE.MathUtils.radToDeg(faceAngle));
  $('face-angle').textContent=Math.abs(faceDegrees)<1?'Square':`${faceDegrees>0?'Open':'Closed'} ${Math.abs(faceDegrees)}°`;
  gameHud.update({camera,clubMotion,ball,hole:cups[targetHole]});
  minimap.update({dt,player,ball:showNetworkBall?ball:null,hole:cups[targetHole],
    players:multiplayer.state?.players,localId:multiplayer.auth?.playerId,carts:golfCart?.enabled?golfCart.carts:[],
    visible:active&&!customization.active&&!rangefinder.active&&!groundskeeper?.state.active&&!clubLoan.active});
  $('swing-hint').textContent=waterRecovery.active?(waterShot?'WATER · RETURNING TO YOUR LAST SHOT':'WATER · RETURNING TO THE TEE'):shotCamera.active?(playWithCarts?'SPACE · RETURN TO YOUR SHOT':'SPACE · STOP FOLLOWING'):'HOLD LMB TO SWING';
  $('swing-hint').hidden=!waterRecovery.active&&!shotCamera.active&&shot>0;
  if(!startingClubs.available){
    $('swing-hint').textContent='PICK UP CLUBS FROM THE GROUNDSKEEPER';
    $('swing-hint').hidden=distance>4||!!groundskeeper?.state.active;
  }
  if(multiplayerWorld?.enabled){
    const hint=$('swing-hint'),up=multiplayer.state.players.find(p=>p.id===multiplayer.state.turnId);
    if(up&&up.id!==player.uuid){hint.textContent=`${up.name} is up · You can walk around`;hint.hidden=false;}
    else if(multiplayerWorld.canHit)hint.hidden=false;
    else if(!multiplayerWorld.canHit&&!shotCamera.active&&!waterRecovery.active)hint.hidden=true;
  }
  camera.getWorldDirection(windView);
  const viewHeading=Math.atan2(windView.x,-windView.z)*180/Math.PI;
  updateWindIndicator(wind,viewHeading);
}
function frame(now,{warmup=false,draw=true}={}){
  if(!warmup&&!graphicsPacer.ready(now,active?graphicsOptions.frameLimit:Math.min(graphicsOptions.frameLimit||60,60))){animationFrame=requestAnimationFrame(frame);return;}
  const frameStart=performance.now(),frameMs=now-lastTime;
  const fps=warmup?null:fpsCounter.tick(now);if(fps!==null){
    fpsLabel.textContent=`${fps} FPS`;
    graphicsUI?.updateStats({fps,ratio:renderer.getPixelRatio()/Math.min(devicePixelRatio,1)});
    canvas.dataset.graphics=JSON.stringify({mode:graphicsOptions.mode,tier:graphicsOptions.tier,fps,pixelRatio:renderer.getPixelRatio(),
      ...postProcessing.stats,shadows:graphicsOptions.shadowQuality,grass:graphicsOptions.grassQuality});
  }
  const dt=warmup?0:Math.min(.05,(now-lastTime)/1000);lastTime=now;
  const powerAdvance=active&&!groundskeeper?.state.active&&!customization.active&&!clubLoan.active;
  if(powerUpSlot.step(dt,{advance:powerAdvance}))toast('Power-up finished');
  powerUpStand?.update(powerAdvance?dt:0);
  const useVisible=powerAdvance&&!rangefinder.active&&!golfCart?.driving;
  if(powerUpUse.update(dt,{advance:useVisible,visible:useVisible})&&useVisible&&!shotCamera.active){club.visible=startingClubs.available;clubMotion.returnHome();}
  postProcessing.setPowerUpVision(useVisible&&powerUpSlot.active&&(!powerUpUse.active||powerUpUse.progress>.3)?powerUpSlot.id:null);
  const sharedEnvironment=roomEnvironment&&multiplayer.state?roomEnvironment.sample(multiplayer.state.environment,multiplayer.serverTime()):null;
  if(sharedEnvironment){
    dayNight.phase=sharedEnvironment.phase;dayNight.automatic=multiplayer.state.environment.dayAutomatic;
    weather.type=sharedEnvironment.type;weather.automatic=sharedEnvironment.weatherAutomatic;
    Object.assign(weather.state,sharedEnvironment.weather);windSpeed=sharedEnvironment.windSpeed;windHeading=sharedEnvironment.windHeading;
    cycleInput.checked=dayNight.automatic;weatherCycleInput.checked=weather.automatic;
    for(const input of [cycleInput,timeInput,weatherSelect,weatherCycleInput,cartsToggle])input.disabled=multiplayer.state.hostId!==multiplayer.auth.playerId;
    $('wind-strength').disabled=$('wind-direction').disabled=!!round||multiplayer.state.hostId!==multiplayer.auth.playerId;
    $('wind-strength').value=String(windSpeed);$('wind-strength-output').value=`${windSpeed} km/h`;
    $('wind-direction').value=String(windHeading);$('wind-direction-output').value=windDirection(windHeading);
    if(playWithCarts!==sharedEnvironment.cartsEnabled){playWithCarts=sharedEnvironment.cartsEnabled;golfCart.setEnabled(playWithCarts);shotCamera.setReturnToShot(playWithCarts);}
    cartsToggle.checked=playWithCarts;
  }
  const weatherState=sharedEnvironment?weather.state:weather.step(dt,{advance:active});
  if(weatherSelect.value!==weather.type)weatherSelect.value=weather.type;
  terrain.weatherWetness=weatherState.wetness;wetGround.update(weatherState,dayNight.state.nightAmount);ground.userData.setWeather(weatherState);
  const environment=applyWeatherLighting(dayNight.step(sharedEnvironment?0:active?dt:0),weatherState);
  scene.userData.nightAmount=environment.nightAmount;
  postProcessing.setNightAmount(environment.nightAmount);
  sky.userData.setEnvironment(environment);courseShadows.setLighting(environment);
  ambientLight.color.copy(environment.ambientSky);ambientLight.groundColor.copy(environment.ambientGround);ambientLight.intensity=environment.ambientIntensity;
  scene.background.copy(environment.horizon);scene.fog.color.copy(environment.horizon);
  const fog=weatherFog(renderDistance.value,renderDistance.fogNear,weatherState);scene.fog.near=fog.near;scene.fog.far=fog.far;
  const worldTime=formatWorldTime(environment.hours);
  if(timeOutput.value!==worldTime){
    timeOutput.value=worldTime;
    if(document.activeElement!==timeInput)timeInput.value=environment.hours.toFixed(2);
  }
  windTime=sharedEnvironment?sharedEnvironment.windTime:windTime+dt;wind=sampleWeatherWind(windTime,windSpeed,windHeading,weatherState);
  if(active&&rangefinder.active){rangefinder.step(dt,keys);accumulator=0;}
  else if(active||multiplayerWorld?.ownShotRolling){
    accumulator+=dt;while(accumulator>=FIXED_STEP){simulate(FIXED_STEP);accumulator-=FIXED_STEP;}
    if(drowningFade.active)drowningFade.update(dt);
    else if(waterRecovery.active)waterRecovery.update(dt);else shotCamera.update(ball,dt);
    if(!drowningFade.active&&!waterRecovery.active&&!shotCamera.active&&!golfCart?.driving){
      if(freeLook.active)freeLook.update(dt);else locomotion.applyCamera(camera,dt);
    }
  }
  customization.update(dt);
  multiplayerCarts?.update(dt,keys,active);
  multiplayerWorld?.update(dt);
  if(multiplayerRoom&&multiplayer.state&&(roomDiagnosticsElapsed+=dt)>.5){roomDiagnosticsElapsed=0;canvas.dataset.multiplayerWorld=JSON.stringify({
    room:multiplayer.state.code,status:multiplayer.state.status,localId:player.uuid,localPosition:player.position.toArray(),
    hours:dayNight.state.hours,weather:weather.type,wetness:weather.state.wetness,wind:[wind.x,wind.z],
    players:multiplayer.state.players.map(p=>({id:p.id,name:p.name,ready:p.ready,pose:p.pose,visible:multiplayerWorld.peers.get(p.id)?.root.visible})),
    carts:golfCart.carts.map((c,id)=>({id,position:c.physics?{...c.physics.position}:null,driver:multiplayer.state.carts?.[id]?.driverId,driving:c.driving,driverVisible:c.driverSeat?.visible}))});}
  updateGroundskeeper(dt);
  updateVisuals(dt);
  golfCart?.update(dt,{active,canEnter:!waterRecovery.active&&!rangefinder.active&&!shotCamera.active&&!playerWater.wet&&locomotion.grounded,height:innerHeight});
  mouthSmoking.update({id:powerUpSlot.active&&!powerUpUse.active?powerUpSlot.id:null,elapsed:powerUpSlot.elapsed,
    firstPerson:!playerAvatar.external&&!customization.active&&!golfCart?.driving,
    character:golfCart?.occupied?.driver??playerAvatar.character});
  if(roomVoice){
    (golfCart?.occupied?.driver??playerAvatar.character).parts.head.getWorldPosition(voiceHead);
    player.getWorldQuaternion(voiceFacing);voiceForward.set(0,0,-1).applyQuaternion(voiceFacing);
    roomVoice.updateSpatial({listener:{...voiceHead,forward:{...voiceForward},up:{...voiceUp}},players:multiplayer.state?.players.filter(p=>p.pose).map(p=>({id:p.id,x:p.pose.x,y:p.pose.y+EYE_HEIGHT,z:p.pose.z}))??[]});voiceUI.update();
  }
  rainEffects.update(dt,camera,weatherState,wind,{night:environment.nightAmount,carts:golfCart?.enabled?golfCart.carts:[]});
  ocean?.userData.update(dt,environment.nightAmount);
  camera.getWorldPosition(skyPosition);sky.position.copy(skyPosition);sky.userData.update?.(dt,wind,weatherState);
  windFocus.copy(skyPosition);for(const flagHole of flagHoles)flagHole.update(windTime,wind,dt);windWisps.update(dt,wind,windFocus);
  scenery?.userData.updateFoliage(camera,dt);
  slopeView.update(camera,dt,{visible:active&&!rangefinder.active,ball});
  slopeMeter.update();
  postProcessing.setDroneView(active&&rangefinder.active);
  courseShadows.update();if(draw)postProcessing.render(dt);
  if(!warmup&&powerUseSample&&active&&!document.hidden){
    const sample=powerUseSample,programs=renderer.info.programs.length;
    sample.frames++;sample.elapsed+=dt;sample.maxCpuMs=Math.max(sample.maxCpuMs,performance.now()-frameStart);
    sample.maxIntervalMs=Math.max(sample.maxIntervalMs,frameMs);
    sample.newPrograms+=Math.max(0,programs-sample.lastPrograms);sample.lastPrograms=programs;
    if(sample.frames%30===0||sample.elapsed>=4)canvas.dataset.powerUpFrames=JSON.stringify({id:sample.id,frames:sample.frames,
      maxCpuMs:Math.round(sample.maxCpuMs*100)/100,maxIntervalMs:Math.round(sample.maxIntervalMs*100)/100,newPrograms:sample.newPrograms});
    if(sample.elapsed>=4)powerUseSample=null;
  }
  if(!warmup&&spawnFrameCount<300){
    spawnFrameCount++;spawnMaxCpuMs=Math.max(spawnMaxCpuMs,performance.now()-frameStart);
    if(spawnFrameCount>1)spawnMaxIntervalMs=Math.max(spawnMaxIntervalMs,frameMs);
    const programs=renderer.info.programs.length;spawnLatePrograms+=Math.max(0,programs-spawnLastPrograms);spawnLastPrograms=programs;
    if(spawnFrameCount%30===0)canvas.dataset.spawnFrames=JSON.stringify({frames:spawnFrameCount,maxCpuMs:Math.round(spawnMaxCpuMs*100)/100,maxIntervalMs:Math.round(spawnMaxIntervalMs*100)/100,newPrograms:spawnLatePrograms});
  }
  if(!warmup&&recordResumeFrame){canvas.dataset.resumeFrameMs=(performance.now()-frameStart).toFixed(2);recordResumeFrame=false;}
  if(!warmup)graphics.sample(frameMs,{active:active&&!document.hidden&&spawnFrameCount>=120});
  const nextRatio=warmup?null:adaptiveResolution.sample(frameMs,performance.now()-frameStart,{active:graphicsOptions.dynamicResolution&&active&&!document.hidden});
  if(nextRatio!==null)postProcessing.requestResolution(nextRatio,innerWidth,innerHeight);
  if(!warmup&&!loadingFramePresented){loadingFramePresented=true;window.golfLoading.ready();onReady();}
  if(!warmup)animationFrame=requestAnimationFrame(frame);
}
multiplayerUI=createMultiplayerUI(multiplayer,{getStyle:()=>playerAvatar.styling.style,
  onOpen:()=>{setActive(false);if(document.pointerLockElement)document.exitPointerLock();},onClose:()=>enterRange(),onRestart:()=>resetConfirmation.open(),
  onNavigate:()=>{const url=new URL(location.href);for(const key of ['mp','hole','holes','nine','admin'])url.searchParams.delete(key);url.searchParams.set('map','island');tabCloseGuard.setEnabled(false);navigate(url.href);}});
if(multiplayerRoom)multiplayerCarts=createMultiplayerCarts({client:multiplayer,fleet:golfCart,holeIndex:course.holeIndex??0,onError:message=>toast(message),onHorn:()=>{try{soundContext??=new AudioContext();playGolfCartHorn(soundContext);}catch{}}});
multiplayerWorld=createMultiplayerWorld({client:multiplayer,scene,camera,player,avatar:playerAvatar,clubRigs,course,carts:multiplayerCarts,
  getBall:()=>ball,setBall:value=>{ball=value;if(networkBallSkins)ballMesh.material=networkBallSkins.get(ball.ballTypeId)??networkBallSkins.get('standard');ballRotation.launch(ball);teeEnabled=teeAvailable=!!ball.onTee;ballTrail.reset(ball);},
  getShot:()=>shot,setShot:value=>{shot=value;$('shot-number').textContent=shot;},getClub:()=>clubId,
  getClubPose:()=>({clubPosition:clubRig.root.position.toArray(),clubQuaternion:clubRig.root.quaternion.toArray()}),
  canSettle:()=>!waterRecovery.active&&!drowningFade.active&&!shotCamera.active,
  onTurn:()=>{swinging=false;clubMotion.release();if(shotCamera.active)shotCamera.reset();shotOrigin=null;},
  onNavigate:href=>{tabCloseGuard.setEnabled(false);navigate(href);},onError:message=>toast(message)});
if(multiplayerRoom)for(const id of ['pause-admin','pause-course','retry-breakfast','retry-mulligan'])$(id).hidden=true;
if(multiplayerRound)$('pause-home').title='Leave this multiplayer room and return to the playground';
if(multiplayerRoom){$('course-map').disabled=true;$('ball-tee').disabled=true;$('practice-putt').disabled=$('practice-bunker').disabled=true;}
if(multiplayerRoom){roomVoice=roomProximityVoice(multiplayer);voiceUI=createProximityVoiceUI({voice:roomVoice,controlsParent:multiplayerUI.voiceParent,isPlaying:()=>active&&!customization.active&&!multiplayerUI.active&&!$('settings').open});}
onCleanup(()=>{multiplayerUI.destroy();multiplayerWorld.destroy();multiplayerCarts?.destroy();voiceUI?.destroy();});
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();postProcessing.requestResolution(Math.min(adaptiveResolution.ratio,devicePixelRatio),innerWidth,innerHeight);});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(document.pointerLockElement)document.exitPointerLock();$('error').hidden=false;$('error').textContent='The graphics context was interrupted. Reload to return to the range.';});
// Apply the entrance view after all startup positioning, including returns
// from a round, so later setup cannot replace it with a ball-address view.
showPlaygroundEntrance();
await loadingStages.next('Finishing models and textures…');
await Promise.all([loadingAssets.wait(),golfCart?.ready,scenery?.userData.ready,document.fonts?.ready]);
await loadingStages.next('Preparing the hole map…');
await minimap.prepare(cups[targetHole]);
await loadingStages.next('Preparing grass…');
await ground.userData.prepare(camera);
await loadingStages.next('Warming up graphics…');
if(networkBallSkins)for(const material of networkBallSkins.values())renderer.initTexture(material.map);
frame(performance.now(),{warmup:true,draw:false});
await postProcessing.compileScene();
// Upload instance buffers, allocate shadow maps and warm post effects while
// the loading overlay still covers the scene, rather than on the first walk.
postProcessing.render(0);await yieldLoadingWork();postProcessing.render(0);
loadingAssets.destroy();
canvas.dataset.loadTimings=JSON.stringify(loadingStages.finish());
keys.clear();locomotion.reset();accumulator=0;lastTime=performance.now();
return {renderer,resources:collectWorldResources(scene),
async warmup(){
  loading?.progress('Preparing power-ups…');
  const powerPrograms=renderer.info.programs.length,powerStart=performance.now();
  try{
    await powerUpUse.warmup(async id=>{
      postProcessing.setPowerUpVision(id);
      await postProcessing.compileScene();
      // Exercise every filter branch and upload held props/effects behind the
      // loading overlay. No shader compilation is deferred to pressing U.
      postProcessing.render(3);await waitForGpu(renderer);await yieldLoadingWork();
    });
    await mouthSmoking.warmup(async()=>{
      await postProcessing.compileScene();
      postProcessing.render(0);await waitForGpu(renderer);await yieldLoadingWork();
    });
  }finally{postProcessing.setPowerUpVision(null);postProcessing.render(3);}
  await waitForGpu(renderer);
  canvas.dataset.powerUpWarmup=JSON.stringify({ms:Math.round(performance.now()-powerStart),newPrograms:renderer.info.programs.length-powerPrograms});
  loading?.progress('Preparing views around you…');
  frame(performance.now(),{warmup:true,draw:false});
  await postProcessing.compileScene();
  const result=await warmSpawnViews({renderer,camera,
    renderView:view=>{courseShadows.update(view);postProcessing.render(0,scene,view);},
    restoreView:()=>{courseShadows.update(camera);postProcessing.render(0);},
  });
  canvas.dataset.viewWarmup=JSON.stringify(result);
},
activate(){
  performance.mark('free-golf-ready');
  fpsCounter.reset();fpsLabel.textContent='— FPS';
  spawnLastPrograms=renderer.info.programs.length;
  capturedMouse=document.pointerLockElement===canvas;gameReady=true;
  multiplayerWorld.activate();
  keys.clear();accumulator=0;lastTime=performance.now();setActive(!resetConfirmation.active);if(resetConfirmation.active)setMenu(false);
  canvas.dataset.pointerLocked=String(capturedMouse);animationFrame=requestAnimationFrame(frame);
},
prepareTransition(){gameReady=false;return prepareWorldFocus(canvas,document);},
allowReload(){tabCloseGuard.setEnabled(false);},pause(){
  gameReady=false;active=false;cancelAnimationFrame(animationFrame);keys.clear();
},stop(){
  gameReady=false;active=false;cancelAnimationFrame(animationFrame);clearTimeout(toastTimer);keys.clear();
  if(soundContext&&soundContext.state!=='closed')soundContext.close().catch(()=>{});
  const resources=collectWorldResources(scene);
  for(const cleanup of cleanups.reverse())cleanup();
  cleanups.length=0;
  return {async dispose(keep,{immediate=false}={}){
    ground.userData.cliffs?.dispose();postProcessing.dispose();
    if(immediate)disposeWorldResources(resources,keep);else await disposeWorldResourcesAsync(resources,keep);
    renderer.renderLists.dispose();scene.clear();
  }};
}};
}

