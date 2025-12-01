import YAML from 'yaml';
import type { Guardrails } from '../types.js';

export function parseGuardrailsFromRootAI(rootAiContents: string): Guardrails {
  const re = /<!--\s*ai-guardrails[\s\S]*?-->/m;
  const match = rootAiContents.match(re);
  if (!match) {
    throw new Error('Root AI.md is missing <!-- ai-guardrails ... --> block');
  }
  const inner = match[0].replace(/^<!--\s*ai-guardrails\s*/m, '').replace(/\s*-->$/m, '');
  const parsed = YAML.parse(inner);
  const requiredKeys = ['precedence', 'thresholds', 'critical_echo', 'policy', 'version'];
  for (const key of requiredKeys) {
    if (!(key in parsed)) {
      throw new Error(`Guardrails missing key: ${key}`);
    }
  }
  return parsed as Guardrails;
}
