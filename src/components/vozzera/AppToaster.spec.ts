// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";

import { AppToaster } from "@/components/vozzera/AppToaster";

const BELOW_HEADER = "calc(env(titlebar-area-height, 0px) + 4rem)";

async function showToast(): Promise<HTMLElement> {
  render(createElement(AppToaster));
  act(() => {
    toast("Sala criada");
  });
  await waitFor(() => expect(document.querySelector("[data-sonner-toaster]")).not.toBeNull());
  return document.querySelector("[data-sonner-toaster]") as HTMLElement;
}

afterEach(() => {
  toast.dismiss();
  cleanup();
});

describe("AppToaster", () => {
  it("stacks toasts at the top centre, away from the composer", async () => {
    const toaster = await showToast();
    expect(toaster.getAttribute("data-y-position")).toBe("top");
    expect(toaster.getAttribute("data-x-position")).toBe("center");
  });

  it("starts below the app header on desktop", async () => {
    const toaster = await showToast();
    expect(toaster.style.getPropertyValue("--offset-top")).toBe(BELOW_HEADER);
  });

  it("starts below the app header on mobile", async () => {
    const toaster = await showToast();
    expect(toaster.style.getPropertyValue("--mobile-offset-top")).toBe(BELOW_HEADER);
  });
});
