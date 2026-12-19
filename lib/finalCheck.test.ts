import { describe, expect, it } from "vitest";
import { finalCheckItems } from "@/lib/finalCheck";
import type { NotebookRequest } from "@/lib/rules";
import type { InterviewMessage } from "@/lib/store";

const msg = (id: string, residentId: string, extra: Partial<InterviewMessage> = {}): InterviewMessage => ({
  id,
  residentId,
  role: "resident",
  text: id,
  fallback: false,
  createdAt: "",
  ...extra,
});
const req = (id: string, residentId: string, sourceMessageId?: string): NotebookRequest => ({
  id,
  residentId,
  facilityId: "school",
  relation: "within",
  distance: 3,
  reason: "",
  sourceMessageId,
});

describe("주민 말 점검 목록", () => {
  it("부탁의 출처가 된 답을 보여 주고, 같은 답에서 받은 부탁은 한 묶음으로 둔다", () => {
    const interview = [msg("a1", "p"), msg("a2", "p")];
    const items = finalCheckItems(interview, [req("r1", "p", "a1"), req("r2", "p", "a1")]);
    expect(items).toHaveLength(1);
    expect(items[0].message?.id).toBe("a1");
    expect(items[0].requests.map((r) => r.id)).toEqual(["r1", "r2"]);
  });

  it("출처가 없는 예전 부탁은 그 주민의 신고하지 않은 마지막 답을 쓰고, 답이 없으면 부탁만 둔다", () => {
    const interview = [msg("a1", "p"), msg("a2", "p", { reported: true }), msg("q", "p", { role: "student" })];
    const items = finalCheckItems(interview, [req("r1", "p"), req("r2", "k")]);
    expect(items.map((i) => i.message?.id ?? null)).toEqual(["a1", null]);
  });

  it("출처 답을 신고했으면 다른 답으로 바꾸지 않는다", () => {
    const interview = [msg("a1", "p", { reported: true }), msg("a2", "p")];
    expect(finalCheckItems(interview, [req("r1", "p", "a1")])[0].message).toBeNull();
  });
});
