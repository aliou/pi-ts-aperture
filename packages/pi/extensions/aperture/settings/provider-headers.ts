import {
  SettingsDetailEditor,
  type SettingsDetailField,
  type SettingsTheme,
} from "@aliou/pi-utils-settings";
import { SETTINGS_CONTENT_HEIGHT } from "./shared";

type RequestHeaders = Record<string, string>;

function withHeader(
  headers: RequestHeaders,
  name: string,
  value: string,
): RequestHeaders {
  const next = new Headers(headers);
  next.set(name, value);
  return Object.fromEntries(next);
}

function withoutHeader(headers: RequestHeaders, name: string): RequestHeaders {
  const next = new Headers(headers);
  next.delete(name);
  return Object.fromEntries(next);
}

function parseHeader(line: string): { name: string; value: string } {
  const [name, ...value] = line.split(":");
  return { name: name.trim(), value: value.join(":").trim() };
}

function headerError(name: string, value: string): string | null {
  try {
    new Headers([[name, value]]);
    return null;
  } catch {
    return "Not a valid HTTP header";
  }
}

export function providerHeadersField(options: {
  id: string;
  title: string;
  theme: SettingsTheme;
  getValue: () => RequestHeaders;
  setValue: (headers: RequestHeaders) => void;
}): SettingsDetailField {
  const { getValue, setValue } = options;
  const summary = () => {
    const count = Object.keys(getValue()).length;
    return count === 0 ? "none" : `${count} set`;
  };

  return {
    type: "submenu",
    id: options.id,
    label: "Headers",
    description: "HTTP headers sent with every request to this provider",
    getValue: summary,
    submenu: (done, ctx) => {
      const fields: SettingsDetailField[] = [];

      function update(headers: RequestHeaders): void {
        setValue(headers);
        fields.splice(0, fields.length, ...buildFields());
      }

      function buildFields(): SettingsDetailField[] {
        const rows = Object.entries(getValue()).map(
          ([name, value]): SettingsDetailField => ({
            type: "text",
            id: `${options.id}.${name}`,
            label: name,
            description: "Clear the value to remove this header",
            getValue: () => value,
            setValue: (next) =>
              update(
                next.trim() === ""
                  ? withoutHeader(getValue(), name)
                  : withHeader(getValue(), name, next),
              ),
            validate: (next) => headerError(name, next),
          }),
        );
        return [
          ...rows,
          {
            type: "text",
            id: `${options.id}.add`,
            label: "Add header",
            description:
              "Enter as Name: value. Values are saved as plain text.",
            emptyValueText: "Name: value",
            getValue: () => "",
            setValue: (line) => {
              const { name, value } = parseHeader(line);
              update(withHeader(getValue(), name, value));
            },
            validate: (line) => {
              const { name, value } = parseHeader(line);
              if (value === "") return "Enter a header as Name: value";
              return headerError(name, value);
            },
          },
        ];
      }

      fields.push(...buildFields());
      return new SettingsDetailEditor({
        title: options.title,
        fields,
        theme: options.theme,
        requestRender: ctx.requestRender,
        hideHint: ctx.hideHint,
        contentHeight: SETTINGS_CONTENT_HEIGHT,
        onDone: () => done(),
      });
    },
  };
}
