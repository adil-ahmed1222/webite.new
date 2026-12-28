import { createServerFn } from "@tanstack/react-start";
import { defaultSiteContent, siteContentSchema, type SiteContent } from "./content";
import { enquiryInputSchema, type EnquiryInput } from "./enquiry";

const CONTENT_TTL_MS = 60_000;
const CONTENT_TIMEOUT_MS = 1200;
let cachedContent: { at: number; value: SiteContent } | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Site content timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function loadSiteContent(): Promise<SiteContent> {
  const { createPublicServerClient } = await import("./nexora.server");
  const { data, error } = await createPublicServerClient().from("site_content").select("key, value");
  if (error) throw error;
  const stored = Object.fromEntries((data ?? []).map((row) => [row.key, row.value]));
  return siteContentSchema.parse({ ...defaultSiteContent, ...stored });
}

export const getSiteContent = createServerFn({ method: "GET" }).handler(async (): Promise<SiteContent> => {
  if (cachedContent && Date.now() - cachedContent.at < CONTENT_TTL_MS) return cachedContent.value;
  try {
    const value = await withTimeout(loadSiteContent(), CONTENT_TIMEOUT_MS);
    cachedContent = { at: Date.now(), value };
    return value;
  } catch {
    return cachedContent?.value ?? defaultSiteContent;
  }
});

export const submitCourseEnquiry = createServerFn({ method: "POST" })
  .inputValidator((data) => enquiryInputSchema.parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean; id?: string; error?: string }> => {
    const { createPublicServerClient } = await import("./nexora.server");
    const payload: EnquiryInput = data;
    const { data: inserted, error } = await createPublicServerClient()
      .from("course_enquiries")
      .insert({ ...payload, status: "New" })
      .select("id")
      .single();

    if (error) {
      console.error("Enquiry could not be saved", error.code);
      return { ok: false, error: "We could not save your enquiry. Please try again or continue on WhatsApp." };
    }
    return { ok: true, id: inserted.id };
  });
