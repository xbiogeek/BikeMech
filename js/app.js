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
  const render = (...nodes) => { $app.replaceChildren(...nodes.flat(Infinity).filter(node => node != null && node !== false)); window.scrollTo(0, 0); notifyHeight(); };
  const go = (hash) => { location.hash = hash; };
  const badge = (text, cls) => h("span", { class: "badge " + (cls || "") }, text);
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-");

  /* Lets a SharePoint page that hosts us in an iframe know our height (optional). */
  function notifyHeight() {
    try { parent.postMessage({ type: "bike-mentor-height", height: document.documentElement.scrollHeight }, "*"); } catch (e) {}
  }

  /* Bike illustration with keyboard-accessible component hotspots. */
  const bikeParts = [
    { name: "Rear wheel", x: 2.5, y: 65, cats: ["Wheels & Tires"] },
    { name: "Front wheel", x: 97.5, y: 65, cats: ["Wheels & Tires"] },
    { name: "Brakes", x: 77, y: 42, cats: ["Brakes"] },
    { name: "Handlebars", x: 76, y: 13, cats: ["Cockpit", "Steering", "Brakes"] },
    { name: "Suspension fork", x: 73, y: 31, cats: ["Suspension", "Steering"] },
    { name: "Frame", x: 52, y: 44, cats: ["Inspection"] },
    { name: "Chain and crank", x: 46, y: 73, cats: ["Drivetrain"] },
    { name: "Rear derailleur", x: 19, y: 79, cats: ["Shifting", "Drivetrain"] },
    { name: "Pedals", x: 57, y: 73, cats: ["Drivetrain"] },
    { name: "Saddle & Seatpost", x: 34, y: 15, cats: ["Saddle & Seatpost"] }
  ];
  const bikeStyle = document.createElement("style");
  bikeStyle.textContent = `.bike-chooser{margin:1rem 0;padding:1rem;border:1px solid #cbd5e1;border-radius:16px;background:#f8fafc;color:#172334}.bike-chooser h2{margin:.1rem 0 .4rem}.bike-chooser p{margin:.2rem 0 .8rem;color:#334155}.bike-picture{position:relative;max-width:900px;margin:auto}.bike-picture img{width:100%;height:auto;display:block;border-radius:10px}.bike-hotspot{position:absolute;transform:translate(-50%,-50%);min-width:28px;min-height:28px;width:4.5%;aspect-ratio:1;border:2px solid white;border-radius:50%;background:#086c9b;color:white;box-shadow:0 0 0 3px #086c9b77;cursor:pointer;font-weight:bold}.bike-hotspot:hover,.bike-hotspot:focus-visible,.bike-hotspot.active{background:#f59e0b;color:#111827;outline:3px solid #1e40af;outline-offset:2px}.bike-part-buttons{display:flex;flex-wrap:wrap;gap:.4rem;margin:.7rem 0}.bike-part-buttons button{border:1px solid #64748b;border-radius:20px;background:white;color:#172334;padding:.4rem .7rem;cursor:pointer}.bike-part-buttons button.active{background:#075985;color:white}.bike-results{padding:.8rem;border-radius:10px;background:white;border:1px solid #cbd5e1}.bike-results ul{margin:.5rem 0;padding-left:1.4rem;columns:2}.bike-results li{break-inside:avoid;margin:.35rem 0}.bike-results a{color:#075985}.bike-chooser button:focus-visible{outline:3px solid #1d4ed8}@media(max-width:600px){.bike-results ul{columns:1}.bike-hotspot{min-width:24px;min-height:24px}}`;
  document.head.append(bikeStyle);
  function bikeChooser() {
    const results = h("div", { class: "bike-results", "aria-live": "polite" }, "Select a bicycle part to see matching symptoms.");
    const picture = h("div", { class: "bike-picture" }, h("img", { src: "images/bike-interactive.png", alt: "Side view of a mountain bicycle. Select a blue marker or a component button below." }));
    const controls = h("div", { class: "bike-part-buttons", role: "group", "aria-label": "Bicycle components" });
    function choose(part) {
      picture.querySelectorAll("button").forEach(b => { const active = b.dataset.part === part.name; b.classList.toggle("active", active); b.setAttribute("aria-pressed", String(active)); });
      controls.querySelectorAll("button").forEach(b => { const active = b.dataset.part === part.name; b.classList.toggle("active", active); b.setAttribute("aria-pressed", String(active)); });
      const hits = data.symptoms.filter(s => part.cats.includes(s.category));
      results.replaceChildren(h("h3", {}, part.name + " symptoms"), hits.length ? h("ul", {}, hits.map(s => h("li", {}, h("a", { href: "#/symptom/" + s.id }, s.name)))) : h("p", {}, "No symptoms in this category yet."));
      notifyHeight();
    }
    bikeParts.forEach((part, i) => {
      const attrs = { type: "button", "aria-label": "Select " + part.name, "aria-pressed": "false", title: part.name, "data-part": part.name, onclick: () => choose(part) };
      picture.append(h("button", { ...attrs, class: "bike-hotspot", style: "left:" + part.x + "%;top:" + part.y + "%" }, String(i + 1)));
      controls.append(h("button", { ...attrs }, part.name));
    });
    return h("section", { class: "bike-chooser" }, h("h2", {}, "Explore the bicycle"), h("p", {}, "Click a blue marker on the bike, or choose a component below. Then select a symptom to start troubleshooting."), picture, controls, results);
  }

  /* ---------- Views ---------- */
  function viewHome(showBrowse = false) {
    flow = null;
    const cats = ["All", ...[...new Set(data.symptoms.map(s => s.category))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))];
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
      list.replaceChildren(...(hits.length ? Object.entries(groups).sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" })).map(([cat, subs]) =>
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

    if (showBrowse) {
      render(h("h1", {}, "Browse all symptoms"),
        h("p", { class: "lead" }, "Search or filter symptoms to start troubleshooting."),
        search, chips("Category", cats, "category"), chips("Level", levels, "level"), list);
      refresh();
    } else {
      render(h("p", { class: "lead" }, "Select a bicycle part to find the related symptoms and start diagnosing."), bikeChooser());
    }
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
      h("div", { class: "question", role: "group", "aria-live": "polite" },
        h("p", { class: "q-text" }, q.text),
        h("div", { class: "answers" }, opts.map(answerBtn))),
      h("div", { class: "row" },
        flow.history.length ? h("button", { type: "button", class: "link", onclick: () => { const last = flow.history.pop(); flow.current = last.qid; viewSymptom(id); } }, "\u2190 Previous question") : null,
        flow.history.length ? h("button", { type: "button", class: "link", onclick: () => { flow = null; viewSymptom(id); } }, "Start over") : null),
      s.infoQuestions.length ? h("section", { class: "panel" }, h("h2", {}, "Other things to check"),
        h("ul", {}, s.infoQuestions.filter(i => data.questions[i]).map(i => h("li", {}, data.questions[i].text)))) : null,
      (s.relatedSymptoms || []).length ? h("section", { class: "panel" }, h("h2", {}, "Other symptoms to check"),
        h("ul", {}, s.relatedSymptoms.map(rid => data.symptoms.find(x => x.id === rid)).filter(Boolean).map(other => h("li", {}, h("a", { href: "#/symptom/" + other.id, onclick: () => { flow = null; } }, other.name))))) : null);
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
    const byCat = {};
    Object.values(data.tools).forEach(t => (byCat[t.category] ||= []).push(t.name));
    render(h("a", { class: "back", href: "#/" }, "\u2190 All symptoms"), h("h1", {}, "Tool library"),
      ...Object.entries(byCat).map(([c, names]) => h("section", { class: "panel" }, h("h2", {}, c), h("ul", { class: "cols" }, names.sort().map(n => h("li", {}, n))))));
  }

  /* ---------- Router ---------- */
  function route() {
    if (!data) return;
    const [path, qs] = location.hash.replace(/^#/, "").split("?");
    const parts = path.split("/").filter(Boolean);
    const params = new URLSearchParams(qs || "");
    const nav = document.querySelector("nav");
    if (nav && !nav.querySelector('a[href="#/browse"]')) {
      const browseLink = h("a", { href: "#/browse" }, "Browse all symptoms");
      const toolsLink = nav.querySelector('a[href="#/tools"]');
      if (toolsLink) toolsLink.before(browseLink);
      else nav.append(browseLink);
    }
    const activeHref = parts[0] === "tools" ? "#/tools" : parts[0] === "browse" ? "#/browse" : "#/";
    document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === activeHref));
    if (parts[0] === "symptom" && parts[1]) viewSymptom(parts[1]);
    else if (parts[0] === "diagnosis" && parts[1]) viewDiagnosis(parts[1], params.get("from"));
    else if (parts[0] === "tools") viewTools();
    else if (parts[0] === "browse") viewHome(true);
    else viewHome(false);
  }

  fetch("data/mentor-data.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(j => { data = j; window.addEventListener("hashchange", route); route(); })
    .catch(e => render(h("p", { class: "error" }, "Could not load the repair data (" + e.message + "). If you opened index.html directly from your computer, serve the folder instead: python -m http.server")));
})();
