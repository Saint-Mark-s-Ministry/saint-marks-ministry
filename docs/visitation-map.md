# Visitation map planner

Care → Plan visitation map lists addresses across the viewer’s authorized current-year classes. Filter by class, child name, or address. Shared normalized addresses form one stop; apartment/unit text is retained. Missing addresses are listed rather than guessed. Correct them in the existing child/family editor. Child-specific address overrides, including explicit clearing, are respected.

Select up to five homes. The map uses MapLibre and VersaTiles. Drag the handles to reorder the trip, or use Space, the arrow keys, and Space to drop. Suggest route compares every order after the first stop using straight-line distances. Open in Maps passes coordinates for pinned stops and addresses for unpinned stops to Google Maps or Apple Maps. Both providers calculate their own driving directions. Waze and other apps receive one stop at a time via Waze links, Android geo links, the system share sheet, or the clipboard. No API key is required.

## Automatic pins

The server matches street numbers, street names and postal communities against public New Jersey address points. An entered ZIP must match. Unit numbers remain visible and distinct in the planner. Missing, ambiguous and out-of-state addresses can be pinned manually. Verify the pins before driving.

Data source: [NJ Office of Information Technology, Office of GIS](https://nj.gov/njgin/edata/addresses/). To refresh the index, download the [statewide NG911 shapefile archive](https://geoapps.nj.gov/njgin/address/Addr_NG911.shp.zip) and run `python3 scripts/build-visitation-addresses.py Addr_NG911.shp.zip private/visitation-addresses` in a clean checkout. The tracked index includes a compressed data bundle and a JSON offset table. Both files must be refreshed together. The source archive contains public address data only and stays outside the deployed app.

## Privacy and authorization

The read-only `/api/sunday-school/children/visitation-map` endpoint reloads `AuthorizationContext` from the database and requires a non-disabled principal with current class scope. Prep roles and parent/child relationships alone never authorize a class roster. New-route durable assignment scope is used, not JWT role claims. Classes and children must be active and in the current Sunday School year (active academic-year fallback only for administrative scope when no ministry year is open). Existing legacy-only staffing must be reconciled into durable assignments before using the planner.

Only child names, class identifiers/names, effective home addresses and matched points are returned: no sibling traversal, guardian contacts, phone numbers, pastoral notes, or visitation history. Responses are private/no-store. The SWR cache is viewer-keyed, fetches only when opened, revalidates on mount/focus/every minute, and hides stale addresses during validation or after denial. Closing resets the unsaved trip. Nothing is persisted in browser storage.

The server looks up pins locally. VersaTiles receives requests for the viewed area, including the area around selected stops. Opening an external route sends only the selected locations to the chosen provider. Keep the route link private.
