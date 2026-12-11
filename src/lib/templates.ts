export type TemplateLabel = {
  name: string;
  color: string;
};

export type BoardTemplate = {
  id: string;
  name: string;
  description: string;
  gradient: string;
  lists: string[];
  labels: TemplateLabel[];
};

export const BOARD_TEMPLATES: BoardTemplate[] = [
  {
    id: "project-management",
    name: "Project Management",
    description: "Plan milestones, track work, and ship on time.",
    gradient: "linear-gradient(135deg, #0C66E4 0%, #0747A6 100%)",
    lists: ["Backlog", "To Do", "In Progress", "Review", "Done"],
    labels: [
      { name: "Planning", color: "#3B82F6" },
      { name: "Design", color: "#A855F7" },
      { name: "Development", color: "#22C55E" },
      { name: "Blocker", color: "#EF4444" },
    ],
  },
  {
    id: "scrum",
    name: "Scrum Sprint",
    description: "Run a sprint with backlog, standups, and reviews.",
    gradient: "linear-gradient(135deg, #6366F1 0%, #06B6D4 100%)",
    lists: ["Backlog", "Sprint Backlog", "In Progress", "Code Review", "Done"],
    labels: [
      { name: "Story", color: "#3B82F6" },
      { name: "Task", color: "#14B8A6" },
      { name: "Bug", color: "#EF4444" },
      { name: "Spike", color: "#F59E0B" },
    ],
  },
  {
    id: "bug-tracking",
    name: "Bug Tracking",
    description: "Triage, fix, and verify issues fast.",
    gradient: "linear-gradient(135deg, #DC2626 0%, #7F1D1D 100%)",
    lists: ["Reported", "Triaged", "In Progress", "Verification", "Resolved"],
    labels: [
      { name: "Critical", color: "#EF4444" },
      { name: "High", color: "#F97316" },
      { name: "Medium", color: "#F59E0B" },
      { name: "Low", color: "#14B8A6" },
    ],
  },
  {
    id: "web-design",
    name: "Web Design Process",
    description: "Move from brief to wireframes to polished handoff.",
    gradient: "linear-gradient(135deg, #EC4899 0%, #8B5CF6 100%)",
    lists: ["Brief", "Wireframes", "Design", "Review", "Handoff"],
    labels: [
      { name: "Research", color: "#14B8A6" },
      { name: "UI", color: "#EC4899" },
      { name: "UX", color: "#A855F7" },
      { name: "Feedback", color: "#F59E0B" },
    ],
  },
];

export function getTemplate(id: string) {
  return BOARD_TEMPLATES.find((template) => template.id === id);
}
