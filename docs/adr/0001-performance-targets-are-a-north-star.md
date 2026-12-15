# Performance targets are a north star, not a release gate

Sonata's performance goals are set far beyond what is realistic, on purpose, so that work keeps pushing for speed instead of stopping at "good enough". Missing a north star does not block a release. The owner decides by playing whether the result feels right.

Browsers draw at most once per display refresh, so frame rate is measured as the cost of a frame and not as displayed FPS.

| | North star | Failing |
| --- | --- | --- |
| Frame cost (CPU and GPU, each) | 1 ms, equal to 1000 FPS | above 3.33 ms, equal to 300 FPS |
| Key event to audio leaving the browser's output | as close to 0 ms as the device allows | 20 ms or more |

Both are read at the 99th percentile, together, during a scripted stress passage with 20 held keys and 200 visible stems. The reference machine is a Radeon RX 6600 XT and Ryzen 5 3600 at 2560x1440, with wired audio. Frame cost excludes waiting for the display. Latency runs from the key event's timestamp to the note's start, including any silence at the front of the sample, plus the output latency the browser reports.

## Consequences

- If frame cost and note latency compete, note latency wins.
- Keyboard hardware, the operating system's input path, speakers and Bluetooth are outside these numbers.
