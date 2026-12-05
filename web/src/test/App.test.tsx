import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JSZip from 'jszip';
import App from '../App';
import type { Catalog, MorpheConfig, PatchBundle } from '../types';

const sampleCatalog: Catalog = {
  generatedAt: '2026-12-05T10:00:00Z',
  cliVersion: '1.4.0',
  sources: [
    {
      id: 'morphe-patches',
      name: 'Morphe Official Patches',
      url: 'MorpheApp/morphe-patches',
      prerelease: false,
      version: 'v5.1.0',
      apps: [
        {
          packageName: 'com.google.android.youtube',
          appName: 'YouTube',
          compatibleVersions: ['19.47.53', '19.46.42'],
          recommendedVersion: '19.47.53',
        },
        {
          packageName: 'com.reddit.frontpage',
          appName: 'Reddit',
          compatibleVersions: ['2024.17.0'],
          recommendedVersion: '2024.17.0',
        },
      ],
      patches: [
        {
          name: 'Custom branding',
          description: 'Change app name and icon',
          compatiblePackages: ['com.google.android.youtube'],
          universal: false,
          enabledByDefault: true,
          options: [
            {
              key: 'appName',
              title: 'App Name',
              description: 'Custom launcher label',
              type: 'String',
              default: 'YouTube Morphe',
              values: null,
            },
            {
              key: 'useDarkIcon',
              title: 'Use Dark Icon',
              description: 'Prefer dark icon variant',
              type: 'Boolean',
              default: false,
              values: null,
            },
          ],
        },
        {
          name: 'Hide ads',
          description: 'Hide general ads',
          compatiblePackages: ['com.google.android.youtube'],
          universal: false,
          enabledByDefault: true,
          options: [],
        },
        {
          name: 'Spoof client',
          description: 'Universal spoof patch',
          compatiblePackages: [],
          universal: true,
          enabledByDefault: false,
          options: [
            {
              key: 'retryCount',
              title: 'Retry Count',
              description: 'Number of retries',
              type: 'Int',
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
  cliSource: 'MorpheApp/morphe-desktop',
  cliVersion: 'latest',
  defaultPatchesSource: 'MorpheApp/morphe-patches',
  defaultPatchesVersion: 'latest',
  defaultBrand: 'Morphe',
  apps: [
    {
      id: 'youtube',
      enabled: true,
      appName: 'YouTube',
      packageName: 'com.google.android.youtube',
      brand: 'Morphe',
      arch: 'arm64-v8a',
      buildMode: 'apk',
      patchesSource: 'MorpheApp/morphe-patches',
      patchesVersion: 'latest',
      prerelease: false,
      optionsFile: 'options/youtube.json',
      version: 'auto',
      apkSources: {
        apkmirror: 'https://www.apkmirror.com/apk/google-inc/youtube/',
      },
    },
  ],
};

const sampleYoutubeOptions: PatchBundle[] = [
  {
    meta: {
      created_at: '2026-12-05T10:00:00Z',
      source: 'patches-5.1.0.mpp',
    },
    patches: {
      'Custom branding': {
        enabled: true,
        options: {
          appName: 'YouTube Morphe',
          useDarkIcon: false,
        },
      },
      'Hide ads': {
        enabled: true,
        options: {},
      },
    },
  },
];

function mockFetchWithFixtures() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/catalog.json') || url === './catalog.json') {
      return new Response(JSON.stringify(sampleCatalog), { status: 200 });
    }
    if (url.endsWith('/config.json') || url === './config.json') {
      return new Response(JSON.stringify(sampleConfig), { status: 200 });
    }
    if (
      url.endsWith('/options/youtube.json') ||
      url === './options/youtube.json'
    ) {
      return new Response(JSON.stringify(sampleYoutubeOptions), { status: 200 });
    }
    return new Response('Not Found', { status: 404 });
  });
}

describe('Morphe APKs Web Configurator', () => {
  let capturedBlobs: Array<{ blob: Blob; filename: string }> = [];

  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    capturedBlobs = [];
    URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
      if (obj instanceof Blob) {
        capturedBlobs.push({ blob: obj, filename: '' });
      }
      return 'blob:mock-url';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('loads catalog.json, config.json, and options/*.json fixtures on mount', async () => {
    mockFetchWithFixtures();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Catalog: 1 source(s)')).toBeInTheDocument();
      expect(screen.getByText('Apps: 1/1 enabled')).toBeInTheDocument();
    });

    expect(screen.getByDisplayValue('com.google.android.youtube')).toBeInTheDocument();
    expect(screen.getByText('Custom branding')).toBeInTheDocument();
    expect(screen.getByText('Hide ads')).toBeInTheDocument();
    expect(screen.getByText('Spoof client')).toBeInTheDocument();
    expect(screen.getByDisplayValue('YouTube Morphe')).toBeInTheDocument();
  });

  it('edits global, app, patch, and option settings and exports valid morphe-config.zip', async () => {
    mockFetchWithFixtures();
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Custom branding')).toBeInTheDocument();
    });

    // Edit app settings: buildMode -> both, arch -> all, version -> 19.47.53
    await user.selectOptions(screen.getByLabelText('Build Mode'), 'both');
    await user.selectOptions(screen.getByLabelText('Architecture'), 'all');
    await user.selectOptions(screen.getByLabelText('Target App Version'), '19.47.53');

    // Edit patch option: appName -> "My YouTube"
    const appNameOptInput = screen.getByLabelText('App Name', {
      selector: 'input#opt-Custom\\ branding-appName',
    });
    await user.clear(appNameOptInput);
    await user.type(appNameOptInput, 'My YouTube');

    // Toggle "Hide ads" off
    const hideAdsCheckbox = screen.getByLabelText(/Hide ads/i);
    await user.click(hideAdsCheckbox);

    // Edit Global Settings
    await user.click(screen.getByRole('button', { name: /Global Settings/i }));
    const brandInput = screen.getByLabelText('Default Brand');
    await user.clear(brandInput);
    await user.type(brandInput, 'CustomBrand');

    // Export morphe-config.zip
    await user.click(
      screen.getByRole('button', { name: /Export morphe-config\.zip/i }),
    );

    await waitFor(() => {
      expect(capturedBlobs.length).toBeGreaterThan(0);
    });

    const zipBlob = capturedBlobs[capturedBlobs.length - 1].blob;
    const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(zipBlob);
    });
    const zip = await JSZip.loadAsync(arrayBuffer);

    const exportedConfigRaw = await zip.file('config.json')?.async('string');
    expect(exportedConfigRaw).toBeDefined();
    const exportedConfig = JSON.parse(exportedConfigRaw!) as MorpheConfig;

    expect(exportedConfig.defaultBrand).toBe('CustomBrand');
    expect(exportedConfig.apps[0].buildMode).toBe('both');
    expect(exportedConfig.apps[0].arch).toBe('all');
    expect(exportedConfig.apps[0].version).toBe('19.47.53');

    const exportedOptionsRaw = await zip
      .file('options/youtube.json')
      ?.async('string');
    expect(exportedOptionsRaw).toBeDefined();
    const exportedOptions = JSON.parse(exportedOptionsRaw!) as PatchBundle[];

    expect(Array.isArray(exportedOptions)).toBe(true);
    expect(exportedOptions[0].patches['Custom branding'].options.appName).toBe(
      'My YouTube',
    );
    expect(exportedOptions[0].patches['Hide ads'].enabled).toBe(false);
  });

  it('adds a custom source URL and imports local options.json into a new app', async () => {
    mockFetchWithFixtures();
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Catalog: 1 source(s)')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Sources & Catalog/i }));

    // Add custom source URL and verify workflow_dispatch link
    await user.type(
      screen.getByLabelText(/Source Repo or Bundle URL/i),
      'https://github.com/example/my-patches',
    );
    await user.click(
      screen.getByRole('button', { name: /Add Custom Source/i }),
    );

    expect(
      screen.getAllByText('https://github.com/example/my-patches').length,
    ).toBeGreaterThanOrEqual(1);
    const dispatchLink = screen.getByRole('link', { name: /Open index\.yml/i });
    expect(dispatchLink).toHaveAttribute(
      'href',
      'https://github.com/MorpheApp/morphe-apks/actions/workflows/index.yml',
    );

    // Import local options.json as a new app
    await user.selectOptions(
      screen.getByLabelText('Target app for options.json'),
      'new',
    );
    await user.type(screen.getByPlaceholderText(/App Name/i), 'Music');
    await user.type(
      screen.getByPlaceholderText(/Package/i),
      'com.google.android.apps.youtube.music',
    );

    const localOptionsJson = JSON.stringify([
      {
        meta: { source: 'custom.mpp' },
        patches: {
          'Background playback': {
            enabled: true,
            options: {},
          },
        },
      },
    ]);

    const textarea = screen.getByPlaceholderText(/Paste options\.json content/i);
    await user.click(textarea);
    await user.paste(localOptionsJson);
    await user.click(screen.getByRole('button', { name: /Apply options\.json/i }));

    // Should switch to Apps & Patches with the new Music app selected
    await waitFor(() => {
      expect(screen.getByText('Background playback')).toBeInTheDocument();
      expect(
        screen.getByDisplayValue('com.google.android.apps.youtube.music'),
      ).toBeInTheDocument();
    });
  });
});
