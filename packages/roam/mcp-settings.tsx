import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import {
  ErrorLine,
  RowHeading,
  RowList,
  SwitchRow,
  useAction,
  useLinks,
  useMessages,
  useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { ApertureIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import type { ApertureConfigure, ApertureHeld } from "./settings-types.ts";

const SETTINGS = { kind: "settings" } as const;

export function McpSettings({
  held,
  server,
  configure,
}: {
  readonly held: ApertureHeld;
  readonly server: ApertureHeld["data"]["mcpServer"];
  readonly configure: ApertureConfigure | undefined;
}) {
  const { t } = useMessages(messages);
  const action = useAction(held);
  const links = useLinks();
  const hold = useWorkspace(PI_WORKSPACE, ["info"]);
  const info = hold.kind === "ready" ? hold.held.data.info : undefined;
  const pi = info?.present === true ? info.workspace : undefined;
  const href =
    server === null || pi === undefined
      ? undefined
      : links.href({ kind: "thing", workspace: pi, thing: server }, SETTINGS);

  return (
    <>
      <RowHeading>{t("mcp")}</RowHeading>
      <RowList>
        <SwitchRow
          checked={server !== null}
          description={t("mcpHint")}
          disabled={configure === undefined || action.pending}
          href={href}
          Icon={server === null ? undefined : ApertureIcon}
          label={t("enableMcp")}
          onChange={(enabled) => {
            if (configure === undefined) return;
            void action.run((ctx) => configure.setMcpEnabled({ enabled }, ctx));
          }}
        />
      </RowList>
      <ErrorLine text={action.error} />
    </>
  );
}
