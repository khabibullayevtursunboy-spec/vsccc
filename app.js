const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const KEY = "oila_budjet_state_v1";
const MONTHS = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const EXP_CATS = ["Oziq-ovqat", "Kommunal", "Transport", "Mobil aloqa", "Elektr toki", "Kiyim", "Sog'liq", "Boshqa"];
const IN_CATS = ["Daromad", "Qo'shimcha daromad", "Bonus", "Boshqa"];
const OPERATORS = ["UCELL", "UZTELECOM", "BEELINE", "HUMANS", "OQ"];
const FINANCE_RE = /(pul|moliya|budjet|byudjet|daromad|xarajat|teja|maqsad|karta|naqt|hisobot|diagramma|balans|summa|uzs|so'm|som|to'lov|tolov|tok|elektr|aloqa|operator|kredit|qarz|jamg'ar|jamgar|o'sish|osish|pasayish|tahlil|qancha|necha|iqtisod|narx|xarid|invest|finans|money|budget|finance|chek|hisob)/i;

let state = loadState();
let activeTab = "home";
let historyTab = "transfers";
let chartPeriod = "month";
let cardType = "card";
let deferredPrompt = null;

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function fmt(n) {
  return new Intl.NumberFormat("uz-UZ").format(Math.round(n || 0));
}

function dayKey(d = new Date()) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

function seedState() {
  const transactions = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 12, 10, 0);
    const iso = d.toISOString();
    if (i === 5) transactions.push({ id: uid(), type: "in", title: "Boshlang'ich balans", amount: 8500000, category: "Daromad", date: iso });
    transactions.push({ id: uid(), type: "in", title: "Oila daromadi", amount: 6500000 + (5 - i) * 250000, category: "Daromad", date: iso });
    if (i % 2 === 0) transactions.push({ id: uid(), type: "in", title: "Qo'shimcha daromad", amount: 900000 + i * 50000, category: "Qo'shimcha daromad", date: iso });
    transactions.push({ id: uid(), type: "out", title: "Oziq-ovqat xaridlari", amount: 1350000 + i * 60000, category: "Oziq-ovqat", date: iso });
    transactions.push({ id: uid(), type: "out", title: "Kommunal to'lov", amount: 420000 + i * 15000, category: "Kommunal", date: iso });
    transactions.push({ id: uid(), type: "out", title: "Transport", amount: 290000 + i * 10000, category: "Transport", date: iso });
    if (i === 0) {
      transactions.push({ id: uid(), type: "out", title: "Mobil aloqa", amount: 180000, category: "Mobil aloqa", date: iso });
      transactions.push({ id: uid(), type: "out", title: "Elektr toki", amount: 260000, category: "Elektr toki", date: iso });
    }
  }
  const balance = transactions.reduce((s, t) => s + (t.type === "in" ? t.amount : -t.amount), 0);
  const mainCard = Math.round(balance * 0.72);
  return {
    balance,
    transactions,
    goals: [{ id: uid(), title: "Yangi uy jihozlari", target: 15000000, saved: 2500000, date: new Date().toISOString() }],
    cards: [
      { id: uid(), holder: "Abror Jamolov", name: "Asosiy karta", amount: mainCard, cash: false, date: new Date().toISOString() },
      { id: uid(), holder: "Abror Jamolov", name: "Naqt pul", amount: balance - mainCard, cash: true, date: new Date().toISOString() }
    ],
    settings: { theme: "light", font: "normal", notifications: false, groqKey: "", model: "llama-3.1-8b-instant" },
    loggedIn: false,
    lastReports: { morning: "", evening: "" },
    chat: []
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const base = seedState();
      return {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
        lastReports: { ...base.lastReports, ...(parsed.lastReports || {}) },
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : base.transactions,
        goals: Array.isArray(parsed.goals) ? parsed.goals : base.goals,
        cards: Array.isArray(parsed.cards) ? parsed.cards : base.cards,
        chat: Array.isArray(parsed.chat) ? parsed.chat : []
      };
    }
  } catch (e) {}
  const s = seedState();
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function addTransaction(type, title, amount, category, extra = {}) {
  state.transactions.push({ id: uid(), type, title, amount, category, date: new Date().toISOString(), ...extra });
  if (type === "in") state.balance += amount;
  else state.balance = Math.max(0, state.balance - amount);
  save();
  renderAll();
}

function openModal(html) {
  $("#modal-card").innerHTML = html;
  $("#modal-overlay").classList.remove("hidden");
  $$("#modal-card [data-close]").forEach((b) => b.addEventListener("click", closeModal));
}

function closeModal() {
  $("#modal-overlay").classList.add("hidden");
}

$("#modal-overlay").addEventListener("click", (e) => {
  if (e.target.id === "modal-overlay") closeModal();
});

function modalHead(title) {
  return `<div class="modal-head"><h3>${esc(title)}</h3><button class="modal-close" type="button" data-close><svg class="ico"><use href="#i-close"/></svg></button></div>`;
}

function renderAll() {
  $("#home-balance").textContent = fmt(state.balance);
  const totals = periodTotals("all");
  $("#stat-income").textContent = fmt(totals.in);
  $("#stat-expense").textContent = fmt(totals.out);
  renderGoals();
  renderHistory();
  renderChart();
  renderCards();
  renderAiStatus();
}

