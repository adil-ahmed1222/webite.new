import { z } from "zod";
import { learningProjects } from "@/data/projects";
import { retrieveKnowledge } from "@/lib/admissions-knowledge";
import { mergeCourses, type SiteContent } from "@/lib/content";
import { enquiryInputSchema, type EnquiryInput } from "@/lib/enquiry";
import { NEXORA_PHONE, whatsappUrl } from "@/lib/nexora";
import type { Course } from "@/data/courses";

const unpublishedGuidance =
  "This detail is not published on the Nexora Institute website. The admissions team can confirm it on WhatsApp or through the counselling form. Do not invent a number, date, certificate, address or guarantee.";

function contact(content: SiteContent) {
  return {
    phone: content.settings.phone || NEXORA_PHONE,
    whatsapp: whatsappUrl(),
    ...(content.settings.email ? { email: content.settings.email } : {}),
  };
}

function unpublished(content: SiteContent, course?: string) {
  return {
    published: false,
    value: null,
    ...(course ? { course } : {}),
    guidance: unpublishedGuidance,
    ...contact(content),
  };
}

function text(value: unknown, max = 180) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function argumentsOf(args: unknown) {
  if (typeof args === "string") {
    try {
      const parsed = JSON.parse(args) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  if (args && typeof args === "object" && !Array.isArray(args))
    return args as Record<string, unknown>;
  return {};
}

function findCourse(content: SiteContent, query: string) {
  const courses = mergeCourses(content);
  const needle = query.toLowerCase().trim();
  if (!needle) return null;
  const exact = courses.find(
    (course) =>
      course.slug === needle ||
      course.title.toLowerCase() === needle ||
      course.shortTitle.toLowerCase() === needle,
  );
  if (exact) return exact;
  const ranked = courses
    .map((course) => {
      const haystack =
        `${course.title} ${course.shortTitle} ${course.slug} ${course.topics.join(" ")}`.toLowerCase();
      let score = haystack.includes(needle) ? 3 : 0;
      for (const token of needle.split(/[^a-z0-9+]+/).filter((token) => token.length > 2)) {
        if (haystack.includes(token)) score += 1;
      }
      return { course, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.course ?? null;
}

function exampleProjects(course: Course) {
  const haystack = `${course.title} ${course.shortTitle} ${course.topics.join(" ")}`.toLowerCase();
  return learningProjects
    .filter((project) =>
      project.tools.some((tool) => haystack.includes(tool.toLowerCase().split(" ")[0] ?? tool)),
    )
    .slice(0, 3)
    .map((project) => ({
      title: project.title,
      description: project.description,
      illustrative: true,
    }));
}

function courseCard(course: Course) {
  return {
    title: course.title,
    slug: course.slug,
    path: `/courses/${course.slug}`,
    summary: course.description,
  };
}

function courseRecord(content: SiteContent, course: Course) {
  return {
    found: true,
    ...courseCard(course),
    overview: course.overview,
    topics: course.topics,
    modules: course.modules,
    outcomes: course.outcomes,
    exampleProjects: exampleProjects(course),
    fees: unpublished(content, course.title),
    duration: unpublished(content, course.title),
    certification: unpublished(content, course.title),
    eligibility:
      "Formal eligibility rules are not published. An advisor can help the student choose.",
  };
}

const roadmapSteps = {
  agents: [
    "Programming foundations",
    "Python",
    "APIs and automation basics",
    "Large language model applications",
    "Retrieval-augmented generation",
    "Tool-using agents",
    "Workflow automation",
    "Evaluation and human handoff",
    "A small portfolio project",
  ],
  data: [
    "Spreadsheets and data literacy",
    "SQL",
    "Python for data",
    "Statistics",
    "Dashboards and visual reporting",
    "Generative AI for analysis",
    "A portfolio dashboard",
  ],
  science: [
    "Python",
    "Statistics and mathematics for data",
    "Data preparation",
    "Machine learning",
    "Model evaluation",
    "Deep learning foundations",
    "Generative AI",
    "A documented predictive project",
  ],
  engineering: [
    "Programming foundations",
    "Python or JavaScript",
    "APIs and application structure",
    "Integrating a language model",
    "Deployment and monitoring",
    "A production-style project",
  ],
  general: [
    "Programming foundations",
    "Python",
    "Data fundamentals",
    "Machine learning concepts",
    "Generative AI",
    "Practical projects",
    "A portfolio that shows the work",
  ],
};

function roadmapKind(goal: string) {
  if (/agent|automation|n8n|workflow/i.test(goal)) return "agents";
  if (/analyst|dashboard|excel|business/i.test(goal)) return "data";
  if (/data science|machine learning|predict/i.test(goal)) return "science";
  if (/engineer|deploy|full.?stack|production/i.test(goal)) return "engineering";
  return "general";
}

function relatedProgrammes(content: SiteContent, goal: string) {
  const kind = roadmapKind(goal);
  const preferred: Record<string, string[]> = {
    agents: ["ai-agents-automation"],
    data: ["data-analytics-generative-ai", "business-analyst"],
    science: ["data-science-generative-ai", "ai-ml-generative-ai"],
    engineering: ["forward-deployment-engineering", "ai-ml-generative-ai"],
    general: ["ai-ml-generative-ai", "data-analytics-generative-ai"],
  };
  return mergeCourses(content)
    .filter((course) => (preferred[kind] ?? []).includes(course.slug))
    .map((course) => ({
      title: course.title,
      path: `/courses/${course.slug}`,
      why: course.description,
    }));
}

function invalid(error: z.ZodError) {
  return {
    error: "invalid_arguments",
    fields: error.issues.map((issue) => issue.path.join(".") || "input"),
  };
}

export async function defaultEnquirySave(input: EnquiryInput) {
  if (process.env["VITEST"]) return { ok: false };
  try {
    const { createPublicServerClient } = await import("@/lib/nexora.server");
    const { error } = await createPublicServerClient()
      .from("course_enquiries")
      .insert({ ...input, status: "New" })
      .select("id")
      .single();
    if (error) {
      console.error("Chat enquiry could not be saved", error.code);
      return { ok: false };
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

const querySchema = z.object({ query: z.string().trim().max(200).optional() });
const courseSchema = z.object({ course: z.string().trim().min(2).max(180) });
const compareSchema = z.object({
  first: z.string().trim().min(2).max(180),
  second: z.string().trim().min(2).max(180),
});
const careerSchema = z.object({
  goal: z.string().trim().min(2).max(240),
  level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
});
const enquirySchema = z.object({
  consent: z.boolean(),
  full_name: z.string().trim().max(120).optional(),
  email: z.string().trim().max(254).optional(),
  phone: z.string().trim().max(30).optional(),
  course: z.string().trim().max(160).optional(),
  qualification: z.string().trim().max(160).optional(),
  objective: z.string().trim().max(2000).optional(),
  language: z.string().trim().max(40).optional(),
});

export async function captureStudentEnquiry(
  raw: Record<string, unknown>,
  save: (input: EnquiryInput) => Promise<{ ok: boolean }>,
) {
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  if (!parsed.data.consent) {
    return {
      saved: false,
      reason: "consent_required",
      message: "Ask permission before collecting contact details. Do not say an enquiry was saved.",
    };
  }
  const objective = parsed.data.objective ?? "";
  const language = parsed.data.language;
  const candidate = {
    full_name: parsed.data.full_name ?? "",
    email: parsed.data.email ?? "",
    phone: parsed.data.phone ?? "",
    course: parsed.data.course ?? "",
    qualification: parsed.data.qualification ?? "",
    message: [objective, language ? `Preferred language: ${language}` : ""]
      .filter(Boolean)
      .join("\n"),
  };
  const enquiry = enquiryInputSchema.safeParse(candidate);
  if (!enquiry.success) {
    return {
      saved: false,
      reason: "missing_details",
      fields: enquiry.error.issues.map((issue) => issue.path.join(".") || "input"),
      message: "Ask only for the missing details. Do not say the enquiry was saved.",
    };
  }
  const result = await save(enquiry.data);
  if (!result.ok) {
    return {
      saved: false,
      reason: "storage_failed",
      message:
        "The enquiry was not saved. Do not tell the student it was received. Offer WhatsApp.",
      phone: NEXORA_PHONE,
      whatsapp: whatsappUrl(),
    };
  }
  return {
    saved: true,
    course: enquiry.data.course,
    message: "The enquiry is saved. Confirm that the admissions team received it.",
  };
}

export const assistantTools = [
  tool(
    "search_courses",
    "Find published Nexora programmes. Use an empty query to list all of them.",
    {
      query: { type: "string", description: "Programme name, skill or career goal" },
    },
  ),
  tool(
    "get_course_details",
    "Get one published programme, including what it does not publish.",
    {
      course: { type: "string", description: "Programme name or slug" },
    },
    ["course"],
  ),
  tool(
    "get_course_fees",
    "Check whether programme fees are published.",
    {
      course: { type: "string" },
    },
    ["course"],
  ),
  tool(
    "get_course_duration",
    "Check whether programme duration is published.",
    {
      course: { type: "string" },
    },
    ["course"],
  ),
  tool(
    "get_curriculum",
    "Get the published modules, topics and outcomes for one programme.",
    {
      course: { type: "string" },
    },
    ["course"],
  ),
  tool(
    "compare_courses",
    "Compare two published programmes without inventing fees or duration.",
    {
      first: { type: "string" },
      second: { type: "string" },
    },
    ["first", "second"],
  ),
  tool(
    "search_knowledge_base",
    "Search published Nexora pages, FAQs and programme records.",
    {
      query: { type: "string" },
    },
    ["query"],
  ),
  tool("get_admission_information", "Explain how a student asks for counselling or admission.", {}),
  tool("get_batch_information", "Check whether batch dates are published.", {
    course: { type: "string" },
  }),
  tool(
    "get_career_information",
    "Suggest relevant learning directions without job or salary guarantees.",
    {
      goal: { type: "string" },
      level: { type: "string", enum: ["beginner", "intermediate", "advanced"] },
    },
    ["goal"],
  ),
  tool(
    "capture_student_enquiry",
    "Save an enquiry only after the student agrees and provides name, email, phone, programme and qualification.",
    {
      consent: { type: "boolean" },
      full_name: { type: "string" },
      email: { type: "string" },
      phone: { type: "string" },
      course: { type: "string" },
      qualification: { type: "string" },
      objective: { type: "string" },
      language: { type: "string" },
    },
    ["consent"],
  ),
  tool(
    "generate_learning_roadmap",
    "Build general learning advice and name related published programmes.",
    {
      goal: { type: "string" },
      level: { type: "string", enum: ["beginner", "intermediate", "advanced"] },
    },
    ["goal"],
  ),
  tool(
    "escalate_to_human",
    "Return the official admissions contact link. This does not send a message.",
    {
      reason: { type: "string" },
    },
  ),
];

function tool(
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
) {
  return {
    type: "function" as const,
    function: {
      name,
      description,
      parameters: { type: "object", properties, required, additionalProperties: false },
    },
  };
}

export async function executeTool(
  name: string,
  raw: unknown,
  content: SiteContent,
  save: (input: EnquiryInput) => Promise<{ ok: boolean }> = defaultEnquirySave,
) {
  const args = argumentsOf(raw);
  if (name === "search_courses") {
    const parsed = querySchema.safeParse(args);
    if (!parsed.success) return invalid(parsed.error);
    const query = parsed.data.query ?? "";
    const courses = mergeCourses(content);
    const matches = query
      ? courses.filter(
          (course) =>
            findCourse(content, query)?.slug === course.slug || courseMatches(course, query),
        )
      : courses;
    return { courses: (matches.length > 0 ? matches : courses).map(courseCard) };
  }
  if (name === "get_course_details" || name === "get_curriculum") {
    const parsed = courseSchema.safeParse(args);
    if (!parsed.success) return invalid(parsed.error);
    const course = findCourse(content, parsed.data.course);
    if (!course) return { found: false, message: "No published programme matches that name." };
    if (name === "get_curriculum") {
      return {
        found: true,
        title: course.title,
        path: `/courses/${course.slug}`,
        topics: course.topics,
        modules: course.modules,
        outcomes: course.outcomes,
        durationPublished: false,
      };
    }
    return courseRecord(content, course);
  }
  if (
    name === "get_course_fees" ||
    name === "get_course_duration" ||
    name === "get_batch_information"
  ) {
    const courseName = text(args["course"]);
    const course = courseName ? findCourse(content, courseName) : null;
    const label = course?.title || courseName;
    return label ? unpublished(content, label) : unpublished(content);
  }
  if (name === "compare_courses") {
    const parsed = compareSchema.safeParse(args);
    if (!parsed.success) return invalid(parsed.error);
    const first = findCourse(content, parsed.data.first);
    const second = findCourse(content, parsed.data.second);
    if (!first || !second || first.slug === second.slug) {
      return { found: false, message: "Name two different published programmes to compare." };
    }
    return {
      programmes: [first, second].map((course) => ({
        title: course.title,
        path: `/courses/${course.slug}`,
        overview: course.overview,
        skills: course.topics,
        modules: course.modules.map((module) => module.title),
        outcomes: course.outcomes,
        exampleProjects: exampleProjects(course),
        suitableFor: course.description,
        fees: null,
        duration: null,
      })),
      differences: `${first.title} focuses on ${first.outcomes[0] ?? first.description} ${second.title} focuses on ${second.outcomes[0] ?? second.description}`,
      unpublished: "Duration and fees are not published for either programme.",
    };
  }
  if (name === "search_knowledge_base") {
    const query = text(args["query"], 200);
    if (!query) return { error: "invalid_arguments", fields: ["query"] };
    const retrieved = retrieveKnowledge(query, content, 4);
    return {
      records: retrieved.chunks.map((chunk) => ({
        title: chunk.title,
        source: chunk.source,
        text: chunk.text.slice(0, 700),
      })),
    };
  }
  if (name === "get_admission_information") {
    return {
      steps: [
        "Submit the counselling form on the website, or message the admissions team on WhatsApp.",
        "Tell them your background, goal and the programme you want to discuss.",
        "The team confirms current fees, duration and batch details directly.",
      ],
      eligibilityPublished: false,
      ...contact(content),
    };
  }
  if (name === "get_career_information") {
    const parsed = careerSchema.safeParse(args);
    if (!parsed.success) return invalid(parsed.error);
    return {
      goal: parsed.data.goal,
      guarantee: false,
      message: "Nexora does not guarantee employment, interviews or salary.",
      relatedProgrammes: relatedProgrammes(content, parsed.data.goal),
    };
  }
  if (name === "generate_learning_roadmap") {
    const parsed = careerSchema.safeParse(args);
    if (!parsed.success) return invalid(parsed.error);
    const kind = roadmapKind(parsed.data.goal);
    const steps = [...(roadmapSteps[kind] ?? roadmapSteps.general)];
    if (parsed.data.level === "advanced") steps.splice(0, 2);
    return {
      generalAdvice: true,
      curriculumIncluded: false,
      message:
        "This is general learning advice, not a statement of what every Nexora programme includes. Programme length is not published.",
      steps,
      relatedProgrammes: relatedProgrammes(content, parsed.data.goal),
    };
  }
  if (name === "capture_student_enquiry") return captureStudentEnquiry(args, save);
  if (name === "escalate_to_human") {
    return {
      sent: false,
      channel: "link_only",
      message:
        "No message was sent. Give the student this official link and let them choose to open it.",
      ...contact(content),
    };
  }
  return { error: "unknown_tool", message: "That tool is not available." };
}

function courseMatches(course: Course, query: string) {
  const haystack =
    `${course.title} ${course.shortTitle} ${course.topics.join(" ")} ${course.description}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((token) => token.length > 2)
    .some((token) => haystack.includes(token));
}
