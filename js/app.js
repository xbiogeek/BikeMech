/* Bike Shop Mentor - UI. All text is inserted with textContent (never innerHTML). */
(function () {
  "use strict";
  const $app = document.getElementById("app");
  let data = null;
  let flow = null;                 // { symptomId, history: [{qid, answer}], current }
  const filters = { q: "", category: "All", level: "All" };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return el;
  }
  const render = (...nodes) => { $app.replaceChildren(...nodes); window.scrollTo(0, 0); notifyHeight(); };
  const go = (hash) => { location.hash = hash; };
  const badge = (text, cls) => h("span", { class: "badge " + (cls || "") }, text);
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-");

  /* Lets a SharePoint page that hosts us in an iframe know our height (optional). */
  function notifyHeight() {
    try { parent.postMessage({ type: "bike-mentor-height", height: document.documentElement.scrollHeight }, "*"); } catch (e) {}
  }

  /* ---------- Views ---------- */
  function viewHome() {
    flow = null;
    const cats = ["All", ...new Set(data.symptoms.map(s => s.category))];
    const levels = ["All", "Beginner", "Intermediate", "Advanced"];
    const list = h("div", { id: "symptom-list" });

    const refresh = () => {
      const q = filters.q.toLowerCase();
      const hits = data.symptoms.filter(s =>
        (filters.category === "All" || s.category === filters.category) &&
        (filters.level === "All" || s.level === filters.level) &&
        (!q || (s.name + " " + s.category + " " + s.subcategory).toLowerCase().includes(q)));
      const groups = {};
      hits.forEach(s => ((groups[s.category] ||= {})[s.subcategory] ||= []).push(s));
      list.replaceChildren(...(hits.length ? Object.entries(groups).map(([cat, subs]) =>
        h("section", { class: "group" }, h("h2", {}, cat),
          Object.entries(subs).map(([sub, items]) => h("div", {},
            h("h3", {}, sub),
            h("ul", { class: "cards" }, items.map(s => h("li", {},
              h("a", { class: "card", href: "#/symptom/" + s.id },
                h("span", { class: "card-title" }, s.name),
                badge(s.level, "lvl-" + slug(s.level))))))))))
        : [h("p", { class: "muted" }, "No symptoms match. Try a different word or clear the filters.")]));
      notifyHeight();
    };

    const chips = (label, values, key) => h("div", { class: "chips", role: "group", "aria-label": label },
      values.map(v => h("button", { type: "button", class: "chip" + (filters[key] === v ? " on" : ""), "aria-pressed": String(filters[key] === v),
        onclick: (e) => { filters[key] = v; e.currentTarget.parentNode.querySelectorAll(".chip").forEach(c => { const on = c.textContent === v; c.classList.toggle("on", on); c.setAttribute("aria-pressed", on); }); refresh(); } }, v)));

    const search = h("input", { type: "search", id: "search", placeholder: "Search symptoms (e.g. squeal, skipping, flat)", value: filters.q, "aria-label": "Search symptoms",
      oninput: (e) => { filters.q = e.target.value; refresh(); } });

    render(
      h("p", { class: "lead" }, "What is the bike doing? Pick the closest symptom and answer a few questions to narrow down the cause."),
      search, chips("Category", cats, "category"), chips("Level", levels, "level"), list);
    refresh();
  }

  function viewSymptom(id) {
    const s = data.symptoms.find(x => x.id === id);
    if (!s) return viewHome();
    if (!flow || flow.symptomId !== id) flow = { symptomId: id, history: [], current: s.entry };
    const cur = flow.current;
    if (Engine.isDiagnosis(data, cur)) return go("#/diagnosis/" + cur + "?from=" + id);
    const q = data.questions[cur];
    const opts = Engine.options(data, cur);
    const answerBtn = (a) => h("button", { type: "button", class: "answer" + (a === "Yes" ? " yes" : a === "No" ? " no" : ""),
      onclick: () => { flow.history.push({ qid: cur, answer: a }); flow.current = Engine.next(data, cur, a); viewSymptom(id); } }, a);
    
    render(
      h("a", { class: "back", href: "#/" }, "\u2190 All symptoms"),
      h("div", { class: "meta" }, badge(s.category), badge(s.subcategory), badge(s.level, "lvl-" + slug(s.level))),
      h("h1", {}, s.name),
  
      flow.history.length ? h("ol", { class: "trail", "aria-label": "Your answers so far" },
        flow.history.map(x => h("li", {}, data.questions[x.qid].text + " ", h("strong", {}, x.answer)))) : null,
  
      q ? h("div", { class: "question", role: "group", "aria-live": "polite" },
        h("p", { class: "q-text" }, q.text),
        h("div", { class: "answers" }, opts.map(answerBtn))) : null,
  
      h("div", { class: "row" },
        flow.history.length ? h("button", { type: "button", class: "link", onclick: () => { const last = flow.history.pop(); flow.current = last.qid; viewSymptom(id); } }, "\u2190 Previous question") : null,
        flow.history.length ? h("button", { type: "button", class: "link", onclick: () => { flow = null; viewSymptom(id); } }, "Start over") : null),
  
      s.infoQuestions.length ? h("div", { class: "panel" }, h("summary", {}, "Other things worth checking on this bike"),
        h("ul", {}, s.infoQuestions.map(i => h("li", {}, data.questions[i].text)))) : null
    ].filter(Boolean)
  );
  }

  function viewDiagnosis(id, fromSymptom) {
    const d = data.diagnoses[id];
    if (!d) return viewHome();
    const sym = fromSymptom && data.symptoms.find(x => x.id === fromSymptom);
    const ride = { Yes: ["Rideable", "ok"], Caution: ["Ride with caution", "warn"], No: ["Do not ride", "bad"] }[d.rideable];
    const student = { "Yes": "Student can repair", "Teacher Assist": "Teacher assist needed", "Teacher Only": "Teacher only" }[d.studentRepairable] || d.studentRepairable;
    const time = d.timeEstimate ? d.timeEstimate + " min" : null;
    const others = sym ? sym.possibleDiagnoses.filter(x => x !== id && data.diagnoses[x]) : [];

    render(
      sym ? h("a", { class: "back", href: "#/symptom/" + sym.id, onclick: () => { if (flow && flow.symptomId === sym.id) { const last = flow.history.pop(); if (last) flow.current = last.qid; } } }, "\u2190 Back to \u201c" + sym.name + "\u201d") : h("a", { class: "back", href: "#/" }, "\u2190 All symptoms"),
      h("div", { class: "meta" }, badge(d.category), d.difficulty ? badge(d.difficulty, "lvl-" + slug(d.difficulty)) : null),
      h("h1", {}, d.name),
      (d.safetyCritical || d.warnings.length || ride) ? h("div", { class: "safety " + (d.safetyCritical || d.rideable === "No" ? "bad" : "warn") },
        h("strong", {}, d.safetyCritical ? "Safety-critical" : "Safety"),
        ride ? h("span", { class: "ride " + ride[1] }, ride[0]) : null,
        d.warnings.map(w => h("p", {}, w))) : null,
      h("dl", { class: "facts" },
        fact("Repair type", d.repairLevel), fact("Time estimate", time), fact("Who can do it", student), fact("Difficulty", d.difficulty)),
      d.tools.length ? h("section", { class: "panel" }, h("h2", {}, "Tools needed"),
        h("ul", {}, d.tools.map(t => h("li", {}, (data.tools[t] || { name: t }).name, data.tools[t] ? h("span", { class: "muted" }, " \u00b7 " + data.tools[t].category) : null)))) : null,
      (d.steps && d.steps.length) ? h("section", { class: "panel steps" }, h("h2", {}, "Repair steps"),
        h("p", { class: "muted" }, "Tick each step off as you go."),
        h("ol", { class: "steps-list" }, d.steps.map(st => h("li", {},
          h("label", {}, h("input", { type: "checkbox" }),
            h("span", { class: "step-text" }, h("strong", {}, st.title), h("span", { class: "step-detail" }, st.detail))))))) :
      d.repairs.length ? h("section", { class: "panel steps" }, h("h2", {}, "Repair"), h("ul", {}, d.repairs.map(r => h("li", {}, r)))) : null,
      d.bbb4.length ? h("section", { class: "panel" }, h("h2", {}, "Big Blue Book of Bicycle Repair (BBB4)"), h("ul", {}, d.bbb4.map(r => h("li", {}, r)))) : null,
      h("section", { class: "panel youtube" }, h("h2", {}, "Watch a video"),
        h("p", { class: "muted" }, "Opens a YouTube search in a new tab. Check that the video matches your bike before you follow it."),
        h("ul", { class: "yt-links" }, ytQueries(d).map(q => h("li", {},
          h("a", { href: ytUrl(q), target: "_blank", rel: "noopener noreferrer" }, "\u25b6 " + q))))),
      others.length ? h("section", { class: "panel" }, h("h2", {}, "Other possible causes of this symptom"),
        h("ul", {}, others.map(o => h("li", {}, h("a", { href: "#/diagnosis/" + o + "?from=" + sym.id }, data.diagnoses[o].name))))) : null,
      h("div", { class: "row" }, sym ? h("button", { type: "button", class: "link", onclick: () => { flow = null; go("#/symptom/" + sym.id); viewSymptom(sym.id); } }, "Start this symptom over") : null,
        h("a", { class: "link", href: "#/" }, "New symptom")));
  }
  const fact = (label, val) => val ? h("div", {}, h("dt", {}, label), h("dd", {}, val)) : null;
  const ytUrl = (q) => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
  const ytQueries = (d) => [
    "how to fix " + d.name + " bike",
    d.name + " bike repair tutorial",
    d.name + " Park Tool"
  ];

  function viewTools() {
  const tools = Object.values(data.tools || {});

  const byCat = {};

  tools.forEach(t => {
    if (!t || !t.name) return;

    const category = t.category || "Other";

    if (!byCat[category]) {
      byCat[category] = [];
    }

    byCat[category].push(t.name);
  });

  const sections = Object.entries(byCat)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, names]) =>
      h("section", { class: "panel" },
        h("h2", {}, category),
        h("ul", { class: "cols" },
          names.sort((a, b) => a.localeCompare(b))
            .map(name => h("li", {}, name))
        )
      )
    );

  render(
    h("a", { class: "back", href: "#/" }, "← All symptoms"),
    h("h1", {}, "Tool library"),

    sections.length
      ? sections
      : h("p", { class: "muted" }, "No tools are currently available.")
  );
}

  /* ---------- Router ---------- */
  function route() {
    if (!data) return;
    const [path, qs] = location.hash.replace(/^#/, "").split("?");
    const parts = path.split("/").filter(Boolean);
    const params = new URLSearchParams(qs || "");
    document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#/" + (parts[0] === "tools" ? "tools" : "")));
    if (parts[0] === "symptom" && parts[1]) viewSymptom(parts[1]);
    else if (parts[0] === "diagnosis" && parts[1]) viewDiagnosis(parts[1], params.get("from"));
    else if (parts[0] === "tools") viewTools();
    else viewHome();
  }

  fetch("data/mentor-data.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(j => { data = j; window.addEventListener("hashchange", route); route(); })
    .catch(e => render(h("p", { class: "error" }, "Could not load the repair data (" + e.message + "). If you opened index.html directly from your computer, serve the folder instead: python -m http.server")));
})();
