#!/usr/bin/env python3
"""Convert the BikeShop workbook into data/mentor-data.json (the only file the app loads).

Usage:  python tools/build_data.py [path/to/workbook.xlsx]
Needs:  pip install pandas openpyxl
Prints a data-quality report; it never silently drops rows.
"""
import json, sys
from collections import defaultdict
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "BikeShopDatabaseV06.xlsx"
out = ROOT / "data" / "mentor-data.json"

x = pd.read_excel(src, sheet_name=None, dtype=str)
x = {k: v.dropna(how="all").dropna(axis=1, how="all").fillna("").apply(lambda c: c.str.strip()) for k, v in x.items()}

S, Q, M = x["Symptoms"], x["Diagnostic_Question_Bank"], x["Symptoms_Diagnosis_Map"]
D, T, DD = x["Diagnoses"], x["Decision_Tree_Logic"], x["Diagnosis_Details"]
W, R, RT = x["Safety_Warnings"], x["Repair_Procedures"], x["Required_Tools"]
B, TL = x["BBB4_References"], x["Tool_Library"]

# --- tree ---------------------------------------------------------------
tree = defaultdict(dict)
for r in T.itertuples():
    tree[r.QuestionID][r.Answer] = r.NextStep

questions = {}
for r in Q.itertuples():
    questions[r.QuestionID] = {"text": r.Question, "seq": int(r.Sequence), "answers": tree.get(r.QuestionID, {})}

diag_ids = set(D.DiagnosisID)

# --- diagnoses ------------------------------------------------------------
details = DD.set_index("DiagnosisID").to_dict("index")
warn = defaultdict(list); [warn[r.DiagnosisID].append(r.Warning) for r in W.itertuples()]
repairs = defaultdict(list); [repairs[r.DiagnosisID].append(r.Repair) for r in R.itertuples()]
tools_for = defaultdict(list); [tools_for[r.DiagnosisID].append(r.ToolID) for r in RT.itertuples()]
bbb4 = defaultdict(list); [bbb4[r.DiagnosisID].append(r.RelevantSection) for r in B.itertuples()]

diagnoses = {}
for r in D.itertuples():
    d = details.get(r.DiagnosisID, {})
    diagnoses[r.DiagnosisID] = {
        "name": r.Diagnosis, "category": r.Category,
        "difficulty": d.get("Difficulty", ""), "safetyCritical": d.get("SafetyCritical", "") == "Yes",
        "repairLevel": d.get("RepairLevel", ""), "rideable": d.get("Rideable", ""),
        "studentRepairable": d.get("StudentRepairable", ""), "timeEstimate": d.get("TimeEstimate", ""),
        "warnings": warn[r.DiagnosisID], "repairs": repairs[r.DiagnosisID],
        "tools": tools_for[r.DiagnosisID], "bbb4": bbb4[r.DiagnosisID],
    }

tools = {r.ToolID: {"name": r.ToolName, "category": r.Category} for r in TL.itertuples()}

# --- symptoms -------------------------------------------------------------
mapped = defaultdict(list); [mapped[r.SymptomID].append(r.DiagnosisID) for r in M.itertuples()]
level_col = [c for c in S.columns if c not in ("Symptom", "SymptomID", "Category", "Subcategory")][0]
symptoms, report = [], []
for r in S.itertuples():
    qs = sorted([(q["seq"], qid) for qid, q in questions.items() if qid.split("-")[0] == r.SymptomID])
    qids = [qid for _, qid in qs]
    with_tree = [q for q in qids if questions[q]["answers"]]
    entry = with_tree[0] if with_tree else None
    seen, reach, stack = set(), set(), [entry] if entry else []
    while stack:
        n = stack.pop()
        if n in seen: continue
        seen.add(n)
        if n in diag_ids: reach.add(n)
        elif n in questions: stack += list(questions[n]["answers"].values())
    info = [q for q in qids if q not in seen]          # asked-about but not part of the tree
    m = set(mapped[r.SymptomID])
    if reach != m:
        report.append(f"{r.SymptomID}: tree reaches {sorted(reach - m)} not in map; map lists {sorted(m - reach)} the tree never reaches")
    symptoms.append({"id": r.SymptomID, "name": r.Symptom, "category": r.Category, "subcategory": r.Subcategory,
                     "level": getattr(r, level_col, ""), "entry": entry, "infoQuestions": info,
                     "possibleDiagnoses": mapped[r.SymptomID]})

# --- integrity checks -----------------------------------------------------
problems = []
for qid, q in questions.items():
    for a, nxt in q["answers"].items():
        if nxt not in questions and nxt not in diag_ids: problems.append(f"{qid} / {a} -> unknown '{nxt}'")
for did in diag_ids:
    for t in diagnoses[did]["tools"]:
        if t not in tools: problems.append(f"{did}: unknown tool {t}")

out.write_text(json.dumps({"symptoms": symptoms, "questions": questions, "diagnoses": diagnoses, "tools": tools},
                          separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
print(f"Wrote {out.relative_to(ROOT)}: {len(symptoms)} symptoms, {len(questions)} questions, {len(diagnoses)} diagnoses, {len(tools)} tools")
print(f"\nBROKEN LINKS ({len(problems)})"); [print("  ", p) for p in problems]
print(f"\nTREE vs SYMPTOM_DIAGNOSIS_MAP MISMATCHES ({len(report)})"); [print("  ", p) for p in report]
