# ResumeLens AI design foundation

The visual direction is a creative technology product: expressive headings, restrained near-black surfaces, precise borders and a vivid mint accent. The [reference page](https://sheryians.com/courses/69aaf85ed2c69a507ba793ad) was inspected in a browser: it uses dark surfaces, green highlights, compact navigation, prominent display type and generously spaced sections. These are general visual observations; no third-party artwork, logo, copy or page layout was copied. This phase defines shared foundations and does not redesign the landing page or dashboard.

## Tokens

`client/src/styles/index.css` is the source of truth. Dark tokens: background `#0A0A0A`, surface `#141414`, elevated surface `#1C1C1C`, primary `#24CFA6`, primary text `#F5F5F5`, secondary text `#A1A1A1`, border `#262626`, warning `#F59E0B`, error `#EF4444`. `--bg`, `--surface`, `--surface-2`, `--primary`, `--text`, `--muted` and `--border` are the existing integration names. Semantic tokens include `--on-primary`, `--primary-hover`, `--warning`, `--error`, `--error-text`, `--success` and evidence/status colors.

Light mode uses accessible darker mint (`#087054`) on pale neutral surfaces. Mint primary buttons in dark mode use dark text, not white. Computed WCAG contrast for core pairs: dark text/background 18.16:1, dark secondary text/surface 7.13:1, dark primary-button text/fill 8.49:1, light primary-button text/fill 6.08:1 and light secondary text/surface 7.98:1. These checks do not certify every existing page and state.

Spacing tokens range from `--space-1` (4 px) through `--space-12` (48 px); shared radii, `--container-width` and `--motion-fast` are also available. `.page-width` keeps a responsive maximum-width container. Existing feature-specific spacing remains in place to avoid an unrelated layout rewrite.

## Type and assets

Space Grotesk is for prominent headings, Inter for body text and JetBrains Mono for technical labels. Fonts load through Google Fonts, with system fallbacks if unavailable; hosting Google Fonts makes a network request. The typefaces use the SIL Open Font License: [Space Grotesk](https://github.com/google/fonts/blob/main/ofl/spacegrotesk/OFL.txt), [Inter](https://github.com/google/fonts/blob/main/ofl/inter/OFL.txt), [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono). The custom inline `LogoMark` and matching `client/public/favicon.svg` are original vector artwork.

## Shared components and behavior

- `components/ui/Button.jsx`: primary, secondary and text variants using the same CSS tokens as existing buttons; defaults to `type="button"`.
- `components/ui/Primitives.jsx`: cards, accessible labeled fields, tables, loading skeletons, empty/error states, toast and native modal dialog. A caller must supply working actions and state; the dialog has a visible close button and supports native Escape behavior.
- `components/shared/Brand.jsx`: wordmark and theme switch. `hooks/useTheme.js` initializes the saved `resumelens-theme` preference, synchronizes switches and handles unavailable browser storage; theme is device-local.
- Interactive elements receive a visible keyboard focus outline. Global reduced-motion rules limit transitions and animation; skeleton pulse also respects them.

Do not add decorative controls with no behavior, use invented metrics, introduce paid assets, or put sensitive inputs into visual analytics. Follow existing feature and ownership boundaries. Further page-specific redesign is outside this foundation phase.
