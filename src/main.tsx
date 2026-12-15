import { render } from "@solidjs/web"
import "./styles.css"
import { createSonata } from "./sonata"
import { App } from "./ui/App"

const sonata = createSonata()
render(() => <App sonata={sonata} />, document.getElementById("app")!)
sonata.begin()
