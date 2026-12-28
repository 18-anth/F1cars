import assert from "node:assert/strict";
import test from "node:test";
import { crossedFinishLine, getRaceGapText, getRaceStandings } from "../src/data/raceProgress.js";

test("only a forward crossing of the finish line advances a lap", () => {
    assert.equal(crossedFinishLine(0.95, 0.03, 20), true);
    assert.equal(crossedFinishLine(0.95, 0.03, -20), false);
    assert.equal(crossedFinishLine(0.6, 0.1, 20), false);
});

test("standings compare lap and track progress and report the gap to the car ahead", () => {
    const standings = getRaceStandings(
        { lap: 2, t: 0.1 },
        [
            { lap: 2, t: 0.5 },
            { lap: 1, t: 0.6 },
            { lap: 5, t: 0.9, disposed: true },
        ],
    );

    assert.deepEqual(standings.map((racer) => racer.isPlayer), [false, true, false]);
    assert.equal(getRaceGapText(standings), "A 0.4 vueltas del P1");
});

test("the leader's gap is measured from the nearest rival", () => {
    const standings = getRaceStandings({ lap: 4, t: 0.2 }, [{ lap: 3, t: 0.7 }]);
    assert.equal(getRaceGapText(standings), "Ventaja de 0.5 vueltas");
});
