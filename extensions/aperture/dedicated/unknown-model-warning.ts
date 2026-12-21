import type { Api, Model } from "@earendil-works/pi-ai";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  DEFAULT_CONTEXT_WINDOW,
  DEFAULT_MAX_TOKENS,
} from "../../../src/model-defaults";
import { DEDICATED_PROVIDER_ID } from "../../../src/provider/dedicated";

const VIRTUAL_MODEL_API = "pi-virtual";

function getPhysicalModel(ctx: ExtensionContext): Model<Api> | undefined {
  const selected = ctx.model;
  if (!selected) return undefined;
  if (selected.api !== VIRTUAL_MODEL_API) {
    return ctx.modelRegistry.find(selected.provider, selected.id);
  }
  const reply = ctx.sessionManager
    .getBranch()
    .flatMap((entry) => (entry.type === "message" ? [entry.message] : []))
    .filter((message) => message.role === "assistant")
    .at(-1);
  return reply && ctx.modelRegistry.find(reply.provider, reply.model);
}

function isUnknownModel(model: Model<Api>): boolean {
  return (
    model.provider === DEDICATED_PROVIDER_ID &&
    model.contextWindow === DEFAULT_CONTEXT_WINDOW &&
    model.maxTokens === DEFAULT_MAX_TOKENS &&
    !model.reasoning
  );
}

export function warnUnknownModel(
  ctx: ExtensionContext,
  warned: Set<string>,
): void {
  const model = getPhysicalModel(ctx);
  if (!model || warned.has(model.id) || !isUnknownModel(model)) return;
  warned.add(model.id);
  ctx.ui.notify(
    `[aperture] ${model.id}: no context window or reasoning info, may not work as expected.`,
    "warning",
  );
}
