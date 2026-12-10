Player impacts are prepared for multiplayer; this does not add a network session
or spawn practice players. Cart collisions are active in the current game.

Create each real peer with the shared registry from `scene.userData.playerImpacts`:

```js
const avatar = createPlayerAvatar(peerRoot, {
  isLocal: false,
  impacts: scene.userData.playerImpacts,
  id: peerId,
  impactEnabled: () => !peerIsSeatedOrRespawning,
});
```

The main fixed step advances the registry and resolves ball/club impacts.
Update each peer avatar normally in the render loop to display its falling and
getting-up pose. While `avatar.knockdown.active`, suspend ordinary movement and
club actions for that peer. On disconnect call `avatar.unregisterImpacts()`;
call `avatar.knockdown.reset()` on respawn or teleport.

Pass the shooter's player ID as `ball.ownerId` to prevent self hits. Peer club
swings use `playerImpacts.swing(sweep, {ownerId, canStrike})`, with the same
measured head positions, rotations, triangle collider and time step used for
ball strikes. Passive/returning clubs must pass `canStrike: false`.

For authoritative multiplayer, perform collision checks on the authority;
forward the registry's `onImpact` event, then apply confirmed events through
`playerImpacts.knockDown(targetId, velocity)`. Do not let each client independently
decide other players' knockdowns. No transport or server validation is added here.

Knockdowns use gravity, ground contacts and constrained torso/leg points, hold
briefly, then smoothly get up at the landing position. Repeat impacts during a
knockdown cannot restart the timer. Ball impacts below 2 m/s bounce without
knocking the golfer down; club heads require at least 1.2 m/s of closing speed.
