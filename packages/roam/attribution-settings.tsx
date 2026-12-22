import { IconButton } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import {
  AddIcon,
  CloseIcon,
  ErrorLine,
  InputRow,
  RowHeading,
  RowList,
  SwitchRow,
  useAction,
  useMessages,
  ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { ApertureAttribution } from "./contract.ts";
import { messages } from "./messages.ts";
import type { ApertureConfigure, ApertureHeld } from "./settings-types.ts";

type Attribution = Static<typeof ApertureAttribution>;

function TextSetting({
  label,
  description,
  value,
  save,
  disabled,
}: {
  readonly label: string;
  readonly description: string;
  readonly value: string;
  readonly save: (value: string) => void;
  readonly disabled: boolean;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <InputRow
      description={description}
      label={label}
      onChange={disabled ? () => {} : setDraft}
      onSubmit={disabled ? undefined : () => save(draft)}
      value={draft}
    />
  );
}

export function AttributionSettings({
  held,
  attribution,
  configure,
}: {
  readonly held: ApertureHeld;
  readonly attribution: Attribution;
  readonly configure: ApertureConfigure | undefined;
}) {
  const { t } = useMessages(messages);
  const action = useAction(held);
  const editable = action.pending ? undefined : configure;
  const [header, setHeader] = useState("");

  function addHeader() {
    const name = header.trim().toLowerCase();
    if (editable === undefined || name === "") return;
    void action.run(async (ctx) => {
      await editable.setAttribution(
        {
          ...attribution,
          session: {
            ...attribution.session,
            headers: [...new Set([...attribution.session.headers, name])],
          },
        },
        ctx,
      );
      setHeader("");
    });
  }

  function save(change: Attribution) {
    if (editable === undefined) return;
    void action.run((ctx) => editable.setAttribution(change, ctx));
  }

  return (
    <>
      <RowHeading>{t("attribution")}</RowHeading>
      <RowList>
        <SwitchRow
          checked={attribution.referer.enabled}
          description={t("refererHint")}
          disabled={editable === undefined || attribution.referer.value === ""}
          label={t("sendReferer")}
          onChange={(enabled) =>
            save({
              ...attribution,
              referer: { ...attribution.referer, enabled },
            })
          }
        />
        {configure !== undefined || attribution.referer.value !== "" ? (
          <TextSetting
            disabled={editable === undefined}
            key={attribution.referer.value}
            description={t("saveWithEnter")}
            label={t("refererValue")}
            save={(value) =>
              save({
                ...attribution,
                referer: { ...attribution.referer, value },
              })
            }
            value={attribution.referer.value}
          />
        ) : null}
        <SwitchRow
          checked={attribution.session.enabled}
          description={t("sessionHint")}
          disabled={editable === undefined}
          label={t("sendSessionId")}
          onChange={(enabled) =>
            save({
              ...attribution,
              session: { ...attribution.session, enabled },
            })
          }
        />
        {attribution.session.enabled ? (
          <>
            {attribution.session.headers.map((name) => (
              <ValueRow
                key={name}
                label={name}
                control={
                  configure === undefined ? undefined : (
                    <IconButton
                      aria-label={t("removeSessionHeader", name)}
                      disabled={editable === undefined}
                      onClick={() =>
                        save({
                          ...attribution,
                          session: {
                            ...attribution.session,
                            headers: attribution.session.headers.filter(
                              (item) => item !== name,
                            ),
                          },
                        })
                      }
                    >
                      <CloseIcon />
                    </IconButton>
                  )
                }
              />
            ))}
            {configure !== undefined ? (
              <InputRow
                label={t("sessionHeaders")}
                value={header}
                onChange={setHeader}
                onSubmit={addHeader}
                end={
                  <IconButton
                    aria-label={t("sessionHeaders")}
                    disabled={editable === undefined || header.trim() === ""}
                    onClick={addHeader}
                  >
                    <AddIcon />
                  </IconButton>
                }
              />
            ) : null}
          </>
        ) : null}
      </RowList>
      <ErrorLine text={action.error} />
    </>
  );
}
