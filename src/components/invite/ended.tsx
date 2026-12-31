import { describeDate, fillTemplate, type InviteConfig, type InvitePhoto } from "@/lib/invite";
import { ownColors } from "@/lib/invite-style";
import { Couple } from "./couple";
import { Frame } from "./frame";
import { Gallery } from "./gallery";
import { ModeToggle } from "./mode-toggle";
import { Monogram } from "./monogram";
import { StyleProvider } from "./style-context";

type Props = {
  config: InviteConfig;
  logoUrl: string | null;
  /** Already filtered to what this link may see. */
  photos: InvitePhoto[];
  slug: string;
};

/**
 * Afterwards: the invitation gives way to a thank-you in the same theme and
 * font — «تمّ الفرح», the couple, the day, a word of thanks — and, below, the
 * photos. Shown once the day is over, or whenever the owner ends the page.
 */
export function Ended({ config, logoUrl, photos, slug }: Props) {
  const date = describeDate(config.startsAt);
  const fill = (line: string) => fillTemplate(line, config);
  const gallery = config.galleryEnabled && photos.length > 0;
  const { own, vars } = ownColors(config.style);
  return (
    <StyleProvider style={config.style}>
      <div className="iv iv--ended" data-theme={config.theme} data-font={config.font} data-name-font={config.nameFont || undefined} data-metal={config.metal} data-own={own} style={vars} data-opened>
        <ModeToggle />
        <main className="ended">
          <section className="ended__intro">
            <Frame kind={config.style.frame}>
              <Monogram logoUrl={logoUrl} tint={config.logoTint} className="frame__mono" />
              <p className="frame__kicker ended__title">{fill(config.endedTitle)}</p>
              <Couple as="h1" groom={config.groomShort} bride={config.brideDisplay} className="couple--hero" />
              {date ? (
                <p className="frame__date">
                  <span>
                    يوم {date.weekday} {date.day} {date.month} {date.year}
                  </span>
                </p>
              ) : null}
            </Frame>
            <p className="ended__text">{fill(config.endedText)}</p>
            <p className="ended__families">{config.families}</p>
            {gallery ? <span className="iv-cue ended__cue" aria-hidden="true" /> : null}
          </section>
          {gallery ? <Gallery title={fill(config.galleryTitle)} photos={photos} slug={slug} /> : null}
        </main>
      </div>
    </StyleProvider>
  );
}
