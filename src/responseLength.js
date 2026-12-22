export const DEFAULT_RESPONSE_LENGTH = "balanced";

export const RESPONSE_LENGTHS = [
  {
    id: "short",
    label: "Short",
    instruction:
      "Keep the answer brief and direct, usually one or two short sentences. Include only essential information and keep it natural to say aloud.",
  },
  {
    id: "balanced",
    label: "Balanced",
    instruction:
      "Give a clear, conversational answer with enough context to answer fully, usually a few spoken sentences.",
  },
  {
    id: "detailed",
    label: "Detailed",
    instruction:
      "Give a thorough explanation with useful context and examples when they help. Keep the language conversational and easy to speak aloud, without unnecessary detail.",
  },
];

export function isResponseLength(value) {
  return RESPONSE_LENGTHS.some((preference) => preference.id === value);
}

export function getResponseLengthInstruction(value) {
  return (
    RESPONSE_LENGTHS.find((preference) => preference.id === value)?.instruction ||
    RESPONSE_LENGTHS.find(
      (preference) => preference.id === DEFAULT_RESPONSE_LENGTH
    ).instruction
  );
}
