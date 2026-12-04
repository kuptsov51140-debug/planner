'use strict';
const curSession = () => S.wo.sessions.find((s) => s.date === S.wo.sel);
const findEx = (id) => { const s = curSession(); return s && s.ex.find((e) => e.id === id); };
const isPool = (ex) => ex.kind === 'pool';
const poolSeconds = (value) => /^\d+:[0-5]\d$/.test(value || '') ? Number(value.split(':')[0]) * 60 + Number(value.split(':')[1]) : null;
const poolTime = (seconds) => { const rounded = Math.round(seconds); return Math.floor(rounded / 60) + ':' + pad(rounded % 60); };
function poolTotals(exercises) {
  const result = { seconds: 0, lanes: 0, timedSeconds: 0, timedLanes: 0, entries: 0 };
  exercises.forEach(ex => ex.sets.forEach(set => {
    const seconds = poolSeconds(set.time), lanes = Number(set.lanes);
    if (seconds > 0) { result.seconds += seconds; result.entries++; }
    if (ex.swim && Number.isInteger(lanes) && lanes > 0) {
      result.lanes += lanes;
      if (seconds > 0) { result.timedSeconds += seconds; result.timedLanes += lanes; }
    }
  }));
  return result;
}
function poolSummary(exercises, swim) {
  const totals = poolTotals(exercises);
  const mean = swim ? (totals.timedLanes ? poolTime(totals.timedSeconds / totals.timedLanes) : '—') : (totals.entries ? poolTime(totals.seconds / totals.entries) : '—');
  return { totals, mean };
}
function poolDayText(ex) {
  const { totals, mean } = poolSummary([ex], ex.swim);
  return poolTime(totals.seconds) + (ex.swim ? ' · дорожек: ' + totals.lanes + ' · среднее на дорожку: ' : ' · среднее: ') + mean;
}
function poolStatsHtml() {
  const groups = new Map();
  inPeriod().forEach(session => session.ex.filter(isPool).forEach(ex => {
    if (!groups.has(ex.name)) groups.set(ex.name, []);
    groups.get(ex.name).push(ex);
  }));
  if (!groups.size) return '<div class="sub">В этом периоде записей бассейна нет.</div>';
  const rows = [...groups].map(([name, exercises]) => {
    const swim = exercises[0].swim;
    const { totals, mean } = poolSummary(exercises, swim);
    return `<tr><th scope="row">${esc(name)}</th><td>${swim ? totals.lanes + ' дор.' : totals.entries + ' зап.'}</td><td>${poolTime(totals.seconds)}</td><td>${mean}<small>/${swim ? 'дорожку' : 'запись'}</small></td></tr>`;
  }).join('');
  return `<table class="pool-table"><thead><tr><th>Занятие</th><th>Всего</th><th>Время</th><th>Среднее</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function poolCardHtml(ex) {
  return `<div class="card" style="padding:20px 24px;gap:8px"><div class="eh row" style="justify-content:space-between"><h2>${esc(ex.name)}</h2><button class="txt" data-act="delex" data-id="${ex.id}">Убрать</button></div>
<div class="sub" style="margin:0" id="avg${ex.id}">${poolDayText(ex)}</div>
<div class="sets cap ${ex.swim ? '' : 'nw'}"><span>№</span><span>Время, мин:сек</span>${ex.swim ? '<span>Дорожки</span>' : ''}<span></span></div>
${ex.sets.map((set, index) => `<div class="sets ${ex.swim ? '' : 'nw'}"><span>${index + 1}</span><input type="text" inputmode="text" placeholder="02:30" value="${esc(set.time || '')}" data-chg="pooltime" data-id="${ex.id}" data-i="${index}" aria-label="${esc(ex.name)}, запись ${index + 1}: время в минутах и секундах">${ex.swim ? `<input type="number" min="1" step="1" value="${esc(set.lanes || '')}" data-chg="poollanes" data-id="${ex.id}" data-i="${index}" aria-label="${esc(ex.name)}, запись ${index + 1}: дорожки">` : ''}<button class="x" data-act="delset" data-id="${ex.id}" data-i="${index}" aria-label="Удалить запись ${index + 1}">&times;</button></div>`).join('')}
<div><button class="btn ghost" data-act="addset" data-id="${ex.id}">+ запись</button></div></div>`;
}

// Упражнение «с собственным весом»: вес не вводится, считаются только повторы.
// Старые записи без флага считаем такими, если во всех подходах вес указан как 0.
const isBw = (ex) => ex.bw === true || (ex.bw === undefined && ex.sets.length > 0 && ex.sets.every((s) => s.w !== '' && !(num(s.w) > 0)));

function avgOf(sets, bw) {
  let ws = 0, wn = 0, rs = 0, rn = 0;
  sets.forEach((st) => {
    const w = num(st.w), r = num(st.r);
    if (!bw && isFinite(w) && w > 0) { ws += w; wn++; }
    if (isFinite(r)) { rs += r; rn++; }
  });
  return { ws, wn, rs, rn };
}
const dayAvgText = (sets, bw) => { const a = avgOf(sets, bw); return a.rn ? (a.wn ? fmt1(a.ws / a.wn) + ' кг' : 'без веса') + ' × ' + fmt1(a.rs / a.rn) : '—'; };

const inPeriod = () => { const { from, to } = rangeOf(S.wo.range); return S.wo.sessions.filter((s) => s.date >= from && s.date <= to); };

function statsHtml() {
  const agg = {};
  inPeriod().forEach((ss) => ss.ex.filter(ex => !isPool(ex)).forEach((ex) => {
    const a = agg[ex.name] || (agg[ex.name] = { n: 0, ws: 0, wn: 0, rs: 0, rn: 0 });
    const v = avgOf(ex.sets, isBw(ex));
    a.ws += v.ws; a.wn += v.wn; a.rs += v.rs; a.rn += v.rn; a.n += v.rn;
  }));
  return Object.keys(agg).sort().map((k) => {
    const a = agg[k];
    return `<div class="st"><span>${esc(k)}</span><span style="color:var(--muted)">${a.n}</span><span style="font-weight:500">${a.wn ? fmt1(a.ws / a.wn) : a.n ? '<small>без веса</small>' : '—'}</span><span style="font-weight:500">${a.rn ? fmt1(a.rs / a.rn) : '—'}</span></div>`;
  }).join('') || '<div class="sub" style="margin:12px 0">В этом периоде тренировок нет.</div>';
}
function refreshStats() {
  const el = $('#stats'); if (el) el.innerHTML = statsHtml();
  const pool = $('#poolstats'); if (pool) pool.innerHTML = poolStatsHtml();
  const s = curSession();
  if (s) s.ex.forEach((ex) => { const e = $('#avg' + ex.id); if (e) e.textContent = isPool(ex) ? poolDayText(ex) : dayAvgText(ex.sets, isBw(ex)); });
}

VIEW.wo = function () {
  const W = S.wo, cur = curSession() || { ex: [] };
  const chips = W.sessions.slice().sort((a, b) => a.date < b.date ? -1 : 1).map((s) => `<button class="pill ${s.date === W.sel ? 'on' : ''}" data-act="wsel" data-v="${s.date}" aria-pressed="${s.date === W.sel}">${dlabel(s.date)}</button>`).join('');
  const blocks = cur.ex.map((ex) => isPool(ex) ? poolCardHtml(ex) : `<div class="card" style="padding:20px 24px;gap:8px">
<div class="eh" style="display:flex;justify-content:space-between;align-items:center;gap:8px 16px"><h2 style="font-size:22px">${esc(ex.name)}</h2>
<div class="row" style="gap:16px"><span style="font-size:13px;color:var(--muted)">за день: <span class="mono" style="color:var(--ink)" id="avg${ex.id}">${dayAvgText(ex.sets, isBw(ex))}</span></span><label class="bwl"><input type="checkbox" ${isBw(ex) ? 'checked' : ''} data-act="togbw" data-id="${ex.id}">С собственным весом</label><button class="txt" data-act="delex" data-id="${ex.id}">Убрать</button></div></div>
<div class="sets cap ${isBw(ex) ? 'nw' : ''}" style="border-bottom:1px solid var(--line);padding-bottom:6px"><span>№</span>${isBw(ex) ? '' : '<span>Вес, кг</span>'}<span>Повторы</span><span></span></div>
${ex.sets.map((st, i) => `<div class="sets ${isBw(ex) ? 'nw' : ''}"><span class="mono" style="color:var(--muted)">${i + 1}</span>
${isBw(ex) ? '' : `<input type="text" inputmode="decimal" value="${esc(st.w)}" data-chg="setw" data-id="${ex.id}" data-i="${i}" aria-label="${esc(ex.name)}, подход ${i + 1}: вес, кг">`}
<input type="text" inputmode="numeric" value="${esc(st.r)}" data-chg="setr" data-id="${ex.id}" data-i="${i}" aria-label="${esc(ex.name)}, подход ${i + 1}: повторы">
<button class="x" data-act="delset" data-id="${ex.id}" data-i="${i}" aria-label="Удалить подход ${i + 1}">&times;</button></div>`).join('')}
<div><button class="btn ghost" style="border-style:dashed;border-color:var(--green);color:var(--green)" data-act="addset" data-id="${ex.id}">+ подход</button></div></div>`).join('');
  return `<header><h1>Тренировки</h1><div class="sub">Выберите дату, впишите вес и повторения по подходам — средние справа пересчитаются. Тексты полей сохраняются при выходе из поля (Tab или Enter).</div></header>
<div class="two"><section style="display:flex;flex-direction:column;gap:20px">
<div class="row" style="justify-content:space-between"><div class="row">${chips}</div>
<form class="row" data-sub="addsess" style="flex-wrap:nowrap"><input type="date" name="d" aria-label="Дата новой тренировки"><button class="btn ghost" type="submit">Новая тренировка</button></form></div>
${curSession() ? `<div class="row" style="justify-content:space-between"><span class="sub" style="margin:0">${dlabel(W.sel)} · упражнений: ${cur.ex.length}</span><button class="txt danger" data-act="delsess">Удалить тренировку</button></div>` : ''}
${cur.ex.length ? blocks : '<div style="padding:28px;border:1px dashed var(--dash2);border-radius:8px;color:var(--muted)">В этот день упражнений пока нет — добавьте первое ниже.</div>'}
<form data-sub="addex" class="card" style="flex-direction:row;align-items:flex-end;padding:20px 24px"><label class="cap" style="flex:1;display:flex;flex-direction:column;gap:6px">Упражнение из списка<select name="e" style="text-transform:none;letter-spacing:0">${exOptionsHtml(W.pick)}</select></label><button class="btn" type="submit">Добавить упражнение</button></form>
<form data-sub="addcustom" class="card" style="flex-direction:row;align-items:flex-end;padding:20px 24px"><label class="cap" style="flex:1;display:flex;flex-direction:column;gap:6px">Нет в списке? Своё упражнение<input type="text" name="n" placeholder="Название" style="text-transform:none;letter-spacing:0"></label><label class="cap" style="display:flex;flex-direction:column;gap:6px">Категория${exCatSelectHtml()}</label><div class="row" style="flex-wrap:nowrap"><button class="btn ghost" type="submit">Добавить своё</button><button class="btn ghost" type="button" data-act="exedit" aria-expanded="${exEdit}" style="display:inline-flex;align-items:center;gap:8px"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>${exEdit ? 'Закрыть список' : 'Список'}</button></div></form>
${exEditHtml()}
</section>
<aside class="card"><div><h2>Средние показатели</h2></div>${periodHtml('wo')}<div class="kpi"><div><span class="cap">Тренировок</span><b>${inPeriod().filter((s) => s.ex.length).length}</b></div><div><span class="cap">Упражнений</span><b>${new Set(inPeriod().flatMap((s) => s.ex.map((e) => e.name))).size}</b></div></div>
<div class="st cap" style="min-height:0;padding-bottom:6px;border-bottom:1px solid var(--line)"><span>Упражнение</span><span>Подх.</span><span>Ср. вес</span><span>Ср. повт.</span></div>
<div id="stats">${statsHtml()}</div><div style="font-size:12px;color:var(--muted);line-height:1.5">Средний вес считается только по подходам с весом. У упражнений с отметкой «С собственным весом» вес не вводится, там показано «без веса».</div><h2 style="font-size:20px">Бассейн</h2><div id="poolstats">${poolStatsHtml()}</div><div class="sub" style="margin:0">Время — минуты:секунды. Среднее на дорожку учитывает записи, где заполнены и время, и дорожки. Для бани, хамама и отдыха — среднее за запись. Период общий с таблицей выше.</div></aside></div>`;
};

ACT.wsel = (t) => { S.wo.sel = t.dataset.v; };
ACT.togbw = (t) => {
  const e = findEx(+t.dataset.id); if (!e) return;
  e.bw = !isBw(e);
  (S.wo.bwdef = S.wo.bwdef || {})[e.name] = e.bw;  // запоминаем выбор для этого упражнения
};
ACT.delsess = () => {
  const s = curSession(); if (!s) return;
  if (s.ex.length && !confirm('Удалить тренировку за ' + dlabel(s.date) + ' вместе с ' + s.ex.length + ' упр.?')) return;
  S.wo.sessions = S.wo.sessions.filter((x) => x !== s);
  const left = S.wo.sessions.map((x) => x.date).sort();
  S.wo.sel = left.length ? left[left.length - 1] : TODAY;
};
ACT.delex = (t) => { const s = curSession(); s.ex = s.ex.filter((e) => e.id !== +t.dataset.id); };
ACT.delset = (t) => { findEx(+t.dataset.id).sets.splice(+t.dataset.i, 1); };
ACT.addset = (t) => { const e = findEx(+t.dataset.id), l = e.sets[e.sets.length - 1] || { w: '', r: '' }; e.sets.push(isPool(e) ? { time: '', lanes: '' } : { w: l.w, r: l.r }); };
CHG.pooltime = (t) => {
  const value = t.value.trim();
  if (value && !(poolSeconds(value) > 0)) { t.setCustomValidity('Введите время в формате мин:сек, например 02:30.'); t.reportValidity(); return 'keep'; }
  t.setCustomValidity('');
  findEx(+t.dataset.id).sets[+t.dataset.i].time = value;
  refreshStats(); return 'keep';
};
CHG.poollanes = (t) => {
  const lanes = Number(t.value);
  if (t.value && (!Number.isInteger(lanes) || lanes < 1)) { t.setCustomValidity('Укажите целое количество дорожек больше нуля.'); t.reportValidity(); return 'keep'; }
  t.setCustomValidity('');
  findEx(+t.dataset.id).sets[+t.dataset.i].lanes = t.value;
  refreshStats(); return 'keep';
};
CHG.setw = (t) => { findEx(+t.dataset.id).sets[+t.dataset.i].w = t.value; refreshStats(); return 'keep'; };
CHG.setr = (t) => { findEx(+t.dataset.id).sets[+t.dataset.i].r = t.value; refreshStats(); return 'keep'; };
SUB.addsess = (f) => {
  const d = f.d.value; if (!d) return;
  if (!S.wo.sessions.some((s) => s.date === d)) S.wo.sessions.push({ date: d, ex: [] });
  S.wo.sel = d;
};
SUB.addcustom = (f) => {
  const n = f.n.value.trim(); if (!n) return;
  if (!EX_BUILTIN.has(n)) exSetOwn(n, f.c.value);
  if (S.wo.hidden) S.wo.hidden = S.wo.hidden.filter((h) => h !== n);
  S.wo.pick = n;
  const s = curSession(); if (s) s.ex.push(newEx(n));
};
SUB.addex = (f) => { S.wo.pick = f.e.value; const s = curSession(); if (s) s.ex.push(newEx(f.e.value)); };
