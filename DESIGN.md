---
name: Morphe APKs Configurator
description: Calm, precision zinc-and-teal patch configurator for morphe-apks build configs.
colors:
  brand-teal: "light-dark(#00afae, #20cfce)"
  brand-teal-ink: "light-dark(#007574, #20cfce)"
  brand-cobalt: "#1e5aa8"
  brand-gradient-end: "#007574"
  bg-page: "light-dark(#ffffff, #18181b)"
  bg-card: "light-dark(#fafafa, #1f1f23)"
  bg-elevated: "light-dark(#ffffff, #141417)"
  bg-surface: "light-dark(#f4f4f5, #27272a)"
  border-subtle: "light-dark(#e4e4e7, #303036)"
  border-hover: "light-dark(#d4d4d8, #3f3f46)"
  text-primary: "light-dark(#18181b, #fafafa)"
  text-secondary: "light-dark(#52525b, #d4d4d8)"
  text-tertiary: "light-dark(#5f5f67, #a1a1aa)"
  text-danger: "light-dark(#be123c, #fda4af)"
  text-warning: "light-dark(#92400e, #fcd34d)"
typography:
  title:
    fontFamily: "Onest, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
  section-heading:
    fontFamily: "Onest, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Onest, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Onest, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
  micro-label:
    fontFamily: "Onest, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.05em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  section: "64px"
components:
  button-export:
    backgroundColor: "{colors.brand-cobalt}"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "6px 16px"
  button-secondary:
    backgroundColor: "{colors.bg-card}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "6px 14px"
  button-action:
    backgroundColor: "{colors.bg-elevated}"
    textColor: "{colors.text-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-danger:
    backgroundColor: "rgba(244, 63, 94, 0.1)"
    textColor: "{colors.text-danger}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "6px 10px"
  input-default:
    backgroundColor: "{colors.bg-elevated}"
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  input-compact:
    backgroundColor: "{colors.bg-elevated}"
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  card-panel:
    backgroundColor: "{colors.bg-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.xl}"
    padding: "24px"
  status-pill:
    backgroundColor: "{colors.bg-card}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "2px 10px"
---

# Design System: Morphe APKs Configurator

## Overview

**Creative North Star: "The Patch Bench"**

Morphe APKs Configurator is a calm, precision zinc-and-teal workshop for inspecting patch catalogs, toggling app patches, editing typed options, and exporting validated build configurations. Every surface favors legible density, predictable controls, and exact technical identifiers over visual spectacle.

Both light and dark appearances are first-class via native CSS `light-dark()` tokens bound to `<meta name="color-scheme">`. Depth comes strictly from subtle zinc surface steps and crisp 1px hairlines; shadows are reserved for floating popovers and modal dialogs. No marketing hero banners, fluff copy, or decorative gradients compete with the work—the Morphe cobalt-to-teal gradient is saved exclusively for brand accents and the primary ZIP export action.

**Key Characteristics:**
- Native dual-theme parity (`light-dark()`) across zinc surfaces and ink roles.
- Single brand accent family (Morphe Teal + Cobalt gradient reserved for primary export and hairline brand rules).
- High-legibility sans UI paired with JetBrains Mono for package IDs, file paths, and option keys.
- Tonal, hairline-flat resting layout; shadows appear only on transient overlays.
- Touch- and mobile-ready dialogs (bottom-sheet drag behavior below 640px) with reduced-motion fallbacks.

## Colors

A disciplined zinc neutral scale anchors both light and dark modes, energized by one Morphe teal accent and bounded semantic rose/amber signals.

### Primary
- **Morphe Teal** (`light-dark(#00afae, #20cfce)`): Primary graphic accent for active dots, checkboxes, selected borders/tints (`10%–25%` opacity fills), and hairline rules.
- **Morphe Teal Ink** (`light-dark(#007574, #20cfce)`): AA-safe interactive text, focus-visible outlines, input focus borders, inline code paths, active tab labels, and solid secondary-primary CTA fills (5.53:1 light, 9.18:1 dark).
- **Morphe Cobalt** (`#1e5aa8`): Brand partner paired with `--brand-gradient-end` (`#007574`, 5.53:1 with white in both themes) in linear gradients exclusively for the primary **Export morphe-config.zip** button and the subtle footer top rule.

