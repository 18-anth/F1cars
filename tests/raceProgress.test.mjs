import assert from "node:assert/strict";
import test from "node:test";
import { allRivalsFinished, crossedFinishLine, getPlayerStartingT, getRaceGapText, getRaceStandings, getStartingGridSlot } from "../src/data/raceProgress.js";

test("player and rival grid slots are behind the finish line in two rows and two lanes", () => {
    const trackLength = 1200;
    const playerT = getPlayerStartingT(trackLength);
    const slots = Array.from({ length: 4 }, (_, index) => getStartingGridSlot(index, trackLength));

    assert.deepEqual(slots.map((slot) => slot.offset), [-3, 3, -3, 3]);
    assert.equal(slots[0].t, slots[1].t);
    assert.equal(slots[2].t, slots[3].t);
    assert.ok(playerT > slots[0].t && slots[0].t > slots[2].t);
    assert.ok(slots.every((slot) => slot.t > 0.95 && slot.t < 1));
    assert.equal(Math.round((1 - playerT) * trackLength), 3);
    assert.equal(Math.round((1 - slots[0].t) * trackLength), 9);
    assert.equal(Math.round((1 - slots[2].t) * trackLength), 15);
});

test("only a forward crossing of the finish line advances a lap", () => {
    assert.equal(crossedFinishLine(0.95, 0.03, 20), true);
    assert.equal(crossedFinishLine(0.95, 0.03, -20), false);
    assert.equal(crossedFinishLine(0.6, 0.1, 20), false);
});

test("standings compare lap and track progress and report the gap to the car ahead", () => {
    const standings = getRaceStandings(
        { lap: 2, t: 0.1, vehicleId: "sport" },
        [
            { lap: 2, t: 0.5, vehicleId: "gtr" },
            { lap: 1, t: 0.6, vehicleId: "corolla" },
            { lap: 5, t: 0.9, disposed: true },
        ],
    );

    assert.deepEqual(standings.map((racer) => racer.isPlayer), [false, true, false]);
    assert.deepEqual(standings.map((racer) => racer.vehicleId), ["gtr", "sport", "corolla"]);
    assert.equal(getRaceGapText(standings), "A 0.4 vueltas del P1");
});

test("the leader's gap is measured from the nearest rival", () => {
    const standings = getRaceStandings({ lap: 4, t: 0.2 }, [{ lap: 3, t: 0.7 }]);
    assert.equal(getRaceGapText(standings), "Ventaja de 0.5 vueltas");
});

test("the race only ends as a loss after every active rival finishes", () => {
    assert.equal(allRivalsFinished([{ finished: true }, { finished: false }]), false);
    assert.equal(allRivalsFinished([{ finished: true }, { finished: true }]), true);
    assert.equal(allRivalsFinished([{ disposed: true }]), false);
});
