"""Inspect a local research packet. No network, broker, database or model calls."""
import json
import sys
from datetime import datetime
from pathlib import Path


class Invalid(ValueError):
    pass


def fields(record, names):
    if type(record) is not dict or set(record) != set(names.split()):
        raise Invalid("SCHEMA")


def items(value):
    if type(value) is not list:
        raise Invalid("EXPECTED_LIST")
    return value


def word(value):
    if not isinstance(value, str) or not value.strip():
        raise Invalid("EMPTY_TEXT")
    return value


def instant(value):
    try:
        dt = datetime.fromisoformat(word(value).replace("Z", "+00:00"))
    except ValueError:
        raise Invalid("TIMESTAMP") from None
    if dt.utcoffset() is None:
        raise Invalid("TIMEZONE")
    return dt


def vendor(value):
    name, slash, version = word(value).partition("/")
    if not slash or not name.strip() or not version.strip():
        raise Invalid("MODEL")
    return name.strip().lower()


def inspect(p):
    fields(p, "run_id harness_version as_of evidence work council chair fund_manager local_risk")
    word(p["run_id"])
    word(p["harness_version"])
    cutoff = instant(p["as_of"])
    reasons = set()
    ids = set()
    for e in items(p["evidence"]):
        fields(e, "id source published_at observed_at ingested_at effective_at revision_id")
        key = word(e["id"])
        if key in ids:
            raise Invalid("DUPLICATE_EVIDENCE")
        ids.add(key)
        word(e["source"])
        word(e["revision_id"])
        for name in ("observed_at", "ingested_at", "effective_at"):
            instant(e[name])
        if instant(e["published_at"]) > cutoff:
            reasons.add("FUTURE_EVIDENCE")
    if not ids:
        reasons.add("MISSING_EVIDENCE")

    def opinion(row):
        word(row["finding"])
        refs = items(row["refs"])
        if not refs or any(word(ref) not in ids for ref in refs):
            reasons.add("UNSUPPORTED_CLAIM")
        return word(row["session"]), vendor(row["model"])

    roles = "fundamental sentiment news technical bull bear facilitator trader risky neutral safe".split()
    work = p["work"]
    if type(work) is not dict or set(work) - set(roles):
        raise Invalid("WORK_ROLES")
    if set(roles) - set(work):
        reasons.add("MISSING_STAGE")
    producers = set()
    for row in work.values():
        fields(row, "finding refs session model")
        producers.add(opinion(row)[0])

    lenses = {"failure", "value", "alternative", "data", "portfolio"}
    seen, labels, reviewers, targets, vendors = set(), set(), set(), set(), set()
    for row in items(p["council"]):
        fields(row, "lens label session model finding refs review_of critique unresolved")
        session, maker = opinion(row)
        vendors.add(maker)
        lens, label, target = map(word, (row["lens"], row["label"], row["review_of"]))
        if lens not in lenses or lens in seen or label not in list("ABCDE") or label in labels:
            raise Invalid("COUNCIL_ROSTER")
        if session in producers or session in reviewers or target == label:
            reasons.add("REVIEW_NOT_INDEPENDENT")
        if type(row["unresolved"]) is not bool:
            raise Invalid("UNRESOLVED_FLAG")
        if row["unresolved"]:
            reasons.add("MATERIAL_OBJECTION")
        word(row["critique"])
        seen.add(lens)
        labels.add(label)
        reviewers.add(session)
        targets.add(target)
    if seen != lenses or not targets.issubset(labels):
        reasons.add("INCOMPLETE_PANEL")
    if len(vendors) < 2:
        reasons.add("SINGLE_VENDOR_COUNCIL")

    for role in ("chair", "fund_manager"):
        row = p[role]
        fields(row, "session model finding refs verdict")
        session = opinion(row)[0]
        if session in producers or session in reviewers:
            reasons.add("REVIEW_NOT_INDEPENDENT")
        reviewers.add(session)
        if row["verdict"] not in ("advance", "hold"):
            raise Invalid("VERDICT")
        if row["verdict"] == "hold":
            reasons.add("REVIEW_HOLD")

    if p["local_risk"] not in ("pass", "block", "unknown"):
        raise Invalid("RISK_STATUS")
    if p["local_risk"] != "pass":
        reasons.add("LOCAL_RISK_" + p["local_risk"].upper())
    return sorted(reasons)


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise Invalid("DUPLICATE_FIELD")
        result[key] = value
    return result


def main(args):
    if len(args) != 1:
        print("Usage: python3 gate.py PACKET.json", file=sys.stderr)
        return 1
    try:
        packet = json.loads(Path(args[0]).read_text(encoding="utf-8"), object_pairs_hook=unique)
        reasons = inspect(packet)
    except Invalid as err:
        print("INVALID", err)
        return 1
    except (OSError, ValueError, RecursionError):
        print("INVALID INPUT")
        return 1
    print("HOLD " + ", ".join(reasons) if reasons else "READY_FOR_OWNER")
    return 2 if reasons else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