### Neutral
- **Page Canvas** (`light-dark(#ffffff, #18181b)`): Main document background (`--bg-page`), used directly behind the app grid and footer text contrast.
- **Card Panel** (`light-dark(#fafafa, #1f1f23)`): Primary grouped container surface (`--bg-card`) for editor panels, sidebar items, popovers, modal sheets, and the footer.
- **Elevated Input Well** (`light-dark(#ffffff, #141417)`): Recessed/crisp well for inputs, selects, and secondary action buttons (`--bg-elevated`).
- **Muted Surface** (`light-dark(#f4f4f5, #27272a)`): Subtle neutral backing (`--bg-surface`).
- **Translucent Chrome Glass** (`light-dark(rgba(255, 255, 255, 0.85), rgba(24, 24, 27, 0.9))`): Sticky header backing with `backdrop-blur-md` (`--bg-glass`).
- **Subtle Control Fill** (`light-dark(rgba(0, 0, 0, 0.05), rgba(255, 255, 255, 0.06))`): Muted badge fill (`APKS` header chip, `--bg-control`).
- **Ghost Hover Wash** (`light-dark(rgba(0, 0, 0, 0.03), rgba(255, 255, 255, 0.03))`): Subtle hover tint for inactive nav buttons, menu items, and segmented toggles (`--bg-hover`).
- **Hairline Subtle Border** (`light-dark(#e4e4e7, #303036)`): Default 1px structural divider and control border (`--border-subtle`).
- **Hairline Hover Border** (`light-dark(#d4d4d8, #3f3f46)`): Emphasized 1px border on hover states and sheet drag handles (`--border-hover`).
- **Primary Ink** (`light-dark(#18181b, #fafafa)`): Headings, active labels, and primary input text (`--text-primary`).
- **Secondary Ink** (`light-dark(#52525b, #d4d4d8)`): Nav items, descriptions, status pills, and muted button text (`--text-secondary`).
- **Tertiary Ink** (`light-dark(#5f5f67, #a1a1aa)`): Metadata captions, placeholders, uppercase section headers, and footer copyright (`--text-tertiary`; 5.65–6.33:1 light, 5.81–6.41:1 dark).

### Semantic Signals
- **Danger Rose** (`light-dark(#be123c, #fda4af)`): Destructive actions (Remove app) and error copy (`--text-danger`), paired with `rose-500/10` fill and `rose-500/30` border (`rose-600` solid confirm button with white text).
- **Warning Amber** (`light-dark(#92400e, #fcd34d)`): Unsaved config changes badge, prerelease pills, and cautionary notices (`--text-warning`; 6.31–7.09:1 light), paired with `amber-500/10` or `amber-500/15` fill and `amber-500/30` border.

### Named Rules
**The One-Accent Bench Rule.** Use Morphe Teal (`--brand-teal` / `--brand-teal-ink`) as the sole chromatic UI accent for active, selected, and focus states; reserve the Cobalt-to-Teal gradient (`#1E5AA8` → `#007574`) strictly for the primary ZIP export CTA and the 1px footer hairline.

**The Native Dual-Theme Rule.** Author every surface, border, and ink color with `light-dark()` custom properties on `:root` so light and dark themes share one token graph without duplicating utility classes.

## Typography

**Body / UI Font:** Onest (`"Onest", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`) — clean, geometric-humanist sans tuned for compact developer controls.
**Mono Font:** JetBrains Mono (`"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`) — crisp technical readout for Android package names, file paths (`options/*.json`), repo slugs, and JSON keys.

