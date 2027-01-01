/* Übergänge – gemeinsamer Baustein für alle Apps. Quelle: claude-hub/bausteine/uebergaenge (dort ändern, dann kopieren).
   Ohne fremde Bibliothek, läuft ab iOS 12, keine Inline-Styles im HTML (strenge CSP).
   Bei „Bewegung reduzieren“ steht sofort das Endergebnis da. Der echte Text steht immer im Element, bewegte Zeichen sind nur Zierde. */
(function (w) {
  'use strict';
  var doc = w.document;
  function ruhig() { return !w.uebergangImmer && !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function neu(tag, klasse) { var e = doc.createElement(tag); if (klasse) e.className = klasse; return e; }
  function mitte(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function sichtbar(r) { return !!r && r.width > 0 && r.bottom > 0 && r.top < w.innerHeight && r.right > 0 && r.left < w.innerWidth; }
  function rechteck(z) { return z && z.getBoundingClientRect ? z.getBoundingClientRect() : z; }
  /* Laufende Verwandlung am selben Element abbrechen, damit nie zwei übereinander liegen */
  function beginne(el) { el.uLauf = (el.uLauf || 0) + 1; return el.uLauf; }

  // 1 Leuchtende Ränder: rand(true) beim Laden, rand(false) danach. Mindestens 0,9 Sekunden, sonst flackert es.
  var licht = null, lichtSeit = 0, lichtAus = null;
  function rand(an, wohin) {
    if (an) {
      clearTimeout(lichtAus);
      if (licht) return;
      licht = neu('div', 'u-rand'); licht.setAttribute('aria-hidden', 'true');
      licht.appendChild(neu('div', 'u-rand-ring')).appendChild(neu('div', 'u-rand-farbe'));
      (wohin || doc.body).appendChild(licht); lichtSeit = Date.now();
    } else if (licht) {
      clearTimeout(lichtAus);
      lichtAus = setTimeout(function () {
        var l = licht; licht = null; if (!l) return;
        l.classList.add('u-weg'); setTimeout(function () { l.remove(); }, 450);
      }, Math.max(0, 900 - (Date.now() - lichtSeit)));
    }
  }

  // 2 Bewegung im Bogen: Kopie eines Elements (oder ein Zeichen) fliegt von einer Stelle zur anderen
  function bogen(was, von, nach, fertig) {
    var a = rechteck(von), b = rechteck(nach);
    if (ruhig() || !a || !b || !a.width) { if (fertig) fertig(); return; }
    var g;
    if (typeof was === 'string') { g = neu('div', 'u-flug u-flug-zeichen'); g.textContent = was; }
    else { g = neu('div', 'u-flug'); var k = was.cloneNode(true); k.removeAttribute('id'); k.style.width = a.width + 'px'; k.style.height = a.height + 'px'; k.style.margin = '0'; g.appendChild(k); }
    g.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(g);
    var s = mitte(a), z = mitte(b), hoch = Math.min(170, 60 + Math.abs(z.x - s.x) * 0.25 + Math.abs(z.y - s.y) * 0.18), dauer = 620, t0 = null, zu = false;
    function stelle(t) {
      var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      g.style.transform = 'translate(' + (s.x + (z.x - s.x) * e) + 'px,' + (s.y + (z.y - s.y) * e - 4 * hoch * e * (1 - e)) + 'px) translate(-50%,-50%) scale(' + (1 - 0.65 * e) + ')';
      g.style.opacity = String(t < 0.8 ? 1 : (1 - t) * 5);
    }
    function ende() { if (zu) return; zu = true; g.remove(); if (fertig) fertig(); }
    stelle(0);
    w.requestAnimationFrame(function schritt(jetzt) {
      if (zu) return;
      if (t0 === null) t0 = jetzt;
      var t = Math.min(1, (jetzt - t0) / dauer);
      stelle(t);
      if (t < 1) w.requestAnimationFrame(schritt); else ende();
    });
    setTimeout(ende, dauer + 400);   // falls die App gerade im Hintergrund ist
  }

  /* Spielt eine Bewegung bis zum Ende und beginnt bei erneutem Tippen von vorn. Kein Abbruch nach fester Zeit:
     Zeichnet der Browser spät, wäre die Bewegung sonst vorbei, bevor sie zu sehen war. */
  function spiele(el, bilder, wie) {
    if (!el.animate) return;
    if (el.uSpiel) el.uSpiel.cancel();
    var a = el.uSpiel = el.animate(bilder, wie);
    if (doc.timeline && doc.timeline.currentTime !== null) a.startTime = doc.timeline.currentTime;   // sofort los, nicht erst beim nächsten Bild
  }

  // 3 Stauchen und Dehnen: einmal federn. Beim Drücken genügt die Klasse u-druck.
  function federn(el) {
    if (ruhig()) return;
    spiele(el, [{ transform: 'none' }, { transform: 'scale(1.15, .8)', offset: .22 }, { transform: 'scale(.92, 1.12)', offset: .48 },
      { transform: 'scale(1.04, .96)', offset: .72 }, { transform: 'none' }], { duration: 650, easing: 'ease-out' });
  }

  /* Zeichen als Zierde: stehen nur in data-z, damit Vorlesen und Suchen den echten Text finden */
  function zeichen(z) { var i = neu('i', 'u-z'); i.setAttribute('data-z', z); return i; }
  function huelle(el, text, klasse) {
    el.textContent = '';
    var echt = neu('span', 'u-nur'), z = neu('span', klasse);
    echt.textContent = text; z.setAttribute('aria-hidden', 'true');
    el.appendChild(echt); el.appendChild(z);
    return z;
  }

  // 4 Wort verwandelt sich: gleiche Buchstaben rutschen, neue erscheinen, alte verschwinden
  function wort(el, text) {
    var alt = el.textContent;
    if (alt === text) return;
    var lauf = beginne(el);
    if (ruhig() || !alt || !el.offsetWidth || alt.length > 60 || text.length > 60) { el.textContent = text; return; }
    var h1 = huelle(el, alt, 'u-wort'), a = alt.split('').map(function (c) { return h1.appendChild(zeichen(c)); });
    var altR = a.map(function (x) { return x.getBoundingClientRect(); });
    var h2 = huelle(el, text, 'u-wort'), n = text.split('').map(function (c) { return h2.appendChild(zeichen(c)); });
    var basis = h2.getBoundingClientRect(), neuR = n.map(function (x) { return x.getBoundingClientRect(); });
    // längste gemeinsame Buchstabenfolge
    var L = [], i, j;
    for (i = alt.length; i >= 0; i--) { L[i] = []; for (j = text.length; j >= 0; j--) L[i][j] = i === alt.length || j === text.length ? 0 : alt[i] === text[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); }
    var paar = {}, bleibt = {}; i = 0; j = 0;
    while (i < alt.length && j < text.length) {
      if (alt[i] === text[j]) { paar[j] = i; bleibt[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    }
    n.forEach(function (x, k) {
      if (paar[k] === undefined) { x.classList.add('u-kommt'); return; }
      var r = altR[paar[k]]; x.style.transform = 'translate(' + (r.left - neuR[k].left) + 'px,' + (r.top - neuR[k].top) + 'px)';
    });
    altR.forEach(function (r, k) {
      if (bleibt[k]) return;
      var x = zeichen(alt[k]); x.classList.add('u-geht'); x.style.left = (r.left - basis.left) + 'px'; x.style.top = (r.top - basis.top) + 'px'; h2.appendChild(x);
    });
    void h2.offsetWidth; h2.classList.add('u-los');
    n.forEach(function (x) { x.style.transform = ''; });
    setTimeout(function () { if (el.uLauf === lauf) el.textContent = text; }, 480);
  }

  // 5 Nacheinander erscheinen
  function nacheinander(liste, abstand) {
    if (ruhig()) return;
    var l = Array.prototype.slice.call(liste).slice(0, 60);
    l.forEach(function (x, i) {
      spiele(x, [{ opacity: 0, transform: 'translateY(26px) scale(.86)' }, { opacity: 1, transform: 'none' }],
        { duration: 420, delay: Math.min(i, 15) * (abstand || 40), easing: 'cubic-bezier(.2, 1.2, .4, 1)', fill: 'backwards' });
    });
  }

  // 6 Dschinn (angenähert): Eine Kopie wird schmal und verschwindet im Ziel. Das echte Fenster ist sofort zu.
  function dschinn(quelle, ziel, wirt) {
    var a = rechteck(quelle), b = rechteck(ziel);
    if (ruhig() || !quelle.animate || !sichtbar(a) || !sichtbar(b)) return false;
    var g = quelle.cloneNode(true), s = g.style, oben = quelle.scrollTop;
    // Kennungen bleiben, damit die Gestaltung stimmt: Die Kopie steht hinten im Dokument, gefunden wird immer das Original
    g.setAttribute('aria-hidden', 'true'); g.setAttribute('inert', ''); g.classList.add('u-geist');
    // Die Kopie darf nie als offenes Fenster gelten und keine Auswahlknöpfe des Originals umschalten
    s.setProperty('display', w.getComputedStyle(quelle).display, 'important'); g.removeAttribute('open');
    Array.prototype.forEach.call(g.querySelectorAll('[name]'), function (x) { x.removeAttribute('name'); });
    s.left = a.left + 'px'; s.top = a.top + 'px'; s.width = a.width + 'px'; s.height = a.height + 'px';
    (wirt || doc.body).appendChild(g); g.scrollTop = oben;   // wirt: anderer Halter, falls die Gestaltung daran hängt
    var m = mitte(b), x = Math.max(4, Math.min(96, (m.x - a.left) / a.width * 100)), unten = m.y > a.top + a.height / 2;
    function form(o1, o2, u1, u2) { return 'polygon(' + o1 + '% 0%,' + o2 + '% 0%,' + u2 + '% 100%,' + u1 + '% 100%)'; }
    var eng = unten ? form(6, 94, x - 6, x + 6) : form(x - 6, x + 6, 6, 94), k = Math.max(0.04, b.width / a.width);
    s.transformOrigin = x + '% ' + (unten ? 100 : 0) + '%';
    var dx = m.x - (a.left + a.width * x / 100), dy = m.y - (unten ? a.bottom : a.top);
    var lauf = g.animate([
      { transform: 'none', clipPath: form(0, 100, 0, 100), webkitClipPath: form(0, 100, 0, 100), opacity: 1 },
      { transform: 'translate(' + dx * 0.35 + 'px,' + dy * 0.35 + 'px) scale(.92,.8)', clipPath: eng, webkitClipPath: eng, opacity: 1, offset: 0.45 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ',.02)', clipPath: eng, webkitClipPath: eng, opacity: 0.2 }
    ], { duration: 430, easing: 'cubic-bezier(.45,0,.6,1)', fill: 'forwards' });
    function weg() { g.remove(); }
    lauf.onfinish = weg; setTimeout(weg, 800);
    return true;
  }
  /** Fenster (<dialog>) beim Schließen ins Ziel saugen, egal ob Knopf, Tipp daneben oder Esc. ziel() liefert das Element. */
  function dschinnFenster(dlg, ziel) {
    var zu = dlg.close;
    function los() { var z = dlg.open && ziel(); if (z) dschinn(dlg, z); }
    dlg.close = function (x) { los(); if (x === undefined) zu.call(dlg); else zu.call(dlg, x); };
    dlg.addEventListener('cancel', function (e) { if (e.target === dlg) los(); });
  }

  // 7 Symbolwechsel mit Unschärfe: neues Symbol (Element) ersetzt den Inhalt des Halters
  function symbol(halter, neues) {
    var alt = halter.firstElementChild;
    if (ruhig() || !alt) { halter.textContent = ''; halter.appendChild(neues); return; }
    Array.prototype.slice.call(halter.children, 1).forEach(function (x) { x.remove(); });
    halter.classList.add('u-symbol'); alt.classList.add('u-symbol-alt'); neues.classList.add('u-symbol-neu'); halter.appendChild(neues);
    setTimeout(function () { alt.remove(); neues.classList.remove('u-symbol-neu'); }, 360);
  }

  // 8 Zählwerk: geänderte Ziffern rollen, alles andere bleibt stehen
  function zaehle(el, nach, von) {
    nach = String(nach);
    if (von === undefined) { von = el.textContent; if (von === nach) return; }   // steht schon da oder rollt gerade dorthin
    von = String(von);
    var lauf = beginne(el);
    if (ruhig() || von === nach || !/\d/.test(von) || !el.offsetWidth) { el.textContent = nach; return; }
    var h = huelle(el, nach, 'u-zaehl'), rauf = parseFloat(nach.replace(/[^\d]/g, '')) >= parseFloat(von.replace(/[^\d]/g, '')), streifen = [];
    nach.split('').forEach(function (z, i) {
      var a = von[von.length - nach.length + i];
      if (!/\d/.test(z) || a === z) { h.appendChild(zeichen(z)); return; }
      if (!/\d/.test(a || '')) a = '0';
      var zelle = h.appendChild(neu('span', 'u-zelle')), st = zelle.appendChild(neu('span', 'u-streifen')), folge = [+a];
      while (folge[folge.length - 1] !== +z) folge.push((folge[folge.length - 1] + (rauf ? 1 : 9)) % 10);
      if (!rauf) folge.reverse();   // abwärts: Streifen läuft nach unten
      folge.forEach(function (d) { st.appendChild(zeichen(String(d))); });
      streifen.push({ st: st, zelle: zelle, n: folge.length, i: streifen.length });
    });
    streifen.forEach(function (s) {
      s.zelle.style.height = s.st.offsetHeight / s.n + 'px';
      var weit = 'translateY(' + -(s.n - 1) / s.n * 100 + '%)';
      s.st.style.transform = rauf ? 'none' : weit; void s.st.offsetWidth;
      s.st.classList.add('u-rollt'); s.st.style.transitionDelay = s.st.style.animationDelay = s.i * 60 + 'ms';
      s.st.style.transform = rauf ? weit : 'none';
    });
    setTimeout(function () { if (el.uLauf === lauf) el.textContent = nach; }, 650 + streifen.length * 60);
  }

  // 9 Lupe wird Suchfeld: hüllt ein vorhandenes Eingabefeld ein. Leer verlassen = wieder zur Lupe.
  function suchfeld(feld, name, gemerkt) {
    var h = neu('div', 'u-suche'), k = neu('button', 'u-lupe'); k.type = 'button';
    k.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/></svg>';
    if (feld.parentNode) feld.parentNode.insertBefore(h, feld);
    h.appendChild(k); h.appendChild(feld);
    function stelle(an) {
      h.classList.toggle('offen', an); k.setAttribute('aria-expanded', String(an)); k.setAttribute('aria-label', name || 'Suchen');
      if (gemerkt) gemerkt(an);
    }
    stelle(!!feld.value);
    k.addEventListener('click', function () { stelle(true); feld.focus(); });
    feld.addEventListener('blur', function () { setTimeout(function () { if (h.parentNode && !feld.value && doc.activeElement !== feld) stelle(false); }, 120); });
    h.oeffne = function () { stelle(true); };
    return h;
  }

  // 10 Ring wird Häkchen: art 'laeuft' (dreht), 'fertig' (schließt sich, Haken zeichnet sich) oder 'still' (steht fertig da)
  function ringHtml(art) {
    return '<svg class="u-ring ' + (art || 'laeuft') + '" viewBox="0 0 24 24" aria-hidden="true"><circle class="u-bahn" cx="12" cy="12" r="9"/><circle class="u-bogen" cx="12" cy="12" r="9"/><path class="u-haken" d="M7.6 12.4l3.1 3.1 5.9-6.6"/></svg>';
  }
  function ring(art) { var d = neu('div'); d.innerHTML = ringHtml(art); return d.firstChild; }

  // iPhone: Ohne diesen Zuhörer reagiert :active in Safari nicht auf den Finger
  if (doc.addEventListener) doc.addEventListener('touchstart', function () {}, { passive: true });

  w.Uebergang = { ruhig: ruhig, rand: rand, bogen: bogen, federn: federn, wort: wort, nacheinander: nacheinander, dschinn: dschinn, dschinnFenster: dschinnFenster,
    symbol: symbol, zaehle: zaehle, suchfeld: suchfeld, ring: ring, ringHtml: ringHtml };
})(window);
