// Which version runs here. 0 computer, 1 phone or tablet, 2 a phone that already ran out of memory once.
const q = new URLSearchParams(location.search).get('lite'), ua = navigator.userAgent, box = {get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch (e) { } }};
const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
// A page the phone had to kill never says goodbye, so the mark is still there when it comes back.
const died = box.get('mrtlive') === '1' || box.get('mrtsmall') === '1';
export const LITE = q !== null ? +q : phone ? died ? 2 : 1 : 0;
if (LITE) { box.set('mrtlive', '1'); if (LITE > 1) box.set('mrtsmall', '1'); addEventListener('pagehide', () => box.set('mrtlive', '')); addEventListener('pageshow', () => box.set('mrtlive', '1')); }
// the graphics card, and whether it is one that shares its memory with the processor
export const GPU = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), d = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch (e) { return ''; } })();
export const WEAK = LITE > 0 || /Intel(?!.*Arc)|Mali|Adreno|PowerVR|Apple GPU|SwiftShader|Basic Render|Radeon\(TM\) Graphics|Vega/i.test(GPU);
export const rest = () => new Promise(r => setTimeout(r, 0));

// Shrink the pictures painted by code before they reach the graphics card.
export const shrink = root => {
  if (!LITE) return; const seen = new Set();
  root.traverse(o => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap']) {
    const t = m[k], i = t?.image; if (!i?.getContext || seen.has(t)) continue; seen.add(t);
    const max = k === 'map' || k === 'emissiveMap' ? (LITE > 1 ? 512 : 1024) : LITE > 1 ? 256 : 512, big = Math.max(i.width, i.height); if (big <= max || i.height < 220) continue;
    const c = document.createElement('canvas'); c.width = Math.round(i.width * max / big); c.height = Math.round(i.height * max / big); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true;
  } });
};
