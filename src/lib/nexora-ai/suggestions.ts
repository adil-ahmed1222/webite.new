const sets = {
  course: [
    "What projects will I practise?",
    "Who is this programme for?",
    "Can you compare this with another programme?",
  ],
  fees: [
    "What does the programme include?",
    "How long does the programme take?",
    "How can I enquire about admission?",
  ],
  duration: ["What will I learn?", "What are the fees?", "How do I enquire?"],
  compare: ["Which one fits a beginner?", "What projects does each include?", "Talk to an advisor"],
  roadmap: [
    "Which Nexora programme matches this path?",
    "What projects would I practise?",
    "How do I enquire?",
  ],
  career: [
    "Which programme matches this goal?",
    "Can you make a learning roadmap?",
    "What skills does it cover?",
  ],
  general: ["Explore Courses", "Career Opportunities", "Talk to an Advisor"],
};

const byTool: Record<string, keyof typeof sets> = {
  search_courses: "course",
  get_course_details: "course",
  get_curriculum: "course",
  get_course_fees: "fees",
  get_course_duration: "duration",
  get_batch_information: "duration",
  compare_courses: "compare",
  generate_learning_roadmap: "roadmap",
  get_career_information: "career",
  get_admission_information: "fees",
  escalate_to_human: "general",
  capture_student_enquiry: "general",
  search_knowledge_base: "course",
};

export function suggestFollowUps(question: string, toolsUsed: string[]) {
  const tool = [...toolsUsed].reverse().find((name) => byTool[name]);
  let chosen = tool ? sets[byTool[tool] ?? "general"] : undefined;
  if (!chosen) {
    if (/fee|fees|price|cost|kitni|kitne/i.test(question)) chosen = sets.fees;
    else if (/how long|duration|months|weeks|kitna/i.test(question)) chosen = sets.duration;
    else if (/compare|difference|\bvs\b/i.test(question)) chosen = sets.compare;
    else if (/career|job|salary|roadmap/i.test(question)) chosen = sets.career;
    else if (/course|programme|program|agent|data/i.test(question)) chosen = sets.course;
    else chosen = sets.general;
  }
  const asked = question.trim().toLowerCase();
  const followUps = chosen ?? sets.general;
  return followUps.filter((item) => item.toLowerCase() !== asked).slice(0, 3);
}
