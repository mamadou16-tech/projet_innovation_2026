/* =========================================================
   PilotForm — graphiques HTML/CSS (sans librairie)
   Les couleurs viennent des variables CSS du thème.
   ========================================================= */
(function () {
  'use strict';
  const PF = window.PF;

  function niceStep(max) {
    const raw = max / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
    const n = raw / mag;
    const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
    return Math.max(1, Math.round(step));
  }

  PF.charts = {
    /* Colonnes empilées : cols = [{label, segs:[{v, tone, name}], note, current, dim}] */
    columns(cols, legend) {
      const totals = cols.map((c) => c.segs.reduce((a, s) => a + s.v, 0));
      const max = Math.max(1, ...totals);
      const step = niceStep(max);
      const top = Math.ceil(max / step) * step;
      const ticks = [];
      for (let t = 0; t <= top; t += step) ticks.push(t);
      const n = cols.length;
      return `
        <div class="cols" style="--n:${n}">
          <div class="cols-plot">
            <div class="cols-grid" aria-hidden="true">
              ${ticks.map((t) => `<div class="tick" style="bottom:${(t / top) * 100}%"><span>${t}</span></div>`).join('')}
            </div>
            <div class="cols-bars">
              ${cols.map((c, i) => {
                const tot = totals[i];
                const title = c.segs.map((s) => `${s.name} : ${s.v}`).join(', ');
                return `<div class="col${c.current ? ' is-now' : ''}${c.dim ? ' is-dim' : ''}" title="${c.label} — ${title}">
                  <b class="col-tot">${tot || ''}</b>
                  <div class="stack" style="height:${(tot / top) * 100}%">
                    ${c.segs.filter((s) => s.v).map((s) => `<i class="seg t-${s.tone}" style="flex-grow:${s.v}"></i>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>
          <div class="cols-x">
            ${cols.map((c) => `<span class="${c.current ? 'is-now' : ''}${c.dim ? ' is-dim' : ''}">${c.label}${c.note ? `<em>${c.note}</em>` : ''}</span>`).join('')}
          </div>
        </div>
        ${legend ? `<ul class="legend">${legend.map((l) => `<li><i class="sw t-${l.tone}"></i>${l.name}</li>`).join('')}</ul>` : ''}`;
    },

    /* Barres horizontales : longueur de piste = total, remplissage = valeur */
    hbars(rows, opts) {
      opts = opts || {};
      if (!rows.length) return '<p class="empty">Aucune donnée pour ces filtres.</p>';
      const max = Math.max(1, ...rows.map((r) => r.total));
      return `<div class="hbars">${rows.map((r) => `
        <div class="hb">
          <span class="hb-l" title="${r.label}">${r.label}</span>
          <span class="hb-t"><span class="hb-track${opts.solid ? ' is-solid' : ''}" style="width:${Math.max(2, (r.total / max) * 100)}%">
            <span class="hb-fill t-${r.tone || 'ok'}" style="width:${r.total ? (r.value / r.total) * 100 : 0}%"></span>
          </span></span>
          <span class="hb-v">${r.sub}</span>
        </div>`).join('')}</div>`;
    },

    meter(p, tone) {
      const w = Math.max(0, Math.min(1, p)) * 100;
      return `<span class="meter" role="presentation"><i class="t-${tone || 'ok'}" style="width:${w}%"></i></span>`;
    }
  };
})();
