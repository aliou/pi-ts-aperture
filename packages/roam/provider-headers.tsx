import { Button, Form, Stack, Text } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import {
  ConfirmPopover,
  ErrorLine,
  InputRow,
  RowList,
  RowNote,
  useAction,
  useMessages,
  ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { messages } from "./messages.ts";
import type { ApertureConfigure, ApertureHeld } from "./settings-types.ts";

export function ProviderHeaders({
  held,
  provider,
  headers,
  configure,
}: {
  readonly held: ApertureHeld;
  readonly provider: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly configure: ApertureConfigure | undefined;
}) {
  const { t } = useMessages(messages);
  const action = useAction(held);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState<string>();
  const entries = Object.entries(headers);
  const typedName = name.trim().toLowerCase();
  const typedValue = value.trim();
  const saved = headers[typedName];
  const unchanged =
    typedName === "" ||
    typedValue === "" ||
    ((editing ?? typedName) === typedName && saved === typedValue);

  async function write(next: Record<string, string>, ctx: Context) {
    await configure?.setProviderHeaders({ provider, headers: next }, ctx);
    setName("");
    setValue("");
    setEditing(undefined);
  }

  function save() {
    if (unchanged || action.pending) return;
    void action.run((ctx) => {
      const next = { ...headers };
      if (editing !== undefined && editing !== typedName) {
        delete next[editing];
      }
      next[typedName] = typedValue;
      return write(next, ctx);
    });
  }

  return (
    <Stack align="stretch" gap="small">
      <RowNote>{t("headersHint")}</RowNote>
      {entries.length === 0 ? <Text>{t("noHeaders")}</Text> : null}
      <RowList>
        {entries.map(([header, headerValue]) => (
          <ValueRow
            key={header}
            label={header}
            onChoose={
              configure === undefined || action.pending
                ? undefined
                : () => {
                    setName(header);
                    setValue(headerValue);
                    setEditing(header);
                  }
            }
            value={headerValue}
          />
        ))}
      </RowList>
      {configure === undefined ? null : (
        <Form aria-label={t("headers")} onFormSubmit={save}>
          <Stack align="stretch" gap="small">
            <div inert={action.pending}>
              <RowList>
                <InputRow
                  label={t("headerName")}
                  onChange={setName}
                  value={name}
                />
                <InputRow
                  label={t("headerValue")}
                  onChange={setValue}
                  value={value}
                />
              </RowList>
            </div>
            <ErrorLine text={action.error} />
            <Stack align="end">
              <Stack direction="row" gap="xSmall">
                {editing === undefined && saved === undefined ? null : (
                  <ConfirmPopover
                    act={t("removeHeader")}
                    onConfirm={(ctx) =>
                      write(
                        Object.fromEntries(
                          entries.filter(
                            ([header]) =>
                              header !== typedName && header !== editing,
                          ),
                        ),
                        ctx,
                      )
                    }
                    text={t("removeHeaderHint", editing ?? typedName)}
                    title={t("removeHeader")}
                    trigger={
                      <Button
                        disabled={action.pending}
                        hierarchy="secondary"
                        semantic="negative"
                      >
                        {t("removeHeader")}
                      </Button>
                    }
                  />
                )}
                <Button
                  disabled={unchanged}
                  pending={action.pending}
                  type="submit"
                >
                  {t("saveHeader")}
                </Button>
              </Stack>
            </Stack>
          </Stack>
        </Form>
      )}
    </Stack>
  );
}
