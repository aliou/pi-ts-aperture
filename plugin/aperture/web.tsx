import { defineFacet, type InputOf, Translations } from "@earendil-works/p4/v1";
import {
  ErrorLine,
  InputRow,
  type MakeProps,
  RowHeading,
  RowList,
  RowNote,
  type ThingSettingsProps,
  thingPage,
  useAction,
  useMakeState,
  useMessages,
} from "@earendil-works/p4/v1/web";
import {
  ModelsRefreshedRow,
  ModelsRow,
  PromptCacheSettings,
} from "@earendil-works/p4/v1/web/providers";
import { useState } from "react";
import { AttributionSettings } from "./attribution-settings.tsx";
import { ApertureProviderKind } from "./contract.ts";
import { GatewaySettings, validGateway } from "./gateway-settings.tsx";
import { ApertureIcon } from "./icon.tsx";
import { McpSettings } from "./mcp-settings.tsx";
import { messages } from "./messages.ts";
import { ProviderSettings } from "./provider-settings.tsx";
import { SETTINGS_READ } from "./settings-types.ts";

function ApertureMake({
  onState,
  blocked,
}: MakeProps<InputOf<typeof ApertureProviderKind>>) {
  const { t } = useMessages(messages);
  const [baseUrl, setBaseUrl] = useState("");
  const gateway = validGateway(baseUrl);
  useMakeState(
    onState,
    () =>
      gateway === undefined
        ? { kind: "missing", line: t("gatewayMissing") }
        : {
            kind: "ready",
            input: { baseUrl: gateway },
            name: `Aperture - ${new URL(gateway).host}`,
          },
    [gateway, t],
  );
  return (
    <div inert={blocked}>
      <RowList>
        <InputRow
          label={t("gateway")}
          onChange={setBaseUrl}
          placeholder="https://ai.example.ts.net"
          value={baseUrl}
        />
      </RowList>
      <RowNote>{t("gatewayHint")}</RowNote>
    </div>
  );
}

export function ApertureSettings({
  thing,
  held,
  readOnly,
}: ThingSettingsProps<typeof ApertureProviderKind, typeof SETTINGS_READ>) {
  const { t } = useMessages(messages);
  const action = useAction(held);
  const models = held.data.models.rows;
  const configure = readOnly || action.pending ? undefined : held.can.configure;
  const manage = readOnly || action.pending ? undefined : held.can.manage;

  return (
    <div aria-busy={action.pending}>
      <RowList>
        <GatewaySettings
          held={held}
          baseUrl={held.data.baseUrl}
          configure={configure}
        />
        <ModelsRow models={models} providerName={t("kindTitle")} />
        <ModelsRefreshedRow
          refreshedAt={held.data.modelsRefreshedAt}
          refresh={
            manage === undefined
              ? undefined
              : {
                  pending: action.pending,
                  run: () =>
                    void action.run((ctx) => manage.refreshModels({}, ctx)),
                }
          }
        />
      </RowList>
      <McpSettings
        held={held}
        server={held.data.mcpServer}
        configure={configure}
      />

      <RowHeading>{t("providerAccess")}</RowHeading>
      {held.data.catalogProviders.map((provider) => (
        <ProviderSettings
          configure={configure}
          held={held}
          key={provider.id}
          provider={provider}
          selection={held.data.providers.find(({ id }) => id === provider.id)}
        />
      ))}

      <AttributionSettings
        attribution={held.data.attribution}
        configure={configure}
        held={held}
      />
      <PromptCacheSettings
        provider={thing}
        promptCache={held.data.promptCache}
        set={manage?.setPromptCache}
      />
      <ErrorLine text={action.error} />
    </div>
  );
}

export default defineFacet((_host, self) => {
  thingPage(self, ApertureProviderKind, {
    title: messages.message("kindTitle"),
    icon: ApertureIcon,
    views: [],
    configuration: true,
    make: { component: ApertureMake },
    settings: { component: ApertureSettings, read: SETTINGS_READ },
    hiddenLine: messages.message("hiddenLine"),
  });
  self.contribute(Translations, messages.translations);
});
