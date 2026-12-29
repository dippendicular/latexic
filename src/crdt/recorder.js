// The app's side of the experiment. It is loaded only when "mergeExperiment" is switched on in settings.json. After a project was saved,
// the change is also kept in the form that can be merged. Nothing is sent anywhere, and nothing comes back into the project from here.
import { createStore } from './indexeddb.js';
import { openState } from './state.js';

let current = null; // { id, state }
let line = Promise.resolve();
async function record(id, files) {
  for (let again = false; ; again = true) {
    if (current?.id !== id) current = { id, state: await openState(createStore(id), { files }) };
    try { return await current.state.record(files); } catch (e) {
      current = null;
      if (again || e.reason !== 'write') throw e; // another window may have written: once more, from what is there now
    }
  }
}
export const recordFiles = (id, files) => { const p = line.then(() => record(id, files)); line = p.catch(() => {}); return p; };
export const forget = (id) => { const p = line.then(() => { if (current?.id === id) current = null; return createStore(id).remove(); }); line = p.catch(() => {}); return p; };