### Hierarchy
- **App Title** (600, 18px / `1.125rem`, line-height 1.25): Selected app name in the editor header (truncated cleanly with ellipsis).
- **Section Heading** (600, 16px / `1rem`, line-height 1.4, `tabular-nums` for counts): Subsection headings such as Patches & Options counts and modal dialog titles.
- **Body / Input** (400, 14px / `0.875rem`, line-height 1.5; forced to 16px on coarse pointers to prevent mobile auto-zoom): Primary descriptions, footer links, and form inputs.
- **Label / Control** (500, 12px / `0.75rem`, line-height 1.35): Nav tabs, buttons, status pills, dropdown options, and helper lines.
- **Micro Label / Eyebrow** (600, 11px / `0.6875rem`, line-height 1.2, tracking `0.05em`, uppercase): Sidebar headers, `APKS` pill, patch source/universal badges (11px floor), and footer column headings.
- **Technical Mono** (400, 12px / `0.75rem` or 11px in dense sidebar rows, line-height 1.45): Package IDs, option filenames, and repository slugs.

### Named Rules
**The Coarse-Pointer Zoom Rule.** Inputs, textareas, and selects render at `16px` under `@media (pointer: coarse)` so touch browsers never pinch-zoom on focus.

## Layout

- **Max container width:** Centered `max-w-7xl` (`1280px`) with horizontal padding `16px` on mobile (`px-4`) and `24px` on `sm` and wider (`sm:px-6`).
- **Sticky chrome:** Top header sticks to `top-0 z-20` with safe-area top inset padding (`env(safe-area-inset-top)`).
- **Primary workspace grid:** Single column on mobile/tablet; 12-column grid (`gap-6` / `24px`) at `lg` (`1024px`), split `3` columns for the sticky scrollable `AppsSidebar` (`lg:top-20`, `max-h-[calc(100dvh-6rem)]`) and `9` columns for the active `AppEditor`.
- **Responsive sidebar:** Below `lg`, `AppsSidebar` switches to a horizontal snap-scrolling strip (`w-44` cards on mobile, `sm:w-48`, `snap-x snap-mandatory`, left/right fade masks driven by scroll position).
- **Status bar:** Two-column compact pill grid on mobile, wrapping horizontal row on `sm+` (`gap-2`, `mb-4 sm:mb-5`).
- **Vertical rhythm:** Editor cards stack with `24px` (`space-y-6`); internal card padding scales `16px` (`p-4`) on mobile to `24px` (`sm:p-6`) on `sm+`; root clears the fixed mobile bottom bar with `pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] md:pb-0`; footer separates with `mt-10 md:mt-16` (`py-8 md:py-12`).
- **Breakpoints:** Tailwind defaults (`sm: 640px`, `md: 768px`, `lg: 1024px`). Navigation moves from header pill tabs (`md+`) to a fixed bottom navigation bar below `md`; modal dialogs dock as bottom sheets below `sm`.

## Elevation & Depth

Tonal and hairline-flat: resting surfaces rely on zinc background shifts (`--bg-page` → `--bg-card` → `--bg-elevated`) and crisp 1px borders (`--border-subtle`). Drop shadows are used exclusively to separate floating overlays from the bench.

### Shadow Vocabulary
- **Popover Lift** (`shadow-xl`): Applied to `DropdownMenu` and `SelectMenu` floating panels with `border-subtle` and `rounded-xl`.
- **Modal Lift** (`shadow-2xl`): Applied to centered `ModalSheet` `<dialog>` elements, paired with a `rgba(0, 0, 0, 0.6)` blurred backdrop (`backdrop-filter: blur(4px)`).
- **Header Frosted Plane** (`backdrop-blur-md` over `--bg-glass`): Separates sticky chrome from scrolling cards without adding a drop shadow.

### Named Rules
**The Flat-Bench Rule.** Never add drop shadows to resting cards, inputs, sidebar items, or buttons; use a 1px `--border-subtle` border and surface step instead.

## Shapes

