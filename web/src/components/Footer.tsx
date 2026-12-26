interface FooterProps {
  theme: "dark" | "light";
}

const PRODUCT_LINKS = [
  { label: "Home", href: "https://morphe.software" },
  { label: "What's New", href: "https://morphe.software/changelog" },
  { label: "FAQ & Troubleshooting", href: "https://morphe.software/faq" },
  { label: "Download MicroG", href: "https://morphe.software/microg" },
];

const COMMUNITY_LINKS = [
  { label: "GitHub", href: "https://github.com/MorpheApp" },
  { label: "Reddit", href: "https://reddit.com/r/MorpheApp" },
  { label: "Crowdin", href: "https://crowdin.com/project/morphe" },
  { label: "More Apps", href: "https://morphe-patches.software" },
];

export function Footer({ theme }: FooterProps) {
  return (
    <footer className="mt-10 bg-(--bg-card) md:mt-16">
      <div
        aria-hidden="true"
        className="h-px w-full bg-linear-to-r from-(--brand-cobalt)/50 via-(--brand-teal)/50 to-transparent"
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12">
        <div className="flex flex-col justify-between gap-10 md:flex-row">
          <div className="space-y-3">
            <img
              src={theme === "dark" ? "./morphe_wordmark_dark.svg" : "./morphe_wordmark_light.svg"}
              alt="Morphe"
              className="h-7 w-auto"
            />
            <p className="text-sm text-(--text-secondary)">Next generation Android app patching</p>
            <p className="text-xs text-(--text-tertiary)">
              Configurator for{" "}
              <a
                href="https://github.com/znarfm/morphe-apks"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-(--brand-teal-ink) hover:underline"
              >
                znarfm/morphe-apks
              </a>
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-12 sm:gap-16">
            <div>
              <h2 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
                Product
              </h2>
              <ul className="mt-3 space-y-2.5 text-sm">
                {PRODUCT_LINKS.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-(--text-secondary) transition hover:text-(--text-primary)"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
                Community
              </h2>
              <ul className="mt-3 space-y-2.5 text-sm">
                {COMMUNITY_LINKS.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-(--text-secondary) transition hover:text-(--text-primary)"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>

        <div className="mt-10 border-t border-(--border-subtle) pt-6 text-center text-xs text-(--text-tertiary)">
          <p>&copy; Morphe. Open source and free forever.</p>
          <p className="mt-1">
            Web GUI made by{" "}
            <a
              href="https://meinard.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-(--brand-teal-ink) hover:underline"
            >
              Meinard
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
