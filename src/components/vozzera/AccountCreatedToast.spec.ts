// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { AccountCreatedToast } from "@/components/vozzera/AccountCreatedToast";

afterEach(cleanup);

it("welcomes the new account by name next to the celebrating pose", () => {
  const view = render(createElement(AccountCreatedToast, { username: "ana" }));

  expect(screen.getByText("Conta criada")).toBeTruthy();
  expect(screen.getByText("Boas-vindas, ana.")).toBeTruthy();
  expect(view.container.querySelector('img[src="/mascot/papo-festa.svg"]')).not.toBeNull();
});
