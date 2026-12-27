#!/usr/bin/env python3
"""Cross-check the Step 4 engine with an independent Python Fraction oracle.

Usage: python3 tests/math-oracle.py server/proof.ts
Requires Python 3.9+ and Node.js with native TypeScript support. No packages,
network, writes, model, UI or existing fixtures are involved.
"""
import argparse
from collections import Counter
from fractions import Fraction as F
import json
from pathlib import Path
import random
import subprocess
import sys


RUNNER = """
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {verify} = await import(pathToFileURL(process.argv[1]).href);
if (typeof verify !== 'function') throw Error('Expected an exported verify(input)');
const inputs = JSON.parse(readFileSync(0, 'utf8'));
for (const input of inputs) {
  try {
    console.log(JSON.stringify(await verify(input)));
  } catch (e) {
    console.log(JSON.stringify({exception: String(e)}));
  }
}
"""


def direction(m):
    return "rises" if m > 0 else "falls" if m < 0 else "level"


def point(pair):
    return tuple(map(F, pair))


def coefficients(a, b):
    # Determinant form for the intercept. Equal x-values need teacher review.
    x1, y1 = a
    x2, y2 = b
    if x2 == x1:
        return None
    return ((y2 - y1) / (x2 - x1), (x2 * y1 - x1 * y2) / (x2 - x1))


def compatible(line, facts):
    m, c = line
    if "slope" in facts and F(facts["slope"]) != m:
        return False
    if "direction" in facts and facts["direction"] != direction(m):
        return False
    return all(y == m * x + c for x, y in map(point, facts["points"]))


def oracle(case):
    line = coefficients(*map(point, case["source"]))
    facts = case["facts"]
    if (line is None or case["task"] == "read" or
            (case["task"] == "direction" and line[0] == 0)):
        return "needs_review", None
    if not compatible(line, facts):
        return "contradiction", line
    if ((case["task"] == "slope" and "slope" in facts) or
            (case["task"] == "direction" and "direction" in facts)):
        return "answer_revealed", line
    # At least two distinct x constraints have rank two. Repetition has rank one.
    distinct_x = {F(x) for x, _ in facts["points"]}
    if len(distinct_x) >= 2 or "slope" in facts or facts.get("direction") == "level":
        return "sufficient", line
    return "ambiguous", line


def generate(seed, rounds):
    rng = random.Random(seed)
    cases = []

    def add(tag, src, points, task="slope", **clues):
        case = {"source": src, "task": task, "facts": {"points": points, **clues}}
        cases.append((tag, case))

    def draw():
        n = rng.randint(-37, 37)
        if rng.randrange(4) == 0:
            return f"{n / 10:.1f}"
        return str(F(n, rng.choice([1, 1, 2, 3, 4, 5, 7, 11])))

    for _ in range(rounds):
        a = [draw(), draw()]
        b = [draw(), draw()]
        while F(a[0]) == F(b[0]) or F(a[1]) == F(b[1]):
            b = [draw(), draw()]
        src = [a, b]
        x1, y1 = point(a)
        x2, y2 = point(b)
        m, _ = coefficients((x1, y1), (x2, y2))
        rising_or_falling = direction(m)
        # An additional collinear point, independent of the input pair.
        c = [str(2 * x2 - x1), str(2 * y2 - y1)]
        d = [c[0], str(F(c[1]) + F(1, 17))]
        other = [b[0], str(y1 + 2 * (y2 - y1))]
        add("two points", src, [a, b])
        add("teacher order reversed", [b, a], [a, b])
        add("points in a different order", src, [b, a])
        add("learner points differ from source", src, [a, c])
        add("direction from two points", src, [c, b], "direction")
        add("direction explicitly given", src, [a], "direction", direction=rising_or_falling)
        add("explicit slope", src, [], slope=str(m))
        add("one point", src, [a])
        add("repeat", src, [b, b])
        add("direction and one point", src, [a], direction=rising_or_falling)
        add("direction only", src, [], direction=rising_or_falling)
        add("same learner facts with changed source", [a, other], [a], direction=rising_or_falling)
        add("off-line learner coordinate", src, [a, d])
        add("single contradictory clue", src, [d])
        add("direction disagrees", src, [a], direction=direction(-m))
        add("horizontal source", [a, [b[0], a[1]]], [a, [b[0], a[1]]])
        add("opposing directions", src, [c], "direction")
        add("direction from slope", src, [], "direction", slope=str(m))
        add("level direction clue", [a, [b[0], a[1]]], [], direction="level")
        add("missing skill", src, [b], "read")
        add("horizontal binary question", [a, [b[0], a[1]]], [], "direction")
        add("vertical source", [a, [a[0], b[1]]], [a])

    # Presentation equivalence, cancellation, and near-coincident distinct inputs.
    add("same coordinates in different forms", [["-1/2", "0"], ["2", "6"]],
        [["-0.5", "-0.0"], ["-1/2", "0"]])
    add("canonical zero horizontal slope", [["3/7", "-2.50"], ["-8", "-5/2"]],
        [["-1", "-2.5"], ["1", "-5/2"]])
    add("six decimal places", [["0.100001", "0.2"], ["0.100002", "0.200003"]],
        [["0.100001", "0.2"], ["0.100002", "0.200003"]])
    p = [["999983/999984", "1/999979"], ["999984/999985", "-1/999983"]]
    add("close fractions and large exact intermediates", p, p)
    add("nearly matching fraction", p, [p[0], [p[1][0], "-1/999982"]])
    add("negative large integers", [["-999999", "999999"], ["999999", "-999999"]],
        [["1", "-1"], ["-3", "3"]])
    return cases