/* ---------- AUTH & SPLASH ---------- */
function applySettings() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.dataset.font = state.settings.font;
  const dark = state.settings.theme === "dark";
  $("#theme-label").textContent = dark ? "Tungi" : "Kunduzgi";
  $("#theme-toggle").setAttribute("aria-checked", dark ? "true" : "false");
  $$("[data-theme-set]").forEach((b) => b.classList.toggle("active", b.dataset.themeSet === state.settings.theme));
  $("#theme-quick use").setAttribute("href", dark ? "#i-moon" : "#i-sun");
  const labels = ["Kichik", "Oddiy", "Katta", "Juda katta"];
  const idx = ["small", "normal", "large", "xlarge"].indexOf(state.settings.font);
  $("#font-label").textContent = labels[idx];
  $("#font-range").value = idx;
  $("#groq-key").value = state.settings.groqKey;
  $("#groq-model").value = state.settings.model;
  $("#notif-toggle").setAttribute("aria-checked", state.settings.notifications ? "true" : "false");
  updateNotifStatus();
}

function showSplash() {
  $("#login-screen").classList.remove("active");
  $("#splash-screen").classList.add("active");
  const lines = ["XUSH KELIBSIZ", "JAMOLOV ABROR", "BU ILOVANI", "TURSUNBOY ISHLAB CHIQQAN", "Saytga kirishingiz mumkin"];
  const text = $("#splash-text");
  const dots = $$(".splash-dots i");
  let i = 0;
  const step = () => {
    dots.forEach((d, k) => d.classList.toggle("on", k <= i));
    text.className = "splash-text in";
    text.textContent = lines[i];
    setTimeout(() => {
      text.className = "splash-text out";
      setTimeout(() => {
        i++;
        if (i < lines.length) step();
        else {
          $("#splash-screen").classList.remove("active");
          enterApp();
        }
      }, 320);
    }, 1680);
  };
  step();
}

function enterApp() {
  $("#app").classList.add("active");
  $("#today-date").textContent = new Date().toLocaleDateString("uz-UZ", { day: "numeric", month: "long", year: "numeric" });
  renderAll();
  checkDailyReports();
}

$("#login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  state.loggedIn = true;
  save();
  showSplash();
});

if (state.loggedIn) {
  $("#login-screen").classList.remove("active");
  enterApp();
}

/* ---------- NAVIGATION ---------- */
function switchTab(tab) {
  activeTab = tab;
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${tab}`));
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $("#profile-main").classList.remove("hidden");
  $("#profile-family").classList.add("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (tab === "chart") renderChart();
}

$$(".nav-item").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

/* ---------- BANK CARD TILT ---------- */
const bankCard = $("#bank-card");
bankCard.addEventListener("pointermove", (e) => {
  const r = bankCard.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  const y = (e.clientY - r.top) / r.height;
  bankCard.style.setProperty("--ry", `${(x - 0.5) * 14}deg`);
  bankCard.style.setProperty("--rx", `${(0.5 - y) * 12}deg`);
  bankCard.style.setProperty("--mx", `${x * 100}%`);
  bankCard.style.setProperty("--my", `${y * 100}%`);
});
bankCard.addEventListener("pointerleave", () => {
  bankCard.style.setProperty("--ry", "0deg");
  bankCard.style.setProperty("--rx", "0deg");
});

/* ---------- MONEY MODALS ---------- */
function moneyModal(isIn) {
  const cats = isIn ? IN_CATS : EXP_CATS;
  openModal(`
    ${modalHead(isIn ? "Pul qo'shish" : "Pul ayrish")}
    <form id="money-form" class="form">
      <label class="field"><span>Summa (UZS)</span><input id="m-amount" type="number" min="1" inputmode="numeric" placeholder="0" required autofocus></label>
      <label class="field"><span>Kategoriya</span><select id="m-cat">${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>
      <label class="field"><span>Izoh</span><input id="m-note" type="text" placeholder="${isIn ? "Daromad manbai" : "Nima uchun sarflandi"}"></label>
      <button class="btn btn-primary btn-block" type="submit">${isIn ? "Qo'shish" : "Ayirish"}</button>
    </form>
  `);
  $("#money-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const amount = Number($("#m-amount").value);
    if (!amount || amount <= 0) return toast("Summani to'g'ri kiriting");
    if (!isIn && amount > state.balance) return toast("Balansda yetarli pul yo'q");
    const cat = $("#m-cat").value;
    const note = $("#m-note").value.trim() || cat;
    addTransaction(isIn ? "in" : "out", note, amount, cat);
    closeModal();
    toast(isIn ? `${fmt(amount)} UZS qo'shildi` : `${fmt(amount)} UZS ayirildi`);
  });
}

$("#add-money-btn").addEventListener("click", () => moneyModal(true));
$("#sub-money-btn").addEventListener("click", () => moneyModal(false));

