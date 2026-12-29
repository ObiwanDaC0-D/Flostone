# Flostone Cardio

A local-first, subscription-free cardio workout dashboard with direct Bluetooth Low Energy heart-rate measurement from the Polar H10. It also supports other sensors advertising the standard Heart Rate service. No external dependencies, accounts, analytics, or cloud database.

## Run on your Mac

1. Clone or download the repository from GitHub and unzip it.
2. In Terminal, enter the repository directory and run `python3 -m http.server 8000 --bind 127.0.0.1`.
3. Open **Google Chrome** at <http://localhost:8000> (not GitHub's code preview or inside an embedded browser).
4. Wet the H10 electrodes, wear the strap, enable Bluetooth, and close other apps using the sensor if necessary.
5. Click **Connect sensor**, select your Polar H10 in the browser chooser, and accept any macOS Bluetooth permission prompt. Once a heart rate appears, select an activity and start your workout.
6. When done, click **Finish & save**. History supports per-workout CSV and a complete JSON export.

The app can also be served with HTTPS, for example by enabling GitHub Pages from `main` / root in repository Settings. No server-side workout storage is involved. Safari, Firefox, and ordinary iPhone browsers cannot directly connect via Web Bluetooth; compatible Android Chrome and desktop Chrome/Edge are intended. Keep the app foregrounded and the computer awake. Use **Try demo** for a clearly marked synthetic workout.

## Data and measurements

- Standard Heart Rate Service `0x180D`, Measurement characteristic `0x2A37`, with flags, 8/16-bit HR, contact quality and optional RR intervals parsed.
- Active elapsed time excludes pauses. Average HR and zones use time-weighted samples with a maximum 3-second validity period; gaps are not counted as HR coverage. Peak is the greatest recorded sample.
- Optional personal maximum HR in Settings enables the five conventional 50–60%, 60–70%, 70–80%, 80–90%, 90%+ zones, with a separate below-50% bucket. These are descriptive, not a prescription. New values apply to future workouts.
- Workouts are saved in your browser's local storage. Demo sessions are marked and excluded from real workout totals. Export backups before clearing browser data; unfinished workouts are not persisted.
- CSV contains elapsed active seconds, BPM, and RR intervals when the sensor provides them. JSON includes full history, workout metadata and zone summary.
- This version does not measure bike power, cadence, speed, distance, or medical ECG. It is not a medical monitoring system.

## Development

Run `node test.js` for core parser, elapsed-format and time-weighting tests. `node --check app.js` validates syntax. Hardware testing requires a real sensor and supported browser. See [Polar H10 compatibility](https://support.polar.com/e_manuals/h10-heart-rate-sensor/polar-h10-user-manual-english/getting-started.htm) and [Web Bluetooth documentation](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice).
