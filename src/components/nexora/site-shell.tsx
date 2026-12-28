import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Linkedin, Menu, MessageCircle, X } from "lucide-react";
import { courses } from "@/data/courses";
import { NEXORA_PHONE, whatsappUrl } from "@/lib/nexora";
import { cn } from "@/lib/utils";
import { NexoraLogo } from "./logo";

const navigation = [
  { label: "Home", to: "/" },
  { label: "About", to: "/about" },
  { label: "Courses", to: "/courses" },
  { label: "Projects", to: "/projects" },
  { label: "Contact", to: "/contact" },
] as const;

function isCurrent(to: string, pathname: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hovered, setHovered] = useState<(typeof navigation)[number]["to"] | null>(null);
  const reduced = useReducedMotion();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeTo = navigation.find((item) => isCurrent(item.to, pathname))?.to ?? null;
  const indicator = hovered ?? activeTo;

  useEffect(() => {
    const update = () => {
      const next = window.scrollY > 30;
      setScrolled((current) => (current === next ? current : next));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={cn(
        "floating-header fixed inset-x-0 top-0 z-50 backdrop-blur-xl",
        scrolled ? "is-scrolled bg-background/95 backdrop-blur-2xl" : "bg-background/60",
      )}
    >
      <div
        className={cn(
          "section-shell relative z-10 flex items-center justify-between gap-6 transition-[height] duration-300",
          scrolled ? "h-16" : "h-[72px]",
        )}
      >
        <NexoraLogo />
        <nav
          className="hidden items-center lg:flex"
          aria-label="Main navigation"
          onMouseLeave={() => setHovered(null)}
          onBlur={(event) => {
            const next = event.relatedTarget;
            if (next instanceof Node && event.currentTarget.contains(next)) return;
            setHovered(null);
          }}
        >
          {navigation.map((item) => {
            const current = item.to === activeTo;
            const emphasized = hovered === item.to || (hovered === null && current);
            return (
              <Link
                key={item.to}
                to={item.to}
                {...(item.to === "/" ? { activeOptions: { exact: true } } : {})}
                onMouseEnter={() => setHovered(item.to)}
                onFocus={() => setHovered(item.to)}
                className={cn(
                  "relative rounded-full px-3 py-1.5 text-[15px] leading-none font-medium tracking-[-0.2px] transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-cyan/50",
                  emphasized ? "text-foreground" : "text-muted-foreground",
                  current && hovered !== item.to && "text-cyan",
                )}
              >
                {indicator === item.to &&
                  (reduced ? (
                    <span className="nav-indicator absolute inset-0 rounded-full" />
                  ) : (
                    <motion.span
                      layoutId="nexora-nav-pill"
                      className="nav-indicator absolute inset-0 rounded-full"
                      transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.7 }}
                    />
                  ))}
                <motion.span
                  className="relative z-10 inline-block"
                  animate={reduced || hovered !== item.to ? { y: 0 } : { y: -2 }}
                  transition={{ duration: reduced ? 0 : 0.22, ease: "easeOut" }}
                >
                  {item.label}
                </motion.span>
              </Link>
            );
          })}
        </nav>
        <div className="hidden lg:block">
          <Link
            to="/contact"
            className="group primary-cta inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[15px] leading-none font-semibold tracking-[-0.2px] text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-cyan/60"
          >
            Talk to an Advisor
            <ArrowUpRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-full border border-border outline-none focus-visible:ring-2 focus-visible:ring-cyan/50 lg:hidden"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? "Close navigation" : "Open navigation"}
        >
          <span className="relative block size-5">
            <Menu
              className={cn(
                "absolute inset-0 size-5 transition-all duration-200",
                open ? "scale-75 opacity-0" : "scale-100 opacity-100",
              )}
            />
            <X
              className={cn(
                "absolute inset-0 size-5 transition-all duration-200",
                open ? "scale-100 opacity-100" : "scale-75 opacity-0",
              )}
            />
          </span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.nav
            id="mobile-navigation"
            aria-label="Mobile navigation"
            initial={reduced ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={reduced ? { duration: 0.01 } : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 overflow-hidden border-t border-white/10 lg:hidden"
          >
            <div className="mx-auto flex max-w-7xl flex-col gap-1 px-6 py-5">
              {navigation.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  {...(item.to === "/" ? { activeOptions: { exact: true } } : {})}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-3 text-[15px] font-medium tracking-[-0.2px] outline-none focus-visible:ring-2 focus-visible:ring-cyan/50",
                    item.to === activeTo
                      ? "bg-cyan/10 font-medium text-cyan"
                      : "text-secondary-foreground hover:bg-accent",
                  )}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to="/contact"
                onClick={() => setOpen(false)}
                className="primary-cta mt-3 inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-center text-[15px] font-semibold tracking-[-0.2px] text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-cyan/60"
              >
                Book Free Counselling
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-secondary/25">
      <div className="section-shell grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.3fr_0.8fr_1.2fr_0.9fr]">
        <div>
          <NexoraLogo />
          <p className="mt-5 max-w-xs text-sm leading-7 text-muted-foreground">
            Empowering the next generation through AI, innovation and technology.
          </p>
          <a
            href={whatsappUrl()}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-cyan hover:text-foreground"
          >
            <MessageCircle className="size-4" /> {NEXORA_PHONE}
          </a>
        </div>
        <div>
          <h2 className="text-sm font-semibold tracking-widest text-foreground">EXPLORE</h2>
          <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
            {navigation.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="hover:text-cyan">
                  {item.label === "Courses"
                    ? "Courses"
                    : item.label === "Home"
                      ? "Home"
                      : item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/privacy" className="hover:text-cyan">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link to="/terms" className="hover:text-cyan">
                Terms & Conditions
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold tracking-widest text-foreground">PROGRAMMES</h2>
          <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
            {courses.map((course) => (
              <li key={course.slug}>
                <Link
                  to="/courses/$courseSlug"
                  params={{ courseSlug: course.slug }}
                  className="hover:text-cyan"
                >
                  {course.shortTitle}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold tracking-widest text-foreground">CONNECT</h2>
          <p className="mt-5 text-sm leading-6 text-muted-foreground">
            Questions about your next step? Our enquiry team is available on WhatsApp and phone.
          </p>
          <a
            href={`tel:${NEXORA_PHONE.replace(/\s/g, "")}`}
            className="mt-4 block text-sm text-foreground"
          >
            {NEXORA_PHONE}
          </a>
          <div className="mt-5 flex gap-2">
            <span
              className="inline-flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground"
              aria-label="Social links will be added soon"
            >
              <Linkedin className="size-4" />
            </span>
          </div>
          <Link
            to="/auth"
            className="mt-6 inline-block text-xs text-muted-foreground hover:text-foreground"
          >
            Administrator sign in
          </Link>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="section-shell flex flex-col gap-2 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Nexora Institute. All rights reserved.</p>
          <p>Build the future. Master intelligence.</p>
        </div>
      </div>
    </footer>
  );
}

function WhatsAppMark({ className = "size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413"
      />
    </svg>
  );
}

export function WhatsAppFloat() {
  return (
    <a
      href={whatsappUrl()}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with Nexora on WhatsApp"
      className="fixed bottom-5 left-5 z-40 text-whatsapp drop-shadow-[0_12px_24px_color-mix(in_oklab,var(--whatsapp)_42%,transparent)] transition-transform hover:-translate-y-1"
    >
      <WhatsAppMark />
    </a>
  );
}

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <WhatsAppFloat />
    </>
  );
}
