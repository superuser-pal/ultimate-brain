import { checkedKeyLayer } from "./answers.ts";
import type { Brain } from "./brain.ts";
import { BrainError } from "./errors.ts";
import type { LayerCheck, LayerCounts } from "./key-layer-checks.ts";
import { localDate } from "./weekly-state.ts";

export type KeyLayerSummary = LayerCounts & { withheld: number; checks: Pick<LayerCheck, "check" | "id">[] };

export async function keyLayerSummary(brain: Brain, now: Date, args: { toCarry?: boolean } = {}): Promise<KeyLayerSummary | null> {
  try {
    const { data: { layer, rules, memories, checks } } = await checkedKeyLayer(brain, localDate(now), args);
    return {
      areas: layer.areas.length, projects: layer.projects.length, people: layer.people.length, rules: rules.length, memories: memories.length,
      withheld: layer.withheld, checks: checks.map(({ check, id }) => ({ check, id })),
    };
  } catch (error) {
    if (error instanceof BrainError) return null;
    throw error;
  }
}
