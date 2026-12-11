import { describe, expect, it } from "vitest";

import { sentryOptions } from "./sentry";

describe("sentryOptions", () => {
  it("never collects request bodies, user details or AI text", () => {
    const options = sentryOptions(
      "https://public@sentry.example/1",
      "production",
    );

    expect(options.dataCollection).toEqual({
      userInfo: false,
      httpBodies: [],
      genAI: { inputs: false, outputs: false },
    });
  });

  it("tags events with the environment", () => {
    expect(
      sentryOptions("https://public@sentry.example/1", "production")
        .environment,
    ).toBe("production");
  });
});
