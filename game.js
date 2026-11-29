// Who Wants to Win a Lot of Gelt? — one projected screen, run by the host.
// Teams take turns; each correct answer is worth 100,000; first to 1,000,000 wins.
// The whole game lives in `st` and is saved in this browser, so a refresh never loses it.
(function () {
  "use strict";
  const S = window.GeltSound;
  const GOAL = 1000000, VALUE = 100000, LIFELINE_SECONDS = 30;
  const SAVE_KEY = "gelt-game-v1";
  const LETTERS = ["A", "B", "C", "D"];
  const LIFELINES = [
    { id: "fifty", label: "50:50", icon: "½", name: "50:50" },
    { id: "klass", label: "Ask the class", icon: "✋", name: "Ask the class" },
    { id: "teacher", label: "Call the teacher", icon: "📞", name: "Call the teacher" }
  ];

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => n.toLocaleString("en-US");
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  let st = load();
  let shown = [];          // scores currently on screen (for the count-up)
  let lockTimer = null, overlayTimer = null;

  function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(st)); } catch (e) {} }

  let toastTimer = null;
  function toast(text, bad) {
    const el = $("toast");
    el.textContent = text;
    el.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = "toast"; }, 4000);
  }

  // ---------- setup ----------

  // "question | correct | wrong | wrong | wrong" per line.
  function parseBank(text) {
    const out = [];
    text.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line) return;
      const parts = line.split("|").map((p) => p.trim());
      if (parts.length !== 5 || parts.some((p) => !p)) {
        throw new Error(`Line ${i + 1} needs 5 parts: question | correct | wrong | wrong | wrong`);
      }
      const answers = parts.slice(1);
      if (new Set(answers.map((a) => a.toLowerCase())).size < 4) throw new Error(`Line ${i + 1} has the same answer twice`);
      out.push({ q: parts[0], correct: parts[1], wrong: parts.slice(2) });
    });
    if (!out.length) throw new Error("Add at least one question");
    return out;
  }
  function countBank() {
    try { const n = parseBank($("bank").value).length; $("bankCount").textContent = `${n} question${n === 1 ? "" : "s"}`; }
    catch (e) { $("bankCount").textContent = e.message; }
  }

  function showSetup() {
    clearTimers();
    S.setMode("off");
    $("setup").hidden = false;
    $("game").hidden = true;
    const prev = st && st.setup;
    $("name0").value = prev ? prev.names[0] : "";
    $("name1").value = prev ? prev.names[1] || "" : "";
    $("bank").value = prev ? prev.bank : window.GELT_DEFAULT_QUESTIONS.trim();
    $("shuffle").checked = prev ? prev.shuffle : true;
    countBank();
  }
  $("bank").addEventListener("input", countBank);
  $("resetBank").addEventListener("click", () => {
    if ($("bank").value.trim() && !confirm("Replace the questions with the 30 Chanukah questions?")) return;
    $("bank").value = window.GELT_DEFAULT_QUESTIONS.trim();
    countBank();
  });
  $("setupForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const names = [$("name0").value.trim(), $("name1").value.trim()].filter(Boolean);
    try { start({ names, bank: $("bank").value, shuffle: $("shuffle").checked }); }
    catch (err) { toast(err.message, true); }
  });

  function start(setup) {
    const bank = parseBank(setup.bank);
    // Shuffle each question's answers once, so A–D stay put for the whole game (and across refreshes).
    let questions = bank.map((b) => {
      const answers = shuffle([b.correct].concat(b.wrong));
      return { q: b.q, answers, correct: answers.indexOf(b.correct) };
    });
    if (setup.shuffle) questions = shuffle(questions);
    st = {
      setup,
      teams: setup.names.map((name) => ({ name, score: 0, lifelines: { fifty: true, klass: true, teacher: true } })),
      questions,
      qi: 0,               // which question we're on
      turn: 0,             // whose turn (team index)
      phase: "question",   // question → locked → result → … → over
      selected: null,
      gone: [],            // answers removed by 50:50
      overlay: null,       // { kind, end } while Ask the class / Call the teacher runs
      result: null
    };
    shown = st.teams.map(() => 0);
    save();
    $("setup").hidden = true;
    $("game").hidden = false;
    render();
  }

  // ---------- game flow ----------

  const team = () => st.teams[st.turn];
  const question = () => st.questions[st.qi];

  function select(i) {
    if (st.phase !== "question" || st.gone.includes(i)) return;
    st.selected = i;
    S.select();
    save(); render();
  }

  // "Final answer": a short drumroll, then the reveal.
  function lockIn() {
    if (st.phase !== "question" || st.selected == null) return;
    st.phase = "locked";
    st.overlay = null;
    save(); render();
    S.lock();
    S.drumroll(2.3);
    lockTimer = setTimeout(resolve, 2600);
  }
  function resolve() {
    clearTimeout(lockTimer);
    const right = st.selected === question().correct;
    if (right) team().score += VALUE;
    st.result = { right };
    st.phase = "result";
    save(); render();
    right ? S.correct() : S.wrong();
  }

  function next() {
    if (st.phase !== "result") return;
    const someoneWon = st.teams.some((t) => t.score >= GOAL);
    if (someoneWon || st.qi + 1 >= st.questions.length) { st.phase = "over"; save(); render(); S.fanfare(); return; }
    st.qi++;
    st.turn = (st.turn + 1) % st.teams.length;
    Object.assign(st, { phase: "question", selected: null, gone: [], result: null, overlay: null });
    save(); render();
  }

  function useLifeline(id) {
    const t = team();
    if (st.phase !== "question" || !t.lifelines[id]) return;
    t.lifelines[id] = false;
    S.lifeline();
    if (id === "fifty") {
      // Remove two wrong answers at random.
      const q = question();
      const wrong = shuffle([0, 1, 2, 3].filter((i) => i !== q.correct));
      st.gone = wrong.slice(0, 2);
      if (st.gone.includes(st.selected)) st.selected = null;
    } else {
      st.overlay = { kind: id, end: Date.now() + LIFELINE_SECONDS * 1000 };
    }
    save(); render();
  }
  function closeOverlay() { st.overlay = null; save(); render(); }

  function clearTimers() { clearTimeout(lockTimer); clearInterval(overlayTimer); overlayTimer = null; }

  // ---------- rendering ----------

  function render() {
    if (!st) return showSetup();
    $("game").classList.toggle("solo", st.teams.length === 1);
    st.teams.forEach((t, i) => renderTeam(i));
    $("team1").hidden = st.teams.length === 1;
    renderCenter();
    renderOverlay();
    S.setMode(st.phase === "question" ? "think" : "off");
  }

  // Team panel: name, score, a stack of 10 gelt coins (one per correct answer) and their lifelines.
  function renderTeam(i) {
    const t = st.teams[i], el = $("team" + i);
    const active = st.turn === i && st.phase !== "over";
    const coins = Math.min(10, Math.floor(t.score / VALUE));
    const justEarned = st.phase === "result" && st.result.right && st.turn === i;
    el.className = "team" + (active ? " active" : "");
    el.innerHTML = `
      ${active ? '<div class="turn-tag">Your turn</div>' : '<div class="turn-tag ghost">&nbsp;</div>'}
      <div class="team-name">${esc(t.name)}</div>
      <div class="team-score" data-score="${i}">${money(shown[i] != null ? shown[i] : t.score)}</div>
      <div class="coin-stack" aria-label="${coins} of 10 correct">
        ${Array.from({ length: 10 }, (_, k) => {
          const n = 9 - k; // top of the stack first
          return `<span class="coin ${n < coins ? "on" : ""} ${justEarned && n === coins - 1 ? "drop" : ""}">G</span>`;
        }).join("")}
      </div>
      <div class="goal">of ${money(GOAL)}</div>
      <div class="lifelines">
        ${LIFELINES.map((l) => `<span class="ll ${t.lifelines[l.id] ? "" : "used"}" title="${l.name}${t.lifelines[l.id] ? "" : " (used)"}">
          <span class="ll-icon">${l.icon}</span><span class="ll-name">${l.label}</span></span>`).join("")}
      </div>`;
    countUp(i, t.score);
  }

  function countUp(i, target) {
    const from = shown[i] != null ? shown[i] : target;
    if (from === target) { shown[i] = target; return; }
    const start = performance.now();
    (function frame() {
      const k = Math.min(1, (performance.now() - start) / 900);
      shown[i] = Math.round(from + (target - from) * k);
      const el = document.querySelector(`[data-score="${i}"]`);
      if (el) el.textContent = money(shown[i]);
      if (k < 1) requestAnimationFrame(frame);
    })();
  }

  function renderCenter() {
    const c = $("center");
    if (st.phase === "over") return renderWinner(c);
    const q = question(), t = team();
    const showTruth = st.phase === "result";
    const answers = q.answers.map((a, i) => {
      const cls = ["answer"];
      if (st.gone.includes(i)) cls.push("gone");
      if (i === st.selected) cls.push(st.phase === "locked" ? "locked" : "selected");
      if (showTruth && i === q.correct) cls.push("correct");
      if (showTruth && i === st.selected && i !== q.correct) cls.push("wrong");
      return `<button type="button" class="${cls.join(" ")}" data-ans="${i}" ${st.phase !== "question" || st.gone.includes(i) ? "disabled" : ""}>
        <span class="letter">${LETTERS[i]}</span><span class="text">${esc(a)}</span></button>`;
    }).join("");

    let actions = "";
    if (st.phase === "question") {
      actions = `<div class="lifeline-bar">${LIFELINES.map((l) =>
          `<button type="button" class="ll-btn" data-ll="${l.id}" ${t.lifelines[l.id] ? "" : "disabled"}><span>${l.icon}</span>${l.label}</button>`).join("")}</div>
        <button type="button" class="btn gold xl" data-act="lock" ${st.selected == null ? "disabled" : ""}>Final answer</button>`;
    } else if (st.phase === "locked") {
      actions = '<div class="suspense">Final answer is locked in…</div>';
    } else if (st.phase === "result") {
      const won = t.score >= GOAL, out = st.qi + 1 >= st.questions.length;
      const nextLabel = won || out ? "See the winner" : `Next: ${esc(st.teams[(st.turn + 1) % st.teams.length].name)}`;
      actions = `<div class="verdict ${st.result.right ? "yes" : "no"}">${st.result.right
          ? `Correct! <b>+${money(VALUE)}</b>`
          : `Not this time. The answer was <b>${LETTERS[q.correct]}</b>.`}</div>
        <button type="button" class="btn gold xl" data-act="next">${nextLabel}</button>`;
    }

    c.innerHTML = `
      <div class="qhead">
        <span class="for">${esc(t.name)}</span>
        <span class="qnum">Question ${st.qi + 1} · worth ${money(VALUE)}</span>
      </div>
      <h1 class="question">${esc(q.q)}</h1>
      <div class="answers">${answers}</div>
      <div class="actions">${actions}</div>
      <div class="keys">Keys: A–D to pick · Enter for final answer / next</div>`;
  }

  function renderWinner(c) {
    const top = Math.max(...st.teams.map((t) => t.score));
    const winners = st.teams.filter((t) => t.score === top);
    const reached = top >= GOAL;
    const title = winners.length > 1 ? "It's a tie!" : esc(winners[0].name);
    const sub = winners.length > 1 ? `${winners.map((w) => esc(w.name)).join(" &amp; ")} share the gelt!`
      : reached ? "wins a lot of gelt!" : "has the most gelt!";
    c.innerHTML = `<div class="win">
        <div class="win-coins"><span class="coin on big">G</span></div>
        <div class="eyebrow">${reached ? "A million in gelt!" : "Out of questions"}</div>
        <h1 class="win-name">${title}</h1>
        <div class="win-sub">${sub}</div>
        <div class="final">${st.teams.map((t) => `<div class="final-row ${t.score === top ? "top" : ""}">
          <span>${esc(t.name)}</span><b>${money(t.score)}</b></div>`).join("")}</div>
        <div class="row center">
          <button type="button" class="btn gold xl" data-act="restart">Play again</button>
          <button type="button" class="btn ghost" data-act="setup">New game</button>
        </div>
      </div>`;
    coinRain();
  }

  // Ask the class / Call the teacher: a big 30-second timer over the question.
  function renderOverlay() {
    const o = st.overlay, el = $("overlay");
    clearInterval(overlayTimer); overlayTimer = null;
    if (!o) { el.hidden = true; return; }
    const isClass = o.kind === "klass";
    el.hidden = false;
    // The question and its answers stay on screen (minus any 50:50 removed) so everyone can follow along.
    const q = question();
    const answers = q.answers.map((a, i) => st.gone.includes(i) ? "" :
      `<div class="answer"><span class="letter">${LETTERS[i]}</span><span class="text">${esc(a)}</span></div>`).join("");
    el.innerHTML = `<div class="overlay-card">
        <div class="overlay-head">
          <span class="overlay-icon">${isClass ? "✋" : "📞"}</span>
          <div><h2>${isClass ? "Ask the class" : "Call the teacher"}</h2>
          <p>${isClass ? "Hands up for A, B, C or D!" : `${esc(team().name)}, you have 30 seconds.`}</p></div>
        </div>
        <div class="overlay-q">${esc(q.q)}</div>
        <div class="overlay-body">
          <div class="answers">${answers}</div>
          <div class="timer" id="lifeTimer"><span id="lifeNum"></span></div>
        </div>
        <button type="button" class="btn gold" data-act="closeOverlay">Back to the question</button>
      </div>`;
    let last = null;
    const tickFn = () => {
      const left = Math.max(0, o.end - Date.now()), sec = Math.ceil(left / 1000);
      const tm = $("lifeTimer");
      if (!tm) return;
      tm.style.setProperty("--p", (left / (LIFELINE_SECONDS * 1000)).toFixed(4));
      tm.classList.toggle("hot", sec <= 5);
      $("lifeNum").textContent = sec;
      if (sec !== last) { if (last != null && sec <= 5) S.tick(sec === 0); last = sec; }
      if (left <= 0) { clearInterval(overlayTimer); overlayTimer = null; }
    };
    tickFn();
    overlayTimer = setInterval(tickFn, 100);
  }

  function coinRain() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = document.createElement("div");
    box.className = "coin-rain";
    for (let i = 0; i < 70; i++) {
      const c = document.createElement("span");
      c.className = "coin on";
      c.textContent = "G";
      c.style.left = Math.random() * 100 + "vw";
      c.style.setProperty("--s", (0.5 + Math.random() * 0.9).toFixed(2));
      c.style.setProperty("--r", Math.round(Math.random() * 720 - 360) + "deg");
      c.style.animationDuration = (2.4 + Math.random() * 2.4).toFixed(2) + "s";
      c.style.animationDelay = (Math.random() * 1.5).toFixed(2) + "s";
      box.appendChild(c);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 6500);
  }

  // ---------- controls ----------

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ans], [data-ll], [data-act]");
    if (!b || b.disabled) return;
    if (b.dataset.ans != null) return select(Number(b.dataset.ans));
    if (b.dataset.ll) return useLifeline(b.dataset.ll);
    const act = b.dataset.act;
    if (act === "restart" || act === "setup") $("menu").open = false;
    if (act === "lock") lockIn();
    else if (act === "next") next();
    else if (act === "closeOverlay") closeOverlay();
    else if (act === "restart") {
      if (!st || !st.setup) return showSetup();
      if (st.phase !== "over" && !confirm("Start over with the same teams? Scores go back to 0.")) return;
      clearTimers(); start(st.setup);
    } else if (act === "setup") {
      if (st && st.phase !== "over" && !confirm("Leave this game and go to setup?")) return;
      showSetup();
    }
  });

  // Keyboard for the host: A–D or 1–4 pick, Enter = final answer / next, Esc closes a lifeline timer.
  document.addEventListener("keydown", (e) => {
    if (!st || !$("setup").hidden || e.target.closest("input, textarea")) return;
    const k = e.key.toLowerCase();
    if (st.overlay && k === "escape") return closeOverlay();
    const idx = { a: 0, b: 1, c: 2, d: 3, 1: 0, 2: 1, 3: 2, 4: 3 }[k];
    if (idx != null && st.phase === "question" && !st.overlay) return select(idx);
    if (k === "enter") {
      e.preventDefault();
      if (st.phase === "question" && !st.overlay) lockIn();
      else if (st.phase === "result") next();
    }
  });

  // Volume: the slider sets the song's volume (0 mutes everything); the speaker icon mutes and unmutes.
  const vol = $("musicVol"), volIcon = $("volIcon");
  let unmuteTo = S.musicVolume() || 0.7;
  function paintVol() {
    const v = S.musicVolume();
    vol.value = Math.round(v * 100);
    volIcon.textContent = v === 0 ? "🔇" : v < 0.34 ? "🔈" : v < 0.67 ? "🔉" : "🔊";
    volIcon.setAttribute("aria-label", v === 0 ? "Unmute" : "Mute");
  }
  vol.addEventListener("input", () => { S.setMusicVolume(vol.value / 100); if (vol.value > 0) unmuteTo = vol.value / 100; paintVol(); });
  volIcon.addEventListener("click", () => {
    S.unlock();
    S.setMusicVolume(S.musicVolume() ? 0 : unmuteTo);
    paintVol();
  });
  paintVol();

  // ---------- start ----------
  if (st && st.teams) {
    shown = st.teams.map((t) => t.score);
    $("setup").hidden = true;
    $("game").hidden = false;
    if (st.phase === "locked") resolve(); // refreshed during the drumroll: just show the result
    else render();
  } else {
    st = null;
    showSetup();
  }
})();
