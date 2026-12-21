import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JSZip from "jszip";
import App from "../App";
import type { Catalog, MorpheConfig, PatchBundle } from "../types";

const sampleCatalog: Catalog = {
  generatedAt: "2026-12-05T10:00:00Z",
  cliVersion: "1.4.0",
  sources: [
    {
      id: "morphe-patches",
      name: "Morphe Official Patches",
      url: "MorpheApp/morphe-patches",
      prerelease: false,
      version: "v5.1.0",
      apps: [
        {
          packageName: "com.google.android.youtube",
          appName: "YouTube",
          compatibleVersions: ["19.47.53", "19.46.42"],
          recommendedVersion: "19.47.53",
        },
        {
          packageName: "com.reddit.frontpage",
          appName: "Reddit",
          compatibleVersions: ["2024.17.0"],
          recommendedVersion: "2024.17.0",
        },
      ],
      patches: [
        {
          name: "Custom branding",
          description: "Change app name and icon",
          compatiblePackages: ["com.google.android.youtube"],
          universal: false,
          enabledByDefault: true,
          options: [
            {
              key: "appName",
              title: "App Name",
              description: "Custom launcher label",
              type: "String",
              default: "YouTube Morphe",
              values: null,
            },
            {
              key: "useDarkIcon",
              title: "Use Dark Icon",
              description: "Prefer dark icon variant",
              type: "Boolean",
              default: false,
              values: null,
            },
          ],
        },
        {
          name: "Hide ads",
          description: "Hide general ads",
          compatiblePackages: ["com.google.android.youtube"],
          universal: false,
          enabledByDefault: true,
          options: [],
        },
        {
          name: "Spoof client",
          description: "Universal spoof patch",
          compatiblePackages: [],
          universal: true,
          enabledByDefault: false,
          options: [
            {
              key: "retryCount",
              title: "Retry Count",
              description: "Number of retries",
              type: "Int",
              default: 3,
              values: null,
            },
          ],
        },
      ],
    },
  ],
};

const sampleConfig: MorpheConfig = {
  enableModuleUpdate: true,
  compressionLevel: 9,
  cliSource: "MorpheApp/morphe-desktop",
  cliVersion: "latest",
  defaultPatchesSource: "MorpheApp/morphe-patches",
  defaultPatchesVersion: "latest",
  defaultBrand: "Morphe",
  apps: [
    {
      id: "youtube",
      enabled: true,
      appName: "YouTube",
      packageName: "com.google.android.youtube",
      brand: "Morphe",
      arch: "arm64-v8a",
      buildMode: "apk",
      patchesSource: "MorpheApp/morphe-patches",
      patchesVersion: "latest",
      prerelease: false,
      optionsFile: "options/youtube.json",
      version: "auto",
      apkSources: {
        apkmirror: "https://www.apkmirror.com/apk/google-inc/youtube/",
      },
    },
  ],
};

const sampleYoutubeOptions: Array<PatchBundle> = [
  {
    meta: {
      created_at: "2026-12-05T10:00:00Z",
      source: "patches-5.1.0.mpp",
    },
    patches: {
      "Custom branding": {
        enabled: true,
        options: {
          appName: "YouTube Morphe",
          useDarkIcon: false,
        },
      },
      "Hide ads": {
        enabled: true,
        options: {},
      },
    },
  },
];

function createJsonFile(content: unknown, name = "config.json"): File {
  const text = JSON.stringify(content);
  const file = new File([text], name, { type: "application/json" });
  Object.defineProperty(file, "text", { value: () => Promise.resolve(text) });
  return file;
}

function mockFetchWithFixtures() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = typeof input === "string" ? input : "href" in input ? input.href : input.url;
    if (url.endsWith("/catalog.json") || url === "./catalog.json") {
      return new Response(JSON.stringify(sampleCatalog), { status: 200 });
    }
    if (url.endsWith("/config.json") || url === "./config.json") {
      return new Response(JSON.stringify(sampleConfig), { status: 200 });
    }
    if (url.endsWith("/options/youtube.json") || url === "./options/youtube.json") {
      return new Response(JSON.stringify(sampleYoutubeOptions), { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  });
}