def decode_line(obj):
    a, b = obj["slope"], obj["intercept"]
    if not (isinstance(a, str) and isinstance(b, str)):
        raise ValueError("Coefficients must be strings")
    line = F(a), F(b)
    if (str(line[0]), str(line[1])) != (a, b):
        raise ValueError(f"Noncanonical coefficients {a}, {b}")
    return line


def check(case, expected, source_line, output):
    if "exception" in output:
        raise ValueError(output["exception"])
    if output.get("verdict") != expected:
        raise ValueError(f"Expected {expected}, got {output.get('verdict')}")
    if source_line is not None:
        if decode_line(output["source"]) != source_line:
            raise ValueError(f"Expected source {tuple(map(str, source_line))}")
    if source_line is not None:
        slope = source_line[0]
        answer = direction(slope) if case["task"] == "direction" else str(slope)
        if expected == "sufficient" and output.get("answer") != answer:
            raise ValueError("Wrong answer to a solvable question")
        if expected in ("ambiguous", "answer_revealed"):
            fix = output["repair"]
            if set(fix["facts"]) != {"points"} or len(fix["facts"]["points"]) != 2:
                raise ValueError("Expected a two-point repair without a stated answer")
            if coefficients(*map(point, fix["facts"]["points"])) != source_line:
                raise ValueError("The revision does not uniquely reconstruct the teacher line")
            if fix["verdict"] != "sufficient" or fix["answer"] != answer:
                raise ValueError("Incorrect verification of revision")
    if expected not in ("ambiguous", "answer_revealed") and "repair" in output:
        raise ValueError("Unexpected repair")
    if expected == "ambiguous":
        witnesses = [decode_line(w) for w in output["witnesses"]]
        if case["task"] == "direction" and {direction(m) for m, _ in witnesses} != {"rises", "falls"}:
            raise ValueError("Expected opposite directions")
        if len(witnesses) != 2 or len({m for m, _ in witnesses}) < 2:
            raise ValueError("Missing two distinct slope witnesses")
        if not all(compatible(line, case["facts"]) for line in witnesses):
            raise ValueError("A witness violates a learner fact")
        return len(witnesses)
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("engine", type=Path)
    parser.add_argument("--seed", type=int, default=20261226)
    parser.add_argument("--rounds", type=int, default=100)
    args = parser.parse_args()
    if args.rounds <= 0:
        parser.error("rounds must be positive")
    cases = generate(args.seed, args.rounds)
    run = subprocess.run(
        ["node", "--input-type=module", "-e", RUNNER, str(args.engine.resolve(strict=True))],
        input=json.dumps([case for _, case in cases]), text=True,
        stdout=subprocess.PIPE, check=True, timeout=90,
    )
    outputs = run.stdout.splitlines()
    if len(outputs) != len(cases):
        sys.exit(f"Expected {len(cases)} JSON results, got {len(outputs)}")
    verdicts, failures, witnesses = Counter(), Counter(), 0
    for index, ((tag, case), text) in enumerate(zip(cases, outputs), start=1):
        expected, line = oracle(case)
        verdicts[expected] += 1
        try:
            witnesses += check(case, expected, line, json.loads(text))
        except (KeyError, ValueError, TypeError, ZeroDivisionError) as exc:
            if not failures[tag] and len(failures) < 10:
                print(f"Case {index} ({tag}) failed: {exc}")
                print("  Input:", json.dumps(case))
                print("  Response:", text[:400])
            failures[tag] += 1
    errors = sum(failures.values())
    print(f"Seed {args.seed}. Passed {len(cases) - errors}/{len(cases)}. "
          f"Verified {witnesses} witness lines.")
    print("Expected verdict counts:", dict(sorted(verdicts.items())))
    if errors:
        print("Failures by case family:", dict(failures))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
