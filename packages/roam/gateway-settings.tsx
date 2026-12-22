import type { Context } from "@earendil-works/pi-roam/v1";
import {
  ActionRow,
  ErrorLine,
  InputRow,
  RowList,
  RowNote,
  SheetFrame,
  useAction,
  useMessages,
  useSheet,
  ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { toGatewayUrl } from "./dist/core.js";
import { messages } from "./messages.ts";
import type { ApertureConfigure, ApertureHeld } from "./settings-types.ts";

export function validGateway(value: string): string | undefined {
  const gateway = toGatewayUrl(value);
  if (gateway === null) return undefined;
  try {
    const url = new URL(gateway);
    return url.protocol === "http:" || url.protocol === "https:"
      ? gateway
      : undefined;
  } catch {
    return undefined;
  }
}

export function GatewaySettings({
  held,
  baseUrl,
  configure,
}: {
  readonly held: ApertureHeld;
  readonly baseUrl: string;
  readonly configure: ApertureConfigure | undefined;
}) {
  const { t } = useMessages(messages);
  const sheet = useSheet();
  const action = useAction(held);
  const [draft, setDraft] = useState(baseUrl);
  const gateway = validGateway(draft);

  function open() {
    setDraft(baseUrl);
    sheet.open("gateway");
  }

  async function save(ctx: Context) {
    if (gateway === undefined || configure === undefined) return;
    await configure.setBaseUrl({ baseUrl: gateway }, ctx);
    sheet.close();
  }

  return (
    <>
      <ValueRow
        label={t("gateway")}
        onChoose={configure === undefined ? undefined : open}
        value={baseUrl}
      />
      {sheet.isOpen("gateway") ? (
        <SheetFrame onClose={sheet.close} title={t("gateway")}>
          <RowList>
            <InputRow label={t("gateway")} onChange={setDraft} value={draft} />
            <ActionRow
              disabled={
                gateway === undefined ||
                action.pending ||
                configure === undefined
              }
              label={t("saveGateway")}
              onChoose={() => void action.run(save)}
            />
          </RowList>
          <RowNote>{t("gatewayEditHint")}</RowNote>
          <ErrorLine text={action.error} />
        </SheetFrame>
      ) : null}
    </>
  );
}
