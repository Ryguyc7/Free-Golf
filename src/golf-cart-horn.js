const lastHonk=new WeakMap();

// A short, warm two-tone horn with a soft attack/release. Repeated key input
// cannot stack voices, and every audio node disconnects after the honk.
export function playGolfCartHorn(context){
  const now=context.currentTime;
  if(now-(lastHonk.get(context)??-Infinity)<.4)return false;
  if(context.state==='suspended')context.resume()?.catch(()=>{});
  const gain=context.createGain();gain.connect(context.destination);
  gain.gain.setValueAtTime(0,now);
  gain.gain.linearRampToValueAtTime(.075,now+.018);
  gain.gain.setValueAtTime(.075,now+.24);
  gain.gain.exponentialRampToValueAtTime(.0001,now+.36);
  let remaining=2;
  for(const frequency of [350,440]){
    const oscillator=context.createOscillator();oscillator.type='triangle';
    oscillator.frequency.setValueAtTime(frequency,now);oscillator.connect(gain);
    oscillator.onended=()=>{oscillator.disconnect();if(--remaining===0)gain.disconnect();};
    oscillator.start(now);oscillator.stop(now+.38);
  }
  lastHonk.set(context,now);return true;
}