/* ---------- UTILITY PAYMENTS ---------- */
$("#mobile-pay-btn").addEventListener("click", () => {
  let operator = "";
  openModal(`
    ${modalHead("Mobil aloqaga pul o'tkazish")}
    <div class="hint-box">Operatorni tanlang, telefon raqam va summani kiriting. To'lov oila budjetidan yechiladi va chek chiqariladi.</div>
    <div class="operator-grid" id="op-grid">${OPERATORS.map((o) => `<button class="operator" type="button" data-op="${o}">${o}</button>`).join("")}</div>
    <form id="mobile-form" class="form">
      <label class="field"><span>Telefon raqam</span><input id="m-phone" type="tel" inputmode="tel" placeholder="+998 90 123 45 67" required></label>
      <label class="field"><span>Summa (UZS)</span><input id="m-sum" type="number" min="1" inputmode="numeric" placeholder="0" required></label>
      <button class="btn btn-primary btn-block" type="submit">To'lash va chek olish</button>
    </form>
  `);
  $$("#op-grid .operator").forEach((b) => b.addEventListener("click", () => {
    operator = b.dataset.op;
    $$("#op-grid .operator").forEach((x) => x.classList.toggle("active", x === b));
  }));
  $("#mobile-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!operator) return toast("Avval operatorni tanlang");
    const phone = $("#m-phone").value.trim();
    const amount = Number($("#m-sum").value);
    if (!amount || amount <= 0) return toast("Summani kiriting");
    if (amount > state.balance) return toast("Balansda yetarli pul yo'q");
    const id = "OB-" + Date.now().toString().slice(-8);
    addTransaction("out", `Mobil aloqa · ${operator}`, amount, "Mobil aloqa", { detail: phone, receiptId: id });
    showReceipt("To'lov tayyor", [
      ["Chek raqami", id], ["Operator", operator], ["Telefon raqam", phone],
      ["Summa", `${fmt(amount)} UZS`], ["Oila budjeti", "Kamaytirildi"],
      ["Vaqt", new Date().toLocaleString("uz-UZ")]
    ]);
  });
});

$("#electric-pay-btn").addEventListener("click", () => {
  openModal(`
    ${modalHead("Elektr tokiga pul o'tkazish")}
    <div class="hint-box">Ucho'chik (abonent) raqamingizni va to'lov summasini kiriting.</div>
    <form id="electric-form" class="form">
      <label class="field"><span>Ucho'chik raqami</span><input id="e-num" type="text" inputmode="numeric" placeholder="Masalan: 6045123890" required></label>
      <label class="field"><span>Summa (UZS)</span><input id="e-sum" type="number" min="1" inputmode="numeric" placeholder="0" required></label>
      <button class="btn btn-primary btn-block" type="submit">To'lash</button>
    </form>
  `);
  $("#electric-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const num = $("#e-num").value.trim();
    const amount = Number($("#e-sum").value);
    if (!amount || amount <= 0) return toast("Summani kiriting");
    if (amount > state.balance) return toast("Balansda yetarli pul yo'q");
    const id = "EL-" + Date.now().toString().slice(-8);
    addTransaction("out", "Elektr toki to'lovi", amount, "Elektr toki", { detail: num, receiptId: id });
    showReceipt("Tushdi", [
      ["Chek raqami", id], ["Ucho'chik raqami", num],
      ["Summa", `${fmt(amount)} UZS`], ["Holat", "Tushdi"],
      ["Oila budjeti", "Kamaytirildi"], ["Vaqt", new Date().toLocaleString("uz-UZ")]
    ]);
  });
});

