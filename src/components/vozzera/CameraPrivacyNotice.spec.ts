// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraPrivacyNotice } from "@/components/vozzera/CameraPrivacyNotice";

afterEach(cleanup);

describe("CameraPrivacyNotice", () => {
  it("não aparece com câmera desligada", () => {
    render(createElement(CameraPrivacyNotice, { cameraOn: false, onDisable: vi.fn() }));
    expect(screen.queryByRole("button", { name: "Desligar câmera" })).toBeNull();
  });

  it("permite desligar a câmera nas configurações", () => {
    const onDisable = vi.fn();
    render(createElement(CameraPrivacyNotice, { cameraOn: true, onDisable }));
    fireEvent.click(screen.getByRole("button", { name: "Desligar câmera" }));
    expect(onDisable).toHaveBeenCalledOnce();
  });
});
