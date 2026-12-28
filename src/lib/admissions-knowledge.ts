import { learningProjects } from "@/data/projects";
import { defaultSiteContent, mergeCourses, type SiteContent } from "@/lib/content";
import { NEXORA_PHONE, whatsappUrl } from "@/lib/nexora";

export type KnowledgeChunk = {
  id: string;
  source: string;
  title: string;
  text: string;
  tags: string[];
};

const unpublished =
  "Fees, programme duration, batch schedules, certification arrangements and a public campus address are not published on the website. Do not guess them. The admissions team confirms current details on WhatsApp or through the counselling form.";

export function buildKnowledge(content: SiteContent = defaultSiteContent): KnowledgeChunk[] {
  const courses = mergeCourses(content);
  const phone = content.settings.phone || NEXORA_PHONE;
  const whatsapp = content.settings.whatsapp.replace(/\D/g, "") || "918688623578";
  const link = whatsappUrl();

  const chunks: KnowledgeChunk[] = [
    {
      id: "institute-intro",
      source: "about",
      title: "About Nexora Institute",
      tags: ["institute", "about", "mission", "intro"],
      text: "Nexora Institute is a technology institute focused on practical skills in Artificial Intelligence, Data Science, Analytics and emerging technologies. It prepares students and professionals for an AI-powered future by combining modern tools, real-world projects and structured learning. The published approach is: practical learning by building projects, industry-relevant skills, an AI-first curriculum, project-based training, expert mentorship, and career preparation through technical and professional skills.",
    },
    {
      id: "learning-path",
      source: "homepage",
      title: "Learning journey",
      tags: ["admission", "join", "apply", "learning"],
      text: "The published learning path is Explore, Learn, Build, Implement, then Grow: discover a programme, understand concepts in structured sessions, work on hands-on projects, apply skills to real-world use cases, and develop a portfolio. To join, a visitor submits the counselling form on the website or messages the admissions team on WhatsApp. There is no separate unpublished application process on the site.",
    },
    {
      id: "contact",
      source: "site settings",
      title: "Contact",
      tags: ["contact", "whatsapp", "phone", "advisor"],
      text: `Official phone: ${phone}. Official WhatsApp number: ${whatsapp}. WhatsApp chat link: ${link}. Suggested opening message: Hello NEXORA Team, I am interested in learning more about your AI programmes. Please share the course details and admission information. Visitors can also use Talk to an Advisor, which opens the contact page, or the counselling form. Email is ${content.settings.email ?? "not published"}.`,
    },
    {
      id: "unpublished",
      source: "website policy",
      title: "Details the website does not publish",
      tags: [
        "fees",
        "fee",
        "duration",
        "schedule",
        "address",
        "location",
        "certification",
        "eligibility",
      ],
      text: unpublished,
    },
    {
      id: "beginners",
      source: "faq",
      title: "Beginners",
      tags: ["beginner", "eligibility", "prerequisite"],
      text: "Motivated learners from non-technical backgrounds can begin learning AI. Data Analytics, Business Analyst and AI Integration can be accessible starting points. The right programme still depends on the person's background and goals, and an advisor can recommend one. Formal eligibility rules and prerequisites are not published.",
    },
    {
      id: "projects",
      source: "projects",
      title: "Example learning projects",
      tags: ["project", "projects", "practical"],
      text: `Programmes centre on practical exercises and example projects. These examples are illustrative learning projects, not claimed student work: ${learningProjects.map((project) => `${project.title} (${project.category}: ${project.description} Tools: ${project.tools.join(", ")}).`).join(" ")}`,
    },
    {
      id: "catalogue",
      source: "courses",
      title: "Programme catalogue",
      tags: ["course", "courses", "programme", "catalog"],
      text: `Nexora offers seven programmes: ${courses.map((course) => course.title).join("; ")}.`,
    },
  ];

  for (const course of courses) {
    chunks.push({
      id: `course-${course.slug}`,
      source: `course:${course.slug}`,
      title: course.title,
      tags: [
        "course",
        "programme",
        course.shortTitle.toLowerCase(),
        ...course.topics.map((topic) => topic.toLowerCase()),
      ],
      text: `${course.title}. ${course.description} ${course.overview} Topics and tools: ${course.topics.join(", ")}. Modules: ${course.modules.map((module) => `${module.title} — ${module.description}`).join(" ")} Learning outcomes: ${course.outcomes.join("; ")}. Fees, duration, batch schedule, certification and formal eligibility for this programme are not published.`,
    });
  }

  for (const faq of content.faqs) {
    chunks.push({
      id: `faq-${faq.question.slice(0, 24).toLowerCase().replace(/\s+/g, "-")}`,
      source: "faq",
      title: faq.question,
      tags: ["faq"],
      text: `${faq.question} ${faq.answer}`,
    });
  }

  return chunks;
}

