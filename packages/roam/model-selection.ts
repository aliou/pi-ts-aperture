import type { Api, Model } from "@earendil-works/pi-ai";
import type { Static } from "@earendil-works/pi-roam/v1";
import type { AnyModel } from "@earendil-works/pi-roam/v1/server";
import type {
  ApertureCatalogProvider,
  ApertureModelOverride,
  ApertureModelOverridePatch,
  ApertureProviderSelection,
} from "./contract.ts";

type Selection = Static<typeof ApertureProviderSelection>;
type CatalogProvider = Pick<Static<typeof ApertureCatalogProvider>, "id"> & {
  readonly models: readonly { readonly id: string }[];
};
export type ModelOverrides = Readonly<
  Record<string, Static<typeof ApertureModelOverride>>
>;

export function isModelEnabled(
  selection: Selection | undefined,
  modelId: string,
): boolean {
  if (selection?.disabledModels?.includes(modelId)) return false;
  return selection?.models?.includes(modelId) ?? true;
}

export function withDisabledModels(
  selections: readonly Selection[],
  catalogProviders: readonly CatalogProvider[],
): Selection[] {
  return selections.map((selection) => {
    const { models, ...rest } = selection;
    if (models === undefined) return selection;
    const catalogProvider = catalogProviders.find(
      ({ id }) => id === selection.id,
    );
    return {
      ...rest,
      disabledModels: (catalogProvider?.models ?? [])
        .map(({ id }) => id)
        .filter((id) => !isModelEnabled(selection, id)),
    };
  });
}

export function patchOverrides(
  overrides: ModelOverrides,
  modelId: string,
  patch: Static<typeof ApertureModelOverridePatch>,
): ModelOverrides {
  const { [modelId]: previous, ...others } = overrides;
  const next = Object.fromEntries(
    Object.entries({ ...previous, ...patch }).filter(
      ([, value]) => value !== null && value !== undefined,
    ),
  ) as Static<typeof ApertureModelOverride>;
  return Object.keys(next).length === 0
    ? others
    : { ...others, [modelId]: next };
}

export function withOverride(
  model: Model<Api>,
  overrides: ModelOverrides,
): Model<Api> {
  return { ...model, ...overrides[model.id] };
}

export function offeredModels(
  models: readonly AnyModel[],
  selections: readonly Selection[],
  overrides: ModelOverrides,
  isChatModel: (model: AnyModel) => model is Model<Api>,
): AnyModel[] {
  return models
    .filter((model) =>
      isModelEnabled(
        selections.find(({ id }) => model.id.startsWith(`${id}/`)),
        model.id,
      ),
    )
    .map((model) =>
      isChatModel(model) ? withOverride(model, overrides) : model,
    );
}
