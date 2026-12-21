import { ArrowIcon, BotIcon, GlobeIcon, PhoneIcon, TelegramGlyph } from "@/components/icons";
import type { PageContext } from "@/lib/site-content";

/** The ways into GH Store, as buttons worth pressing. The Mini App opens from the bot. */
export function Doors({ ctx }: { ctx: PageContext }) {
  const { t, links } = ctx;
  const kinds = [
    { icon: <GlobeIcon size={24} />, href: links.store, track: "store-site" },
    { icon: <PhoneIcon size={24} />, href: links.storeBot, track: "store-miniapp" },
    { icon: <BotIcon size={24} />, href: links.storeBot, track: "store-bot" },
  ];
  const doors = t.store.doors.slice(0, kinds.length).map((door, index) => ({ ...door, ...kinds[index] }));
  if (links.storeChannel) {
    const handle = links.storeChannel.replace(/\/+$/, "").split("/").pop();
    doors.push({ name: t.store.channel, detail: `@${handle}`, icon: <TelegramGlyph size={24} />, href: links.storeChannel, track: "store-channel" });
  }
  return (
    <ul className="doors">
      {doors.map((door) => (
        <li key={door.name}>
          <a
            className="door press"
            href={door.href}
            target="_blank"
            rel="noopener noreferrer"
            data-track={door.track}
          >
            <span className="door__icon" aria-hidden="true">
              {door.icon}
            </span>
            <span className="door__text">
              <strong>{door.name}</strong>
              <bdi>{door.detail}</bdi>
            </span>
            <span className="door__go" aria-hidden="true">
              <ArrowIcon size={18} />
            </span>
            <span className="sr-only"> {t.ui.newTab}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
