# Visitation map planner

Care → Plan visitation map lists addresses across the viewer’s authorized current-year classes. Filter by class, child name, or address. Shared normalized addresses form one stop; apartment/unit text is retained. Missing addresses are listed rather than guessed. Correct them in the existing child/family editor. Child-specific address overrides, including explicit clearing, are respected.

Select up to five homes, reorder them, then explicitly open a multi-stop Google Maps route. Five homes means at most three intermediate waypoints for mobile compatibility. The first home is the starting point; change the origin in Maps as needed. A single home opens a map search. Confirm geocoded locations in Maps. This first version provides an external route map, not an embedded all-households pinboard, geographic clustering, or automatic route optimization. Larger visitation days need multiple trips. No API key, paid map service, geocoder, schema change, or new permission grant is needed.

## Privacy and authorization

The read-only `/api/sunday-school/children/visitation-map` endpoint reloads `AuthorizationContext` from the database and requires a non-disabled principal with current class scope. Prep roles and parent/child relationships alone never authorize a class roster. New-route durable assignment scope is used, not JWT role claims. Classes and children must be active and in the current Sunday School year (active academic-year fallback only for administrative scope when no ministry year is open). Existing legacy-only staffing must be reconciled into durable assignments before using the planner.

Only child names, class identifiers/names, and effective home addresses are returned: no sibling traversal, guardian contacts, phone numbers, pastoral notes, or visitation history. Responses are private/no-store. The SWR cache is viewer-keyed, fetches only when opened, revalidates on mount/focus/every minute, and hides stale addresses during validation or after denial. Closing resets the unsaved trip. Nothing is persisted in browser storage.

No address is automatically sent to a third party. The explicitly labeled Google Maps link sends only chosen addresses, never child names or care notes; referrer information is suppressed. Users are warned not to share route links publicly. Review this explicit external-map workflow before release. No production data was used for development.
