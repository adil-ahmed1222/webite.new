import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { getAssistantInsights } from "@/lib/assistant-insights.functions";

export function AssistantInsights() {
  const fetchInsights = useServerFn(getAssistantInsights);
  const insights = useQuery({
    queryKey: ["assistant-insights"],
    queryFn: () => fetchInsights(),
  });

  if (insights.isPending) {
    return (
      <div className="mt-8 flex items-center gap-3 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin text-cyan" /> Loading assistant activity…
      </div>
    );
  }
  if (insights.isError || !insights.data.isAdmin) {
    return (
      <div className="glass-panel mt-8 rounded-2xl p-8 text-sm text-muted-foreground">
        Assistant activity is available to administrators only.
      </div>
    );
  }

  const data = insights.data.insights;
  const figures = [
    ["Conversations", data.conversations],
    ["Messages", data.messages],
    ["Enquiries saved", data.enquiries],
    ["Advisor handoffs", data.escalations],
    ["Unanswered gaps", data.unanswered.length],
    ["Failed replies", data.failures],
  ];

  return (
    <section className="mt-8 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">{data.note}</p>
        <button
          type="button"
          onClick={() => void insights.refetch()}
          aria-label="Refresh assistant activity"
          className="flex size-9 items-center justify-center rounded-full border border-border"
        >
          <RefreshCw className="size-3.5" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {figures.map(([label, value]) => (
          <article key={label} className="glass-panel rounded-2xl p-5">
            <p className="text-xs tracking-[0.16em] text-cyan">{label}</p>
            <p className="mt-2 text-3xl font-semibold">{value}</p>
          </article>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <article className="glass-panel rounded-2xl p-5">
          <h2 className="text-sm font-semibold">Programmes discussed</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {data.programmes.length === 0 ? (
              <li className="text-muted-foreground">No programme tool calls yet.</li>
            ) : (
              data.programmes.map((programme) => (
                <li key={programme.name} className="flex items-center justify-between gap-3">
                  <span>{programme.name}</span>
                  <span className="text-muted-foreground">{programme.count}</span>
                </li>
              ))
            )}
          </ul>
        </article>
        <article className="glass-panel rounded-2xl p-5">
          <h2 className="text-sm font-semibold">Questions the site could not answer fully</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {data.unanswered.length === 0 ? (
              <li className="text-muted-foreground">No gaps recorded in this server session.</li>
            ) : (
              data.unanswered.map((item) => (
                <li key={`${item.at}-${item.question}`}>
                  <p>{item.question}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(item.at).toLocaleString()}
                  </p>
                </li>
              ))
            )}
          </ul>
        </article>
      </div>
    </section>
  );
}