- **Pill / Full (`9999px`):** Top navigation tabs, header icon buttons, Import/Export menu trigger, primary Export ZIP button, status pills, Add App trigger, and sidebar status dots.
- **Large Cards (`16px` / `rounded-2xl`):** Primary `AppEditor` sections, empty-state/fallback dashed boxes, and `ModalSheet` dialogs (top corners only when docked as a mobile bottom sheet).
- **Medium Containers (`12px` / `rounded-xl`):** Sidebar app buttons, empty sidebar card, and `DropdownMenu` / `SelectMenu` popovers.
- **Standard Controls (`8px` / `rounded-lg`):** Form inputs (`INPUT_CLASS`, `INPUT_COMPACT_CLASS`), segmented filter bars, secondary action buttons, destructive Remove button, and menu items.
- **Dense Inputs (`6px` / `rounded-md`):** Extra-compact option inputs (`INPUT_XS_CLASS`).
- **Borders:** Strictly `1px` solid (`border-subtle` at rest, `border-hover` or `brand-teal/60` on hover/selection); dashed `border-subtle` for empty/loading placeholders.

## Components

### Buttons
- **Primary Export Button:** Pill-shaped (`9999px`), cobalt-to-teal linear gradient (`#1E5AA8` → `#007574`), white semibold `12px` text, `h-10` on mobile (`sm:h-auto sm:px-4 sm:py-1.5`). Hover drops opacity to `90%`; active scales to `0.97` (160ms `--ease-out`, reduced-motion safe).
- **Header Utility / Icon Button:** Pill-shaped (`9999px`), `--bg-card` fill, `1px` `--border-subtle`, `--text-secondary` ink. Theme toggle is `40px × 40px` on mobile (`sm:size-8`). Hover shifts border to `--border-hover` and ink to `--text-primary`.
- **Editor Action Button:** Rounded (`8px`), `--bg-elevated` fill, `1px` `--border-subtle`, `--text-primary` `12px` medium text, `min-h-9 sm:min-h-0`, `6px 12px` padding. Hover shifts border to `--brand-teal` at 60%; disabled drops to `50%` opacity with `cursor-not-allowed`.
- **Soft Primary Pill (Add App):** Pill-shaped (`9999px`), `--brand-teal` at `15%` opacity (`25%` on hover), `--brand-teal-ink` text, `min-h-8 sm:min-h-0`, `6px 12px` mobile / `4px 10px` desktop.
- **Destructive Action (Remove):** Rounded (`8px`), `rose-500/10` fill (`rose-500/20` hover), `rose-500/30` border, `--text-danger` text, `40px × 40px` icon-only on mobile (`sm:size-auto sm:px-2.5 sm:py-1.5`). Inside `ConfirmDialog`, solid `rose-600` fill (`rose-500` hover) with white semibold text.

### Navigation
- **Desktop Tab Bar:** Inline pill tabs inside the sticky header (`md+`). Active tab uses `--brand-teal` at `12%` opacity with `--brand-teal-ink` text and `aria-current="page"`; inactive uses `--text-secondary` with `--bg-hover` on hover.
- **Mobile Bottom Nav Bar:** Fixed `inset-x-0 bottom-0 z-20 md:hidden` frosted bar (`--bg-glass`, `backdrop-blur-md`, `1px` top `--border-subtle`, `env(safe-area-inset-bottom)` padding). Three equal `56px`-min thumb targets (`Apps`, `Sources`, `Settings`) with active `--brand-teal/15` icon pill, `--brand-teal-ink` label, and `aria-current="page"`. Toasts offset above it via `sonner` `mobileOffset`.

### Inputs & Filters
- **Standard / Compact / XS Inputs:** `--bg-elevated` fill, `1px` `--border-subtle` border, `--text-primary` ink, `--text-tertiary` placeholder. Padding: `8px 12px` (`INPUT_CLASS`), `6px 12px` (`INPUT_COMPACT_CLASS`), `6px 10px` (`INPUT_XS_CLASS`). Focus sets border to `--brand-teal-ink` and draws a `2px` `--brand-teal-ink` `outline-offset-2` ring.
- **Segmented Filter Group:** Joined `rounded-lg` group divided by `--border-subtle` (`min-h-8 sm:min-h-0`). Active segment fills solid `--brand-teal-ink` with `--bg-page` text and `aria-pressed="true"`.

