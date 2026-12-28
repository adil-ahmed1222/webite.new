import { describe, expect, it } from "vitest";
import { retrieveKnowledge } from "@/lib/admissions-knowledge";
import { NEXORA_PHONE } from "@/lib/nexora";

describe("admissions knowledge retrieval", () => {
  it("finds programmes for a one-word question", () => {
    const result = retrieveKnowledge("Courses");
    expect(result.chunks.some((chunk) => chunk.text.includes("Data Analytics"))).toBe(true);
  });

  it("returns the published WhatsApp number", () => {
    const result = retrieveKnowledge("give me whatsapp number");
    expect(result.chunks.some((chunk) => chunk.text.includes(NEXORA_PHONE))).toBe(true);
  });

  it("does not invent fees, duration or an address", () => {
    for (const question of [
      "What are the course fees?",
      "How long is the course?",
      "Where is your institute?",
    ]) {
      const result = retrieveKnowledge(question);
      const text = result.chunks.map((chunk) => chunk.text).join(" ");
      expect(text).toMatch(/not published/i);
      expect(text).not.toMatch(/₹|rupees|\bweeks\b|\bmonths\b/i);
    }
  });

  it("explains practical projects from the published examples", () => {
    const result = retrieveKnowledge("What projects will I build?");
    expect(result.chunks.some((chunk) => chunk.text.includes("Resume Screening"))).toBe(true);
  });
});
