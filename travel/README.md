# Trip

Trip is a travel planner for `trip.tixer.dev`. Run these commands from `travel/` with Node 24 and pnpm.

```sh
pnpm install
pnpm dev
```

Open [localhost:3002](http://localhost:3002/). Enter a destination to start a trip, or click the Sri Lanka postcard to explore the sample itinerary. You can also tear off the stub. If you skip the sample during setup, you can open it later from **My trips**.

## Planning a trip

- Choose a destination and dates. Trip uses the destination as the trip name unless you change it.
- Click **+** in the Dock or **New trip** in **My trips** to open `/new`. **Cancel** or the browser’s Back button takes you back to your current trip.
- Scroll sideways through the calendar. The clock in the top-left corner switches between daytime and 24 hours.
- Click the pencil beside the trip name to rename it or change the dates.
- Click a city above a day to set its location. Country searches start with the capital. If a location is missing, choose a nearby city for daylight estimates.
- Click a free time slot to add an activity. On desktop you can also drag across empty hours to select a time range.
- Drag an activity to change its day or time in 15-minute steps. Hold it near the edge to scroll. Press Escape to cancel. A conflicting drop leaves your plans unchanged.
- Select an activity to see its details. Use the pencil to edit it. The calendar limits day selection to your trip dates. Type times as `15:30` or `1530`, or press the up and down arrows for 15-minute steps. Split overnight activities at midnight.
- Add a place or street address to search for it in Google Maps near that day's city. Paste a map link to open it directly.
- Choose **Flight** to save an optional flight code. Trip does not check live flight status.
- Click the stay row to add a name or paste a booking or map link. You can record the cost in any currency, check **Paid**, and keep a booking ID in the notes.
- In **Packing list**, type in the empty row and press Enter to add another item. Use the pencil to rename, move or delete an item.
- Use **My trips** to switch trips. Changing a start date shifts the plan by the same number of days.
- Use Tab to reach the Dock. Move with the up and down arrows, or left and right when the Dock sits at the bottom of the screen. Home and End jump to the first and last buttons. Press Enter to select one.

The app searches a local [GeoNames](https://www.geonames.org/) index and uses [SunCalc](https://github.com/mourner/suncalc) for sunrise and sunset at city coordinates. Local terrain can change when the sun becomes visible.

## Today

Select the sun in the Dock. During a trip, phones open **Today** by default. It uses the day's time zone to mark what's happening now and how long you have until the next activity. Without a location, it uses your device clock. Before or after a trip, it opens on day one.

Pick a date to browse the trip. Tap an activity or stay to find it in the calendar. The pin opens the saved location, and the arrow beside a stay opens its link or searches for it on the map.

## Take a copy offline

Choose **PDF** from the itinerary or Today, then **Download PDF**. Trip creates the file on your device. The PDF includes local times, locations, activity descriptions, stay notes, booking links, prices and payment status. Anyone you share it with can see these details. The packing list stays in the app.

The PDF works offline. Opening a link may require a connection. Download a new copy after you change the trip.

## Map

Open **Map** in the Dock. Hover over a route for the day and time. Click or tap a route, pin or day to see the details. **Show in itinerary** highlights the matching entry in the calendar. Make changes there.

For a precise pin, use coordinates such as `6.87, 81.05` or paste a map link that includes them. For a route, enter both stops in the location field, for example `Nanu Oya → Ella` or `CMB → BCN`. Include “train”, “bus” or “ferry” in a travel activity’s title to choose its icon. Use the **Flight** category for flights.

Trip looks up cities, airports and a selection of Sri Lankan sights and stays on your device. It marks a fallback pin **City only**. The sample train follows the railway from Nanu Oya to Ella. Other lines connect stops and may differ from the route you took.

[MapLibre](https://maplibre.org/) loads tiles for the area in view from [OpenFreeMap](https://openfreemap.org/). Trip keeps booking links and place searches out of those requests. The [data notice](public/NOTICE.txt) lists the sources.

## Accounts and sharing

Guests save trips under `roam.trips.v1` in the current browser. Clearing site data removes them. Select **Sign in** to use a Focus account or create one. Choose which trips to move into the account. Trip removes each local copy after the Worker confirms the upload. You can move the rest later from **Account → Import from this device**.

Select **Share → Create invite link** and send the link to your travel companions. Anyone with the link can sign in and join for seven days. Members can see and edit all plans, including booking notes, payments and the shared packing list. Only the owner can delete the trip or manage access. Turning off a link keeps existing members. Removing a member also turns off the link. To leave a shared trip, select **Edit trip → Leave**.

The Worker stores account trips in D1. Trip checks for updates every 12 seconds while the tab is visible and when you return to it. It pauses refresh while you edit. If edits conflict, keep a private copy or discard your changes. If a save fails, keep the tab open and retry.

## Deploy to Cloudflare Pages

In the production [Clerk subdomain allowlist](https://clerk.com/docs/guides/dashboard/dns-domains/subdomain-allowlist), include both `focus.tixer.dev` and `trip.tixer.dev`. Without the Trip entry, Clerk rejects sign-in requests from the planner.

[Deploy Trip](../.github/workflows/deploy-trip.yml) runs when changes to `travel/` or the workflow reach `main`. You can also run it from GitHub Actions on `main`. It tests the app, builds it with Node 24 and pnpm 11.24.0, then uploads only `dist/`. The deploy step uses the existing `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` repository secrets. The build reads the same `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_API_URL` as Focus. Deploy the Worker and its D1 schema before publishing Trip. If you change the API or Clerk domain, update `public/_headers` too.

On the first deployment, the script creates the `trip-tixer-dev` Pages project and registers `trip.tixer.dev` as a [custom domain](https://developers.cloudflare.com/pages/configuration/custom-domains/). In the DNS settings for `tixer.dev`, add a CNAME for `trip` pointing to the Pages hostname printed in the deployment log. Leave the wildcard and other records unchanged.

If the domain is still pending after the CNAME resolves, run **Deploy Trip** again. The script checks the DNS target before asking Cloudflare to [retry validation](https://developers.cloudflare.com/api/pages/domains/validation/methods/retry/).

Once Cloudflare marks the domain active, open [Trip](https://trip.tixer.dev/), create a trip, then reload [the new trip page](https://trip.tixer.dev/new). Cancel should return to your saved itinerary. Pages serves `index.html` for `/new` through its [single-page app fallback](https://developers.cloudflare.com/pages/configuration/serving-pages/).

## Development

Without a publishable key, the dev server runs in guest mode. To test accounts, set `VITE_CLERK_PUBLISHABLE_KEY` in `travel/.env.local` to a Clerk development key. Set the corresponding `CLERK_PEM_PUBLIC_KEY` and `CLERK_ISSUER_URL` in `worker/.dev.vars`. From `worker/`, run `pnpm db:apply:local` and `pnpm dev`. Trip uses `http://localhost:5555/api` unless you set `VITE_API_URL`.

`pnpm test` runs the model tests. `pnpm build` type-checks and builds the app into `dist/`. To refresh the bundled place data from GeoNames, run `python3 scripts/places.py`. The [data notice](public/NOTICE.txt) covers the source and changes.

Trip uses the [React Bits Dock](https://reactbits.dev/components/dock?position=left&magnification=94&baseItemSize=54&feel=snappy&showBadges=false) for navigation. The buttons stay at their resting size on touchscreens. On short screens, the Dock limits magnification to keep every button in view.

The setup page uses [Split Flap Text](https://reactbits.dev/text-animations/split-flap-text) to preview the trip name and the paper plane from [Fold Send](https://reactbits.dev/micro/fold-send) for the buttons. The plane uses CSS for its fold so the form can submit immediately.

Other [React Bits](https://reactbits.dev/) components in `src/bits/` include Stepper, Spotlight Card, Click Spark and [Tear Ticket](https://reactbits.dev/micro/tear-ticket). See the [license](src/bits/LICENSE.md). The fonts and cover illustrations are local. See [cover prompts](ARTWORK.md).