### Cards & Sidebar Items
- **Editor Panel Card:** `rounded-2xl`, `1px` `--border-subtle`, `--bg-card`, `16px` mobile / `24px` desktop padding (`p-4 sm:p-6` across `AppEditor`, `GlobalSettingsForm`, and `SourcesBrowser`).
- **Sidebar App Row:** `rounded-xl`, `1px` border, icon + truncated app name + mono package ID + `8px` status dot (`--brand-teal` enabled, `#52525b` disabled). Selected state uses `--brand-teal/60` border and `--brand-teal/10` fill with `aria-current="true"`.

### Chips / Status Pills
- **Workspace Status Pill:** `rounded-full`, `1px` `--border-subtle`, `--bg-card`, `12px` `--text-secondary`. Unsaved state switches to `amber-500/30` border, `amber-500/10` fill, and `--text-warning` medium ink with `role="status" aria-live="polite"`.

### Overlays (DropdownMenu, SelectMenu, FieldHelp & ModalSheet)
- **DropdownMenu:** Disclosure popover (`aria-expanded` + `aria-controls`), rendered with `position: fixed` and `useLayoutEffect` viewport clamping (`12px` safe margin, resize + capture-phase scroll tracking), `rounded-xl`, `--bg-card`, `border-subtle`, `shadow-xl`, `6px` inner padding, enters with `.select-menu-popover` (`160ms` scale `0.96` + `-4px` Y slide).
- **FieldHelp:** Hoverable tooltip (`aria-describedby`) rendered with `position: fixed` viewport clamping (`12px` safe margin, auto-flip below near viewport top, resize + capture-phase scroll tracking), `rounded-lg`, `--bg-card`, `border-subtle`, `shadow-xl`, `11px` `--text-secondary`.
- **SelectMenu:** Combobox listbox rendered with `position: fixed` and `useLayoutEffect` viewport clamping (`12px` safe margin, auto flip upward/downward, resize + capture-phase scroll tracking) so menus never clip off mobile or nested card edges; options use `tabIndex={-1}` and close on `Tab`.
- **ModalSheet:** Native `<dialog>` with `closedby="any"`, `rounded-2xl`, `--bg-card`, `border-subtle`, `shadow-2xl`. Docks as a swipe-dismissable bottom sheet on `< 640px` with a `40px × 4px` `--border-hover` handle, `window.blur` drag cleanup, and `320ms` `--ease-drawer` slide-up transition.

## Do's and Don'ts

### Do:
- **Do** use the existing `light-dark()` CSS custom properties in `web/src/index.css` (`--bg-page`, `--bg-card`, `--bg-elevated`, `--border-subtle`, `--text-*`, `--brand-teal`, `--brand-teal-ink`) so both light and dark themes stay first-class.
- **Do** reuse `INPUT_CLASS`, `INPUT_COMPACT_CLASS`, and `INPUT_XS_CLASS` from `web/src/lib/styles.ts` and existing primitives (`DropdownMenu`, `SelectMenu`, `ModalSheet`, `ConfirmDialog`).
- **Do** keep technical identifiers (package names, file paths, option keys, repo slugs) in `JetBrains Mono` (`.font-mono`) and counts in `tabular-nums`.
- **Do** provide visible `2px` `--brand-teal-ink` focus-visible outlines with `outline-offset-2` and preserve `aria-current`, `aria-pressed`, `role="status"`, and accessible labels.
- **Do** honor `prefers-reduced-motion: reduce` for every transition and preserve `@media (pointer: coarse)` `16px` input sizing.

### Don't:
- **Don't** add marketing fluff, hero banners, testimonial sections, or decorative gradients anywhere outside the Morphe brand mark, the 1px footer hairline, and the primary `#1E5AA8` → `#007574` export button.
- **Don't** introduce competing accent colors beyond Morphe Teal (`#00afae` / `#20cfce`), Cobalt (`#1e5aa8`), and bounded semantic rose/amber states.
- **Don't** put drop shadows or glowing effects on resting cards, sidebar rows, inputs, or buttons.
- **Don't** hardcode light-only or dark-only hex values when a `light-dark()` token already exists.
- **Don't** replace the native `<dialog>` `ModalSheet` pattern or remove mobile bottom-sheet drag/safe-area inset support.
