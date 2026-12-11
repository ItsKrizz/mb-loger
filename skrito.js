// Скрито гориво: някои ремапове вдигат картите за продължителност на впръскването,
// без това да се вижда в горивото на ECU-то (fuel_mm3_hub). Логерът го смята по NASTROIKI.txt
// (skrito_gorivo_pct, skrito_ot_rail_bar, skrito_ot_mm3). Тук може да се смени при прегледа:
//   "log"    - стойностите както са записани в лога (нищо не се преизчислява)
//   "none"   - продължителността не е пипана: реално гориво = гориво на ECU-то
//   "custom" - пипана: +pct %, пълно от rail bar и mm3 нагоре, под тях расте плавно (100 bar / 5 mm3)
(function (g) {
  const KEY = 'skrito';
  const DEF = { mode: 'log', pct: 5, rail: 1300, mm3: 35 };

  function get() {
    try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return Object.assign({}, DEF); }
  }
  function set(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }

  // същата формула като hidden_factor() в mb_logger.py
  function factor(c, q, rail) {
    if (!c || c.mode === 'none') return 1;
    const kr = Math.min(Math.max(((rail || 0) - (c.rail - 100)) / 100, 0), 1);
    const kq = Math.min(Math.max(((q || 0) - (c.mm3 - 5)) / 5, 0), 1);
    return 1 + c.pct / 100 * kr * kq;
  }
  function lam(air, q, f) { return (air > 0 && q >= 1) ? air / (q * f * 0.835 * 14.5) : null; }

  const LAMBDA_AIR = { lambda_ecu: 'air_mg_hub', lambda_maf: 'maf_mg_hub_from_kgh',
                       lambda_norm: 'maf_norm_mg_hub', lambda_sd: 'air_sd_mg_hub' };
  const OUT = ['fuel_real_mm3_hub', 'fuel_kgh', 'afr_maf'].concat(Object.keys(LAMBDA_AIR));

  // r: ред с числа; връща нов ред с преизчислени колони (при mode "log" връща същия ред)
  function apply(r, c, cyl) {
    if (!c || c.mode === 'log' || r.fuel_mm3_hub == null) return r;
    const o = Object.assign({}, r), q = r.fuel_mm3_hub, f = factor(c, q, r.rail_bar);
    const rpm = r.rpm != null ? r.rpm : r.engine_rpm;
    o.fuel_real_mm3_hub = q * f;
    if (rpm > 0) {
      o.fuel_kgh = o.fuel_real_mm3_hub * 0.835 * rpm * 30 * (cyl || 4) / 1e6;
      if (r.maf_kgh != null && o.fuel_kgh > 0.3) o.afr_maf = r.maf_kgh / o.fuel_kgh;
    }
    for (const k in LAMBDA_AIR) { const a = r[LAMBDA_AIR[k]]; if (a != null) o[k] = lam(a, q, f); }
    return o;
  }

  // контрола: <select> + полета; onChange(c) се вика при всяка промяна
  function panel(box, onChange) {
    const c = get();
    box.innerHTML =
      '<label title="Ремапът вдигнал ли е картите за продължителност на впръскването (скрито гориво)?">Продължителност ' +
      '<select data-k="mode">' +
      '<option value="log">както в лога</option>' +
      '<option value="none">непроменена (0%)</option>' +
      '<option value="custom">променена</option></select></label>' +
      '<span data-k="more"> +<input data-k="pct" inputmode="decimal" size="3">% от ' +
      '<input data-k="rail" inputmode="decimal" size="5"> bar и ' +
      '<input data-k="mm3" inputmode="decimal" size="3"> mm³</span>';
    const el = k => box.querySelector('[data-k="' + k + '"]');
    el('mode').value = c.mode; el('pct').value = c.pct; el('rail').value = c.rail; el('mm3').value = c.mm3;
    const sync = () => { el('more').style.display = el('mode').value === 'custom' ? '' : 'none'; };
    const read = () => {
      const n = (k, d) => { const v = Number(String(el(k).value).replace(',', '.')); return isFinite(v) ? v : d; };
      const nc = { mode: el('mode').value, pct: n('pct', DEF.pct), rail: n('rail', DEF.rail), mm3: n('mm3', DEF.mm3) };
      set(nc); sync(); onChange(nc);
    };
    box.querySelectorAll('select,input').forEach(x => { x.addEventListener('change', read); });
    sync();
    return c;
  }

  const api = { get, set, factor, apply, panel, OUT };
  if (typeof module !== 'undefined') module.exports = api; else g.SKRITO = api;
})(typeof window !== 'undefined' ? window : globalThis);
