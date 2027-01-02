import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { DropdownMenu } from "../components/DropdownMenu";
import { SelectMenu } from "../components/SelectMenu";

function SelectHarness({ initial = "a" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <SelectMenu
      ariaLabel="Architecture"
      value={value}
      onChange={setValue}
      options={[
        { value: "a", label: "arm64-v8a" },
        { value: "b", label: "arm-v7a" },
        { value: "c", label: "armeabi-v7a" },
      ]}
    />
  );
}

describe("SelectMenu keyboard interaction", () => {
  it("opens with Enter, selects with ArrowDown+Enter, closes, and retains focus", async () => {
    const user = userEvent.setup();
    render(<SelectHarness />);

    const trigger = screen.getByRole("combobox", { name: "Architecture" });
    trigger.focus();

    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("arm-v7a");
    expect(trigger).toHaveFocus();
  });

  it("opens with Space, selects with ArrowDown+Enter, closes, and retains focus", async () => {
    const user = userEvent.setup();
    render(<SelectHarness />);

    const trigger = screen.getByRole("combobox", { name: "Architecture" });
    trigger.focus();

    await user.keyboard(" ");
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{ArrowDown}{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("arm-v7a");
    expect(trigger).toHaveFocus();
  });

  it("closes on Escape and restores focus to trigger", async () => {
    const user = userEvent.setup();
    render(<SelectHarness />);

    const trigger = screen.getByRole("combobox", { name: "Architecture" });
    trigger.focus();

    await user.keyboard("{ArrowDown}{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });
});

describe("DropdownMenu keyboard interaction", () => {
  it("enters portaled menu items via Tab and ArrowDown, and returns focus on Escape", async () => {
    const user = userEvent.setup();
    render(
      <DropdownMenu trigger="Import / Export" ariaLabel="Import or export files">
        {(close) => (
          <>
            <label>
              Import config
              <input type="file" aria-label="Import config" className="sr-only" onChange={close} />
            </label>
            <button type="button" onClick={close}>
              Download config.json
            </button>
          </>
        )}
      </DropdownMenu>,
    );

    const trigger = screen.getByRole("button", { name: "Import or export files" });
    trigger.focus();

    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{Tab}");
    expect(screen.getByLabelText("Import config")).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: "Download config.json" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });
});
