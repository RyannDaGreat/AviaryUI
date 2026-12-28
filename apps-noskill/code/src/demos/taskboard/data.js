// Seed tasks for the Task Board demo.
// status: "todo" | "doing" | "done"; tag: design | dev | bug | docs; priority: low | med | high
var SEED_TASKS = [
  { id: 1,  title: "Sketch onboarding flow",        tag: "design", priority: "med",  status: "todo" },
  { id: 2,  title: "Fix off-by-one in pagination",  tag: "bug",    priority: "high", status: "todo" },
  { id: 3,  title: "Write API usage guide",         tag: "docs",   priority: "low",  status: "todo" },
  { id: 4,  title: "Add dark mode toggle",          tag: "dev",    priority: "med",  status: "todo" },
  { id: 5,  title: "Implement search suggestions",  tag: "dev",    priority: "high", status: "doing" },
  { id: 6,  title: "Polish empty-state icons",      tag: "design", priority: "low",  status: "doing" },
  { id: 7,  title: "Crash when saving empty form",  tag: "bug",    priority: "high", status: "doing" },
  { id: 8,  title: "Set up project skeleton",       tag: "dev",    priority: "med",  status: "done" },
  { id: 9,  title: "Choose icy color palette",      tag: "design", priority: "low",  status: "done" },
  { id: 10, title: "Document keyboard shortcuts",   tag: "docs",   priority: "med",  status: "done" }
];
