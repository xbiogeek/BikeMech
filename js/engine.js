/* Decision-tree engine. Pure functions, no DOM, so it can be unit-tested in Node. */
(function (root) {
  const Engine = {
    isDiagnosis: (data, id) => Object.prototype.hasOwnProperty.call(data.diagnoses, id),

    /** Answer options for a question, in the order they appear in the sheet. */
    options(data, qid) {
      return Object.keys((data.questions[qid] || {}).answers || {});
    },

    /** Returns the next node id (a question or a diagnosis) or null if the answer is unknown. */
    next(data, qid, answer) {
      const q = data.questions[qid];
      return q && q.answers[answer] ? q.answers[answer] : null;
    },

    /** Walks every path from a symptom's entry question; returns reachable diagnosis ids. */
    reachable(data, symptom) {
      const seen = new Set(), found = new Set(), stack = symptom.entry ? [symptom.entry] : [];
      while (stack.length) {
        const n = stack.pop();
        if (seen.has(n)) continue;
        seen.add(n);
        if (Engine.isDiagnosis(data, n)) { found.add(n); continue; }
        const q = data.questions[n];
        if (q) stack.push(...Object.values(q.answers));
      }
      return { diagnoses: [...found], questions: [...seen].filter(id => data.questions[id]) };
    },

    /** Detects cycles / dead ends; returns an array of problem strings. */
    validate(data) {
      const problems = [];
      for (const s of data.symptoms) {
        if (!s.entry) { problems.push(s.id + ": no entry question"); continue; }
        const visiting = new Set();
        (function walk(n, path) {
          if (Engine.isDiagnosis(data, n)) return;
          const q = data.questions[n];
          if (!q) { problems.push(s.id + ": unknown node " + n); return; }
          if (!Object.keys(q.answers).length) { problems.push(s.id + ": dead end at " + n); return; }
          if (path.includes(n)) { problems.push(s.id + ": loop at " + n); return; }
          for (const nx of Object.values(q.answers)) walk(nx, path.concat(n));
        })(s.entry, []);
      }
      return problems;
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof self !== "undefined" ? self : this);
