// node tools/test_engine.js  -- walks every symptom's tree and checks it ends in diagnoses
const Engine = require("../js/engine.js");
const data = require("../data/mentor-data.json");
const problems = Engine.validate(data);
const s = data.symptoms.map(x => Engine.reachable(data, x).diagnoses.length);
console.log(`${data.symptoms.length} symptoms, min/max diagnoses per symptom: ${Math.min(...s)}/${Math.max(...s)}`);
if (problems.length) { console.error("PROBLEMS:\n" + problems.join("\n")); process.exit(1); }
console.log("Tree OK: no loops, dead ends or unknown nodes.");