function showReceipt(title, rows) {
  openModal(`
    ${modalHead("To'lov cheki")}
    <div class="receipt">
      <h4>${esc(title)}</h4>
      ${rows.map(([k, v]) => `<div class="receipt-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}
    </div>
    <button class="btn btn-primary btn-block" type="button" data-close style="margin-top:0.9rem"><svg class="ico"><use href="#i-check"/></svg> Tayyor</button>
  `);
}

$("#credit-btn").addEventListener("click", () => {
  openModal(`
    ${modalHead("Kredit olish")}
    <div class="blocked-box">
      <span class="tile-ico red"><svg class="ico"><use href="#i-lock"/></svg></span>
      <h3>Bo'lim bloklangan</h3>
      <p>Tursunboy bu bolimni bloklagan</p>
    </div>
    <button class="btn btn-soft btn-block" type="button" data-close>Yopish</button>
  `);
});

/* ---------- GOALS ---------- */
function renderGoals() {
  const box = $("#goals-list");
  if (!state.goals.length) {
    box.innerHTML = `<div class="glass empty">Hozircha maqsad yo'q. Yangi maqsad qo'ying</div>`;
    return;
  }
  box.innerHTML = state.goals.map((g) => {
    const pct = Math.min(100, Math.round((g.saved / Math.max(1, g.target)) * 100));
    return `<div class="goal-card glass">
      <div class="goal-top">
        <div class="goal-title"><span class="tile-ico violet"><svg class="ico"><use href="#i-target"/></svg></span>${esc(g.title)}</div>
        <button class="delete-btn" type="button" data-goal-del="${g.id}">O'chirish</button>
      </div>
      <div class="goal-amounts"><span>${fmt(g.saved)} / ${fmt(g.target)} UZS</span><strong>${pct}%</strong></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="goal-actions">
        <button class="btn btn-primary" type="button" data-goal-add="${g.id}"><svg class="ico"><use href="#i-plus"/></svg> Pul qo'yish</button>
        <button class="btn btn-soft" type="button" data-goal-ai="${g.id}"><svg class="ico"><use href="#i-spark"/></svg> AI taklif</button>
      </div>
    </div>`;
  }).join("");
  $$("[data-goal-del]").forEach((b) => b.addEventListener("click", () => {
    const g = state.goals.find((x) => x.id === b.dataset.goalDel);
    if (!g) return;
    if (g.saved > 0) {
      state.balance += g.saved;
      state.transactions.push({ id: uid(), type: "in", title: `Maqsad bekor qilindi: ${g.title}`, amount: g.saved, category: "Boshqa", date: new Date().toISOString() });
    }
    state.goals = state.goals.filter((x) => x.id !== g.id);
    save(); renderAll(); toast("Maqsad o'chirildi, ajratilgan pul qaytdi");
  }));
  $$("[data-goal-add]").forEach((b) => b.addEventListener("click", () => {
    const g = state.goals.find((x) => x.id === b.dataset.goalAdd);
    if (!g) return;
    openModal(`
      ${modalHead(`Maqsadga pul qo'yish: ${g.title}`)}
      <form id="goal-add-form" class="form">
        <label class="field"><span>Summa (UZS)</span><input id="ga-sum" type="number" min="1" inputmode="numeric" placeholder="0" required></label>
        <button class="btn btn-primary btn-block" type="submit">Ajratish</button>
      </form>
    `);
    $("#goal-add-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const amount = Number($("#ga-sum").value);
      if (!amount || amount <= 0) return toast("Summani kiriting");
      if (amount > state.balance) return toast("Balansda yetarli pul yo'q");
      g.saved += amount;
      addTransaction("out", `Maqsad: ${g.title}`, amount, "Jamg'arma");
      closeModal();
      toast(`${fmt(amount)} UZS maqsadga ajratildi`);
    });
  }));
  $$("[data-goal-ai]").forEach((b) => b.addEventListener("click", () => {
    const g = state.goals.find((x) => x.id === b.dataset.goalAi);
    if (!g) return;
    goalAdvice(g);
  }));
}

$("#add-goal-btn").addEventListener("click", () => {
  openModal(`
    ${modalHead("Yangi maqsad qo'yish")}
    <form id="goal-form" class="form">
      <label class="field"><span>Maqsad nomi</span><input id="g-title" type="text" placeholder="Masalan: Yangi telefon" required></label>
      <label class="field"><span>Kerakli summa (UZS)</span><input id="g-target" type="number" min="1" inputmode="numeric" placeholder="0" required></label>
      <label class="field"><span>Hozir ajratilgan (UZS)</span><input id="g-saved" type="number" min="0" inputmode="numeric" placeholder="0"></label>
      <button class="btn btn-primary btn-block" type="submit"><svg class="ico"><use href="#i-target"/></svg> Maqsadni saqlash</button>
    </form>
  `);
  $("#goal-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = $("#g-title").value.trim();
    const target = Number($("#g-target").value);
    const saved = Number($("#g-saved").value) || 0;
    if (!title || target <= 0) return toast("Ma'lumotlarni to'ldiring");
    state.goals.push({ id: uid(), title, target, saved, date: new Date().toISOString() });
    save(); renderAll(); closeModal(); toast("Maqsad qo'yildi");
  });
});

async function goalAdvice(goal) {
  if (!state.settings.groqKey) {
    toast("AI taklif uchun Sozlamalarda Groq kalitini kiriting");
    switchTab("settings");
    return;
  }
  openModal(`${modalHead("AI taklif")}<div class="empty" id="goal-ai-load">Groq AI hisoblamoqda...</div>`);
  try {
    const text = await groq([
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `${contextText()}; Maqsad:${goal.title} ${goal.saved}/${goal.target} UZS. Shu maqsadga qisqa amaliy taklif ber.` }
    ], 180);
    $("#goal-ai-load").outerHTML = `<div class="ai-chart-box" style="border:none;margin:0">${esc(text)}</div>`;
  } catch (err) {
    $("#goal-ai-load").outerHTML = `<div class="hint-box">Xatolik: ${esc(err.message)}</div>`;
  }
}

/* ---------- HISTORY ---------- */
function renderHistory() {
  $$("#history-tabs .seg").forEach((b) => b.classList.toggle("active", b.dataset.history === historyTab));
  const items = historyTab === "transfers"
    ? state.transactions.filter((t) => t.title.includes("aloqa") || t.title.includes("tok") || t.title.includes("Maqsad") || t.title.includes("karta") || t.title.includes("Naqt")).slice().reverse()
    : state.transactions.slice().reverse();
  const box = $("#history-list");
  if (!items.length) {
    box.innerHTML = `<div class="empty">Hozircha yozuv yo'q</div>`;
    return;
  }
  box.innerHTML = items.slice(0, 40).map((t) => {
    const d = new Date(t.date);
    const date = d.toLocaleDateString("uz-UZ") + " " + d.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" });
    return `<div class="history-item">
      <span class="history-ico ${t.type}"><svg class="ico"><use href="#i-${t.type === "in" ? "arrow-up" : "arrow-down"}"/></svg></span>
      <div class="history-info"><strong>${esc(t.title)}</strong><small>${esc(t.category)} · ${esc(date)}${t.detail ? " · " + esc(t.detail) : ""}</small></div>
      <span class="history-sum ${t.type}">${t.type === "in" ? "+" : "-"}${fmt(t.amount)}</span>
    </div>`;
  }).join("");
}

$("#history-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-history]");
  if (!b) return;
  historyTab = b.dataset.history;
  renderHistory();
});

