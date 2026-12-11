import { describe, expect, it } from "vitest";

import {
  normalizeCitationBrackets,
  canSendQuestion,
  citationChips,
  flattenMessagePages,
  formatMessageTime,
  isNearBottom,
  questionBefore,
  showCharCounter,
} from "@/lib/chat";
import type { Citation, MessageOut } from "@/types/api";

const cite = (page: number, score: number, chunk_id = page): Citation => ({
  page,
  score,
  chunk_id,
  snippet: `p${page} s${score}`,
});

const message = (id: string, role: MessageOut["role"]): MessageOut => ({
  id,
  role,
  content: id,
  citations: [],
  status: "complete",
  created_at: "2026-12-05T14:32:00Z",
});

describe("canSendQuestion", () => {
  it.each([
    ["", false],
    ["   ", false],
    ["Hi", true],
    ["a".repeat(1000), true],
    ["a".repeat(1001), false],
    [`  ${"a".repeat(1000)}  `, true],
  ])("%j → %s", (content, expected) => {
    expect(canSendQuestion(content, 1000)).toBe(expected);
  });
});

describe("showCharCounter", () => {
  it("appears only after 800 characters", () => {
    expect(showCharCounter("a".repeat(800))).toBe(false);
    expect(showCharCounter("a".repeat(801))).toBe(true);
  });
});

describe("citationChips", () => {
  it("dedupes by page, keeps the best passage, and sorts by page", () => {
    const chips = citationChips([
      cite(12, 0.5),
      cite(4, 0.6),
      cite(12, 0.7, 99),
    ]);
    expect(chips.map((chip) => [chip.page, chip.chunk_id])).toEqual([
      [4, 4],
      [12, 99],
    ]);
  });
});

describe("formatMessageTime", () => {
  it('formats like "5 Dec, 14:32"', () => {
    expect(formatMessageTime("2026-12-05T14:32:00Z", "UTC")).toBe(
      "5 Dec, 14:32",
    );
  });
});

describe("flattenMessagePages", () => {
  it("puts older pages first, keeping each page's order", () => {
    const newest = {
      items: [message("m3", "user"), message("m4", "assistant")],
      has_more: true,
    };
    const older = {
      items: [message("m1", "user"), message("m2", "assistant")],
      has_more: false,
    };
    expect(flattenMessagePages([newest, older]).map((item) => item.id)).toEqual(
      ["m1", "m2", "m3", "m4"],
    );
  });
});

describe("questionBefore", () => {
  const messages = [message("q1", "user"), message("a1", "assistant")];

  it("finds the question of an answer", () => {
    expect(questionBefore(messages, "a1")?.id).toBe("q1");
  });

  it("returns null when the answer is first or unknown", () => {
    expect(questionBefore([message("a0", "assistant")], "a0")).toBeNull();
    expect(questionBefore(messages, "missing")).toBeNull();
  });
});

describe("isNearBottom", () => {
  it("is true within 100 px of the bottom", () => {
    expect(
      isNearBottom({ scrollTop: 400, scrollHeight: 1000, clientHeight: 500 }),
    ).toBe(true);
    expect(
      isNearBottom({ scrollTop: 399, scrollHeight: 1000, clientHeight: 500 }),
    ).toBe(false);
  });
});

describe("normalizeCitationBrackets", () => {
  it("turns full-width citation brackets into square ones", () => {
    expect(normalizeCitationBrackets("a【p. 5】 b【Source 1 | p. 7】")).toBe(
      "a[p. 5] b[Source 1 | p. 7]",
    );
  });

  it("leaves other text alone", () => {
    expect(normalizeCitationBrackets("see [p. 2] and 【】")).toBe(
      "see [p. 2] and 【】",
    );
  });
});
