import { describe, expect, it } from "vitest";
import { formatClock, localDate, localMinutes, parseClock, weekdayName, zonedToUtc } from "@/lib/time";
import { parseInbound } from "@/lib/keywords";
import { normalizeUsPhone } from "@/lib/phone";
import { buildCookData, isVideoUrl } from "@/lib/cook";
import { composeIssue } from "@/lib/issue";
import { demoDish, demoIngredients, demoSteps } from "@/lib/demo";
import { CONSENT_TEXT, copy } from "@/lib/copy";

describe("parseClock", () => {
  const cases: Array<[string, [number, number] | null]> = [
    ["6:30", [18, 30]],
    ["630", [18, 30]],
    ["6.30", [18, 30]],
    ["6", [18, 0]],
    ["7pm", [19, 0]],
    ["7 PM", [19, 0]],
    ["6:30 p.m.", [18, 30]],
    ["6:30p", [18, 30]],
    ["18:30", [18, 30]],
    ["1830", [18, 30]],
    ["at 6:30 tonight", [18, 30]],
    ["dinner at 7ish", [19, 0]],
    ["11:30am", [11, 30]],
    ["12", [12, 0]],
    ["12am", [0, 0]],
    ["12pm", [12, 0]],
    ["6:75", null],
    ["25:00", null],
    ["13pm", null],
    ["hello", null],
    ["", null],
  ];
  for (const [input, expected] of cases) {
    it(JSON.stringify(input), () => {
      const got = parseClock(input);
      expect(got ? [got.hour, got.minute] : null).toEqual(expected);
    });
  }
});

describe("parseInbound", () => {
  it("reads carrier keywords as whole messages only", () => {
    expect(parseInbound("STOP").type).toBe("stop");
    expect(parseInbound(" stop ").type).toBe("stop");
    expect(parseInbound("Stop.").type).toBe("stop");
    expect(parseInbound("unsubscribe").type).toBe("stop");
    expect(parseInbound("opt out").type).toBe("stop");
    expect(parseInbound("don't stop the music").type).toBe("unknown");
    expect(parseInbound("START").type).toBe("start");
    expect(parseInbound("help").type).toBe("help");
    expect(parseInbound("INFO").type).toBe("help");
  });

  it("reads COOK with and without a time", () => {
    expect(parseInbound("COOK")).toEqual({ type: "cook", time: null });
    expect(parseInbound("cook!")).toEqual({ type: "cook", time: null });
    expect(parseInbound("Cook tonight")).toEqual({ type: "cook", time: null });
    expect(parseInbound("COOK 6:30")).toEqual({ type: "cook", time: { hour: 18, minute: 30 } });
    expect(parseInbound("cooking at 7pm")).toEqual({ type: "cook", time: { hour: 19, minute: 0 } });
  });

  it("reads a bare time", () => {
    expect(parseInbound("6:30")).toEqual({ type: "time", time: { hour: 18, minute: 30 } });
    expect(parseInbound("7")).toEqual({ type: "time", time: { hour: 19, minute: 0 } });
  });

  it("reads ratings", () => {
    expect(parseInbound("LOVED")).toEqual({ type: "rate", rating: "loved" });
    expect(parseInbound("loved it ❤️")).toEqual({ type: "rate", rating: "loved" });
    expect(parseInbound("Fine")).toEqual({ type: "rate", rating: "fine" });
    expect(parseInbound("NOT AGAIN")).toEqual({ type: "rate", rating: "not_again" });
    expect(parseInbound("not again.")).toEqual({ type: "rate", rating: "not_again" });
  });

  it("falls back to unknown", () => {
    expect(parseInbound("what's for dinner?").type).toBe("unknown");
  });
});

