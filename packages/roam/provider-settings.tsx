import { Switch } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import { BUILT_IN_PROVIDERS } from "@earendil-works/pi-roam/v1/providers";
import {
  ErrorLine,
  PickRow,
  RowList,
  RowNote,
  SheetFrame,
  useAction,
  useMessages,
  useSheet,
  ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { APERTURE_APIS, type ApertureCatalogProvider } from "./contract.ts";
import { getApiForCompatibility, getSelectableApis } from "./dist/core.js";
import { messages } from "./messages.ts";
import { ProviderHeaders } from "./provider-headers.tsx";
import { providerIcon } from "./provider-icons.tsx";
import type { ApertureConfigure, ApertureHeld } from "./settings-types.ts";

const AUTOMATIC = "auto" as const;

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
  const sheet = useSheet();
  const enabled = selection?.enabled ?? true;
  const headers = selection?.headers ?? {};
  const editable = action.pending ? undefined : configure;
  const selectableApis = getSelectableApis(provider.compatibility).filter(
    (api): api is (typeof APERTURE_APIS)[number] =>
      (APERTURE_APIS as readonly string[]).includes(api),
  );
  const resolvedApi = getApiForCompatibility(provider.compatibility);
  const apiOptions = [
    { value: AUTOMATIC, label: t("automaticApi", resolvedApi) },
    ...selectableApis.map((api) => ({ value: api, label: api })),
  ];
  const sameId = BUILT_IN_PROVIDERS.find(
    ({ providerType }) => providerType === provider.id,
  );
  const piProviderOptions = [
    {
      value: AUTOMATIC,
      label:
        sameId === undefined
          ? t("noPiProviderMatch")
          : t("automaticPiProvider", sameId.name),
    },
    ...BUILT_IN_PROVIDERS.map(({ providerType, name }) => ({
      value: providerType as string,
      label: name,
    })),
  ];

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
                          api: api === AUTOMATIC ? null : api,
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
                : AUTOMATIC
            }
          />
          {selection?.api !== undefined &&
          !selectableApis.includes(selection.api) ? (
            <RowNote>{t("apiIgnored", selection.api)}</RowNote>
          ) : null}
          <PickRow
            description={t("piProviderHint")}
            label={t("piProviderId")}
            onPick={
              editable === undefined
                ? undefined
                : (piProviderId) =>
                    void action.run((ctx) =>
                      editable.setPiProviderId(
                        {
                          provider: provider.id,
                          piProviderId:
                            piProviderId === AUTOMATIC ? null : piProviderId,
                        },
                        ctx,
                      ),
                    )
            }
            options={piProviderOptions}
            presentation="dropdown"
            value={selection?.piProviderId ?? AUTOMATIC}
          />
          <ValueRow
            label={t("headers")}
            onChoose={() => sheet.open("headers")}
            value={String(Object.keys(headers).length)}
          />
        </RowList>
      ) : null}
      {sheet.isOpen("headers") ? (
        <SheetFrame
          onClose={sheet.close}
          title={t("providerHeaders", provider.name)}
        >
          <ProviderHeaders
            configure={configure}
            headers={headers}
            held={held}
            provider={provider.id}
          />
        </SheetFrame>
      ) : null}
      <ErrorLine text={action.error} />
    </>
  );
}
