import { describe, expect, it } from "vitest";

import {
  clampCharacters,
  clampProfileField,
  limitState,
  profileError,
} from "@/lib/vozzera/profile";

describe("profileError", () => {
  it("accepts empty values and Unicode within limits", () => {
    expect(profileError({ display_name: "á".repeat(32), bio: "", status_text: "" })).toBeNull();
  });

  it("rejects a name longer than 32 characters", () => {
    expect(profileError({ display_name: "á".repeat(33), bio: "", status_text: "" })).not.toBeNull();
  });

  it("rejects a biography or status longer than their limit", () => {
    expect(
      profileError({ display_name: "", bio: "x".repeat(161), status_text: "" }),
    ).not.toBeNull();
    expect(profileError({ display_name: "", bio: "", status_text: "x".repeat(61) })).not.toBeNull();
  });
});

describe("profileError messages", () => {
  it("names the Sobre mim field when it passes 160 characters", () => {
    expect(profileError({ display_name: "", bio: "x".repeat(161), status_text: "" })).toBe(
      "O Sobre mim deve ter até 160 caracteres.",
    );
  });
});

describe("limitState", () => {
  it("is within below the limit", () => {
    expect(limitState("abc", 4)).toBe("within");
  });

  it("is full exactly at the limit", () => {
    expect(limitState("abcd", 4)).toBe("full");
  });

  it("is over above the limit", () => {
    expect(limitState("abcde", 4)).toBe("over");
  });

  it("counts an emoji as one character", () => {
    expect(limitState("🎧🎧", 2)).toBe("full");
  });
});

describe("clampCharacters", () => {
  it("keeps a value within the limit untouched", () => {
    expect(clampCharacters("carol", 32)).toBe("carol");
  });

  it("cuts a value at the limit", () => {
    expect(clampCharacters("abcdef", 4)).toBe("abcd");
  });

  it("never splits an emoji", () => {
    expect(clampCharacters("a🎧🎧", 2)).toBe("a🎧");
  });
});

describe("clampProfileField", () => {
  it("cuts each field at its own limit", () => {
    expect(clampProfileField("display_name", "x".repeat(40))).toBe("x".repeat(32));
    expect(clampProfileField("bio", "x".repeat(200))).toBe("x".repeat(160));
    expect(clampProfileField("status_text", "x".repeat(70))).toBe("x".repeat(60));
  });
});

describe("squareCrop", () => {
  it("centers the largest square in a landscape image", async () => {
    const { squareCrop } = await import("@/lib/vozzera/profile");
    expect(squareCrop(1200, 800)).toEqual({ x: 200, y: 0, size: 800 });
  });
  it("centers the largest square in a portrait image", async () => {
    const { squareCrop } = await import("@/lib/vozzera/profile");
    expect(squareCrop(600, 1000)).toEqual({ x: 0, y: 200, size: 600 });
  });
});
