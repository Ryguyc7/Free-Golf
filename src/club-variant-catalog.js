// Each entry describes an actual launch/contact change, rather than a cosmetic skin.
const entry=(id,name,color,physics,traits,summary,tip)=>({id,name,color,physics,traits,summary,tip});
const family=rows=>Object.fromEntries(rows.map(row=>[row[0],entry(...row)]));
export const EXTRA_CLUB_VARIANTS={
  driver:family([
    ['airmail','Airmail','#83989b',{loft:23,transfer:1.72,restitution:.20},['Higher carry','Less ground run'],'Trades some speed for a higher flight and softer bounce.','Carry the front of a hazard instead of trying to run through it.'],
    ['fairway','Fairway Friend','#78916c',{transfer:1.65,spinScale:.28},['Reduced curves','Less power'],'Curves less when the face and swing path disagree, at the cost of distance.','Choose a safe landing area; this still needs careful aiming.'],
    ['spring','Spring Chicken','#b39b65',{loft:14,restitution:.69,rollResistanceScale:.85},['Very lively bounce','Long finish'],'A springy head sends the ball bounding after landing.','Leave space past the landing point. A steep bank can kick it into the air.'],
    ['carver','Carver','#9f7769',{spinScale:2.1,transfer:1.78},['Strong shot shaping','Controlled power'],'Makes deliberate face-to-path differences curve much more.','A square stroke stays straight. Try a small face adjustment before a big one.'],
    ['anchor','Anchor','#777b88',{transfer:1.70,restitution:.07,rollResistanceScale:1.65},['Soft bounce','Short rollout'],'A shorter driver that settles quickly after landing.','Land closer to your target; it will not chase the flag like Skipper.'],
  ]),
  wedge:family([
    ['bump','Bump & Run','#ab9369',{loft:24,transfer:1.05,restitution:.22,rollResistanceScale:.72},['Low chip','Extra rollout'],'A low chip that spends more of the approach rolling.','Pick an open route and land short of the flag.'],
    ['sand','Sand Scoop','#c2ad79',{loft:62,transfer:.92,restitution:.13,sandPower:1},['Full power from sand','High escape'],'Keeps its launch power in bunkers, with a steep, soft flight.','Use a shorter swing than a normal sand shot; the sand penalty is removed.'],
    ['popcorn','Popcorn','#c4a06e',{loft:64,transfer:1.02,restitution:.62},['High pop','Lively rebounds'],'Pops upward, then rebounds much more than an ordinary wedge.','Try bank shots, but allow for another hop after the first landing.'],
    ['pin','Pin Seeker','#8b9d8c',{loft:48,transfer:.84,spinScale:.18,restitution:.10,rollResistanceScale:1.55},['Reduced curves','Compact approach'],'A shorter approach with less sidespin, a soft bounce and less run.','Use controlled swings near the green; it does not aim itself.'],
    ['rescue','Rescue Spoon','#a38a71',{loft:42,transfer:1.13,sandPower:.96,restitution:.25},['Stronger approach','Good sand escape'],'A flatter, stronger wedge that loses little power in sand.','Useful when the flag is too far for a high lob. Watch the longer landing run.'],
  ]),
  putter:family([
    ['velvet','Velvet','#a490a1',{transfer:.70,rollResistanceScale:1.65},['Gentle hit','Braking rollout'],'A gentle putter whose ball slows more strongly on short turf.','Useful near a downhill cup. Longer putts need a bigger stroke.'],
    ['marathon','Marathon','#829976',{transfer:.82,rollResistanceScale:.45},['Normal launch power','Very long rollout'],'Starts at familiar speed but loses much less speed on short grass.','Use less power on level greens. Rough and sand still slow it normally.'],
    ['hill','Hill Climber','#b88b62',{transfer:1.18,rollResistanceScale:1.2},['Strong initial push','Shorter finish'],'A strong initial roll with extra turf braking afterward.','Try it uphill; use a small stroke when the cup is close.'],
    ['tap','Tap In','#aaa692',{transfer:.39,rollResistanceScale:1.15},['Very soft contact','Close control'],'A very gentle putter for tiny finishing strokes.','Stand close and use it for short putts, rather than long approaches.'],
    ['dune','Dune Roller','#b8a17b',{transfer:.90,sandPower:.88,rollResistanceScale:1.05},['Grounded sand escape','Steady turf roll'],'Loses less launch power in sand while keeping the ball on the ground.','Use a shallow bunker exit. It cannot loft over a raised lip.'],
  ]),
  iron5:family([
    ['standard','Old Reliable','#939b91',{},['Balanced long iron','Normal bounce'],'The familiar long iron for medium-to-long approaches.','Use it when a driver is too much and a wedge is too short.'],
    ['stinger','Stinger','#7e896e',{loft:12,transfer:1.62,restitution:.37,rollResistanceScale:.76},['Low flight','Running finish'],'A low, strong long iron that keeps running after landing.','Use open fairways and leave room for rollout.'],
    ['loft','Sky Rail','#92a5a2',{loft:39,transfer:1.42,restitution:.16},['High approach','Soft bounce'],'A higher long-iron flight with a softer landing and less speed.','Carry obstacles, then allow for the shorter forward travel.'],
    ['power','Long Haul','#b58b65',{transfer:1.86,spinScale:1.3,speedLimit:72},['Extra distance','Bigger curves'],'Adds distance to the long iron, while exaggerating face errors.','Swing smoothly; the stronger launch needs less effort.'],
    ['settle','Meadow Brake','#84937a',{transfer:1.46,restitution:.09,rollResistanceScale:1.85},['Soft landing','Less rollout'],'A long approach that grips short grass after a quiet landing.','Aim to carry most of the distance to the flag.'],
    ['curve','Crooked Stick','#a2817c',{spinScale:1.85,transfer:1.48},['Strong shaping','Moderate power'],'An iron for deliberate curves around the tree line.','Use small face changes. A square face and path still fly straight.'],
    ['sand','Sand Rail','#b4a27c',{loft:30,transfer:1.40,sandPower:.98},['Long sand escape','Raised launch'],'Keeps nearly all its launch power from sand, with a little extra loft.','Useful from shallow fairway bunkers; a wedge is safer under a tall lip.'],
    ['bounce','Hopscotch','#9ca16d',{loft:20,restitution:.64,transfer:1.44},['Low approach','Springy bounces'],'A low long iron with unusually lively rebounds.','Plan the first landing carefully and leave room for the next hop.'],
  ]),
  iron7:family([
    ['standard','Everyday Seven','#9da69b',{},['Balanced approach','Normal bounce'],'The familiar mid iron for everyday approach shots.','Good when you need more height than the 5 iron without a full wedge lob.'],
    ['cloud','Cloud Step','#94a8a6',{loft:50,transfer:1.17,restitution:.13},['Higher flight','Soft bounce'],'A higher, shorter mid iron that lands softly.','Carry the near edge of a bunker instead of landing inside it.'],
    ['punch','Punchline','#9b8b73',{loft:18,transfer:1.41,rollResistanceScale:.80},['Low punch','Extra run'],'A low approach with more forward power and a running finish.','Try it beneath a branch with a clear path along the ground.'],
    ['grip','Green Hugger','#7e9879',{restitution:.08,rollResistanceScale:2},['Quiet landing','Strong turf grip'],'Lands with little bounce and slows quickly on short grass.','Land close to the flag instead of relying on rollout.'],
    ['safe','Steady Seven','#a5ac99',{transfer:1.16,spinScale:.20},['Reduced curves','Less distance'],'A gentler mid iron with much less curve from face-to-path errors.','Choose a safe approach and use a little more swing for distance.'],
    ['power','Pocket Rocket','#b28b70',{transfer:1.59,loft:30,spinScale:1.1},['Stronger approach','Flatter flight'],'A stronger, slightly flatter mid iron that reaches farther.','Dial back the stroke when approaching a small green.'],
    ['spring','Lucky Bounce','#a9a77e',{restitution:.59,loft:37,transfer:1.22},['Lofted approach','Lively rebound'],'A lofted approach with a playful hop after landing.','Try landing short, but avoid a hard bounce beside a hazard.'],
    ['sand','Dune Seven','#b5a482',{sandPower:.99,loft:40,transfer:1.22,restitution:.19},['Sand specialist','Extra loft'],'Keeps almost all its power in sand and lifts higher than the standard seven.','Use it for longer bunker shots when the lip leaves enough clearance.'],
  ]),
  hockey:family([
    ['classic','Rink Regular','#b69a70',{},['Low strike','Balanced power'],'The familiar low hockey strike, ready for a running swing.','Use an open fairway and watch the low launch.'],
    ['slap','Slapshot','#a77d60',{transfer:1.96,loft:8,spinScale:1.35,speedLimit:76},['Big power','Bigger curves'],'A powerful low strike that magnifies face and path mistakes.','Keep the face square and start with a smaller swing.'],
    ['saucer','Saucer Pass','#9ba7a0',{loft:33,transfer:1.24,restitution:.18},['Lofted hockey shot','Softer bounce'],'Lifts the ball much higher, trading power for clearance.','Use it when the ordinary hockey stick would hit a bank or low obstacle.'],
    ['ice','Ice Runner','#819d9f',{loft:3,transfer:1.38,rollResistanceScale:.48},['Very low flight','Long ground run'],'Skims low and keeps rolling on short turf.','Use less power and an open route. It still bogs down in rough or sand.'],
    ['rubber','Rubber Blade','#8e887b',{transfer:1.25,restitution:.72},['Gentler launch','Huge bounce'],'A gentler strike followed by a very springy landing.','Useful for playful bank shots; leave plenty of space after the bounce.'],
    ['hook','Trick Stick','#a58a9d',{transfer:1.34,spinScale:2.2,loft:11},['Strong shot shaping','Low flight'],'Turns face-to-path differences into much stronger curves.','Try a slight face adjustment first. It will not hook without a shaped stroke.'],
    ['dead','Dead Wood','#8a997b',{transfer:1.20,restitution:.06,rollResistanceScale:1.8},['Gentle strike','Quick settlement'],'A gentler low shot that settles quickly on short grass.','Use it for short running approaches with very little rebound.'],
    ['sand','Beach Hockey','#bda477',{transfer:1.36,loft:20,sandPower:.97},['Strong sand contact','Raised launch'],'Keeps most of its power in sand with a higher hockey launch.','Use a shallow exit. A wedge is still better for clearing a tall bunker lip.'],
  ]),
};
