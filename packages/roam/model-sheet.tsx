import { Button, Stack } from "@earendil-works/elanor-react";
import type { Context, Static } from "@earendil-works/pi-roam/v1";
import {
  type ModelView,
  messages as providerMessages,
} from "@earendil-works/pi-roam/v1/providers";
import {
  ActionRow,
  ArrowBackIcon,
  ErrorLine,
  InputRow,
  NeurologyIcon,
  RowList,
  RowNote,
  RowSheet,
  SwitchRow,
  useAction,
  useMessages,
  ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import type { ApertureModelOverridePatch } from "./contract.ts";
import type { ApertureConfigure } from "./settings-types.ts";

type Configure = NonNullable<ApertureConfigure>;
type Save = (
  patch: Static<typeof ApertureModelOverridePatch>,
  ctx: Context,
) => Promise<void>;

const LIMITS = [
  { field: "contextWindow", label: "fieldContextWindow" },
  { field: "maxTokens", label: "fieldMaxTokens" },
] as const;

export function ModelSheet({
  configure,
  modelId,
  name,
  providerName,
  onClose,
}: {
  readonly configure: Configure;
  readonly modelId: string;
  readonly name: string;
  readonly providerName: string;
  readonly onClose: () => void;
}) {
  const { t } = useMessages(providerMessages);
  return (
    <RowSheet
      Icon={NeurologyIcon}
      line={providerName}
      onClose={onClose}
      title={name}
    >
      {({ close }) => (
        <Stack align="stretch" gap="small">
          <div>
            <Button
              hierarchy="tertiary"
              iconStart={<ArrowBackIcon />}
              onClick={close}
            >
              {t("models")}
            </Button>
          </div>
          <ModelFields configure={configure} modelId={modelId} />
        </Stack>
      )}
    </RowSheet>
  );
}

function ModelFields({
  configure,
  modelId,
}: {
  readonly configure: Configure;
  readonly modelId: string;
}) {
  const { t } = useMessages(providerMessages);
  const reading = useAction(configure);
  const reasoning = useAction(configure);
  const [view, setView] = useState<ModelView>();
  const latestRead = useRef(0);
  const { overlap } = reading;
  useEffect(() => {
    let current = true;
    void overlap((ctx) => configure.model({ model: modelId }, ctx)).then(
      (result) => {
        if (current && result.kind === "done") setView(result.value);
      },
    );
    return () => {
      current = false;
    };
  }, [configure, modelId, overlap]);
  if (view === undefined)
    return reading.error === undefined ? (
      <RowNote>{t("loading")}</RowNote>
    ) : (
      <ErrorLine text={reading.error} />
    );

  const { effective, catalog } = view;
  const save: Save = async (patch, ctx) => {
    await configure.setOverride({ model: modelId, patch }, ctx);
    const read = ++latestRead.current;
    const next = await configure.model({ model: modelId }, ctx);
    if (read === latestRead.current) setView(next);
  };
  const setReasoning = (enabled: boolean) =>
    void reasoning.run((ctx) =>
      save({ reasoning: enabled === catalog?.reasoning ? null : enabled }, ctx),
    );
  const reasoningChanged =
    catalog !== null && catalog.reasoning !== effective.reasoning;

  return (
    <>
      <RowList>
        {LIMITS.map(({ field, label }) => (
          <LimitRow
            catalogValue={catalog?.[field]}
            configure={configure}
            field={field}
            key={field}
            label={t(label)}
            save={save}
            value={effective[field]}
          />
        ))}
        <SwitchRow
          checked={effective.reasoning}
          description={
            reasoningChanged
              ? t("defaultValue", String(catalog.reasoning))
              : undefined
          }
          disabled={reasoning.pending}
          label={t("fieldReasoning")}
          onChange={setReasoning}
        />
        {reasoningChanged ? (
          <ActionRow
            disabled={reasoning.pending}
            label={t("resetReasoning")}
            onChoose={() => setReasoning(catalog.reasoning)}
          />
        ) : null}
        <ValueRow label={t("api")} value={effective.api} />
        <ValueRow label={t("fieldInput")} value={effective.input.join(", ")} />
      </RowList>
      <ErrorLine text={reasoning.error} />
    </>
  );
}

function LimitRow({
  field,
  label,
  value,
  catalogValue,
  configure,
  save,
}: {
  readonly field: (typeof LIMITS)[number]["field"];
  readonly label: string;
  readonly value: number;
  readonly catalogValue: number | undefined;
  readonly configure: Configure;
  readonly save: Save;
}) {
  const { t } = useMessages(providerMessages);
  const action = useAction(configure);
  const [draft, setDraft] = useState<string>();
  const shown = draft ?? String(value);
  const typed = Number(shown);
  const valid = Number.isSafeInteger(typed) && typed > 0;
  const dirty = draft !== undefined && typed !== value;
  const overridden = catalogValue !== undefined && catalogValue !== value;
  const commit = async (next: number | null) => {
    const saved = await action.run((ctx) =>
      save({ [field]: next === catalogValue ? null : next }, ctx),
    );
    if (saved.kind === "done")
      setDraft((current) => (current === draft ? undefined : current));
  };
  const submit = () => {
    if (dirty && valid && !action.pending) void commit(typed);
  };
  return (
    <>
      <InputRow
        description={
          overridden ? t("defaultValue", String(catalogValue)) : undefined
        }
        end={
          dirty ? (
            <Button disabled={!valid} onClick={submit} pending={action.pending}>
              {t("save")}
            </Button>
          ) : overridden ? (
            <Button
              hierarchy="secondary"
              onClick={() => void commit(null)}
              pending={action.pending}
            >
              {t("reset")}
            </Button>
          ) : undefined
        }
        label={label}
        onChange={setDraft}
        onSubmit={submit}
        value={shown}
      />
      {valid && action.error === undefined ? null : (
        <li>
          <ErrorLine text={valid ? action.error : t("positiveInteger")} />
        </li>
      )}
    </>
  );
}