/* ---------- CHARTS ---------- */
function periodTotals(period) {
  const now = new Date();
  let from = null;
  if (period === "month") from = new Date(now.getFullYear(), now.getMonth(), 1);
  else if (period === "year") from = new Date(now.getFullYear(), 0, 1);
  return state.transactions.reduce((acc, t) => {
    if (from && new Date(t.date) < from) return acc;
    acc[t.type] += t.amount;
    return acc;
  }, { in: 0, out: 0 });
}

function chartBuckets(period) {
  const now = new Date();
  if (period === "month") {
    const buckets = Array.from({ length: 5 }, (_, i) => ({ label: `${i + 1}-h`, in: 0, out: 0 }));
    state.transactions.forEach((t) => {
      const d = new Date(t.date);
      if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) return;
      const idx = Math.min(4, Math.floor((d.getDate() - 1) / 7));
      buckets[idx][t.type] += t.amount;
    });
    return buckets;
  }
  const buckets = MONTHS.map((label) => ({ label, in: 0, out: 0 }));
  state.transactions.forEach((t) => {
    const d = new Date(t.date);
    if (d.getFullYear() !== now.getFullYear()) return;
    buckets[d.getMonth()][t.type] += t.amount;
  });
  return buckets;
}

function expenseByCategory(period) {
  const now = new Date();
  const from = period === "year" ? new Date(now.getFullYear(), 0, 1) : period === "month" ? new Date(now.getFullYear(), now.getMonth(), 1) : null;
  const map = {};
  state.transactions.forEach((t) => {
    if (t.type !== "out") return;
    if (from && new Date(t.date) < from) return;
    map[t.category] = (map[t.category] || 0) + t.amount;
  });
  return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

function renderChart() {
  $$("#chart-tabs .seg").forEach((b) => b.classList.toggle("active", b.dataset.period === chartPeriod));
  const totals = periodTotals(chartPeriod);
  const diff = totals.in - totals.out;
  const pct = totals.in ? Math.round((diff / totals.in) * 100) : 0;
  $("#chart-summary").innerHTML = `
    <div class="stat glass"><span class="stat-ico green"><svg class="ico"><use href="#i-arrow-up"/></svg></span><div><small>Qo'shilgan</small><strong>${fmt(totals.in)}</strong></div></div>
    <div class="stat glass"><span class="stat-ico red"><svg class="ico"><use href="#i-arrow-down"/></svg></span><div><small>Kamaygan</small><strong>${fmt(totals.out)}</strong></div></div>
    <div class="stat glass" style="grid-column:1/-1"><span class="stat-ico ${diff >= 0 ? "green" : "red"}"><svg class="ico"><use href="#i-${diff >= 0 ? "arrow-up" : "arrow-down"}"/></svg></span><div><small>${diff >= 0 ? "O'sish" : "Pasayish"}</small><strong>${diff >= 0 ? "+" : ""}${fmt(diff)} UZS (${pct >= 0 ? "+" : ""}${pct}%)</strong></div></div>
  `;
  $("#chart-period-label").textContent = chartPeriod === "month" ? "Haftalar bo'yicha" : `${new Date().getFullYear()} · Oylar bo'yicha`;
  const buckets = chartBuckets(chartPeriod);
  const max = Math.max(1, ...buckets.flatMap((b) => [b.in, b.out]));
  $("#bar-chart").innerHTML = buckets.map((b) => `
    <div class="bar-group">
      <div class="bars">
        <div class="bar in" style="height:${Math.max(2, (b.in / max) * 100)}%" title="Qo'shilgan: ${fmt(b.in)}"></div>
        <div class="bar out" style="height:${Math.max(2, (b.out / max) * 100)}%" title="Kamaygan: ${fmt(b.out)}"></div>
      </div>
      <span class="bar-label">${esc(b.label)}</span>
    </div>
  `).join("");

  const cats = expenseByCategory(chartPeriod);
  const total = cats.reduce((s, x) => s + x[1], 0);
  const colors = ["#6c5ce7", "#00b8d9", "#ff5d73", "#ffab2e", "#10b981", "#a55eea", "#f97316", "#38bdf8"];
  if (!total) {
    $("#donut-chart").innerHTML = "";
    $("#donut-legend").innerHTML = `<div class="empty" style="padding:0.5rem">Xarajat ma'lumoti yo'q</div>`;
    return;
  }
  const r = 34, c = 2 * Math.PI * r;
  let offset = 0;
  const circles = cats.map(([, val], i) => {
    const len = (val / total) * c;
    const seg = `<circle cx="45" cy="45" r="${r}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="16" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 45 45)"/>`;
    offset += len;
    return seg;
  }).join("");
  $("#donut-chart").innerHTML = `<svg viewBox="0 0 90 90" style="width:100%;height:100%"><circle cx="45" cy="45" r="${r}" fill="none" stroke="var(--line)" stroke-width="16"/>${circles}</svg>`;
  $("#donut-legend").innerHTML = cats.map(([name, val], i) => `
    <div><span><i class="dot" style="background:${colors[i % colors.length]}"></i>${esc(name)}</span><strong>${Math.round((val / total) * 100)}%</strong></div>
  `).join("");
}

$("#chart-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-period]");
  if (!b) return;
  chartPeriod = b.dataset.period;
  renderChart();
});

