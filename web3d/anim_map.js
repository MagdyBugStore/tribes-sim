// Simulation activity -> animation state -> baked clip. Used by crowd.html and later scenes.
// Activity keys come from the server's activity table (acts[i][0]); unknown keys fall back to 'idle'.
// Clips are the ones in the Quaternius Ultimate Animated Character Pack: Idle, Walk, Walk_Carry, SitDown, PickUp.
export const CLIPS = ['Idle', 'Walk', 'Walk_Carry', 'SitDown', 'PickUp'];
export const STATE_CLIP = {
  idle: 'Idle', walk: 'Walk', run: 'Walk', carry: 'Walk_Carry', sit: 'SitDown', rest: 'SitDown',
  work: 'PickUp', herd: 'Walk', trade: 'Idle', pray: 'Idle', study: 'SitDown',
};
// Exact clip missing in the open assets (mapped to the closest one):
export const GAPS = {
  run: 'no run for people in the pack (uses Walk)', 'work-field': 'no hoe or dig (uses PickUp)', 'draw-water': 'no draw water (PickUp)',
  milk: 'none (Idle)', bake: 'none (PickUp)', smith: 'none (PickUp)', weave: 'none (SitDown)', pray: 'no bow or kneel (Idle)',
  sleep: 'person is hidden inside the home, so no clip needed',
};
export function stateFor(activity) {
  const a = String(activity || '');
  if (/sleep/.test(a)) return 'hidden';
  if (/pray|jumuah/.test(a)) return 'pray';
  if (/sit|majlis|compose|study|school|rest/.test(a)) return 'sit';
  if (/carry|fetch|haul|deliver|travel|caravan/.test(a)) return 'carry';
  if (/herd|graze|shepherd/.test(a)) return 'herd';
  if (/walk|go_|visit|commute/.test(a)) return 'walk';
  if (/trade|buy|sell|market|suq/.test(a)) return 'trade';
  if (/field|grove|water|well|milk|bake|smith|weave|tan|mill|dig|work|craft|gather|hunt/.test(a)) return 'work';
  return 'idle';
}

// ---- world.html villagers (characters.js clips). Activity key -> clips used while at the place;
// each person gets one of them (by id), so a group does not move in lockstep.
export const VILLAGE_ANIM = {
  sleep_home: ['sleep'],
  pray_home: ['pray'], pray_mosque: ['pray'], pray_away: ['pray'], lead_prayer: ['pray'],
  call_prayer: ['wave'], // no adhan clip: raised hand
  eat_home: ['sit'], eat_away: ['sit'], rest_home: ['sit', 'sit', 'idle2'], sit_majlis: ['sit', 'sit', 'sitClap'], council: ['sit', 'gesture'],
  study: ['sit'], keep_books: ['sit'], weave: ['sit'], tell_stories: ['sit'], compose: ['sit', 'idle'], judge: ['sit'],
  teach: ['gesture'], visit_neighbors: ['gesture', 'sit', 'wave'], care_children: ['gesture', 'sit'], guide: ['gesture'],
  trade_suq: ['give', 'gesture', 'hold'], visit_suq: ['idle', 'give', 'gesture'], trade_caravan: ['give', 'gesture'], supervise_suq: ['idle', 'gesture'], barber: ['gesture'],
  farm: ['pick', 'lift', 'pick'], labour: ['lift', 'pick'], dig_salt: ['pick', 'lift'], dig_well: ['pick', 'lift'], gather_wood: ['pick', 'hold'], pick_dates: ['lift'],
  milk: ['crouch'], dairy: ['crouch', 'hold'], tan: ['crouch', 'pick'], butcher: ['crouch'], bake: ['crouch', 'give'], mill: ['crouch'], smith: ['lift'],
  heal: ['crouch', 'gesture'], midwife: ['crouch'], tend_well: ['lift', 'hold'], housework: ['pick', 'hold', 'idle'], prep_caravan: ['lift', 'hold'],
  herd: ['idle', 'walk'], herd_camels: ['idle', 'walk'], falcon: ['hold', 'idle'], hunt: ['crouch', 'idle'], watch_night: ['idle2'], guard_gate: ['idle2'],
  caravan_road: ['carry'], play: ['run', 'cheer', 'run', 'wave'],
};
// activities whose trip to the place is made carrying something
export const CARRYING = new Set(['gather_wood', 'tend_well', 'trade_suq', 'prep_caravan', 'caravan_road', 'trade_caravan', 'dairy', 'mill', 'bake']);
