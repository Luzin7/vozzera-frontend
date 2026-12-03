// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";
import { RoomRowTooltip } from "@/components/vozzera/RoomRowTooltip";

const LONG_NAME = "planejamento-do-campeonato-de-inverno";

function renderRow({ nameWidth, note }: { nameWidth: number; note?: string }) {
  render(
    createElement(
      TooltipProvider,
      null,
      createElement(RoomRowTooltip, {
        name: LONG_NAME,
        note,
        children: createElement(
          "button",
          { type: "button" },
          createElement("span", { "data-room-name": "" }, LONG_NAME),
        ),
      }),
    ),
  );
  const name = screen.getByText(LONG_NAME);
  Object.defineProperty(name, "scrollWidth", { value: nameWidth });
  Object.defineProperty(name, "clientWidth", { value: 120 });
  act(() => screen.getByRole("button").focus());
}

afterEach(cleanup);

it("shows the full name when the row cuts it", () => {
  renderRow({ nameWidth: 240 });

  expect(screen.getByRole("tooltip").textContent).toBe(LONG_NAME);
});

it("stays closed when the name fits", () => {
  renderRow({ nameWidth: 120 });

  expect(screen.queryByRole("tooltip")).toBeNull();
});

it("shows only the note when the name fits", () => {
  renderRow({ nameWidth: 120, note: "Só para moderação" });

  expect(screen.getByRole("tooltip").textContent).toBe("Só para moderação");
});

it("shows the full name and the note when the row cuts it", () => {
  renderRow({ nameWidth: 240, note: "Só para moderação" });

  expect(screen.getByRole("tooltip").textContent).toBe(`${LONG_NAME}Só para moderação`);
});