const expansions: Record<string, string[]> = {
  hi: ["intro", "welcome"],
  hello: ["intro", "welcome"],
  hey: ["intro"],
  course: ["programme", "courses", "catalog"],
  courses: ["programme", "catalog"],
  programme: ["course"],
  programs: ["programme", "course"],
  fee: ["fees"],
  fees: ["fee", "cost"],
  cost: ["fees"],
  price: ["fees"],
  long: ["duration"],
  duration: ["length"],
  length: ["duration"],
  whatsapp: ["contact", "phone"],
  number: ["phone", "whatsapp", "contact"],
  phone: ["whatsapp", "contact"],
  contact: ["whatsapp", "advisor"],
  beginner: ["eligibility", "prerequisite"],
  beginners: ["beginner", "eligibility"],
  project: ["projects", "practical"],
  projects: ["project", "practical"],
  join: ["admission", "apply"],
  apply: ["admission", "join"],
  admission: ["apply", "join"],
  where: ["address", "location"],
  location: ["address"],
  address: ["location"],
  advisor: ["contact", "whatsapp"],
  talk: ["advisor", "contact"],
  curriculum: ["module", "modules", "topics"],
  syllabus: ["curriculum", "module"],
  career: ["job", "roadmap"],
  jobs: ["career"],
  agent: ["agents", "automation"],
  agents: ["agent", "automation"],
  kitni: ["fees", "duration"],
  kitne: ["fees", "duration"],
  kitna: ["duration", "fees"],
  months: ["duration"],
  month: ["duration"],
};

function tokens(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+# ]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1);
}

export function retrieveKnowledge(
  question: string,
  content: SiteContent = defaultSiteContent,
  limit = 4,
) {
  const chunks = buildKnowledge(content);
  const base = tokens(question);
  const expanded = new Set(base);
  for (const token of base) {
    for (const extra of expansions[token] ?? []) expanded.add(extra);
  }
  const scored = chunks
    .map((chunk) => {
      const haystack = new Set([
        ...tokens(`${chunk.title} ${chunk.text}`),
        ...chunk.tags.flatMap(tokens),
      ]);
      let score = 0;
      for (const token of expanded)
        if (haystack.has(token)) score += chunk.tags.includes(token) ? 3 : 1;
      return { chunk, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const selected = scored.slice(0, limit).map((item) => item.chunk);
  const fallback = chunks.find((chunk) => chunk.id === "institute-intro");
  const nonLatin = /\p{Script=Devanagari}|\p{Script=Arabic}/u.test(question);
  const scriptFallback = nonLatin
    ? chunks.filter((chunk) => ["catalogue", "unpublished", "contact"].includes(chunk.id))
    : [];
  const context =
    selected.length > 0
      ? selected
      : scriptFallback.length > 0
        ? scriptFallback
        : fallback
          ? [fallback]
          : [];
  return {
    chunks: context,
    sources: context.map((chunk) => chunk.source),
  };
}
