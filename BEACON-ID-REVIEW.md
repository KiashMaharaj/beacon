# Beacon ID and Discover review

## Independent app changes

The clinic selector uses the national directory regardless of device location. [VetCare](https://vetcareanimalclinic.co.za/home/contact) uses the published street address for directions and a Sherwood area estimate for sorting. Chatsworth Animal Clinic retains ID n10278577946. Results are incomplete. Only a current independently approved business match earns the Verified Beacon label. Directory IDs are an optional preference inside the existing pet JSON. Selecting a clinic creates no relationship or access. Editing the name clears the ID. Insurance stays editable in the existing field. Product sources are listed in ProfileSearch.tsx. Owners can still type names and policy references.

Colour sampling reads a small area chosen by the owner inside the local preview. Enter samples the centre. Lighting can change the result. Suggestions require acceptance, never override a filled field and never upload a photo for analysis. Saving the profile uses existing account storage. Breed remains manual. Manage pet retains the existing permission checks and names the pet in a confirmation dialog.

## Optional logo review

Default builds use initials and park icons. For logos, review supabase/ops/directory_logos.sql separately against the connected workspace schema. Apply once in a transaction after testing in isolation. Enable NEXT_PUBLIC_DIRECTORY_LOGOS=true only after the schema is confirmed. Signed-in members see opt-in 64×64 RGB thumbnails, never source files, URLs or private pet images. A verified listing, matching business name and setup admin with owner or manager role are required to publish. Only the publisher can withdraw. A withdrawal clears the thumbnail. Previously loaded copies can persist until refresh. Verification expiry suppresses reads. Reverification of the same approved listing can make an existing thumbnail visible again.

Rollback by disabling the flag and rebuilding. To suspend RPC access immediately, revoke execute on function public.directory_logos(text,text[],text) from authenticated. Retain the table and current data. No bucket changes. Run scripts/logo-db.cjs using the PILOT.md local dependencies. Set TEST_LOGOS=1 for scripts/pilot-browser.cjs when testing the enabled build against fictional data.

## Maps review links

[Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) use a business name and address or directory coordinates. Without an independently checked Place ID these are searches and may show several results. Add only confirmed ID mappings to MapsReviews.tsx for exact listings. Google can still fall back to search. No Google content is stored. No automatic requests.

The [compact widget](https://developers.google.com/maps/documentation/javascript/places-ui-kit/place-details) requests name, rating and attribution after a click. Google controls presentation and review count availability. Development only, disabled by default, requires an approved ID mapping, NEXT_PUBLIC_GOOGLE_PLACES_DEMO=true and NEXT_PUBLIC_GOOGLE_MAPS_DEMO_KEY. No key included. [Demo keys](https://developers.google.com/maps/documentation/javascript/demo-key) support Places UI Kit for prototyping, 100 requests per supported API per day, then pause.

Production widgets require separate review, billing approval, an HTTPS referrer restricted key limited to the required Maps JavaScript and Places UI Kit services, and agreed quotas. Confirm all applicable SKUs and shared usage first. [Published global USD rates](https://developers.google.com/maps/billing-and-pricing/pricing) per month at first paid tier per 1,000 events are UI Kit Query Essentials 10,000 free then $1, UI Kit Pro 5,000 free then $5, and direct Place Details Enterprise 1,000 free then $20. This patch makes no direct Place Details API requests. Keep disabled if a hard no-spend limit cannot be enforced.
