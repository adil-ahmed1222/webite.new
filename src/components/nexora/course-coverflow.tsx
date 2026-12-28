import type { ReactNode } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { CourseCard } from "@/components/nexora/course-card";
import { CoverflowCarousel, type CoverflowSlide } from "@/components/ui/coverflow-carousel";
import { SectionHeading } from "@/components/nexora/page-hero";
import type { Course } from "@/data/courses";

const FEATURED_SLUGS = [
  "ai-agents-automation",
  "data-science-generative-ai",
  "data-analytics-generative-ai",
  "ai-ml-generative-ai",
  "forward-deployment-engineering",
] as const;

/** Matches the institute's own guidance: analytics is an accessible start; deployment is production work. */
const LEVEL_BY_SLUG: Record<string, string> = {
  "ai-agents-automation": "Intermediate",
  "data-science-generative-ai": "Intermediate",
  "data-analytics-generative-ai": "Beginner-friendly",
  "ai-ml-generative-ai": "Intermediate",
  "forward-deployment-engineering": "Advanced",
  "business-analyst": "Beginner-friendly",
  "ai-integration-tools": "Beginner-friendly",
};

const COVER_ART: Record<string, { id: string; alt: string }> = {
  "ai-agents-automation": {
    id: "1485827404703-89b55fcc595e",
    alt: "Humanoid robot standing in a dark studio, suggesting autonomous AI agents",
  },
  "data-science-generative-ai": {
    id: "1677442136019-21780ecad995",
    alt: "Abstract generative artwork of flowing colour and light",
  },
  "data-analytics-generative-ai": {
    id: "1551288049-bebda4e38f71",
    alt: "Laptop displaying colourful analytics charts and dashboards",
  },
  "ai-ml-generative-ai": {
    id: "1620712943543-bcc4688e7485",
    alt: "Portrait overlaid with circuit-like light, suggesting machine learning",
  },
  "forward-deployment-engineering": {
    id: "1558494949-ef010cbdcc31",
    alt: "Rows of servers lit in blue inside a production data centre",
  },
  "business-analyst": {
    id: "1460925895917-afdab827c52f",
    alt: "Desk with a laptop open to business charts",
  },
  "ai-integration-tools": {
    id: "1518770660439-4636190af475",
    alt: "Close view of a lit circuit board",
  },
};

function coverImage(id: string) {
  const base = `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=75`;
  return {
    src: `${base}&w=800&h=800`,
    srcSet: [480, 800].map((size) => `${base}&w=${size}&h=${size} ${size}w`).join(", "),
    sizes: "(max-width: 768px) 46vw, 280px",
  };
}

function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55, delay }}
    >
      {children}
    </motion.div>
  );
}

function selectShowcase(courses: Course[]) {
  const featured = FEATURED_SLUGS.flatMap((slug) => {
    const course = courses.find((item) => item.slug === slug);
    return course ? [course] : [];
  });
  return featured.length > 0 ? featured : courses.slice(0, 5);
}

const FALLBACK_ART = {
  id: "1620712943543-bcc4688e7485",
  alt: "Portrait overlaid with circuit-like light, suggesting machine learning",
};

function toSlide(course: Course): CoverflowSlide {
  const art = COVER_ART[course.slug] ?? FALLBACK_ART;
  const image = coverImage(art.id);
  return {
    ...image,
    alt: art.alt,
    title: course.title,
    subtitle: course.description,
    meta: [
      { label: "Duration", value: `${course.modules.length} modules` },
      { label: "Level", value: LEVEL_BY_SLUG[course.slug] ?? "Structured" },
      { label: "Stack", value: course.topics.slice(0, 3).join(" · ") },
    ],
  };
}

export function CoursesSection({ courses }: { courses: Course[] }) {
  const navigate = useNavigate();
  const showcase = selectShowcase(courses);
  const slides = showcase.map(toSlide);

  return (
    <section id="programmes" className="relative isolate overflow-x-clip py-24 sm:py-32">
      <div
        aria-hidden
        className="coverflow-atmosphere pointer-events-none absolute inset-0 -z-10"
      />
      <div className="section-shell">
        <Reveal>
          <SectionHeading
            align="center"
            eyebrow="AI PROGRAMMES"
            title={
              <>
                Explore Our <span className="text-gradient">AI Programs</span>
              </>
            }
            description="Learn the technologies shaping tomorrow. Build real-world skills and become future-ready."
          />
        </Reveal>

        {slides.length > 0 ? (
          <div className="mt-6">
            <CoverflowCarousel
              slides={slides}
              loop
              showCaption
              showNavigation
              showPagination
              label="AI programme carousel"
              cardWidth="clamp(168px, 28vw, 280px)"
              cardClassName="border border-white/10"
              onActiveClick={(index) => {
                const course = showcase[index];
                if (!course) return;
                void navigate({ to: "/courses/$courseSlug", params: { courseSlug: course.slug } });
              }}
              renderCaptionAction={(index) => {
                const course = showcase[index];
                if (!course) return null;
                return (
                  <Link
                    to="/courses/$courseSlug"
                    params={{ courseSlug: course.slug }}
                    className="primary-cta mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-primary-foreground"
                  >
                    Explore Course <ArrowUpRight className="size-4" />
                  </Link>
                );
              }}
            />
          </div>
        ) : (
          <div className="mt-14 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {courses.map((course) => (
              <CourseCard key={course.slug} course={course} />
            ))}
          </div>
        )}

        <Reveal className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to="/courses"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-semibold hover:bg-accent"
          >
            View all programmes <ArrowRight className="size-4 text-cyan" />
          </Link>
          <Link
            to="/contact"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-semibold hover:bg-accent"
          >
            Not sure where to begin? Talk to an advisor <ArrowRight className="size-4 text-cyan" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
