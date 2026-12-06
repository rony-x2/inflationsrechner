/* Gehalt und Inflation – Rechner, Diagramm und Menü.
   Rechnung: Gehalt mit gleicher Kaufkraft = Gehalt × VPI(Vergleichsmonat) / VPI(Startmonat);
   Kaufkraftverlust = 1 − VPI(Startmonat) / VPI(Vergleichsmonat). Alles läuft im Browser; übertragen wird nichts. */
'use strict';

// Menü auf dem Smartphone
(() => {
  const kopf = document.querySelector('.kopf'), knopf = kopf?.querySelector('.menue-knopf');
  if (!knopf) return;
  const setze = (auf) => { kopf.classList.toggle('offen', auf); knopf.setAttribute('aria-expanded', String(auf)); };
  knopf.addEventListener('click', () => {
    const auf = !kopf.classList.contains('offen');
    setze(auf);
    if (auf) kopf.querySelector('nav a')?.focus({ preventScroll: true });
  });
  kopf.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', () => setze(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && kopf.classList.contains('offen')) { setze(false); knopf.focus(); } });
  document.addEventListener('click', (e) => { if (!kopf.contains(e.target)) setze(false); });
})();

(() => {
  const KURS = 1.95583;                    // 1 € = 1,95583 DM: Kurs der Bargeldumstellung am 1.1.2002 (fest seit 1.1.1999)
  const EURO_BAR = 2002;                   // ab Januar 2002 wurden Gehälter in Euro gezahlt
  const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const MON_KURZ = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  const $ = (id) => document.getElementById(id);
  const el = {
    betrag: $('betrag'), heute: $('heute'), abM: $('ab-monat'), abJ: $('ab-jahr'), bisM: $('bis-monat'), bisJ: $('bis-jahr'),
    wHinweis: $('w-hinweis'), heuteLabel: $('heute-label'), heuteEinheit: $('heute-einheit'), bisText: $('bis-text'),
    noetig: $('e-noetig'), noetigText: $('e-noetig-text'), noetigTitel: $('e-noetig-titel'),
    verlust: $('e-verlust'), verlustText: $('e-verlust-text'),
    real: $('e-real'), realTitel: $('e-real-titel'), realWert: $('e-real-wert'), realText: $('e-real-text'),
    stand: $('stand'), teilen: $('teilen'), diagramm: $('diagramm'), tipp: $('tipp'), legende: $('legende'),
  };
  const wKnoepfe = [...document.querySelectorAll('.waehrung button')];
  const aKnoepfe = [...document.querySelectorAll('.umschalter button')];
  const W_HINWEIS = el.wHinweis.textContent;

  let D = null;                            // Daten aus vpi.json
  let j0 = 1991, m0 = 1, n = 0;            // erster Monat und Anzahl
  const s = { w: 'EUR', manuell: false, ab: 0, bis: 0, ansicht: 'gehalt', intervall: 24 };
  let zeiger = null, zeichnen = true, r = null;

  /* ---------- Hilfen ---------- */
  const index = (j, m) => (j - j0) * 12 + (m - m0);
  const jahrVon = (i) => j0 + Math.floor((m0 - 1 + i) / 12);
  const monatVon = (i) => ((m0 - 1 + i) % 12) + 1;
  const name = (i) => `${MONATE[monatVon(i) - 1]} ${jahrVon(i)}`;
  const wert = (i) => D.werte[i];
  const zielW = () => (jahrVon(s.bis) < EURO_BAR ? 'DEM' : 'EUR');
  const zeichenW = (w) => (w === 'DEM' ? 'DM' : '€');

  function zahl(text) {
    let t = String(text ?? '').replace(/\s|€|DM|EUR/gi, '');
    if (t === '') return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const z = Number(t);
    return Number.isFinite(z) && z > 0 && z < 1e9 ? z : NaN;
  }
  const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const geld = (z, w) => `${(Math.abs(z) < 100 ? nf2 : nf0).format(z)}\u00a0${zeichenW(w)}`;
  const prozent = (z, vz = true) => {
    const t = nf1.format(Math.abs(z * 100));
    if (t === '0,0') return '0,0\u00a0%';
    return `${vz ? (z < 0 ? '−' : '+') : ''}${t}\u00a0%`;
  };
  const inWaehrung = (euro, w) => (w === 'DEM' ? euro * KURS : euro);

  /* ---------- Auswahllisten ---------- */
  function listen() {
    const jl = jahrVon(n - 1);
    const jahre = [];
    for (let j = j0; j <= jl; j++) jahre.push(`<option value="${j}">${j}</option>`);
    const monate = MONATE.map((m, k) => `<option value="${k + 1}">${m}</option>`).join('');
    for (const sel of [el.abJ, el.bisJ]) sel.innerHTML = jahre.join('');
    for (const sel of [el.abM, el.bisM]) sel.innerHTML = monate;
  }
  /** Monate ohne Wert (vor dem ersten, nach dem letzten) in der Liste sperren. */
  function sperren(selM, j) {
    [...selM.options].forEach((o) => { const i = index(j, +o.value); o.disabled = i < 0 || i > n - 1; });
  }
  function auswahlSetzen() {
    el.abJ.value = jahrVon(s.ab); sperren(el.abM, jahrVon(s.ab)); el.abM.value = monatVon(s.ab);
    el.bisJ.value = jahrVon(s.bis); sperren(el.bisM, jahrVon(s.bis)); el.bisM.value = monatVon(s.bis);
    el.bisText.textContent = s.bis === n - 1 ? `${name(s.bis)} (neuester Wert)` : name(s.bis);
  }
  const begrenzen = (i) => Math.max(0, Math.min(n - 1, i));

  /* ---------- Währung ---------- */
  function waehrung(w, grund) {
    if (w !== s.w) {
      s.w = w;
      if (grund === 'auto') {
        el.wHinweis.textContent = w === 'DEM'
          ? 'Vor 2002 wurden Gehälter in D-Mark gezahlt – umgestellt auf DM, der Betrag bleibt stehen.'
          : 'Ab 2002 in Euro – umgestellt auf €, der Betrag bleibt stehen.';
        el.wHinweis.classList.add('gewechselt');
      }
    }
    wKnoepfe.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.w === s.w)));
  }
  function wHinweisNormal() {
    const b = zahl(el.betrag.value);
    el.wHinweis.classList.remove('gewechselt');
    el.wHinweis.textContent = s.w === 'DEM' && b ? `${geld(b, 'DEM')} entsprechen ${geld(b / KURS, 'EUR')}.` : W_HINWEIS;
  }

  /* ---------- Rechnung ---------- */
  function rechnen() {
    const b = zahl(el.betrag.value), h = zahl(el.heute.value);
    const hOk = Number.isNaN(h) ? null : h;
    const rueck = b === null && !!hOk;              // nur heutiges Gehalt: zurückrechnen
    el.betrag.setAttribute('aria-invalid', String(Number.isNaN(b) || (b === null && !hOk)));
    el.heute.setAttribute('aria-invalid', String(Number.isNaN(h)));
    const zw = zielW();
    el.heuteEinheit.textContent = zeichenW(zw);
    const neuester = s.bis === n - 1;
    const imBis = neuester ? 'heute' : `im ${name(s.bis)}`;
    el.heuteLabel.firstChild.textContent = neuester ? 'Heutiges Gehalt ' : `Gehalt im ${name(s.bis)} `;
    const titelVerlust = el.verlust.previousElementSibling;

    if (!b && !rueck) { r = null; leer(); return; }
    const v0 = wert(s.ab), v1 = wert(s.bis), f = v1 / v0;
    const gleich = s.ab === s.bis;

    if (rueck) {
      const heuteEuro = zw === 'DEM' ? hOk / KURS : hOk;
      const startEuro = heuteEuro / f;
      const damals = inWaehrung(startEuro, s.w);
      r = { b: null, h: null, rueck: true, v0, v1, f, startEuro, noetig: hOk, alt: hOk, zw };
      if (!el.wHinweis.classList.contains('gewechselt')) {
        el.wHinweis.textContent = `Leer gelassen – zurückgerechnet aus ${neuester ? 'dem heutigen Gehalt' : `dem Gehalt im ${name(s.bis)}`}.`;
      }
      el.noetigTitel.textContent = `Gehalt mit gleicher Kaufkraft im ${name(s.ab)}`;
      setze(el.noetig, geld(damals, s.w));
      el.noetigText.textContent = gleich ? 'Start- und Vergleichsmonat sind gleich.'
        : `entspricht ${geld(hOk, zw)} ${imBis}` + (s.w !== 'EUR' ? ` · ${geld(damals, s.w)} = ${geld(startEuro, 'EUR')}` : '');
      titelVerlust.textContent = f < 1 ? `Preisrückgang seit ${name(s.ab)}` : `Preisanstieg seit ${name(s.ab)}`;
      setze(el.verlust, prozent(f - 1, f < 1));
      el.verlustText.textContent = gleich ? '' :
        `Was im ${name(s.ab)} ${geld(damals, s.w)} kostete, kostet ${imBis} ${geld(hOk, zw)}.`;
      el.real.hidden = true;
      return aktualisieren();
    }

    const startEuro = s.w === 'DEM' ? b / KURS : b;
    const noetig = inWaehrung(startEuro * f, zw);
    const verlust = 1 - v0 / v1;
    r = { b, h: hOk, rueck: false, v0, v1, f, startEuro, noetig, alt: inWaehrung(startEuro, zw), verlust, zw };

    el.noetigTitel.textContent = neuester ? 'Gehalt mit gleicher Kaufkraft' : `Gehalt mit gleicher Kaufkraft im ${name(s.bis)}`;
    setze(el.noetig, geld(noetig, zw));
    el.noetigText.textContent = gleich
      ? 'Start- und Vergleichsmonat sind gleich.'
      : `${prozent(f - 1)} seit ${name(s.ab)}` + (s.w !== zw ? ` · ${geld(b, s.w)} = ${geld(inWaehrung(startEuro, zw), zw)}` : '');

    const gewinn = verlust < -0.00005;
    titelVerlust.textContent = gewinn ? 'Kaufkraftgewinn ohne Erhöhung' : 'Kaufkraftverlust ohne Erhöhung';
    setze(el.verlust, prozent(gewinn ? -verlust : verlust, false));
    el.verlustText.textContent = gleich ? '' :
      `Im ${name(s.bis)} reicht dasselbe Gehalt ${gewinn ? '' : 'nur noch '}für das, was ${geld(b * v0 / v1, s.w)} im ${name(s.ab)} kosteten.`;

    if (r.h) {
      const real = r.h / noetig - 1, diff = r.h - noetig;
      el.real.hidden = false;
      el.realTitel.textContent = neuester ? 'Heutiges Gehalt real' : `Gehalt im ${name(s.bis)} real`;
      setze(el.realWert, prozent(real), real >= 0 ? 'gut' : 'schlecht');
      el.realText.textContent = Math.abs(diff) < 0.005 ? `Genau so viel Kaufkraft wie im ${name(s.ab)}.`
        : `${real >= 0 ? 'mehr' : 'weniger'} Kaufkraft als im ${name(s.ab)} · ${geld(Math.abs(diff), zw)} ${diff >= 0 ? 'über' : 'unter'} dem Gehalt mit gleicher Kaufkraft`;
    } else {
      el.real.hidden = true;
    }
    aktualisieren();
  }
  function setze(knoten, text, klasse = '') {
    const neu = knoten.textContent !== text;
    knoten.textContent = text;
    knoten.className = klasse;
    if (neu) { void knoten.offsetWidth; knoten.classList.add('neu'); }
  }
  function leer() {
    el.noetig.textContent = '–'; el.verlust.textContent = '–';
    el.noetigText.textContent = 'Bitte ein Gehalt damals eingeben, z. B. 3.200 oder 2.850,50 – oder nur das heutige, um zurückzurechnen.';
    el.verlust.previousElementSibling.textContent = 'Kaufkraftverlust ohne Erhöhung';
    el.verlustText.textContent = ''; el.real.hidden = true;
    aktualisieren();
  }

  /* ---------- Gehaltsanpassungen ---------- */
  const RHYTHMUS = { 12: 'jährlich', 24: 'alle 2 Jahre', 36: 'alle 3 Jahre' };
  const letzteAnpassung = (i) => s.ab + Math.floor((i - s.ab) / s.intervall) * s.intervall;
  /**
   * Anpassungen im gewählten Rhythmus. Faktoren beziehen sich auf das Gehalt im Startmonat (= 1).
   * Ohne Nachholung: Bei jeder Anpassung wird der Preisanstieg seit der letzten Anpassung ausgeglichen.
   * Mit Nachholung: Zusätzlich wird die Kaufkraft, die in der vergangenen Periode gefehlt hat (in Preisen des Startmonats),
   * über die folgende Periode verteilt zurückgezahlt; danach entfällt dieser Zuschlag wieder.
   */
  function stufen() {
    const L = s.intervall, liste = [], I0 = wert(s.ab);
    const I = (t) => wert(Math.min(t, s.bis));        // Monate nach dem letzten Wert: letzter bekannter Stand
    const starts = [];
    for (let i = s.ab; i <= s.bis; i += L) starts.push(i);
    const basis = starts.map((a) => I(a) / I0);          // Faktor ohne Nachholung
    const zuschlag = [0];
    for (let k = 1; k < starts.length; k++) {
      let fehlt = 0, nenner = 0;
      for (let t = starts[k - 1]; t < starts[k]; t++) fehlt += 1 / I0 - basis[k - 1] / I(t);
      for (let t = starts[k]; t < starts[k] + L; t++) nenner += 1 / I(t);
      zuschlag.push(fehlt / nenner);
    }
    const nach = basis.map((b, k) => b + zuschlag[k]);   // Faktor mit Nachholung
    for (let k = 1; k < starts.length; k++) {
      liste.push({ i: starts[k], erh: basis[k] / basis[k - 1] - 1, erhN: nach[k] / nach[k - 1] - 1, f: basis[k], fN: nach[k] });
    }
    const periode = (t) => Math.floor((t - s.ab) / L);
    const monate = s.bis - s.ab;
    let luecke = null;
    if (monate > 0) {
      let summe = 0;
      for (let i = s.ab + 1; i <= s.bis; i++) summe += 1 - wert(letzteAnpassung(i)) / wert(i);
      luecke = summe / monate;
    }
    const vorher = starts.at(-1);
    return {
      liste, letzte: vorher,
      faktor: (t) => basis[periode(t)], faktorN: (t) => nach[periode(t)],
      erhung: (t) => { const k = periode(t); return k > 0 ? basis[k] / basis[k - 1] - 1 : null; },
      erhungN: (t) => { const k = periode(t); return k > 0 ? nach[k] / nach[k - 1] - 1 : null; },
      offen: s.bis > vorher ? wert(s.bis) / wert(vorher) - 1 : null,
      mittel: liste.length ? basis.at(-1) ** (1 / liste.length) - 1 : null,
      mittelN: liste.length ? nach.at(-1) ** (1 / liste.length) - 1 : null,
      jahr: monate >= 12 ? (wert(s.bis) / wert(s.ab)) ** (12 / monate) - 1 : null,
      luecke,
    };
  }
  function anpassungen() {
    const st = stufen(), name2 = RHYTHMUS[s.intervall];
    $('a-mittel').textContent = st.mittel === null ? '–' : prozent(st.mittel);
    $('a-mittel-text').textContent = `Ø nötige Erhöhung je Anpassung (${st.liste.length}× ${name2})`;
    $('a-nachhol').textContent = st.mittelN === null ? '–' : prozent(st.mittelN);
    $('a-jahr').textContent = st.jahr === null ? '–' : prozent(st.jahr);
    $('a-luecke').textContent = st.luecke === null ? '–' : prozent(-st.luecke);
    const zeilen = [];
    const gehalt = (i, f) => {
      if (!r) return '–';
      const w = jahrVon(i) < EURO_BAR ? 'DEM' : 'EUR';
      return geld(inWaehrung(r.startEuro * f, w), w);
    };
    if (r) zeilen.push(`<tr><td>${name(s.ab)} (Start)</td><td>–</td><td>${gehalt(s.ab, 1)}</td><td>–</td><td>${gehalt(s.ab, 1)}</td><td>–</td></tr>`);
    for (const a of st.liste) {
      zeilen.push(`<tr><td>${name(a.i)}</td><td class="erh">${prozent(a.erh)}</td><td>${gehalt(a.i, a.f)}</td>`
        + `<td class="erh nachhol">${prozent(a.erhN)}</td><td>${gehalt(a.i, a.fN)}</td><td>${prozent(wert(a.i) / wert(s.ab) - 1)}</td></tr>`);
    }
    if (st.offen !== null) {
      zeilen.push(`<tr class="offen"><td>${name(s.bis)} (noch offen)</td><td class="erh">${prozent(st.offen)}</td><td>${gehalt(s.bis, wert(s.bis) / wert(s.ab))}</td>`
        + `<td>–</td><td>–</td><td>${prozent(wert(s.bis) / wert(s.ab) - 1)}</td></tr>`);
    }
    if (!st.liste.length) {
      zeilen.push(`<tr class="leer-zeile"><td colspan="6">Zwischen ${name(s.ab)} und ${name(s.bis)} liegt kein voller Zeitraum ${{ 12: 'von einem Jahr', 24: 'von zwei Jahren', 36: 'von drei Jahren' }[s.intervall]}. Für Anpassungen bitte einen früheren Startmonat wählen.</td></tr>`);
    }
    document.querySelector('#anp-tabelle tbody').innerHTML = zeilen.join('');
    $('anp-text').textContent = `Wird das Gehalt ${name2} um den Preisanstieg seit der letzten Anpassung erhöht, hat es danach wieder genau die Kaufkraft von ${name(s.ab)}. `
      + 'Dazwischen sinkt sie bis zur nächsten Erhöhung; die Kaufkraftlücke gibt an, wie viel davon im Monatsdurchschnitt fehlte. '
      + 'Mit Nachholung legt jede Anpassung zusätzlich die Kaufkraft drauf, die in der vergangenen Periode gefehlt hat, verteilt über die folgende Periode; danach entfällt dieser Zuschlag wieder. '
      + 'Nach einer Zeit hoher Teuerung kann die folgende Anpassung mit Nachholung deshalb kleiner ausfallen.'
      + (r && jahrVon(s.ab) < EURO_BAR ? ' Beträge vor 2002 in D-Mark.' : '');
  }
  function aktualisieren() { anpassungen(); zeichne(); }

  /* ---------- Diagramm ---------- */
  function nett(min, max, anzahl) {
    const roh = (max - min) / Math.max(1, anzahl);
    const p = 10 ** Math.floor(Math.log10(roh));
    const schritt = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= roh) ?? 10 * p;
    const a = Math.floor(min / schritt) * schritt, e = Math.ceil(max / schritt) * schritt;
    const t = [];
    for (let v = a; v <= e + schritt / 2; v += schritt) t.push(+v.toFixed(10));
    return { t, a, e, schritt };
  }
  const yoy = (i) => (i >= 12 ? wert(i) / wert(i - 12) - 1 : null);

  function zeichne() {
    const box = el.diagramm.getBoundingClientRect();
    const B = Math.max(280, Math.round(box.width)), H = Math.max(220, Math.round(box.height));
    if (!D) return;
    const schmal = B < 560;
    const R = { l: schmal ? 50 : 70, r: 14, o: 26, u: 30 };
    const breite = B - R.l - R.r, hoehe = H - R.o - R.u;
    let svg = `<svg viewBox="0 0 ${B} ${H}" width="${B}" height="${H}" aria-hidden="true" focusable="false">`;
    svg += '<defs><linearGradient id="verlauf-fuellung" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="stopp-a"/><stop offset="1" class="stopp-b"/></linearGradient></defs>';

    const rate = s.ansicht === 'rate';
    const st = r ? stufen() : null;
    const i0 = rate ? Math.max(s.ab, 12) : s.ab, i1 = s.bis;
    if (!rate && !r) { return fertig(svg + `<text class="leer" x="${B / 2}" y="${H / 2}" text-anchor="middle">Bitte ein Gehalt eingeben.</text></svg>`, 'Kein Gehalt eingegeben.', []); }
    if (i1 - i0 < 1) {
      return fertig(svg + `<text class="leer" x="${B / 2}" y="${H / 2}" text-anchor="middle">Für einen Verlauf bitte einen früheren Startmonat wählen.</text></svg>`,
        'Zu kurzer Zeitraum für einen Verlauf.', []);
    }
    const reihe = [];
    for (let i = i0; i <= i1; i++) reihe.push(rate ? yoy(i) : inWaehrung(r.startEuro * wert(i) / r.v0, r.zw));
    let lo = Math.min(...reihe), hi = Math.max(...reihe);
    if (rate) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    else {
      lo = Math.min(lo, r.alt); hi = Math.max(hi, r.alt);
      if (st && s.intervall <= i1 - i0) for (let i = i0; i <= i1; i++) hi = Math.max(hi, inWaehrung(r.startEuro * st.faktorN(i), r.zw));
      if (r.h) { lo = Math.min(lo, r.h); hi = Math.max(hi, r.h); }
    }
    if (hi - lo < 1e-9) { hi += rate ? 0.01 : Math.max(1, hi * 0.05); lo -= rate ? 0.01 : Math.max(1, lo * 0.05); }
    const ticks = nett(lo, hi, Math.max(3, Math.round(hoehe / (rate ? 42 : 60))));
    const y = (v) => R.o + hoehe - ((v - ticks.a) / (ticks.e - ticks.a)) * hoehe;
    const x = (i) => R.l + ((i - i0) / (i1 - i0)) * breite;

    // Gitter und Achsen
    svg += '<g class="gitter">';
    for (const t of ticks.t) svg += `<line x1="${R.l}" x2="${B - R.r}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/>`;
    svg += '</g><g class="achse">';
    const stellen = rate ? (ticks.schritt < 0.01 ? 1 : 0) : 0;
    const yText = (t) => rate ? `${new Intl.NumberFormat('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen }).format(t * 100)} %`
      : (schmal && t >= 10000 ? `${nf0.format(t / 1000)} Tsd.` : nf0.format(t));
    for (const t of ticks.t) svg += `<text x="${R.l - 8}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${yText(t).replace('-', '−')}</text>`;
    const jahre = (i1 - i0) / 12, platz = schmal ? 46 : 58;
    if (jahre >= 1.5) {
      const kandidaten = [1, 2, 5, 10];
      const schritt = kandidaten.find((k) => (breite / jahre) * k >= platz) ?? 10;
      for (let j = jahrVon(i0) + (monatVon(i0) === 1 ? 0 : 1); j <= jahrVon(i1); j++) {
        if (j % schritt) continue;
        const i = index(j, 1);
        svg += `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${j}</text>`;
      }
    } else {
      const schritt = Math.max(1, Math.ceil(((i1 - i0) * platz) / breite));
      for (let i = i0; i <= i1; i += schritt) svg += `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${MON_KURZ[monatVon(i) - 1]} ${String(jahrVon(i)).slice(2)}</text>`;
    }
    svg += `<text x="${R.l - 8}" y="11" text-anchor="end">${rate ? '' : zeichenW(r.zw)}</text>`;
    svg += '</g>';

    let legende, beschreibung, treppeLegende = '';
    const anim = zeichnen && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (rate) {
      const bw = Math.max(1, Math.min(14, breite / (i1 - i0 + 1) - (breite / (i1 - i0 + 1) > 4 ? 1 : 0)));
      svg += `<line class="nulllinie" x1="${R.l}" x2="${B - R.r}" y1="${y(0)}" y2="${y(0)}"/>`;
      reihe.forEach((v, k) => {
        const yy = y(v), y0 = y(0);
        svg += `<rect class="${v >= 0 ? 'balken-plus' : 'balken-minus'}" x="${(x(i0 + k) - bw / 2).toFixed(1)}" y="${Math.min(yy, y0).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, Math.abs(yy - y0)).toFixed(1)}"/>`;
      });
      legende = ['<li><i class="balken"></i>Preise höher als im Vorjahresmonat</li>', '<li><i class="balken minus"></i>niedriger</li>'];
      const max = reihe.indexOf(Math.max(...reihe));
      beschreibung = `Inflationsrate gegenüber dem Vorjahresmonat von ${name(i0)} bis ${name(i1)}; am höchsten im ${name(i0 + max)} mit ${prozent(reihe[max])}.`;
    } else {
      const punkte = reihe.map((v, k) => `${x(i0 + k).toFixed(1)},${y(v).toFixed(1)}`);
      const pfad = 'M' + punkte.join('L');
      svg += `<path class="flaeche" d="${pfad}L${x(i1).toFixed(1)},${R.o + hoehe}L${x(i0).toFixed(1)},${R.o + hoehe}Z"/>`;
      svg += `<line class="alt" x1="${R.l}" x2="${B - R.r}" y1="${y(r.alt).toFixed(1)}" y2="${y(r.alt).toFixed(1)}"/>`;
      if (st && s.intervall <= i1 - i0) {
        const pfadTreppe = (faktor) => {
          let d = '';
          for (let i = i0; i <= i1; i++) {
            const px = x(i).toFixed(1), py = y(inWaehrung(r.startEuro * faktor(i), r.zw)).toFixed(1);
            d += i === i0 ? `M${px},${py}` : (letzteAnpassung(i) === i ? `L${px},${y(inWaehrung(r.startEuro * faktor(i - 1), r.zw)).toFixed(1)}L${px},${py}` : `L${px},${py}`);
          }
          return d;
        };
        svg += `<path class="stufe nachhol" d="${pfadTreppe(st.faktorN)}"/><path class="stufe" d="${pfadTreppe(st.faktor)}"/>`;
        treppeLegende = `<li><i class="stufe"></i>Anpassung ${RHYTHMUS[s.intervall]}</li><li><i class="stufe nachhol"></i>mit Nachholung</li>`;
      }
      svg += `<path class="linie leuchten" d="${pfad}"/><path class="linie${anim ? ' zeichnen' : ''}" d="${pfad}" pathLength="1000" style="--laenge:1000"/>`;
      legende = ['<li><i></i>Gehalt mit gleicher Kaufkraft</li>',
        `<li><i class="alt"></i>${r.rueck ? (s.bis === n - 1 ? 'heutiges Gehalt' : `Gehalt im ${name(i1)}`) : 'Gehalt unverändert'}</li>`];
      if (treppeLegende) legende.push(treppeLegende);
      if (r.h) {
        const k = r.h >= r.noetig ? 'gut' : 'schlecht';
        svg += `<circle class="heute ${k}" cx="${x(i1).toFixed(1)}" cy="${y(r.h).toFixed(1)}" r="6"/>`;
        legende.push(`<li><i class="punkt ${k}"></i>${s.bis === n - 1 ? 'heutiges Gehalt' : `Gehalt im ${name(i1)}`}</li>`);
      }
      const richtung = reihe.at(-1) > reihe[0] ? 'steigt' : reihe.at(-1) < reihe[0] ? 'sinkt' : 'bleibt';
      beschreibung = `Gehalt mit gleicher Kaufkraft von ${name(i0)} bis ${name(i1)}: ${richtung} von ${geld(reihe[0], r.zw)} auf ${geld(reihe.at(-1), r.zw)}.`;
    }
    svg += '<g class="zeiger" id="zeiger"></g></svg>';
    zeichnen = false;
    fertig(svg, beschreibung, legende, { x, y, i0, i1, reihe, rate, B, R, hoehe });
  }

  let geo = null;
  function fertig(svg, beschreibung, legende, g = null) {
    el.diagramm.innerHTML = svg;
    el.diagramm.setAttribute('aria-label', beschreibung);
    el.legende.innerHTML = legende.join('');
    geo = g;
    if (zeiger !== null && geo) zeigen(Math.max(geo.i0, Math.min(geo.i1, zeiger)), false); else tippAus();
  }

  function zeigen(i, merken = true) {
    if (!geo) return;
    if (merken) zeiger = i;
    const v = geo.reihe[i - geo.i0], px = geo.x(i), py = geo.y(v);
    $('zeiger').innerHTML = `<line x1="${px.toFixed(1)}" x2="${px.toFixed(1)}" y1="${geo.R.o}" y2="${geo.R.o + geo.hoehe}"/><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5"/>`;
    const zeilen = [];
    if (!geo.rate) {
      if (s.intervall <= geo.i1 - geo.i0) {
        const st = stufen(), stufe = st.faktor(i), sn = st.faktorN(i);
        const pz = (z) => (z === null ? '' : prozent(z));
        zeilen.push(['Gleiche Kaufkraft', geld(v, r.zw), 'akzent', pz(inWaehrung(r.startEuro * wert(i) / r.v0, r.zw) / inWaehrung(r.startEuro * stufe, r.zw) - 1)]);
        zeilen.push([`Anpassung ${RHYTHMUS[s.intervall]}`, geld(inWaehrung(r.startEuro * stufe, r.zw), r.zw), 'stufe', pz(st.erhung(i))]);
        zeilen.push(['mit Nachholung', geld(inWaehrung(r.startEuro * sn, r.zw), r.zw), 'nachhol', pz(st.erhungN(i))]);
      } else {
        zeilen.push(['Gleiche Kaufkraft', geld(v, r.zw), 'akzent']);
      }
    }
    const rr = yoy(i);
    if (rr !== null) zeilen.push(['Inflationsrate', prozent(rr), geo.rate ? (rr >= 0 ? 'akzent' : 'minus') : '']);
    zeilen.push(['Index', nf1.format(wert(i))]);
    el.tipp.innerHTML = `<b>${name(i)}</b><dl>${zeilen.map(([a, b, f, z]) => `<dt>${f ? `<i class="fp ${f}"></i>` : ''}${a}</dt><dd>${b}</dd><dd class="pz">${z ?? ''}</dd>`).join('')}</dl>`
      + (geo.rate || s.intervall > geo.i1 - geo.i0 ? '' : '<p class="tipp-fuss">%: bei „Gleiche Kaufkraft“ seit der letzten Lohnerhöhung aufgelaufen, bei den Stufen die letzte Erhöhung</p>');
    el.tipp.hidden = false;
    const karte = el.diagramm.getBoundingClientRect(), aussen = el.tipp.offsetParent.getBoundingClientRect();
    const tb = el.tipp.offsetWidth, th = el.tipp.offsetHeight;
    let lx = karte.left - aussen.left + px + 14;
    if (lx + tb > aussen.width - 8) lx = karte.left - aussen.left + px - tb - 14;
    lx = Math.max(8, lx);
    const ly = Math.max(8, Math.min(karte.top - aussen.top + py - th / 2, aussen.height - th - 8));
    el.tipp.style.left = `${lx}px`; el.tipp.style.top = `${ly}px`;
  }
  function tippAus() { el.tipp.hidden = true; const z = $('zeiger'); if (z) z.innerHTML = ''; }
  function ausZeiger(e) {
    if (!geo) return;
    const rect = el.diagramm.getBoundingClientRect();
    const rel = (e.clientX - rect.left - geo.R.l) / (rect.width - geo.R.l - geo.R.r);
    zeigen(Math.max(geo.i0, Math.min(geo.i1, Math.round(geo.i0 + rel * (geo.i1 - geo.i0)))));
  }
  el.diagramm.addEventListener('pointermove', ausZeiger);
  el.diagramm.addEventListener('pointerdown', ausZeiger);
  el.diagramm.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { zeiger = null; tippAus(); } });
  el.diagramm.addEventListener('focus', () => { if (geo) zeigen(zeiger ?? geo.i1); });
  el.diagramm.addEventListener('blur', () => { zeiger = null; tippAus(); });
  el.diagramm.addEventListener('keydown', (e) => {
    if (!geo) return;
    const i = zeiger ?? geo.i1;
    const ziel = { ArrowLeft: i - 1, ArrowRight: i + 1, PageUp: i - 12, PageDown: i + 12, Home: geo.i0, End: geo.i1 }[e.key];
    if (ziel === undefined) return;
    e.preventDefault();
    zeigen(Math.max(geo.i0, Math.min(geo.i1, ziel)));
  });
  document.addEventListener('pointerdown', (e) => { if (!el.diagramm.contains(e.target)) { zeiger = null; tippAus(); } });
  new ResizeObserver(() => { if (D) zeichne(); }).observe(el.diagramm);

  /* ---------- Bedienung ---------- */
  function abGeaendert() {
    s.ab = begrenzen(index(+el.abJ.value, +el.abM.value));
    if (s.ab > s.bis) s.bis = n - 1;
    if (s.ab > s.bis) s.ab = s.bis;
    if (!s.manuell) waehrung(jahrVon(s.ab) < EURO_BAR ? 'DEM' : 'EUR', 'auto');
    auswahlSetzen(); zeichnen = true; rechnen();
  }
  function bisGeaendert() {
    s.bis = begrenzen(index(+el.bisJ.value, +el.bisM.value));
    if (s.bis < s.ab) s.ab = s.bis;
    auswahlSetzen(); zeichnen = true; rechnen();
  }
  el.abJ.addEventListener('change', abGeaendert);
  el.abM.addEventListener('change', abGeaendert);
  el.bisJ.addEventListener('change', bisGeaendert);
  el.bisM.addEventListener('change', bisGeaendert);
  el.betrag.addEventListener('input', () => { if (!el.wHinweis.classList.contains('gewechselt')) wHinweisNormal(); rechnen(); });
  el.heute.addEventListener('input', () => { if (!el.wHinweis.classList.contains('gewechselt')) wHinweisNormal(); rechnen(); });
  for (const f of [el.betrag, el.heute]) {
    f.addEventListener('blur', () => {
      const z = zahl(f.value);
      if (z) f.value = Number.isInteger(z) ? nf0.format(z) : nf2.format(z);
      if (f === el.betrag) wHinweisNormal();
    });
  }
  wKnoepfe.forEach((b) => b.addEventListener('click', () => { s.manuell = true; waehrung(b.dataset.w, 'hand'); wHinweisNormal(); rechnen(); }));
  aKnoepfe.forEach((b) => b.addEventListener('click', () => {
    s.ansicht = b.dataset.ansicht;
    aKnoepfe.forEach((k) => k.setAttribute('aria-pressed', String(k === b)));
    zeichnen = true; zeichne();
  }));
  const rKnoepfe = [...document.querySelectorAll('#rhythmus button')];
  const rhythmus = (m) => { s.intervall = m; rKnoepfe.forEach((k) => k.setAttribute('aria-pressed', String(+k.dataset.monate === m))); };
  rKnoepfe.forEach((b) => b.addEventListener('click', () => { rhythmus(+b.dataset.monate); if (D) aktualisieren(); }));
  document.getElementById('formular').addEventListener('submit', (e) => e.preventDefault());

  /** Eingaben als Parameter (für den Link und zum Speichern im Browser). */
  function zustand() {
    const p = new URLSearchParams();
    const b = zahl(el.betrag.value), h = zahl(el.heute.value);
    if (b) p.set('g', String(b));
    if (s.manuell) p.set('w', s.w);
    p.set('ab', `${jahrVon(s.ab)}-${String(monatVon(s.ab)).padStart(2, '0')}`);
    if (s.bis !== n - 1) p.set('bis', `${jahrVon(s.bis)}-${String(monatVon(s.bis)).padStart(2, '0')}`);
    if (h) p.set('h', String(h));
    if (s.intervall !== 24) p.set('i', String(s.intervall));
    return p;
  }
  const rueckmeldung = (knopf, text) => {
    const vorher = knopf.dataset.vorher ??= knopf.textContent;
    knopf.textContent = text;
    clearTimeout(knopf._t); knopf._t = setTimeout(() => { knopf.textContent = vorher; }, 2200);
  };

  // Teilen: Eingaben nur im #-Teil der Adresse (wird nicht an den Server geschickt)
  el.teilen.addEventListener('click', async () => {
    const p = zustand();
    const url = `${location.origin}${location.pathname}#${p}`;
    history.replaceState(null, '', `#${p}`);
    try { await navigator.clipboard.writeText(url); rueckmeldung(el.teilen, 'Link kopiert'); }
    catch { rueckmeldung(el.teilen, 'Link steht in der Adresszeile'); }
  });

  // Speichern: nur im Browser dieses Geräts (localStorage); Zurücksetzen löscht den gespeicherten Stand
  const SCHLUESSEL = 'inflationsrechner.eingaben';
  const speicher = {
    lesen() { try { return localStorage.getItem(SCHLUESSEL); } catch { return null; } },
    schreiben(t) { try { localStorage.setItem(SCHLUESSEL, t); return true; } catch { return false; } },
    loeschen() { try { localStorage.removeItem(SCHLUESSEL); } catch {} },
  };
  const speicherStatus = (text) => { $('speicher-status').textContent = text; };
  $('speichern').addEventListener('click', () => {
    if (speicher.schreiben(String(zustand()))) {
      rueckmeldung($('speichern'), 'Gespeichert');
      speicherStatus('Eingaben sind in diesem Browser gespeichert und werden beim nächsten Besuch geladen.');
    } else {
      speicherStatus('Speichern ist in diesem Browser nicht möglich (z. B. im privaten Modus).');
    }
  });
  $('zuruecksetzen').addEventListener('click', () => {
    speicher.loeschen();
    if (location.hash) history.replaceState(null, '', location.pathname);
    el.betrag.value = '3.000'; el.heute.value = '';
    s.manuell = false; s.bis = n - 1; s.ab = begrenzen(index(2015, 1));
    $('vergleich').open = false; rhythmus(24);
    waehrung(jahrVon(s.ab) < EURO_BAR ? 'DEM' : 'EUR');
    auswahlSetzen(); wHinweisNormal(); zeichnen = true; rechnen();
    rueckmeldung($('zuruecksetzen'), 'Zurückgesetzt');
    speicherStatus('Eingaben zurückgesetzt, gespeicherter Stand gelöscht.');
  });

  function uebernehmen(p) {
    const monat = (t) => { const m = /^(\d{4})-(\d{2})$/.exec(t ?? ''); return m ? begrenzen(index(+m[1], +m[2])) : null; };
    const betrag = (k) => { const z = Number(p.get(k)); return z > 0 ? (Number.isInteger(z) ? nf0.format(z) : nf2.format(z)) : ''; };
    el.betrag.value = betrag('g');
    el.heute.value = betrag('h');
    const ab = monat(p.get('ab')), bis = monat(p.get('bis'));
    if (ab !== null) s.ab = ab;
    if (bis !== null && bis >= s.ab) { s.bis = bis; $('vergleich').open = true; }
    if (p.get('w') === 'DEM' || p.get('w') === 'EUR') { s.manuell = true; waehrung(p.get('w')); }
    else waehrung(jahrVon(s.ab) < EURO_BAR ? 'DEM' : 'EUR');
    if (RHYTHMUS[p.get('i')]) rhythmus(+p.get('i'));
  }
  function anfangszustand() {
    if (location.hash.length > 1) { uebernehmen(new URLSearchParams(location.hash.slice(1))); return; }
    const gespeichert = speicher.lesen();
    if (gespeichert) {
      uebernehmen(new URLSearchParams(gespeichert));
      speicherStatus('Gespeicherte Eingaben geladen.');
    } else {
      waehrung(jahrVon(s.ab) < EURO_BAR ? 'DEM' : 'EUR');
    }
  }

  /* ---------- Start ---------- */
  fetch('vpi.json', { cache: 'no-cache' })
    .then((a) => { if (!a.ok) throw new Error(a.status); return a.json(); })
    .then((d) => {
      D = d; n = d.werte.length;
      [j0, m0] = d.erster.split('-').map(Number);
      listen();
      s.bis = n - 1;
      s.ab = begrenzen(index(2015, 1));
      anfangszustand();
      auswahlSetzen(); wHinweisNormal();
      const abgerufen = new Date(d.abgerufen);
      el.stand.textContent = `Indexwerte bis ${name(n - 1)} · Destatis, abgerufen am ${abgerufen.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`;
      $('d-monate').textContent = nf0.format(n);
      $('d-zeitraum').textContent = `${MON_KURZ[m0 - 1]} ${j0}–${MON_KURZ[monatVon(n - 1) - 1]} ${jahrVon(n - 1)}`;
      $('d-basis').textContent = d.basis;
      rechnen();
    })
    .catch(() => {
      el.stand.textContent = 'Die Indexwerte konnten nicht geladen werden. Bitte später erneut versuchen.';
      el.noetigText.textContent = 'Ohne Indexwerte ist keine Rechnung möglich.';
    });
})();