describe("Morphe APKs Web Configurator", () => {
  let capturedBlobs: Array<{ blob: Blob; filename: string }> = [];

  beforeEach(() => {
    capturedBlobs = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      if ("size" in obj) {
        capturedBlobs.push({ blob: obj, filename: "" });
      }
      return "blob:mock-url";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads catalog.json, config.json, and options/*.json fixtures on mount", async () => {
    mockFetchWithFixtures();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Catalog: 1 source(s)")).toBeInTheDocument();
      expect(screen.getByText("Apps: 1/1 enabled")).toBeInTheDocument();
    });

    expect(screen.getByDisplayValue("com.google.android.youtube")).toBeInTheDocument();
    expect(screen.getByText("Custom branding")).toBeInTheDocument();
    expect(screen.getByText("Hide ads")).toBeInTheDocument();
    expect(screen.getByText("Spoof client")).toBeInTheDocument();
    expect(screen.getByDisplayValue("YouTube Morphe")).toBeInTheDocument();
  });

  it("edits global, app, patch, and option settings and exports valid morphe-config.zip", async () => {
    mockFetchWithFixtures();
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Custom branding")).toBeInTheDocument();
    });

    // Edit app settings: buildMode -> both, arch -> all, version -> 19.47.53
    await user.click(screen.getByRole("combobox", { name: "Build Mode" }));
    await user.click(screen.getByRole("option", { name: "both" }));
    await user.click(screen.getByRole("combobox", { name: "Architecture" }));
    await user.click(screen.getByRole("option", { name: "all" }));
    await user.click(screen.getByRole("combobox", { name: "Target App Version" }));
    await user.click(screen.getByRole("option", { name: /^19\.47\.53/ }));

    // Edit patch option: appName -> "My YouTube"
    const appNameOptInput = screen.getByLabelText("App Name", {
      selector: String.raw`input#opt-Custom\ branding-appName`,
    });
    await user.clear(appNameOptInput);
    await user.type(appNameOptInput, "My YouTube");

    // Toggle "Hide ads" off
    const hideAdsCheckbox = screen.getByLabelText(/Hide ads/i);
    await user.click(hideAdsCheckbox);

    // Edit Global Settings
    await user.click(screen.getByRole("button", { name: /Global Settings/i }));
    const brandInput = await screen.findByLabelText("Default Brand");
    await user.clear(brandInput);
    await user.type(brandInput, "CustomBrand");

    // Export morphe-config.zip
    await user.click(screen.getByRole("button", { name: /Export morphe-config\.zip/i }));

    await waitFor(() => {
      expect(capturedBlobs.length).toBeGreaterThan(0);
    });

    const zipBlob = capturedBlobs.at(-1)!.blob;
    const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result && typeof reader.result !== "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Expected ArrayBuffer from FileReader"));
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(zipBlob);
    });
    const zip = await JSZip.loadAsync(arrayBuffer);

    const exportedConfigRaw = await zip.file("config.json")?.async("string");
    expect(exportedConfigRaw).toBeDefined();
    const exportedConfig: MorpheConfig = JSON.parse(exportedConfigRaw!);

    expect(exportedConfig.defaultBrand).toBe("CustomBrand");
    expect(exportedConfig.apps[0].buildMode).toBe("both");
    expect(exportedConfig.apps[0].arch).toBe("all");
    expect(exportedConfig.apps[0].version).toBe("19.47.53");

    const exportedOptionsRaw = await zip.file("options/youtube.json")?.async("string");
    expect(exportedOptionsRaw).toBeDefined();
    const exportedOptions: Array<PatchBundle> = JSON.parse(exportedOptionsRaw!);

    expect(Array.isArray(exportedOptions)).toBe(true);
    expect(exportedOptions[0].patches["Custom branding"].options.appName).toBe("My YouTube");
    expect(exportedOptions[0].patches["Hide ads"].enabled).toBe(false);
  });

  it("shows custom source instructions and imports local options.json into a new app", async () => {
    mockFetchWithFixtures();
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Catalog: 1 source(s)")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Sources & Catalog/i }));

    // Verify custom source instructions and workflow_dispatch link (no form)
    expect(screen.queryByLabelText(/Source Repo or Bundle URL/i)).not.toBeInTheDocument();
    const dispatchLink = await screen.findByRole("link", { name: /Open index\.yml/i });
    expect(dispatchLink).toHaveAttribute(
      "href",
      "https://github.com/MorpheApp/morphe-apks/actions/workflows/index.yml",
    );

    // Import local options.json as a new app
    await user.click(screen.getByRole("combobox", { name: "Target app for options.json" }));
    await user.click(screen.getByRole("option", { name: "+ Create new app entry" }));
    await user.type(screen.getByPlaceholderText(/App Name/i), "Music");
    await user.type(
      screen.getByPlaceholderText(/Package/i),
      "com.google.android.apps.youtube.music",
    );

    const localOptionsJson = JSON.stringify([
      {
        meta: { source: "custom.mpp" },
        patches: {
          "Background playback": {
            enabled: true,
            options: {},
          },
        },
      },
    ]);

    const textarea = screen.getByPlaceholderText(/Paste options\.json content/i);
    await user.click(textarea);
    await user.paste(localOptionsJson);
    await user.click(screen.getByRole("button", { name: /Apply options\.json/i }));

    // Should switch to Apps & Patches with the new Music app selected
    await waitFor(() => {
      expect(screen.getByText("Background playback")).toBeInTheDocument();
      expect(screen.getByDisplayValue("com.google.android.apps.youtube.music")).toBeInTheDocument();
    });
  });

  it("allows adding another patch source with universal patches and shows only its universal patches", async () => {
    const multiSourceCatalog: Catalog = {
      ...sampleCatalog,
      sources: [
        ...sampleCatalog.sources,
        {
          id: "extra-universal",
          name: "Extra Universal Patches",
          url: "community/extra-universal",
          prerelease: false,
          version: "v1.0.0",
          apps: [
            {
              packageName: "com.example.other",
              appName: "Other App",
              compatibleVersions: ["1.0.0"],
              recommendedVersion: "1.0.0",
            },
          ],
          patches: [
            {
              name: "Other app only patch",
              description: "Only for Other App",
              compatiblePackages: ["com.example.other"],
              universal: false,
              enabledByDefault: true,
              options: [],
            },
            {
              name: "Universal dark mode",
              description: "Works on any app",
              compatiblePackages: [],
              universal: true,
              enabledByDefault: false,
              options: [],
            },
          ],
        },
        {
          id: "unrelated-no-universal",
          name: "Unrelated Patches",
          url: "community/unrelated-patches",
          prerelease: false,
          version: "v1.0.0",
          apps: [
            {
              packageName: "com.example.unrelated",
              appName: "Unrelated App",
              compatibleVersions: ["2.0.0"],
              recommendedVersion: "2.0.0",
            },
          ],
          patches: [
            {
              name: "Unrelated patch",
              description: "Not universal",
              compatiblePackages: ["com.example.unrelated"],
              universal: false,
              enabledByDefault: true,
              options: [],
            },
          ],
        },
      ],
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : "href" in input ? input.href : input.url;
      if (url.endsWith("/catalog.json") || url === "./catalog.json") {
        return new Response(JSON.stringify(multiSourceCatalog), { status: 200 });
      }
      if (url.endsWith("/config.json") || url === "./config.json") {
        return new Response(JSON.stringify(sampleConfig), { status: 200 });
      }
      if (url.endsWith("/options/youtube.json") || url === "./options/youtube.json") {
        return new Response(JSON.stringify(sampleYoutubeOptions), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Custom branding")).toBeInTheDocument();
    });

    // Add source should be enabled because Extra Universal Patches has universal patches
    const addSourceBtn = screen.getByRole("button", { name: /Add source/i });
    expect(addSourceBtn).toBeEnabled();
    await user.click(addSourceBtn);

    // Second source dropdown should show Extra Universal Patches (universal only), not Unrelated Patches
    await user.click(screen.getByRole("combobox", { name: "Patches Source 2" }));
    expect(
      screen.getByRole("option", {
        name: "Extra Universal Patches (community/extra-universal) — universal only",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Unrelated Patches/i })).not.toBeInTheDocument();

    // Only the universal patch from the second source should appear, not its app-specific patch
    expect(screen.getByText("Universal dark mode")).toBeInTheDocument();
    expect(screen.queryByText("Other app only patch")).not.toBeInTheDocument();
  });

  it("imports plain config.json, clears stale options, and preserves documented app fields on export", async () => {
    mockFetchWithFixtures();
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Custom branding")).toBeInTheDocument();
    });

    const importedConfig = {
      enableModuleUpdate: true,
      compressionLevel: 9,
      cliSource: "MorpheApp/morphe-desktop",
      cliVersion: "latest",
      defaultPatchesSource: "MorpheApp/morphe-patches",
      defaultPatchesVersion: "latest",
      defaultBrand: "Morphe",
      apps: [
        {
          id: "youtube",
          enabled: true,
          appName: "Plain YouTube",
          packageName: "com.example.plain",
          brand: "Morphe",
          arch: "arm64-v8a",
          buildMode: "apk",
          patchesSource: "MorpheApp/morphe-patches",
          patchesVersion: "latest",
          prerelease: false,
          optionsFile: "options/youtube.json",
          version: "auto",
          apkSources: {},
          apkmirrorDpi: "nodpi anydpi",
          modulePropName: "plain-youtube-morphe",
          patcherArgs: "--verbose",
        },
      ],
    };

    await user.click(screen.getByRole("button", { name: /Import or export files/i }));
    const fileInput = screen.getByLabelText(/Import config \/ zip/i);
    await user.upload(fileInput, createJsonFile(importedConfig));

    await waitFor(() => {
      expect(screen.getByDisplayValue("Plain YouTube")).toBeInTheDocument();
    });
    expect(screen.queryByText("Custom branding")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Export morphe-config\.zip/i }));
    await waitFor(() => {
      expect(capturedBlobs.length).toBeGreaterThan(0);
    });

    const zipBlob = capturedBlobs.at(-1)!.blob;
    const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result && typeof reader.result !== "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Expected ArrayBuffer from FileReader"));
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(zipBlob);
    });
    const zip = await JSZip.loadAsync(arrayBuffer);

    const exportedConfigRaw = await zip.file("config.json")?.async("string");
    expect(exportedConfigRaw).toBeDefined();
    const exportedConfig: MorpheConfig = JSON.parse(exportedConfigRaw!);
    expect(exportedConfig.apps[0]).toMatchObject({
      apkmirrorDpi: "nodpi anydpi",
      modulePropName: "plain-youtube-morphe",
      patcherArgs: "--verbose",
    });

    const exportedOptionsRaw = await zip.file("options/youtube.json")?.async("string");
    expect(exportedOptionsRaw).toBeDefined();
    const exportedOptions: Array<PatchBundle> = JSON.parse(exportedOptionsRaw!);
    const patchNames = exportedOptions.flatMap((bundle) => Object.keys(bundle.patches));
    expect(patchNames).not.toContain("Custom branding");
    expect(patchNames).not.toContain("Hide ads");
  });

  it("does not let the initial runtime config load overwrite a config edit", async () => {
    let resolveConfig!: (response: Response) => void;
    const configResponse = new Promise<Response>((resolve) => {
      resolveConfig = resolve;
    });
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : "href" in input ? input.href : input.url;
      if (url.endsWith("/catalog.json") || url === "./catalog.json") {
        return Promise.resolve(new Response(JSON.stringify(sampleCatalog), { status: 200 }));
      }
      if (url.endsWith("/config.json") || url === "./config.json") {
        return configResponse;
      }
      return Promise.resolve(new Response("Not Found", { status: 404 }));
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Global Settings/i }));
    const brandInput = await screen.findByLabelText("Default Brand");
    await user.clear(brandInput);
    await user.type(brandInput, "Edited Brand");

    await act(async () => {
      resolveConfig(new Response(JSON.stringify(sampleConfig), { status: 200 }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByLabelText("Default Brand")).toHaveValue("Edited Brand");
    expect(screen.getByText("Apps: 0/0 enabled")).toBeInTheDocument();
  });

  it("does not let the initial runtime config load overwrite an imported config", async () => {
    let resolveConfig!: (response: Response) => void;
    const configResponse = new Promise<Response>((resolve) => {
      resolveConfig = resolve;
    });
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : "href" in input ? input.href : input.url;
      if (url.endsWith("/catalog.json") || url === "./catalog.json") {
        return Promise.resolve(new Response(JSON.stringify(sampleCatalog), { status: 200 }));
      }
      if (url.endsWith("/config.json") || url === "./config.json") {
        return configResponse;
      }
      return Promise.resolve(new Response("Not Found", { status: 404 }));
    });

    const user = userEvent.setup();
    render(<App />);

    const importedConfig = {
      ...sampleConfig,
      apps: [
        {
          ...sampleConfig.apps[0],
          appName: "Imported During Load",
          packageName: "com.example.imported",
        },
      ],
    };
    await user.click(screen.getByRole("button", { name: /Import or export files/i }));
    const fileInput = screen.getByLabelText(/Import config \/ zip/i);
    await user.upload(fileInput, createJsonFile(importedConfig));
    await waitFor(() => {
      expect(screen.getByDisplayValue("Imported During Load")).toBeInTheDocument();
    });

    await act(async () => {
      resolveConfig(new Response(JSON.stringify(sampleConfig), { status: 200 }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByDisplayValue("Imported During Load")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("YouTube")).not.toBeInTheDocument();
  });

  it("disables per-app Export options when config.json has unsaved changes and re-enables after export", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : "href" in input ? input.href : input.url;
      if (url.endsWith("/catalog.json") || url === "./catalog.json") {
        return new Response(JSON.stringify(sampleCatalog), { status: 200 });
      }
      if (url.endsWith("/config.json") || url === "./config.json") {
        return new Response(JSON.stringify(sampleConfig), { status: 200 });
      }
      if (url.endsWith("/options/youtube.json") || url === "./options/youtube.json") {
        return new Response(JSON.stringify(sampleYoutubeOptions), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-config");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Custom branding")).toBeInTheDocument();
    });

    const exportOptionsBtn = screen.getByRole("button", { name: /Export options/i });
    expect(exportOptionsBtn).toBeEnabled();

    // Modify a config.json field (App Name)
    const appNameInput = screen.getByDisplayValue("YouTube");
    await user.type(appNameInput, " Pro");

    expect(exportOptionsBtn).toBeDisabled();
    expect(exportOptionsBtn).toHaveAttribute(
      "title",
      expect.stringContaining("config.json has unsaved changes"),
    );

    // Exporting ZIP syncs config.json baseline and re-enables Export options
    await user.click(screen.getByRole("button", { name: /Export morphe-config\.zip/i }));

    await waitFor(() => {
      expect(exportOptionsBtn).toBeEnabled();
    });
  });
});
