import { parsePlayerData } from '../data';
import { createScormHost, findScormApi } from './host';

const text = document.getElementById('fader-data')?.textContent;
if (text) {
  try {
    window.__FADER_HOST__ = createScormHost(parsePlayerData(text), findScormApi(window));
  } catch {
    // Unreadable lesson data: the main player will report nothing and the page stays on its static fallback.
  }
}
