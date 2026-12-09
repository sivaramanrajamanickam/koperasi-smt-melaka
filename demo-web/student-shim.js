/* DEMO: google.script.run -> enjin dalam pelayar (kod Code.gs sebenar) */
(function () {
  function mk(ok, no) {
    return new Proxy({}, { get(_, fn) {
      if (fn === 'withSuccessHandler') return h => mk(h, no);
      if (fn === 'withFailureHandler') return h => mk(ok, h);
      return (...args) => {
        KopDemo.init().then(() => {
          const r = KopDemo.run(window.KOP_DEMO_USER || KopDemo.user(), g => g[fn](...args));
          setTimeout(() => ok && ok(JSON.parse(JSON.stringify(r))), 150); // tiru kelewatan rangkaian
        }).catch(e => { console.error(e); no && no(e); });
      };
    } });
  }
  window.google = { script: { run: mk() } };
  document.addEventListener('DOMContentLoaded', () => {
    if (window.KOP_DEMO_USER) {
      const bar = document.createElement('div');
      bar.style.cssText = 'background:#111827;color:#fff;padding:7px 12px;font:12px system-ui';
      bar.innerHTML = '<b>MOD DEMO</b> — portal admin telefon (sebenar: &lt;URL portal&gt;?admin=1, hanya emel dalam ADMIN_EMEL). Log masuk sebagai ' + window.KOP_DEMO_USER + ' · <a href="index.html" style="color:#fdba74">Utama</a>';
      document.body.prepend(bar);
      return;
    }
    const u = KopDemo.user();
    const bar = document.createElement('div');
    bar.style.cssText = 'background:#111827;color:#fff;padding:8px 14px;font:13px system-ui;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
    bar.innerHTML = `<b>MOD DEMO</b><span>Dalam sistem sebenar pelajar log masuk automatik dengan akaun DELIMa (atau kata laluan daripada koperasi, jika diaktifkan). Log masuk sebagai:</span>
      <select id="demoUser" style="padding:4px;max-width:100%">${KopDemo.AKAUN.map(a => `<option value="${a.emel}" ${a.emel === u ? 'selected' : ''}>${a.nama} — ${a.emel}</option>`).join('')}</select>
      <a href="index.html" style="color:#fdba74">Utama</a><a href="admin.html" target="kop-admin" style="color:#fdba74">Portal admin →</a>
      <a href="sheet.html" target="kop-sheet" style="color:#fdba74">Google Sheet →</a>`;
    document.body.prepend(bar);
    document.getElementById('demoUser').onchange = e => { KopDemo.setUser(e.target.value); localStorage.removeItem('kop_troli'); location.reload(); };
  });
})();
