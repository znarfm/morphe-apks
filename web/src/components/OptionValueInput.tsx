import { useState } from "react";
import type { CatalogPatchOption } from "../types";
import { INPUT_XS_CLASS } from "../lib/styles";
import { SelectMenu } from "./SelectMenu";

function formatOptionValue(val: unknown): string {
  if (val === null || val === undefined) {
    return "";
  }
  if (typeof val === "string") {
    return val;
  }
  if (typeof val === "number" || typeof val === "boolean") {
    return String(val);
  }
  return JSON.stringify(val);
}

function isNumericType(lowerType: string): boolean {
  return (
    lowerType === "int" ||
    lowerType === "integer" ||
    lowerType === "long" ||
    lowerType === "float" ||
    lowerType === "double"
  );
}

function parseTypedTextValue(raw: string, lowerType: string): string | number | boolean | null {
  if (lowerType.includes("boolean")) {
    if (raw === "true") {
      return true;
    }
    if (raw === "false") {
      return false;
    }
    return raw;
  }
  if (isNumericType(lowerType)) {
    if (raw === "") {
      return null;
    }
    const num = Number(raw);
    return Number.isFinite(num) ? num : raw;
  }
  return raw;
}

interface OptionValueInputProps {
  patchName: string;
  option: CatalogPatchOption;
  value: unknown;
  onChange: (nextValue: unknown) => void;
}

export function OptionValueInput({ patchName, option, value, onChange }: OptionValueInputProps) {
  const inputId = `opt-${patchName}-${option.key}`;
  const lowerType = (option.type || "String").toLowerCase();
  const isNumeric = isNumericType(lowerType);
  const [numericDraft, setNumericDraft] = useState<string | null>(null);

  if (lowerType.includes("boolean")) {
    return (
      <label
        htmlFor={inputId}
        className="inline-flex cursor-pointer items-center gap-2 text-xs text-(--text-primary)"
      >
        <input
          id={inputId}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
        />
        <span>{value ? "true" : "false"}</span>
      </label>
    );
  }

  if (
    option.values &&
    ((Array.isArray(option.values) && option.values.length > 0) ||
      (!Array.isArray(option.values) && Object.keys(option.values).length > 0))
  ) {
    const entries: Array<{ label: string; val: unknown }> = Array.isArray(option.values)
      ? option.values.map((v) => {
          if (v && typeof v === "object" && "value" in v) {
            const item = v as { label?: unknown; value: unknown };
            return {
              label:
                typeof item.label === "string" && item.label
                  ? item.label
                  : formatOptionValue(item.value),
              val: item.value,
            };
          }
          return { label: formatOptionValue(v), val: v };
        })
      : Object.entries(option.values).map(([k, v]) => ({
          label: `${k} (${formatOptionValue(v)})`,
          val: v,
        }));

    const currentStr = formatOptionValue(value);
    const displayedText = isNumeric && numericDraft !== null ? numericDraft : currentStr;
    const hasMatch = entries.some((e) => formatOptionValue(e.val) === displayedText);

    return (
      <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row">
        <SelectMenu
          id={inputId}
          ariaLabel={option.title || option.key}
          size="sm"
          value={hasMatch ? displayedText : "__custom__"}
          onChange={(val) => {
            if (val === "__custom__") {
              return;
            }
            setNumericDraft(null);
            const found = entries.find((item) => formatOptionValue(item.val) === val);
            onChange(found ? found.val : val);
          }}
          options={[
            ...entries.map((entry) => ({
              value: formatOptionValue(entry.val),
              label: entry.label,
            })),
            ...(!hasMatch ? [{ value: "__custom__", label: `Custom (${displayedText})` }] : []),
          ]}
          className="min-w-0 sm:min-w-40"
        />
        <input
          type="text"
          aria-label={`${option.title || option.key} value`}
          value={displayedText}
          onChange={(e) => {
            if (isNumeric) {
              setNumericDraft(e.target.value);
            } else {
              onChange(parseTypedTextValue(e.target.value, lowerType));
            }
          }}
          onBlur={() => {
            if (isNumeric && numericDraft !== null) {
              onChange(parseTypedTextValue(numericDraft, lowerType));
              setNumericDraft(null);
            }
          }}
          className={`min-w-0 flex-1 ${INPUT_XS_CLASS}`}
        />
      </div>
    );
  }

  if (isNumericType(lowerType)) {
    const numValue =
      value === null || value === undefined || value === ""
        ? ""
        : typeof value === "number"
          ? value
          : Number.isNaN(Number(value))
            ? ""
            : Number(value);

    return (
      <input
        id={inputId}
        type="number"
        step={lowerType === "float" || lowerType === "double" ? "any" : "1"}
        value={numValue}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            onChange(null);
            return;
          }
          const num = Number(raw);
          onChange(Number.isFinite(num) ? num : raw);
        }}
        className={`w-full ${INPUT_XS_CLASS}`}
      />
    );
  }

  if (lowerType.includes("list") || lowerType.includes("map")) {
    return (
      <input
        id={inputId}
        type="text"
        value={formatOptionValue(value)}
        onChange={(e) => {
          const text = e.target.value;
          try {
            onChange(JSON.parse(text));
          } catch {
            onChange(text);
          }
        }}
        placeholder='JSON value, e.g. ["a", "b"]'
        className={`w-full font-mono ${INPUT_XS_CLASS}`}
      />
    );
  }

  return (
    <input
      id={inputId}
      type="text"
      value={formatOptionValue(value)}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full ${INPUT_XS_CLASS}`}
    />
  );
}