/* ---------- CARDS ---------- */
function renderCards() {
  const sum = state.cards.reduce((s, c) => s + c.amount, 0);
  $("#cards-total").textContent = `${fmt(sum)} UZS`;
  const box = $("#cards-list");
  if (!state.cards.length) {
    box.innerHTML = `<div class="glass empty">Karta yoki naqt pul qo'shilmagan</div>`;
    return;
  }
  box.innerHTML = state.cards.map((c) => `
    <div class="card-item glass">
      <span class="tile-ico ${c.cash ? "green" : "violet"}"><svg class="ico"><use href="#i-${c.cash ? "wallet" : "card"}"/></svg></span>
      <div class="card-item-info"><strong>${esc(c.name)}</strong><small>${esc(c.holder)}</small></div>
      <div class="card-item-right"><strong>${fmt(c.amount)}</strong><button class="delete-btn" type="button" data-card-del="${c.id}">O'chirish</button></div>
    </div>
  `).join("");
  $$("[data-card-del]").forEach((b) => b.addEventListener("click", () => {
    const c = state.cards.find((x) => x.id === b.dataset.cardDel);
    if (!c) return;
    state.cards = state.cards.filter((x) => x.id !== c.id);
    addTransaction("out", `${c.cash ? "Naqt pul" : "Karta"} o'chirildi: ${c.name}`, Math.min(c.amount, state.balance), c.cash ? "Naqt pul" : "Karta");
    toast("O'chirildi va budjetdan ayirildi");
  }));
}

$("#card-type-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ctype]");
  if (!b) return;
  cardType = b.dataset.ctype;
  $$("#card-type-tabs .seg").forEach((x) => x.classList.toggle("active", x === b));
  $("#card-fields").classList.toggle("hidden", cardType !== "card");
  $("#cash-fields").classList.toggle("hidden", cardType !== "cash");
  $("#card-holder").required = cardType === "card";
  $("#card-name").required = cardType === "card";
  $("#card-amount-label").textContent = cardType === "cash" ? "Hozirgi naqt pul (UZS)" : "Kartadagi pul (UZS)";
});

$("#card-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = Number($("#card-amount").value);
  if (!amount || amount <= 0) return toast("Summani kiriting");
  if (cardType === "card") {
    const holder = $("#card-holder").value.trim();
    const name = $("#card-name").value.trim();
    if (!holder || !name) return toast("Ism va karta nomini to'ldiring");
    state.cards.push({ id: uid(), holder, name, amount, cash: false, date: new Date().toISOString() });
    addTransaction("in", `Karta qo'shildi: ${name}`, amount, "Karta");
    $("#card-holder").value = "";
    $("#card-name").value = "";
  } else {
    state.cards.push({ id: uid(), holder: "Abror Jamolov", name: "Naqt pul", amount, cash: true, date: new Date().toISOString() });
    addTransaction("in", "Naqt pul qo'shildi", amount, "Naqt pul");
  }
  $("#card-amount").value = "";
  closeModal();
  toast(`${fmt(amount)} UZS budjetga qo'shildi`);
});

/* ---------- PROFILE ---------- */
$("#open-family-btn").addEventListener("click", () => {
  $("#profile-main").classList.add("hidden");
  $("#profile-family").classList.remove("hidden");
});
$("#back-profile-btn").addEventListener("click", () => {
  $("#profile-family").classList.add("hidden");
  $("#profile-main").classList.remove("hidden");
});

/* ---------- SETTINGS ---------- */
function setTheme(theme) {
  state.settings.theme = theme;
  save();
  applySettings();
}
$("#theme-toggle").addEventListener("click", () => setTheme(state.settings.theme === "dark" ? "light" : "dark"));
$("#theme-quick").addEventListener("click", () => setTheme(state.settings.theme === "dark" ? "light" : "dark"));
$$("[data-theme-set]").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.themeSet)));

$("#font-range").addEventListener("input", (e) => {
  const names = ["small", "normal", "large", "xlarge"];
  state.settings.font = names[Number(e.target.value)];
  save();
  applySettings();
});

function updateNotifStatus() {
  const on = state.settings.notifications && "Notification" in window && Notification.permission === "granted";
  const el = $("#notif-status");
  if (!("Notification" in window)) el.textContent = "Bu brauzer bildirishnomalarni qo'llab-quvvatlamaydi.";
  else if (on) el.textContent = "Yoqilgan: Groq AI kuniga 2 marta (09:00 va 20:00) budjet hisobotini yuboradi.";
  else el.textContent = "Yoqilganda telefon ruxsati so'raladi va Groq AI har kuni ertalab hamda kechqurun budjet hisobotini yuboradi.";
}

async function enableNotifications() {
  if (!("Notification" in window)) return toast("Brauzer bildirishnomalarni qo'llab-quvvatlamaydi");
  let perm = Notification.permission;
  if (perm === "default") perm = await Notification.requestPermission();
  if (perm !== "granted") {
    state.settings.notifications = false;
    save(); applySettings();
    return toast("Bildirishnoma ruxsati berilmadi");
  }
  state.settings.notifications = true;
  save(); applySettings();
  if ("serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.ready.catch(() => null);
    if (reg && "periodicSync" in reg) {
      try {
        const status = await navigator.permissions.query({ name: "periodic-sync" });
        if (status.state === "granted") await reg.periodicSync.register("daily-budget-report", { minInterval: 12 * 60 * 60 * 1000 });
      } catch (e) {}
    }
  }
  toast("Bildirishnomalar yoqildi · kuniga 2 marta hisobot");
  sendDailyReport("test", true);
}

