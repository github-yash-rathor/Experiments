#!/usr/bin/env python3
"""Add short in-node notes to DISTI_SUPPORT_TASKS in local n8n SQLite."""
import json
import sqlite3
from pathlib import Path

WF_ID = "URQfZnoQgpuZvCxX"
DB = Path("/Users/yash.rathor/IdeaProjects/MyWork/Experiments/N8N/n8n-data/database.sqlite")

NOTES = {
    "Schedule · 9:30 IST": "Production trigger: daily 9:30 Asia/Kolkata; starts VM + DD branches.",
    "Manual · test run": "Manual full run; same paths as schedule (use to verify before publish).",
    "VM · Jira open tickets": "Jira: open IAAS VM support tickets for this run.",
    "VM · Classify tickets": "Sets hasTickets from Jira result count.",
    "VM · Has tickets?": "If no tickets, skip VM sheet writes; still build VM summary for Slack.",
    "VM · Create today tab": "Google Sheets: ensure today's tab on IAAS-VM workbook.",
    "VM · Forward Jira issues": "Pass-through of Jira issues to row mapping.",
    "VM · Map ticket columns": "Maps Jira fields to sheet columns (Key, Service, etc.).",
    "VM · Sort by service": "Sort ticket rows by service name before append.",
    "VM · Append ticket rows": "Append mapped ticket rows to today's VM sheet tab.",
    "VM · Build VM summary": "Counts + by-service grouping for Slack merge (Merge input 0).",
    "DD · Time window (9:30→now)": "Computes Datadog from/to and today_label (yyyy-MM-dd) for sheet tab.",
    "DD API · Import job": "Datadog errors: disti-import-job in the run window.",
    "DD API · Product fetch": "Datadog errors: disti-product-fetch-job in the run window.",
    "DD API · DPM": "Datadog errors: disti-product-manager in the run window.",
    "DD API · Connector": "Datadog errors: disti-connector in the run window.",
    "DD API · Shipping": "Datadog errors: shipping-connector in the run window.",
    "DD · Merge API responses": "Waits for all five DD API responses in fixed stream order.",
    "DD · Parse & tag streams": "Flatten logs, tag streamLabel, filter JVM noise; targetSheet = today.",
    "DD · Dedupe errors": "Dedupe by log id and message fingerprint; emits _empty sentinel if none.",
    "DD · Read today tab": "Read existing rows on today's DISTI-Support tab (dedupe against sheet).",
    "DD · New rows or ALL CLEAR": "New errors only, or one ALL CLEAR row when window has no errors.",
    "DD · Ensure today tab": "Create today's yyyy-MM-dd tab on DISTI-Support if missing.",
    "DD · Format sheet rows": "Sheet columns + Datadog HYPERLINK formula for URL.",
    "DD · Append error rows": "Append formatted rows to DISTI-Support.",
    "DD · Aggregate for Slack": "Per-stream counts/samples for Slack (parallel to sheet append).",
    "Combine VM + DD": "Merge: VM summary (0) + DD aggregate (1) before Slack blocks.",
    "Slack · Build blocks": "Block Kit JSON from merged VM + DD payload.",
    "Slack · Post summary": "Post to support channel C090CC2BU2F.",
}


def main() -> None:
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute("SELECT nodes FROM workflow_entity WHERE id = ?", (WF_ID,))
    row = cur.fetchone()
    if not row:
        raise SystemExit(f"Workflow {WF_ID} not found in {DB}")
    nodes = json.loads(row[0])
    updated = 0
    for n in nodes:
        name = n.get("name", "")
        if name.startswith("Note ·"):
            continue
        if name in NOTES:
            n["notes"] = NOTES[name]
            n["notesInFlow"] = True
            updated += 1
    cur.execute(
        "UPDATE workflow_entity SET nodes = ?, updatedAt = datetime('now') WHERE id = ?",
        (json.dumps(nodes), WF_ID),
    )
    conn.commit()
    conn.close()
    print(f"Updated in-node notes on {updated} nodes.")


if __name__ == "__main__":
    main()