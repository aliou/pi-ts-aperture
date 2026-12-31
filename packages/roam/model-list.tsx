import { Search, Stack, Switch, Text } from "@earendil-works/elanor-react";
import { messages as providerMessages } from "@earendil-works/pi-roam/v1/providers";
import {
  ActionRow,
  ErrorLine,
  ExpandLessIcon,
  RowHeading,
  RowList,
  useAction,
  useMessages,
  ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { messages } from "./messages.ts";
import { isModelEnabled } from "./model-selection.ts";
import { ModelSheet } from "./model-sheet.tsx";
import type { ApertureConfigure, ApertureHeld } from "./settings-types.ts";

const SEARCH_FROM = 12;

export function ModelList({
  held,
  configure,
}: {
  readonly held: ApertureHeld;
  readonly configure: ApertureConfigure | undefined;
}) {
  const { t } = useMessages(messages);
  const { t: native } = useMessages(providerMessages);
  const action = useAction(held);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [openModelId, setOpenModelId] = useState<string>();
  const editable = action.pending ? undefined : configure;
  const providers = held.data.catalogProviders.flatMap((provider) => {
    const selection = held.data.providers.find(({ id }) => id === provider.id);
    return (selection?.enabled ?? true) ? [{ provider, selection }] : [];
  });
  const count = providers.reduce(
    (total, { provider }) => total + provider.models.length,
    0,
  );
  if (!expanded)
    return (
      <RowList>
        <ValueRow
          label={native("models")}
          onChoose={() => setExpanded(true)}
          value={String(count)}
        />
      </RowList>
    );

  const shown = providers.flatMap(({ provider, selection }) => {
    const models = provider.models.filter((model) =>
      `${model.name} ${model.id} ${provider.name}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
    return models.length === 0 ? [] : [{ provider, selection, models }];
  });
  const opened = providers
    .flatMap(({ provider }) =>
      provider.models.map((model) => ({ provider, model })),
    )
    .find(({ model }) => model.id === openModelId);

  return (
    <>
      <RowList>
        <ActionRow
          Icon={ExpandLessIcon}
          label={native("hideModels")}
          onChoose={() => setExpanded(false)}
        />
      </RowList>
      <div
        style={{
          paddingBlockEnd: "var(--semantic-dimension-space-padding-xxx-large)",
        }}
      >
        <Stack align="stretch" gap="small">
          {count >= SEARCH_FROM ? (
            <Search
              aria-label={native("search")}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder={native("search")}
              value={query}
            />
          ) : null}
          {shown.length === 0 ? <Text>{native("noneFound")}</Text> : null}
          <ErrorLine text={action.error} />
          {shown.map(({ provider, selection, models }) => (
            <div key={provider.id}>
              <RowHeading>{provider.name}</RowHeading>
              <RowList>
                {models.map((model) => (
                  <ValueRow
                    control={
                      <Switch.Root
                        aria-label={t("toggleModel", model.name)}
                        checked={isModelEnabled(selection, model.id)}
                        disabled={editable === undefined}
                        onCheckedChange={(enabled) => {
                          if (editable === undefined) return;
                          void action.run((ctx) =>
                            editable.setModelEnabled(
                              {
                                provider: provider.id,
                                model: model.id,
                                enabled,
                              },
                              ctx,
                            ),
                          );
                        }}
                        onClick={(event) => event.stopPropagation()}
                        render={<span />}
                      >
                        <Switch.Thumb />
                      </Switch.Root>
                    }
                    key={model.id}
                    label={model.name}
                    onChoose={
                      configure === undefined || model.kind !== "chat"
                        ? undefined
                        : () => setOpenModelId(model.id)
                    }
                  />
                ))}
              </RowList>
            </div>
          ))}
        </Stack>
      </div>
      {opened === undefined || configure === undefined ? null : (
        <ModelSheet
          configure={configure}
          modelId={opened.model.id}
          name={opened.model.name}
          onClose={() => setOpenModelId(undefined)}
          providerName={opened.provider.name}
        />
      )}
    </>
  );
}
