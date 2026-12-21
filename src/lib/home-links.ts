/**
 * home.ghawi.app: every ghawi service in one place. A plain page (no sign-in), not linked from ghawi.app and
 * never indexed; a service shows on the public site only when it's ready to.
 * Add a service here and it appears on the page.
 */

export type HomeLink = { label: string; href: string };

/**
 * GH-Cash, the ShamCash payment-confirmation API (its own app, Docker on the
 * home server, behind the ghawi Cloudflare tunnel). Its admin has its own
 * sign-in.
 */
export const GH_CASH_URL = "https://sham.ghawi.app";
export const GH_CASH_ADMIN_URL = `${GH_CASH_URL}/admin`;

export type HomeService = {
  name: string;
  /** What it is, in a line: shown on hover, not on the page. */
  about: string;
  /** ServiceIcon name (components/icons.tsx), shown large when there is no picture. */
  icon: string;
  /** The colour behind it (styles/tones.css). */
  tone: string;
  /** Its real screen, 16:10, under public/. */
  shot?: string;
  href: string;
  /** Other pages of the same service. */
  more?: HomeLink[];
  /**
   * How the status dot is found: "self" for a service this Worker serves (if the page loaded, the Worker
   * is up, so only its database is checked), or the URL to ask for any other service.
   */
  check: "self" | string;
};

export const HOME_SERVICES: HomeService[] = [
  {
    name: "ghawi.app",
    about: "The public site: work, services, contact.",
    icon: "globe",
    tone: "site",
    shot: "/media/home/site.webp",
    href: "https://ghawi.app",
    more: [{ label: "Arabic", href: "https://ghawi.app/ar" }],
    check: "self",
  },
  {
    name: "Admin",
    about: "Contact inbox, site content, theme and stats. The wedding invitation is under Other.",
    icon: "chip",
    tone: "plain",
    href: "https://ghawi.app/admin",
    check: "self",
  },
  {
    name: "boti",
    about: "The Plus Store X client bots: quick setup, clients, ship, API library.",
    icon: "bot",
    tone: "store-bot",
    href: "https://boti.ghawi.app",
    more: [{ label: "Repo", href: "https://github.com/GH-ZX/boti" }],
    check: "self",
  },
  {
    name: "Stori",
    about: "Supermarket web stores: the showcase and the owner panel.",
    icon: "store",
    tone: "stori",
    shot: "/media/stori/desktop-en.webp",
    href: "https://stori.ghawi.app/panel",
    more: [
      { label: "Showcase", href: "https://stori.ghawi.app" },
      { label: "Repo", href: "https://github.com/GH-ZX/stori" },
    ],
    check: "https://stori.ghawi.app",
  },
  {
    name: "GH-Cash",
    about: "ShamCash payment confirmation by API: merchants, wallets, invoices.",
    icon: "card",
    tone: "gh-cash",
    shot: "/media/gh-cash/desktop-en.webp",
    href: GH_CASH_ADMIN_URL,
    more: [
      { label: "Site", href: GH_CASH_URL },
      { label: "Docs", href: `${GH_CASH_URL}/docs` },
    ],
    check: GH_CASH_URL,
  },
  {
    name: "GH net",
    about: "MikroTik manager: lessons, visuals, script wizards and a live router console.",
    icon: "router",
    tone: "net",
    shot: "/media/net/desktop-en.webp",
    href: "https://net.ghawi.app",
    more: [
      { label: "Bridge", href: "https://net.ghawi.app/connect" },
      { label: "Repo", href: "https://github.com/GH-ZX/ghawi-net" },
    ],
    check: "https://net.ghawi.app",
  },
  {
    name: "CV",
    about: "The CV in English and Arabic, and its builder.",
    icon: "doc",
    tone: "plain",
    href: "https://cv.ghawi.app",
    more: [
      { label: "Arabic", href: "https://cv.ghawi.app/ar" },
      { label: "Builder", href: "https://cv.ghawi.app/edit" },
    ],
    check: "self",
  },
  {
    name: "Invitation",
    about: "The wedding invitation (ended). Guests and RSVPs are in Admin → Other.",
    icon: "spark",
    tone: "storefront",
    href: "https://invite.ghawi.app",
    more: [{ label: "Settings", href: "https://ghawi.app/admin/other" }],
    check: "self",
  },
];