describe("timezones", () => {
  it("turns a local dinner time into UTC, across daylight saving", () => {
    // Winter: Los Angeles is UTC-8.
    expect(zonedToUtc("2026-12-01", { hour: 18, minute: 30 }, "America/Los_Angeles").toISOString()).toBe(
      "2026-12-02T02:30:00.000Z",
    );
    // Summer: Los Angeles is UTC-7.
    expect(zonedToUtc("2026-07-01", { hour: 18, minute: 30 }, "America/Los_Angeles").toISOString()).toBe(
      "2026-07-02T01:30:00.000Z",
    );
    expect(zonedToUtc("2026-12-01", { hour: 18, minute: 30 }, "America/New_York").toISOString()).toBe(
      "2026-12-01T23:30:00.000Z",
    );
  });

  it("knows the reader's local date and time", () => {
    const at = new Date("2026-12-01T16:05:00Z"); // 8:05am in LA, 11:05am in NY
    expect(localDate("America/Los_Angeles", at)).toBe("2026-12-01");
    expect(localMinutes("America/Los_Angeles", at)).toBe(8 * 60 + 5);
    expect(localMinutes("America/New_York", at)).toBe(11 * 60 + 5);
    // Late evening UTC is still "yesterday" in LA.
    expect(localDate("America/Los_Angeles", new Date("2026-12-02T03:00:00Z"))).toBe("2026-12-01");
  });

  it("formats clocks the way a text should read", () => {
    expect(formatClock(new Date("2026-12-02T02:30:00Z"), "America/Los_Angeles")).toBe("6:30pm");
    expect(formatClock(new Date("2026-12-02T03:00:00Z"), "America/Los_Angeles")).toBe("7pm");
  });

  it("names the weekday", () => {
    expect(weekdayName("2026-12-01")).toBe("Tuesday");
  });
});

describe("phone numbers", () => {
  it("normalizes US numbers to E.164", () => {
    expect(normalizeUsPhone("(415) 555-2671")).toBe("+14155552671");
    expect(normalizeUsPhone("415.555.2671")).toBe("+14155552671");
    expect(normalizeUsPhone("+1 415 555 2671")).toBe("+14155552671");
  });
  it("rejects junk and non-US numbers", () => {
    expect(normalizeUsPhone("12345")).toBeNull();
    expect(normalizeUsPhone("+44 20 7946 0958")).toBeNull();
  });
});

describe("cook page data", () => {
  const base = {
    dish: demoDish,
    steps: demoSteps,
    ingredients: demoIngredients,
    timezone: "America/Los_Angeles",
    ratePhone: null,
  };

  it("labels each step with a clock time counted back from dinner", () => {
    const data = buildCookData({ ...base, mode: "reader", hasKids: true, dinnerTime: "2026-12-02T02:30:00Z" });
    expect(data.dinnerLabel).toBe("6:30pm");
    expect(data.steps[0].atLabel).toBe("5:55pm"); // 35 min before
    expect(data.steps.at(-1)!.atLabel).toBe("6:30pm");
  });

  it("drops the kids ending for readers without kids", () => {
    const noKids = buildCookData({ ...base, mode: "reader", hasKids: false, dinnerTime: null });
    expect(noKids.steps.some((s) => s.branch === "kids")).toBe(false);
    expect(noKids.steps.some((s) => s.branch === "adults")).toBe(true);
    const kids = buildCookData({ ...base, mode: "reader", hasKids: true, dinnerTime: null });
    expect(kids.steps.some((s) => s.branch === "kids")).toBe(true);
  });

  it("spots videos", () => {
    expect(isVideoUrl("https://x.supabase.co/storage/v1/object/public/media/a.mp4")).toBe(true);
    expect(isVideoUrl("https://x/a.MOV?t=1")).toBe(true);
    expect(isVideoUrl("https://x/a.jpg")).toBe(false);
  });
});

describe("copy", () => {
  it("writes the issue", () => {
    const body = composeIssue(demoDish);
    expect(body.startsWith("TONIGHT · Tuesday")).toBe(true);
    expect(body).toContain("Reply COOK to make it (35 min).");
  });

  it("keeps the welcome text compliant", () => {
    expect(copy.welcome).toMatch(/STOP/);
    expect(copy.welcome).toMatch(/HELP/);
    expect(copy.welcome).toMatch(/rates may apply/i);
    expect(CONSENT_TEXT).toMatch(/STOP/);
    expect(CONSENT_TEXT).toMatch(/frequency/i);
  });
});
