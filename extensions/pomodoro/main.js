// A work and break timer, and a reminder to drink water.
const DEFAULTS = { work: 25, rest: 5, long: 15, water: 45, waterOn: true, auto: true };
let settings = { ...DEFAULTS };
let phase = 'work'; // work, rest or long
let ends = null; // when the phase ends, while it runs
let left = DEFAULTS.work * 60; // seconds left, while it does not
let done = 0; // blocks finished today
let day = '';
let drink = 0; // when to drink next

const NAMES = { work: 'Work', rest: 'Break', long: 'Long break' };
document.body.innerHTML = `
<style>
  .clock { text-align: center; padding: 6px 0 14px; }
  .time { font-size: 56px; font-weight: 300; line-height: 1.1; letter-spacing: -.02em; }
  .bar { height: 6px; border-radius: 3px; background: var(--line); margin: 12px 0; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--fill); width: 0; }
  body.resting .bar i { background: var(--good); }
  .row { display: flex; gap: 8px; justify-content: center; }
  form { border-top: 1px solid var(--line); padding-top: 12px; display: grid; gap: 8px; }
  label { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  label input[type=number] { width: 74px; }
</style>
<div class="clock"><div class="muted" id="phase"></div><div class="time" id="time" role="timer"></div><div class="bar"><i id="fill"></i></div>
<div class="row"><button class="primary" id="go"></button><button id="skip"></button></div><p class="muted" id="done"></p></div>
<form>
  <label>Work, minutes <input type="number" id="work" min="1" max="180"></label>
  <label>Break, minutes <input type="number" id="rest" min="1" max="60"></label>
  <label>Long break after 4 blocks <input type="number" id="long" min="1" max="120"></label>
  <label>Start the next part by itself <input type="checkbox" id="auto"></label>
  <label>Remind me to drink water <input type="checkbox" id="waterOn"></label>
  <label>Every, minutes <input type="number" id="water" min="5" max="240"></label>
</form>`;
const $ = (id) => document.getElementById(id);
const today = () => new Date().toDateString();
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const remaining = () => (ends ? Math.max(0, Math.ceil((ends - Date.now()) / 1000)) : left);
const keep = () => latexic.storage.set('state', { settings, done, day });

function draw() {
  const s = remaining();
  const label = clock(s);
  $('phase').textContent = NAMES[phase];
  $('time').textContent = label;
  $('fill').style.width = `${100 - (s / (settings[phase] * 60)) * 100}%`;
  $('go').textContent = ends ? 'Pause' : s < settings[phase] * 60 ? 'Go on' : 'Start';
  $('skip').textContent = phase === 'work' ? 'Take a break now' : 'Back to work';
  $('done').textContent = done === 1 ? '1 block finished today' : `${done} blocks finished today`;
  document.body.classList.toggle('resting', phase !== 'work');
  latexic.status(ends ? `${NAMES[phase]} ${label}` : 'Pomodoro', 'Work and break timer');
}
function begin(next, run) {
  phase = next;
  left = settings[phase] * 60;
  ends = run ? Date.now() + left * 1000 : null;
  draw();
}
function finish() {
  if (phase === 'work') {
    if (day !== today()) { day = today(); done = 0; }
    done++;
    keep();
    const long = done % 4 === 0;
    begin(long ? 'long' : 'rest', true);
    latexic.notify('Time for a break', `You worked for ${settings.work} minutes. Stand up, look into the distance and rest for ${settings[phase]} minutes.`);
    latexic.panel.open();
  } else {
    begin('work', settings.auto);
    latexic.notify('The break is over', settings.auto ? 'The next block has started.' : 'Press Start when you are ready.');
  }
}
function tick() {
  if (ends && Date.now() >= ends) finish();
  else if (ends) draw();
  if (settings.waterOn && Date.now() >= drink) {
    // After the computer slept, one reminder is enough.
    drink = Date.now() + settings.water * 60000;
    latexic.notify('Drink some water', `The next reminder is in ${settings.water} minutes.`);
  }
}

$('go').onclick = () => { if (ends) { left = remaining(); ends = null; } else ends = Date.now() + left * 1000; draw(); };
$('skip').onclick = () => begin(phase === 'work' ? 'rest' : 'work', true);
for (const id of Object.keys(DEFAULTS)) {
  $(id).onchange = (e) => {
    const { type, value, checked, min, max } = e.target;
    settings[id] = type === 'checkbox' ? checked : Math.min(+max, Math.max(+min, Math.round(+value) || DEFAULTS[id]));
    if (type !== 'checkbox') e.target.value = settings[id];
    if (id.startsWith('water')) drink = Date.now() + settings.water * 60000;
    if (id === phase && !ends) left = settings[id] * 60;
    keep();
    draw();
  };
}
latexic.command('start', 'Start or pause the timer', () => $('go').click());
latexic.command('open', 'Show the timer', () => latexic.panel.open());

latexic.storage.get('state').then((s) => {
  settings = { ...DEFAULTS, ...s?.settings };
  if (s?.day === today()) { done = s.done; day = s.day; }
  for (const [id, v] of Object.entries(settings)) if (typeof v === 'boolean') $(id).checked = v; else $(id).value = v;
  left = settings.work * 60;
  drink = Date.now() + settings.water * 60000;
  draw();
  setInterval(tick, 500);
});
