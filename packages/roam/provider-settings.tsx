import { Search, Stack, Switch, Text } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import {
  ErrorLine,
  PickRow,
  RowList,
  RowNote,
  SheetFrame,
  SwitchRow,
  useAction,
  useMessages,
  useSheet,
  ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { APERTURE_APIS, type ApertureCatalogProvider } from "./contract.ts";
import { getApiForCompatibility, getSelectableApis } from "./dist/core.js";
import { messages } from "./messages.ts";
import { providerIcon } from "./provider-icons.tsx";
import type { ApertureConfigure, ApertureHeld } from "./settings-types.ts";

export function ProviderSettings({
  held,
  provider,
  selection,
  configure,
}: {
  readonly held: ApertureHeld;
  readonly provider: Static<typeof ApertureCatalogProvider>;
  readonly selection: ApertureHeld["data"]["providers"][number] | undefined;
  readonly configure: ApertureConfigure | undefined;
}) {
  const { t } = useMessages(messages);
  const action = useAction(held);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const sheet = useSheet();
  const enabled = selection?.enabled ?? true;
  const editable = action.pending ? undefined : configure;
  const selectableApis = getSelectableApis(provider.compatibility).filter(
    (api): api is (typeof APERTURE_APIS)[number] =>
      (APERTURE_APIS as readonly string[]).includes(api),
  );
  const resolvedApi = getApiForCompatibility(provider.compatibility);
  const apiOptions = [
    { value: "auto" as const, label: t("automaticApi", resolvedApi) },
    ...selectableApis.map((api) => ({ value: api, label: api })),
  ];
  const shown = provider.models.filter((model) =>
    `${model.name} ${model.id}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <>
      <RowList>
        <ValueRow
          control={
            <Switch.Root
              checked={enabled}
              disabled={editable === undefined}
              onCheckedChange={(enabled) => {
                if (editable === undefined) return;
                void action.run((ctx) =>
                  editable.setProviderEnabled(
                    { provider: provider.id, enabled },
                    ctx,
                  ),
                );
              }}
              aria-label={t("toggleProvider", provider.name)}
              onClick={(event) => event.stopPropagation()}
              render={<span />}
            >
              <Switch.Thumb />
            </Switch.Root>
          }
          description={provider.description}
          Icon={providerIcon(provider.name)}
          label={provider.name}
          onChoose={() => setOpen(!open)}
        />
      </RowList>
      {open ? (
        <RowList>
          <PickRow
            label={t("api")}
            onPick={
              editable === undefined
                ? undefined
                : (api) =>
                    void action.run((ctx) =>
                      editable.setProviderApi(
                        {
                          provider: provider.id,
                          api: api === "auto" ? null : api,
                        },
                        ctx,
                      ),
                    )
            }
            options={apiOptions}
            value={
              selection?.api !== undefined &&
              selectableApis.includes(selection.api)
                ? selection.api
                : "auto"
            }
          />
          {selection?.api !== undefined &&
          !selectableApis.includes(selection.api) ? (
            <RowNote>{t("apiIgnored", selection.api)}</RowNote>
          ) : null}
          <ValueRow
            label={t("models")}
            onChoose={() => sheet.open("models")}
            value={t("modelCount", provider.models.length)}
          />
        </RowList>
      ) : null}
      {sheet.isOpen("models") ? (
        <SheetFrame onClose={sheet.close} title={provider.name}>
          <Stack gap="small">
            {provider.models.length >= 8 ? (
              <Search
                aria-label={t("searchModels")}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder={t("searchModels")}
                value={query}
              />
            ) : null}
            {shown.length === 0 ? <Text>{t("noModelsFound")}</Text> : null}
            <RowList>
              {shown.map((model) => (
                <SwitchRow
                  checked={selection?.models?.includes(model.id) ?? true}
                  description={`${model.id} · ${model.api}`}
                  disabled={editable === undefined}
                  key={model.id}
                  label={model.name}
                  onChange={(enabled) => {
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
                />
              ))}
            </RowList>
          </Stack>
        </SheetFrame>
      ) : null}
      <ErrorLine text={action.error} />
    </>
  );
}
