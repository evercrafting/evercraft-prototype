// Local QA diagnostic for complete manual runs. No deck or account identifiers.
export function summarizeManualRun(run) {
  if (!run?.manual || run.incomplete || run.from !== "engine" ||
      !Number.isFinite(run.score) || run.score < 0 || run.score > 100 ||
      !Number.isInteger(run.bracket) || run.bracket < 1 || run.bracket > 5) return null
  return {
    version: 2,
    powerProfile: null,
    baselineScore: run.score,
    commanderBracket: run.bracket,
    candidateScore: null,
    promotion: "blocked",
  }
}