$("#notif-toggle").addEventListener("click", () => {
  if (state.settings.notifications) {
    state.settings.notifications = false;
    save(); applySettings();
    toast("Bildirishnomalar o'chirildi");
  } else enableNotifications();
});

$("#bell-btn").addEventListener("click", () => {
  if (!state.settings.notifications) {
    switchTab("settings");
    toast("Bildirishnomalarni yoqing");
  } else sendDailyReport("test", true);
});

$("#test-notif-btn").addEventListener("click", () => sendDailyReport("test", true));

$("#save-key-btn").addEventListener("click", () => {
  state.settings.groqKey = $("#groq-key").value.trim();
  state.settings.model = $("#groq-model").value;
  save();
  renderAiStatus();
  toast(state.settings.groqKey ? "Groq kaliti saqlandi" : "Groq kaliti o'chirildi");
});

/* ---------- GROQ AI ---------- */
const SYSTEM_PROMPT = "Sen 'Oila Budjet' ilovasining moliyaviy maslahatchisisan. Faqat moliya, budjet, daromad, xarajat, tejash va maqsadlar haqida o'zbek tilida qisqa (2-4 gap) javob ber. Berilgan raqamlarga tayan. Boshqa mavzuda faqat: 'Faqat moliya va budjet bo'yicha yordam bera olaman.' deb javob ber. Emoji va uzun ro'yxat ishlatma.";

function contextText() {
  const m = periodTotals("month");
  const y = periodTotals("year");
  const cats = expenseByCategory("month").slice(0, 5).map(([c, v]) => `${c}:${v}`).join(",");
  const goals = state.goals.map((g) => `${g.title} ${g.saved}/${g.target}`).join(",");
  const series = chartBuckets(chartPeriod).map((b) => `${b.label}:+${b.in}/-${b.out}`).join(" ");
  const recent = state.transactions.slice(-14).map((t) => `${t.type === "in" ? "+" : "-"}${t.amount}:${t.category}`).join(",");
  return `Balans:${state.balance}UZS|Oy:+${m.in}/-${m.out}|Yil:+${y.in}/-${y.out}|Xarajat:${cats || "yoq"}|Maqsad:${goals || "yoq"}|Diagramma(${chartPeriod}):${series}|Oxirgi:${recent || "yoq"}`;
}

async function groq(messages, maxTokens = 200) {
  const key = state.settings.groqKey.trim();
  if (!key) throw new Error("Groq API kaliti kiritilmagan");
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: state.settings.model, messages, temperature: 0.35, max_tokens: maxTokens, stream: false })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `Groq xatosi (${res.status})`);
  return (data.choices?.[0]?.message?.content || "").trim() || "Javob bo'sh chiqdi.";
}

function renderAiStatus() {
  const ready = !!state.settings.groqKey;
  $("#ai-dot").classList.toggle("on", ready);
  $("#ai-status-text").textContent = ready ? `Groq AI ulangan · ${state.settings.model}` : "Groq AI ulanmagan (kalit kerak)";
  $("#ai-context-text").textContent = `Kontekst: balans, o'tkazmalar, diagramma va maqsadlar · ${contextText().length} belgi`;
  if (!ready && !state.chat.length) {
    state.chat = [{ role: "ai", text: "Assalomu alaykum! Men Groq AI moliyaviy maslahatchiman. Faqat oila budjeti, daromad-xarajat va maqsadlar bo'yicha yordam beraman. Ishlash uchun Sozlamalar bo'limida Groq API kalitini kiriting." }];
  }
  renderChat();
}

function renderChat() {
  const box = $("#chat-messages");
  box.innerHTML = state.chat.map((m) => `<div class="msg ${m.role}">${m.role === "ai" ? `<span class="msg-tag">GROQ AI · BUDJET</span>` : ""}${esc(m.text)}</div>`).join("");
  box.scrollTop = box.scrollHeight;
}

async function askGroq(question, extra = "") {
  if (!FINANCE_RE.test(question)) {
    return "Faqat moliya va budjet bo'yicha yordam bera olaman.";
  }
  if (!state.settings.groqKey) {
    return "Groq AI ishlashi uchun Sozlamalar bo'limida API kalitini kiriting. Kalitsiz moliyaviy tahlil yuborilmaydi.";
  }
  const history = state.chat.filter((m) => m.role === "user" || m.role === "ai").slice(-4).map((m) => `${m.role}:${m.text.slice(0, 120)}`).join("|");
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `CONTEXT:${contextText()}${extra ? "|" + extra : ""}|AVAL:${history}|SAVOL:${question.slice(0, 350)}` }
  ];
  return groq(messages, 200);
}

$("#chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#chat-input");
  const question = input.value.trim();
  if (!question) return;
  input.value = "";
  state.chat.push({ role: "user", text: question });
  state.chat.push({ role: "ai", text: "..." });
  renderChat();
  let answer;
  try { answer = await askGroq(question); }
  catch (err) { answer = `Xatolik: ${err.message}`; }
  state.chat[state.chat.length - 1] = { role: "ai", text: answer };
  state.chat = state.chat.slice(-16);
  save();
  renderChat();
});

$$("[data-prompt]").forEach((b) => b.addEventListener("click", () => {
  $("#chat-input").value = b.dataset.prompt;
  $("#chat-form").requestSubmit();
}));

