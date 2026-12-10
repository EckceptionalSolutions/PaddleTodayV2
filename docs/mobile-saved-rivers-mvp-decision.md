# Saved routes and condition alerts

**Save route** and **Saved** describe membership in the paddler’s repeat-check list. **My Routes** groups saved routes and alerts. Guest saves use local storage. Signed-in mobile users can sync saved routes and notes with their account. On the website, account availability and saved-route sync depend on the web build flags. Use the [account and trip release guide](trip-features-release-setup.md) to check the intended build and the [privacy page](../src/pages/privacy.astro) for disclosures.

Removing a saved route must leave its independently configured condition alerts intact. The API stores alert subscriptions and evaluates them while the app is closed. See [River alerts](river-alerts.md) for delivery and subscription behavior.

Tomorrow and weekend outlooks help paddlers plan. Prompt them to recheck live conditions before launch. The weekend rolls forward at 6 pm Sunday in the route’s local time zone. [Forecast timing](../src/lib/forecast-time.ts)
