import { describe, expect, it } from "vitest";

import {
  callHeadcountTextFor,
  callIsReconnecting,
  callViewReportsReconnect,
  isWideStageGrid,
  stageGridClassFor,
  stageModeFor,
  stageTileClassFor,
} from "@/lib/vozzera/voice-stage";
import type { CallViewReconnectInputs, StageInputs } from "@/lib/vozzera/voice-stage";

const makeInputs = (overrides: Partial<StageInputs> = {}): StageInputs => ({
  status: "connected",
  hasScreenShares: false,
  hasExitNotice: false,
  hasJoinFailure: false,
  ...overrides,
});

const makeReconnect = (
  overrides: Partial<CallViewReconnectInputs> = {},
): CallViewReconnectInputs => ({
  status: "connected",
  connectionState: "reconnecting",
  callViewVisible: true,
  ...overrides,
});

const LOCAL = { isLocal: true };
const REMOTE = { isLocal: false };

describe("stageModeFor", () => {
  it("shows the tiles in a connected call", () => {
    expect(stageModeFor(makeInputs())).toBe("tiles");
  });

  it("keeps the tiles while away", () => {
    expect(stageModeFor(makeInputs({ status: "away" }))).toBe("tiles");
  });

  it("gives the stage to screen shares", () => {
    expect(stageModeFor(makeInputs({ hasScreenShares: true }))).toBe("shares");
  });

  it("shows the joining state while connecting", () => {
    expect(stageModeFor(makeInputs({ status: "connecting" }))).toBe("joining");
  });

  it("drops a previous failure while a new attempt connects", () => {
    expect(stageModeFor(makeInputs({ status: "connecting", hasJoinFailure: true }))).toBe(
      "joining",
    );
  });

  it("shows the exit notice after leaving", () => {
    expect(stageModeFor(makeInputs({ status: "idle", hasExitNotice: true }))).toBe("exit-notice");
  });

  it("shows the join failure after a failed attempt", () => {
    expect(stageModeFor(makeInputs({ status: "idle", hasJoinFailure: true }))).toBe("join-failed");
  });

  it("puts the join failure ahead of an older exit notice", () => {
    expect(
      stageModeFor(makeInputs({ status: "idle", hasExitNotice: true, hasJoinFailure: true })),
    ).toBe("join-failed");
  });

  it("ignores a join failure once connected", () => {
    expect(stageModeFor(makeInputs({ hasJoinFailure: true }))).toBe("tiles");
  });
});

describe("callHeadcountTextFor", () => {
  it("says nothing before anyone is listed", () => {
    expect(callHeadcountTextFor([])).toBe(null);
  });

  it("tells the user they are alone", () => {
    expect(callHeadcountTextFor([LOCAL])).toBe("Só você na chamada");
  });

  it("counts a single remote person", () => {
    expect(callHeadcountTextFor([REMOTE])).toBe("1 pessoa na chamada");
  });

  it("counts everyone in the call", () => {
    expect(callHeadcountTextFor([LOCAL, REMOTE, REMOTE])).toBe("3 pessoas na chamada");
  });
});

describe("stageGridClassFor", () => {
  it("gives a lone tile one wide column", () => {
    expect(stageGridClassFor(1)).toBe("max-w-2xl grid-cols-1");
  });

  it.each([2, 3, 4])("uses two columns at every width for %i people", (count) => {
    expect(stageGridClassFor(count)).toBe("max-w-4xl grid-cols-2");
  });

  it("adds a third column on wide screens from five people", () => {
    expect(stageGridClassFor(5)).toBe("max-w-4xl grid-cols-2 lg:max-w-6xl lg:grid-cols-3");
  });
});

describe("stageTileClassFor", () => {
  it("centres the third of three tiles under the first row", () => {
    expect(stageTileClassFor(3, 2)).toBe("col-span-2 w-[calc(50%-0.375rem)] justify-self-center");
  });

  it("leaves the first row of three alone", () => {
    expect(stageTileClassFor(3, 1)).toBe("");
  });

  it("leaves a full grid alone", () => {
    expect(stageTileClassFor(4, 3)).toBe("");
  });

  it("leaves the wide grid alone", () => {
    expect(stageTileClassFor(5, 4)).toBe("");
  });
});

describe("isWideStageGrid", () => {
  it("stays narrow up to four people", () => {
    expect(isWideStageGrid(4)).toBe(false);
  });

  it("widens from five people", () => {
    expect(isWideStageGrid(5)).toBe(true);
  });
});

describe("callIsReconnecting", () => {
  it("is true for a connected call that lost the media link", () => {
    expect(callIsReconnecting(makeReconnect())).toBe(true);
  });

  it("is true while away too", () => {
    expect(callIsReconnecting(makeReconnect({ status: "away" }))).toBe(true);
  });

  it("is false on a healthy call", () => {
    expect(callIsReconnecting(makeReconnect({ connectionState: "connected" }))).toBe(false);
  });

  it.each(["idle", "connecting"] as const)("is false while %s", (status) => {
    expect(callIsReconnecting(makeReconnect({ status }))).toBe(false);
  });
});

describe("callViewReportsReconnect", () => {
  it("reports a reconnecting call while the call view shows", () => {
    expect(callViewReportsReconnect(makeReconnect())).toBe(true);
  });

  it("stays quiet on a healthy call", () => {
    expect(callViewReportsReconnect(makeReconnect({ connectionState: "connected" }))).toBe(false);
  });

  it("stays quiet without a call view", () => {
    expect(callViewReportsReconnect(makeReconnect({ callViewVisible: false }))).toBe(false);
  });
});