$("#ai-chart-btn").addEventListener("click", async () => {
  const box = $("#chart-ai-box");
  box.classList.remove("hidden");
  box.textContent = "Groq AI diagrammani tahlil qilmoqda...";
  if (!state.settings.groqKey) {
    box.textContent = "Groq AI kaliti kiritilmagan. Sozlamalar bo'limida kalitni saqlang, shundan so'ng AI diagramma va barcha summalarni tahlil qiladi.";
    return;
  }
  try {
    const text = await groq([
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `${contextText()}|Diagramma(${chartPeriod}) bo'yicha o'sish va pasayishni qisqa tahlil qilib, 1 ta amaliy tavsiya ber.` }
    ], 180);
    box.textContent = text;
  } catch (err) {
    box.textContent = `Xatolik: ${err.message}`;
  }
});

/* ---------- NOTIFICATIONS ---------- */
async function notify(title, body) {
  const options = { body, icon: "./icon-192.png", badge: "./icon-192.png", tag: "oila-budjet-daily" };
  if ("serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.ready.catch(() => null);
    if (reg && reg.showNotification) return reg.showNotification(title, options);
  }
  new Notification(title, options);
}

function localReport() {
  const now = new Date();
  const day = state.transactions.filter((t) => dayKey(new Date(t.date)) === dayKey(now));
  const inc = day.filter((t) => t.type === "in").reduce((s, t) => s + t.amount, 0);
  const out = day.filter((t) => t.type === "out").reduce((s, t) => s + t.amount, 0);
  return { inc, out, text: `Bugun daromad: ${fmt(inc)} UZS, xarajat: ${fmt(out)} UZS. Hozirgi balans: ${fmt(state.balance)} UZS.` };
}

async function sendDailyReport(slot, force = false) {
  if (!force && !state.settings.notifications) return;
  if (!force && (!("Notification" in window) || Notification.permission !== "granted")) return;
  if (!force) {
    const today = dayKey();
    if (state.lastReports[slot] === today) return;
  }
  let body = localReport().text;
  if (state.settings.groqKey) {
    try {
      const r = localReport();
      body = await groq([
        { role: "system", content: "Oila budjeti kunlik hisoboti. Faqat moliya haqida, o'zbek tilida, 1-2 gap, qisqa." },
        { role: "user", content: `Bugun:+${r.inc}/-${r.out}; Balans:${state.balance}; Maqsad:${state.goals.map((g) => `${g.title} ${g.saved}/${g.target}`).join(",") || "yoq"}` }
      ], 90);
    } catch (e) {}
  }
  const title = slot === "morning" ? "Oila Budjet · Ertalabki hisobot" : slot === "evening" ? "Oila Budjet · Kechki hisobot" : "Oila Budjet · Hisobot";
  await notify(title, body);
  if (!force && slot !== "test") {
    state.lastReports[slot] = dayKey();
    save();
  }
  if (force) toast("Hisobot yuborildi");
}

function checkDailyReports() {
  if (!state.settings.notifications || !("Notification" in window) || Notification.permission !== "granted") return;
  const h = new Date().getHours();
  if (h >= 9) sendDailyReport("morning");
  if (h >= 20) sendDailyReport("evening");
}

setInterval(checkDailyReports, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && state.loggedIn) checkDailyReports(); });

/* ---------- PWA INSTALL ---------- */
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
});

function installApp() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(() => { deferredPrompt = null; });
    return;
  }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  openModal(`
    ${modalHead("Ilovani o'rnatish")}
    <div class="hint-box">${ios
      ? "iPhone da: Safari pastidagi <strong>Ulashish</strong> tugmasini bosing → <strong>«Bosh ekranga qo'shish»</strong> ni tanlang. So'ng bosh ekrandagi Oila Budjet ikonkasi orqali kirishingiz mumkin."
      : "Android da: Chrome yuqori o'ng burchagidagi <strong>⋮</strong> menyusini oching → <strong>«Ilovani o'rnatish»</strong> yoki <strong>«Bosh ekranga qo'shish»</strong> ni tanlang. Ilova ikonkasi bosh ekranda paydo bo'ladi."}</div>
    <button class="btn btn-primary btn-block" type="button" data-close>Tushunarli</button>
  `);
}

$("#install-btn").addEventListener("click", installApp);
$("#settings-install-btn").addEventListener("click", installApp);

$("#reset-btn").addEventListener("click", () => {
  openModal(`
    ${modalHead("Ma'lumotlarni tozalash")}
    <div class="hint-box">Barcha balans, tarix, kartalar va maqsadlar o'chirilib, boshlang'ich holatga qaytariladi. Davom etishni xohlaysizmi?</div>
    <button class="btn btn-danger btn-block" type="button" id="confirm-reset">Ha, tozalash</button>
  `);
  $("#confirm-reset").addEventListener("click", () => {
    localStorage.removeItem(KEY);
    state = loadState();
    state.loggedIn = true;
    save();
    applySettings();
    renderAll();
    closeModal();
    toast("Ma'lumotlar tiklandi");
  });
});

/* ---------- INIT ---------- */
applySettings();
renderAll();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
const tabParam = new URLSearchParams(location.search).get("tab");
if (tabParam && ["home", "chart", "cards", "ai", "profile", "settings"].includes(tabParam)) switchTab(tabParam);
