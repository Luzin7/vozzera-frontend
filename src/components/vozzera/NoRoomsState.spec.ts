// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { NoRoomsState } from "@/components/vozzera/NoRoomsState";

afterEach(cleanup);

it("lets whoever manages rooms create the first one", () => {
  const onCreateRoom = vi.fn();
  render(createElement(NoRoomsState, { canCreateRoom: true, onCreateRoom }));

  fireEvent.click(screen.getByRole("button", { name: "Criar sala" }));

  expect(screen.getByText("Nenhuma sala de texto ainda")).toBeTruthy();
  expect(onCreateRoom).toHaveBeenCalledTimes(1);
});

it("tells a member who creates rooms", () => {
  render(createElement(NoRoomsState, { canCreateRoom: false, onCreateRoom: vi.fn() }));

  expect(screen.getByText("Nenhuma sala ainda. Só admin e moderador criam salas.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Criar sala" })).toBeNull();
});

it("greets whoever can create the first room with the happy mascot", () => {
  const { container } = render(
    createElement(NoRoomsState, { canCreateRoom: true, onCreateRoom: vi.fn() }),
  );
  const mascots = container.querySelectorAll("svg[data-papo]");

  expect(mascots).toHaveLength(1);
  expect(mascots[0]?.getAttribute("data-papo")).toBe("happy");
  expect(mascots[0]?.getAttribute("width")).toBe("64");
  expect(mascots[0]?.nextElementSibling).toBe(screen.getByText("Nenhuma sala de texto ainda"));
});

it("shows a member the neutral mascot above the explanation", () => {
  const { container } = render(
    createElement(NoRoomsState, { canCreateRoom: false, onCreateRoom: vi.fn() }),
  );
  const mascots = container.querySelectorAll("svg[data-papo]");

  expect(mascots).toHaveLength(1);
  expect(mascots[0]?.getAttribute("data-papo")).toBe("neutral");
  expect(mascots[0]?.getAttribute("width")).toBe("48");
  expect(mascots[0]?.nextElementSibling).toBe(
    screen.getByText("Nenhuma sala ainda. Só admin e moderador criam salas."),
  );
});
