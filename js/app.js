/* Bike Shop Mentor - UI. All text is inserted with textContent (never innerHTML). */
(function () {
  "use strict";

  const $app = document.getElementById("app");
  let data = null;
  let flow = null;
  const filters = { q: "", category: "All", level: "All" };

  // ---------- Null and missing-value handling ----------

  const arr = (value) => Array.isArray(value) ? value : [];

  const hasValue = (value) => {
    if (value === null || value === undefined) return false;
    const text = String(value).trim().toLowerCase();
    return text !== "" && text !== "null" && text !== "undefined";
  };

  const cleanText = (value) =>
    hasValue(value) ? String(value).trim() : "";

  // ---------- HTML helper ----------

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);

    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }

    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false ||
          kid === "null" || kid === "undefined") continue;

      if (kid.nodeType) {
        el.append(kid);
      } else {
        const value = cleanText(kid);
        if (value) el.append(document.createTextNode(value));
      }
    }

    return el;
  }

  const render = (...nodes) => {
    $app.replaceChildren(...nodes);
    window.scrollTo(0, 0);
    notifyHeight();
  };

  const go = (hash) => {
    location.hash = hash;
  };

  const badge = (text, cls) =>
    h("span", { class: "badge " + (cls || "") }, text);

  const slug = (s) =>
    String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-");

  /* Lets a SharePoint page that hosts us in an iframe know our height. */
  function notifyHeight() {
    try {
      parent.postMessage({
        type: "bike-mentor-height",
        height: document.documentElement.scrollHeight
      }, "*");
    } catch (e) {}
  }

  /* ---------- Views ---------- */

  function viewHome() {
    flow = null;

    const cats = [
      "All",
      ...new Set(
        arr(data.symptoms)
          .map(s => s.category)
          .filter(hasValue)
      )
    ];

    const levels = ["All", "Beginner", "Intermediate", "Advanced"];
    const list = h("div", { id: "symptom-list" });

    const refresh = () => {
      const q = filters.q.toLowerCase();

      const hits = arr(data.symptoms).filter(s =>
        (filters.category === "All" || s.category === filters.category) &&
        (filters.level === "All" || s.level === filters.level) &&
        (!q || (
          [s.name, s.category, s.subcategory]
            .filter(hasValue)
            .join(" ")
        ).toLowerCase().includes(q))
      );

      const groups = {};

      hits.forEach(s => {
        const cat = cleanText(s.category) || "Other";
        const sub = cleanText(s.subcategory) || "General";

        ((groups[cat] ||= {})[sub] ||= []).push(s);
      });

      list.replaceChildren(
        ...(hits.length
          ? Object.entries(groups).map(([cat, subs]) =>
              h("section", { class: "group" },
                h("h2", {}, cat),
                Object.entries(subs).map(([sub, items]) =>
                  h("div", {},
                    h("h3", {}, sub),
                    h("ul", { class: "cards" },
                      items.map(s =>
                        h("li", {},
                          h("a", {
                            class: "card",
                            href: "#/symptom/" + s.id
                          },
                            h("span", { class: "card-title" }, s.name),
                            hasValue(s.level)
                              ? badge(s.level, "lvl-" + slug(s.level))
                              : null
                          )
                        )
                      )
                    )
                  )
                )
              )
            )
          : [
              h("p", { class: "muted" },
                "No symptoms match. Try a different word or clear the filters.")
            ]
        )
      );

      notifyHeight();
    };

    const chips = (label, values, key) =>
      h("div", {
        class: "chips",
        role: "group",
        "aria-label": label
      },
        values.map(v =>
          h("button", {
            type: "button",
            class: "chip" + (filters[key] === v ? " on" : ""),
            "aria-pressed": String(filters[key] === v),
            onclick: (e) => {
              filters[key] = v;

              e.currentTarget.parentNode
                .querySelectorAll(".chip")
                .forEach(c => {
                  const on = c.textContent === v;
                  c.classList.toggle("on", on);
                  c.setAttribute("aria-pressed", on);
                });

              refresh();
            }
          }, v)
        )
      );

    const search = h("input", {
      type: "search",
      id: "search",
      placeholder: "Search symptoms (e.g. squeal, skipping, flat)",
      value: filters.q,
      "aria-label": "Search symptoms",
      oninput: (e) => {
        filters.q = e.target.value;
        refresh();
      }
    });

    render(
      h("p", { class: "lead" },
        "What is the bike doing? Pick the closest symptom and answer a few questions to narrow down the cause."),
      search,
      chips("Category", cats, "category"),
      chips("Level", levels, "level"),
      list
    );

    refresh();
  }

  function viewSymptom(id) {
    const s = arr(data.symptoms).find(x => x && x.id === id);

    if (!s) return viewHome();

    if (!flow || flow.symptomId !== id) {
      flow = {
        symptomId: id,
        history: [],
        current: s.entry
      };
    }

    const cur = flow.current;

    if (!hasValue(cur)) return viewHome();

    if (Engine.isDiagnosis(data, cur)) {
      return go("#/diagnosis/" + cur + "?from=" + id);
    }

    const q = data.questions && data.questions[cur];

    if (!q || !hasValue(q.text)) return viewHome();

    const opts = arr(Engine.options(data, cur)).filter(hasValue);

    const answerBtn = (answer) =>
      h("button", {
        type: "button",
        class: "answer" +
          (answer === "Yes" ? " yes" :
           answer === "No" ? " no" : ""),
        onclick: () => {
          flow.history.push({
            qid: cur,
            answer
          });

          flow.current = Engine.next(data, cur, answer);
          viewSymptom(id);
        }
      }, answer);

    // Build only complete history entries.
    const historyItems = arr(flow.history)
      .map(item => {
        const questionText = cleanText(
          data.questions &&
          data.questions[item.qid] &&
          data.questions[item.qid].text
        );

        const answer = cleanText(item.answer);

        if (!questionText && !answer) return null;

        return h("li", {},
          questionText,
          questionText && answer ? " " : "",
          answer ? h("strong", {}, answer) : null
        );
      })
      .filter(Boolean);

    // Ignore invalid information-question references.
    const infoItems = arr(s.infoQuestions)
      .map(questionId =>
        cleanText(
          data.questions &&
          data.questions[questionId] &&
          data.questions[questionId].text
        )
      )
      .filter(Boolean);

    render(
      h("a", {
        class: "back",
        href: "#/"
      }, "\u2190 All symptoms"),

      h("div", { class: "meta" },
        hasValue(s.category) ? badge(cleanText(s.category)) : null,
        hasValue(s.subcategory) ? badge(cleanText(s.subcategory)) : null,
        hasValue(s.level)
          ? badge(cleanText(s.level), "lvl-" + slug(cleanText(s.level)))
          : null
      ),

      hasValue(s.name)
        ? h("h1", {}, cleanText(s.name))
        : null,

      historyItems.length
        ? h("ol", {
            class: "trail",
            "aria-label": "Your answers so far"
          }, historyItems)
        : null,

      h("div", {
        class: "question",
        role: "group",
        "aria-live": "polite"
      },
        h("p", { class: "q-text" }, cleanText(q.text)),
        h("div", { class: "answers" }, opts.map(answerBtn))
      ),

      h("div", { class: "row" },

        flow.history.length
          ? h("button", {
              type: "button",
              class: "link",
              onclick: () => {
                const last = flow.history.pop();
                flow.current = last.qid;
                viewSymptom(id);
              }
            }, "\u2190 Previous question")
          : null,

        flow.history.length
          ? h("button", {
              type: "button",
              class: "link",
              onclick: () => {
                flow = null;
                viewSymptom(id);
              }
            }, "Start over")
          : null
      ),

      infoItems.length
        ? h("div", { class: "panel" },
            h("summary", {},
              "Other things worth checking on this bike"),
            h("ul", {},
              infoItems.map(item => h("li", {}, item))
            )
          )
        : null
    );
  }

  /* ---------- Diagnosis ---------- */

  function viewDiagnosis(id, fromSymptom) {
    const d = data.diagnoses && data.diagnoses[id];

    if (!d) return viewHome();

    const sym = fromSymptom
      ? arr(data.symptoms).find(x => x.id === fromSymptom)
      : null;

    const ride = {
      Yes: ["Rideable", "ok"],
      Caution: ["Ride with caution", "warn"],
      No: ["Do not ride", "bad"]
    }[d.rideable] || null;

    const student = {
      "Yes": "Student can repair",
      "Teacher Assist": "Teacher assist needed",
      "Teacher Only": "Teacher only"
    }[d.studentRepairable] ||
      (hasValue(d.studentRepairable) ? d.studentRepairable : null);

    const time = hasValue(d.timeEstimate)
      ? d.timeEstimate + " min"
      : null;

    const others = sym
      ? arr(sym.possibleDiagnoses)
          .filter(x => x !== id && data.diagnoses[x])
      : [];

    const warnings = arr(d.warnings).filter(hasValue);
    const tools = arr(d.tools).filter(hasValue);
    const steps = arr(d.steps).filter(st =>
      st && (hasValue(st.title) || hasValue(st.detail))
    );
    const repairs = arr(d.repairs).filter(hasValue);
    const bbb4 = arr(d.bbb4).filter(hasValue);

    render(
      sym
        ? h("a", {
            class: "back",
            href: "#/symptom/" + sym.id,
            onclick: () => {
              if (flow && flow.symptomId === sym.id) {
                const last = flow.history.pop();
                if (last) flow.current = last.qid;
              }
            }
          }, "\u2190 Back to \u201c" + cleanText(sym.name) + "\u201d")
        : h("a", {
            class: "back",
            href: "#/"
          }, "\u2190 All symptoms"),

      h("div", { class: "meta" },
        hasValue(d.category) ? badge(d.category) : null,
        hasValue(d.difficulty)
          ? badge(d.difficulty, "lvl-" + slug(d.difficulty))
          : null
      ),

      hasValue(d.name) ? h("h1", {}, d.name) : null,

      (d.safetyCritical || warnings.length || ride)
        ? h("div", {
            class: "safety " +
              (d.safetyCritical || d.rideable === "No" ? "bad" : "warn")
          },
            h("strong", {},
              d.safetyCritical ? "Safety-critical" : "Safety"),
            ride
              ? h("span", {
                  class: "ride " + ride[1]
                }, ride[0])
              : null,
            warnings.map(w => h("p", {}, w))
          )
        : null,

      h("dl", { class: "facts" },
        fact("Repair type", d.repairLevel),
        fact("Time estimate", time),
        fact("Who can do it", student),
        fact("Difficulty", d.difficulty)
      ),

      tools.length
        ? h("section", { class: "panel" },
            h("h2", {}, "Tools needed"),
            h("ul", {},
              tools.map(t => {
                const tool = data.tools[t];

                return h("li", {},
                  tool && hasValue(tool.name) ? tool.name : t,
                  tool && hasValue(tool.category)
                    ? h("span", {
                        class: "muted"
                      }, " \u00b7 " + tool.category)
                    : null
                );
              })
            )
          )
        : null,

      steps.length
        ? h("section", { class: "panel steps" },
            h("h2", {}, "Repair steps"),
            h("p", { class: "muted" },
              "Tick each step off as you go."),
            h("ol", { class: "steps-list" },
              steps.map(st =>
                h("li", {},
                  h("label", {},
                    h("input", { type: "checkbox" }),
                    h("span", { class: "step-text" },
                      hasValue(st.title)
                        ? h("strong", {}, st.title)
                        : null,
                      hasValue(st.detail)
                        ? h("span", {
                            class: "step-detail"
                          }, st.detail)
                        : null
                    )
                  )
                )
              )
            )
          )
        : repairs.length
          ? h("section", { class: "panel steps" },
              h("h2", {}, "Repair"),
              h("ul", {},
                repairs.map(r => h("li", {}, r))
              )
            )
          : null,

      bbb4.length
        ? h("section", { class: "panel" },
            h("h2", {},
              "Big Blue Book of Bicycle Repair (BBB4)"),
            h("ul", {},
              bbb4.map(r => h("li", {}, r))
            )
          )
        : null,

      ytQueries(d).length
        ? h("section", { class: "panel youtube" },
            h("h2", {}, "Watch a video"),
            h("p", { class: "muted" },
              "Opens a YouTube search in a new tab. Check that the video matches your bike before you follow it."),
            h("ul", { class: "yt-links" },
              ytQueries(d).map(q =>
                h("li", {},
                  h("a", {
                    href: ytUrl(q),
                    target: "_blank",
                    rel: "noopener noreferrer"
                  }, "\u25b6 " + q)
                )
              )
            )
          )
        : null,

      others.length
        ? h("section", { class: "panel" },
            h("h2", {}, "Other possible causes of this symptom"),
            h("ul", {},
              others.map(o =>
                h("li", {},
                  h("a", {
                    href: "#/diagnosis/" + o + "?from=" + sym.id
                  }, data.diagnoses[o].name)
                )
              )
            )
          )
        : null,

      h("div", { class: "row" },
        sym
          ? h("button", {
              type: "button",
              class: "link",
              onclick: () => {
                flow = null;
                go("#/symptom/" + sym.id);
                viewSymptom(sym.id);
              }
            }, "Start this symptom over")
          : null,

        h("a", {
          class: "link",
          href: "#/"
        }, "New symptom")
      )
    );
  }

  /* ---------- Shared helpers ---------- */

  const fact = (label, val) =>
    hasValue(val)
      ? h("div", {},
          h("dt", {}, label),
          h("dd", {}, val)
        )
      : null;

  const ytUrl = (q) =>
    "https://www.youtube.com/results?search_query=" +
    encodeURIComponent(q);

  const ytQueries = (d) => {
    const name = cleanText(d && d.name);

    return name
      ? [
          "how to fix " + name + " bike",
          name + " bike repair tutorial",
          name + " Park Tool"
        ]
      : [];
  };

  /* ---------- Tool library ---------- */

  function viewTools() {
    const byCat = {};

    Object.values(data.tools || {})
      .filter(t =>
        t &&
        hasValue(t.category) &&
        hasValue(t.name)
      )
      .forEach(t =>
        (byCat[t.category] ||= []).push(t.name)
      );

    render(
      h("a", {
        class: "back",
        href: "#/"
      }, "\u2190 All symptoms"),

      h("h1", {}, "Tool library"),

      Object.entries(byCat).map(([category, names]) =>
        h("section", { class: "panel" },
          h("h2", {}, category),
          h("ul", { class: "cols" },
            names.sort().map(name =>
              h("li", {}, name)
            )
          )
        )
      )
    );
  }

  /* ---------- Router ---------- */

  function route() {
    if (!data) return;

    const [path, qs] = location.hash
      .replace(/^#/, "")
      .split("?");

    const parts = path.split("/").filter(Boolean);
    const params = new URLSearchParams(qs || "");

    document.querySelectorAll("nav a").forEach(a =>
      a.classList.toggle(
        "on",
        a.getAttribute("href") ===
          "#/" + (parts[0] === "tools" ? "tools" : "")
      )
    );

    if (parts[0] === "symptom" && parts[1]) {
      viewSymptom(parts[1]);
    } else if (parts[0] === "diagnosis" && parts[1]) {
      viewDiagnosis(parts[1], params.get("from"));
    } else if (parts[0] === "tools") {
      viewTools();
    } else {
      viewHome();
    }
  }

  /* ---------- Load repair data ---------- */

  fetch("data/mentor-data.json")
    .then(r => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    })
    .then(j => {
      data = j || {};

      data.symptoms = arr(data.symptoms);
      data.questions = data.questions || {};
      data.diagnoses = data.diagnoses || {};
      data.tools = data.tools || {};

      window.addEventListener("hashchange", route);
      route();
    })
    .catch(e => {
      render(
        h("p", { class: "error" },
          "Could not load the repair data (" +
          e.message +
          "). If you opened index.html directly from your computer, serve the folder instead: python -m http.server"
        )
      );
    });

})();
