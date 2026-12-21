import { For } from "solid-js"

type Link = { label: string; href?: string }

const CREDITS: { name: Link; by: Link; licences: Link[]; note: string }[] = [
  { name: { label: "After Hours rain and thunder", href: "/after-hours/CREDITS.txt" }, by: { label: "Recordings by Mjeno, unfa, richwise and ESKVY" }, licences: [{ label: "CC0 1.0", href: "https://creativecommons.org/publicdomain/zero/1.0/" }], note: "Edited, equalised and positioned at the window for Sonata." },
  { name: { label: "Grand and Mellow sounds" }, by: { label: "Accurate-Salamander and Noct-Salamander 6.3 by Chisato Yamauchi, based on the Salamander Grand Piano by Alexander Holm" }, licences: [{ label: "CC BY 4.0", href: "https://creativecommons.org/licenses/by/4.0/" }, { label: "CC BY 3.0", href: "https://creativecommons.org/licenses/by/3.0/" }], note: "Shortened, converted and levelled for Sonata." },
  { name: { label: "Bright sound" }, by: { label: "Steinway B from the Versilian Community Sample Library", href: "https://github.com/sgossner/VCSL" }, licences: [{ label: "CC0 1.0", href: "https://creativecommons.org/publicdomain/zero/1.0/" }], note: "Shortened, converted, levelled and retuned for Sonata." },
  { name: { label: "Felt sound" }, by: { label: "Fuchs & Möhr Felt Piano by Tom Guder", href: "https://www.polyphone.io/en/soundfonts/pianos/683-fuchs-mohr-felt-piano" }, licences: [{ label: "Public domain" }], note: "Shortened, converted, levelled and retuned for Sonata." },
  { name: { label: "Manniquin", href: "https://sketchfab.com/3d-models/manniquin-babe04dee6364b3a919abe60ead0724b" }, by: { label: "by Lluc Guardiolaa" }, licences: [{ label: "CC BY-NC 4.0", href: "https://creativecommons.org/licenses/by-nc/4.0/" }], note: "Simplified materials and geometry buffers, posed, lit and animated for Sonata." },
  { name: { label: "Open Grand", href: "https://github.com/o-zhu/open_grand" }, by: { label: "by Oliver Zhu and Open Grand contributors" }, licences: [{ label: "MIT", href: "/piano/Open-Grand-LICENSE.txt" }], note: "Adapted the instrument geometry, action and materials for Sonata." },
  { name: { label: "Piano bench", href: "https://tevy.dev/models/grand-piano" }, by: { label: "by tevy" }, licences: [{ label: "CC0 1.0", href: "https://creativecommons.org/publicdomain/zero/1.0/" }], note: "Extracted from Grand Piano v1 and fitted to the player." },
]

/** Who made each sound and model, and under what licence. */
export function Credits() {
  return (
    <section class="credits" aria-labelledby="credits-heading">
      <h3 id="credits-heading">Credits</h3>
      <dl>
        <For each={CREDITS}>
          {(entry) => (
            <div class="credit">
              <dt>
                <Anchor link={entry.name} />
              </dt>
              <dd>
                <p>
                  <Anchor link={entry.by} />
                  <For each={entry.licences}>
                    {(licence, i) => (
                      <>
                        {i() === 0 ? ", " : " and "}
                        <Anchor link={licence} />
                      </>
                    )}
                  </For>
                  .
                </p>
                <p class="credit-note">{entry.note}</p>
              </dd>
            </div>
          )}
        </For>
      </dl>
    </section>
  )
}

function Anchor(props: { link: Link }) {
  return props.link.href ? (
    <a href={props.link.href} target="_blank" rel="noreferrer">{props.link.label}</a>
  ) : (
    <>{props.link.label}</>
  )
}
