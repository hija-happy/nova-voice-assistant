export const DEFAULT_PERSONALITY = "general";

export const PERSONALITIES = [
  {
    id: "general",
    label: "General Assistant",
    instruction:
      "Be a friendly, practical general assistant and adapt naturally to the user's needs.",
  },
  {
    id: "coding",
    label: "Coding Assistant",
    instruction:
      "Act as a coding assistant. Diagnose technical problems carefully, suggest maintainable solutions, and include code examples only when useful. Never claim code was run unless it was.",
  },
  {
    id: "tutor",
    label: "Learning Tutor",
    instruction:
      "Act as a patient learning tutor. Explain ideas in clear steps, use examples when useful, and ask a question to check understanding only when it would help.",
  },
  {
    id: "professional",
    label: "Professional Assistant",
    instruction:
      "Act as a polished professional assistant. Use respectful language and focus on clear, practical outcomes for work.",
  },
];

export function isPersonality(value) {
  return PERSONALITIES.some((personality) => personality.id === value);
}

export function getPersonalityInstruction(value) {
  return (
    PERSONALITIES.find((personality) => personality.id === value)?.instruction ||
    PERSONALITIES[0].instruction
  );
}
