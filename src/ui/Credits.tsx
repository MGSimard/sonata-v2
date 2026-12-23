import { For, Show } from "solid-js"

const CREDITS: { work: string; href: string; by: string; licences?: [name: string, href: string][] }[] = [
  {
    work: "Open Grand",
    href: "https://github.com/o-zhu/open_grand",
    by: "Oliver Zhu and contributors",
    licences: [["MIT", "/piano/Open-Grand-LICENSE.txt"]],
  },
  {
    work: "Accurate-Salamander and Noct-Salamander",
    href: "https://www.ir.isas.jaxa.jp/~cyamauch/AccurateSalamander/",
    by: "Chisato Yamauchi, from the Salamander Grand Piano by Alexander Holm",
    licences: [
      ["CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"],
      ["CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/"],
    ],
  },
  { work: "Steinway B", href: "https://github.com/sgossner/VCSL", by: "Versilian Community Sample Library" },
  { work: "Fuchs & Möhr Felt Piano", href: "https://www.polyphone.io/en/soundfonts/pianos/683-fuchs-mohr-felt-piano", by: "Tom Guder" },
  { work: "Rain and thunder", href: "/after-hours/CREDITS.txt", by: "Mjeno, unfa, richwise and ESKVY" },
]

/** Who made each sound and model. The licence shows where it has to. */
export function Credits() {
  return (
    <div class="credits">
      <For each={CREDITS}>
        {(entry) => (
          <p>
            <a href={entry.href} target="_blank" rel="noreferrer">{entry.work}</a> by {entry.by}
            <Show when={entry.licences}>
              {(licences) => (
                <For each={licences()}>
                  {([name, href]) => <>, <a href={href} target="_blank" rel="noreferrer">{name}</a></>}
                </For>
              )}
            </Show>
          </p>
        )}
      </For>
      {/* CC BY asks for changes to be stated. */}
      <p>All adapted for Sonata.</p>
    </div>
  )
}
