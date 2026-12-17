# Changes

## 0.7.68 — 2026-12-17
- Switched Bot Protect character rendering to absolute SVG coordinates so legitimate traffic stays centered on the actual inner circle after SVG scaling; preserved continuous confirmed-blocked hostile rebounds.

## 0.7.67 — 2026-12-17
- Fixed the legitimate traffic spawn delay unit conversion so characters visibly arrive after approximately one second and then walk on the inner ring.

## 0.7.66 — 2026-12-17
- Added a continuous hostile-group loop: displayed confirmed blocked bots repeatedly approach the outer shield, touch the perimeter and rebound outward while retaining deduplicated event-specific impact animations.

## 0.7.65 — 2026-12-17
- Guaranteed that arriving legitimate characters select a best available position and enter the inner circle instead of remaining outside when a group is crowded.

## 0.7.64 — 2026-12-17
- Prevented arriving characters from getting stuck outside the inner ring by selecting an available nearby angle before entering; hover details now also use IPs from recent incidents when top-IP data is unavailable.

## 0.7.63 — 2026-12-17
- Made traffic characters visibly larger in normal and crowded states (8–22 px), and removed the initial post-arrival pause so walking begins immediately when a character reaches the inner circle.

## 0.7.62 — 2026-12-17
- Fixed the world map asset permissions so WordPress can serve `world-map.js` without a 403 response.

## 0.7.61 — 2026-12-17
- Developer simulation now shows blocked collision events on its first render while preserving normal event deduplication for live API data.

## 0.7.60 — 2026-12-17
- Replaced static legitimate-traffic motion with a persistent requestAnimationFrame engine using delta-time, independent character state, 216-degree walking ranges, arrival easing, predictive inner-ring collision avoidance, visibility pausing and API-refresh-safe positions.
- Added density-aware character sizing constrained to 4–22 px and a developer simulation mode via `?rpc_bot_sim=1`.

## 0.7.59 — 2026-12-17
- Added a slow five-second tangent drift and gentle wobble for legitimate inner-ring traffic while keeping it safely inside the protection rings; extended confirmed hostile collision rebounds for a slower elastic return.

## 0.7.58 — 2026-12-17
- Integrated the updated customer API `bot_protection.kinds[]` data into the Overview classification cards, including real good, bad and browser traffic labels, colors and percentages.

## 0.7.57 — 2026-12-17
- Classified Overview traffic by bot type with distinct labels, RootPatrol category colors and colored type chips for good bots, bad bots and visitors.

## 0.7.56 — 2026-12-17
- Added an Overview traffic mix section inspired by the supplied reference: Bad Bots, Good Bots and Human cards with compact custom icons, percentages, year-over-year deltas when available, and explanations of bot categories.

## 0.7.55 — 2026-12-17
- Added polar blocked-event collision and rebound animations with local shield impacts, hostile bot characters, event deduplication, reduced-motion support, pause control and an eight-animation concurrency cap.

## 0.7.54 — 2026-12-17
- Rendered normal visitors as tiny smiling faces instead of square bot heads.

## 0.7.53 — 2026-12-17
- Added a 7-day / last-week response-time period while retaining direct 3-hour and 24-hour period controls.

## 0.7.52 — 2026-12-17
- Refined Bot Protect orbit behavior: gray outline rings, closer delayed group labels, deterministic natural spacing, fast sequential arrivals, recurring blocked-bot bounce animations and hover detail balloons.

## 0.7.51 — 2026-12-17
- Added the read-only Bot Protect page with an invisible two-circle cluster layout around the website screenshot: inner circle for bots reaching the site (such as orange AI search engines and light-grey visitors) and outer circle for blocked bots (such as purple password guessers), rendered as unoutlined square robot heads with eyes and incoming fly-in animation for new bots.
- Added the side panel summarizing total blocked bots and per-group counts (supporting server-wide or per-site totals without any blocking controls).
- Added the RootPatrol world map asset and two SVG world maps with arcs pointing to the server: a large live map and a compact 24-hour map.
- Enabled automatic 2-minute API refresh on the Bot Protect page.

## 0.7.50 — 2026-12-17
- Moved the uptime average annotation arrow left so it drops directly beneath the label with a solid vertical line.

## 0.7.49 — 2026-12-17
- Shows “Certificaat oké” while a valid SSL card is minimized.
- Moves the average-line annotation to the right side, enlarges its arrow, and adds drag-to-zoom selection to the uptime response timeline.
- Keeps the certificate floating above the graph without changing the pointer to a drag cursor.

## 0.7.48 — 2026-12-17
- Changed the uptime certificate card title to SSL Certificaat and added OS-aware Mac, Windows and generic window chrome.
- Strengthened the official certificate seal with a scalloped medallion, embossed rings, shield, checkmark and ribbons.

## 0.7.47 — 2026-12-17
- Redesigned the uptime SSL certificate widget as a parchment-style certificate with a custom seal, certificate status states, primary domain, issuer, dates and scrollable SAN list.
- Added API projection for the certificate Common Name, issuer, SANs, SAN completeness and trust result.

## 0.7.46 — 2026-12-17
- Upgraded Overview with an interactive 6-card at-a-glance status pulse, visible summary cards for Reputation, SSL & incidents, Database Health, WordPress integrity, and Administrator Security, and direct links to all subpages.
- Upgraded Malware Scanner to lead with the executive summary, Top triggered rules chart, per-scanner stat cards, search/sort controls, severity and status filter chips, and styled severity/status badges.
- Fixed WordPress core integrity showing a false "Matches official release" badge when `available` is false, added KPI summary tiles, concise badges, and truthful API-coverage guidance.
- Fixed Administrator Security search filtering, added KPI summary tiles, and replaced empty table headers with truthful API-coverage guidance when event details are not yet in the API response.

## 0.7.45 — 2026-12-17
- Made WordPress review rows clickable with linked expandable detail sections and explicit status states.
- Added the official WordPress mark and RootPatrol-style subsection icons.

## 0.7.44 — 2026-12-17
- Overview uptime percentages now show at most two decimal places; whole percentages such as 100% omit decimals.

## 0.7.43 — 2026-12-17
- Moved the uptime average line above the response trace and added an arrowed average annotation.
- Added an official-style SSL certificate card over the graph for issuer, validity, and alternative names.

## 0.7.42 — 2026-12-17
- Added a circular reclaimable-space graph for database cleanup, including tiny values such as 579 bytes / 0%.
- Added colorful cleanup tiles with numeric amounts and category shares.

## 0.7.41 — 2026-12-17
- Enlarged the database storage legend.
- Clarified cleanup prediction with a reclaimable-space total, proportional bars, and percentages.
- Added the cleanup-capacity graph to Overview.

## 0.7.40 — 2026-12-17
- WordPress review summary rows now show truthful checksum, security-measure, startup finding, and changed/missing core totals.

## 0.7.39 — 2026-12-17
- Fixed the storage ring segments being displaced from the common center by removing the CSS transform-origin override from the SVG circles.

## 0.7.38 — 2026-12-17
- Corrected the database storage SVG to use RootPatrol's exact `-48 -6 216 132` viewBox and removed the extra background ring that distorted the breakdown chart.

## 0.7.37 — 2026-12-17
- Database cleanup now uses the real stored cleanup totals when detailed option rows are not supplied, avoiding false zero values.
- Storage percentages use the RootPatrol three-decimal presentation, with `<1%` for very small slices.

## 0.7.36 — 2026-12-17
- Administrator changes now use a reference-style column header and show the approved summary only when every displayed event is explicitly approved by the API.

## 0.7.35 — 2026-12-17
- Matched the database storage graph to RootPatrol’s ring layout with side callouts, fixed sizing, and a shared legend.
- Removed fabricated administrator approval states and fake scan actions; only statuses and event details supplied by RootPatrol are shown.
- Hid the plugin version from the WordPress left navigation label.

## 0.7.34 — 2026-12-17
- Database cards now use a two-column masonry-style layout, with each column limited to half the available width and a single column on narrow screens.

## 0.7.33 — 2026-12-17
- Redesigned Administrator Security as a read-only admin-changes overview with scan status, filters, approval state, and expandable explanations.

## 0.7.32 — 2026-12-17
- Main uptime response trace is dashed in the foreground.
- Outage labels show downtime and duration and link to the downtime report.
- Added an explicit click-drag zoom hint to the main timeline.

## 0.7.31 — 2026-12-17
- Removed the 1wk and 1mo uptime graph range buttons.

## 0.7.30 — 2026-12-17
- Overview uptime status now explicitly shows Online/Offline with the HTTP status code.
- Main response graphs mark every failed check with a red vertical outage line.

## 0.7.29 — 2026-12-17
- Uptime graphs use a fixed 0–7 second Y scale, dotted average lines, and hourly/daily vertical gridlines.
- Response metrics below the graph are larger.
- LIVE is outlined when the timeline ends now.
- Overview now links its thicker-line mini graph to Uptime Monitor and shows the last hour.

## 0.7.28 — 2026-12-17
- Daily selections now use a full 24-hour timeline.
- Downtime is marked in red with duration labels; the bottom report is a list only, and incident clicks open the detailed report with screenshots.
- Drag zoom is constrained to a minimum 15-minute window.
- 48h and longer period buttons return to the current ending-now timeline.
- Auto-refresh cadence follows the selected period: 2, 5, or 10 minutes.

## 0.7.27 — 2026-12-17
- Enlarged and uncropped the database storage chart with larger labels and legend typography.
- Added a read-only database cleanup prediction graph.
- Collapsed cleanup controls under a Cleanup settings disclosure.

## 0.7.26 — 2026-12-17
- Overview now shows only today's response-time measurements in a compact mini tile within the uptime KPI row.

## 0.7.25 — 2026-12-17
- Uptime report day selector now shows the latest 30 days in one larger, color-coded row.

## 0.7.24 — 2026-12-17
- Uptime main graph now marks downtime with red boundaries and start/stop times.
- Added drag-to-zoom with selected start/end timestamps and timezone-aware day/date labels.
- Added a linked Downtime diagram/report, localized downtime timestamps, and a 12-hour response-time graph on Overview.
- All Overview uptime tiles now link to Uptime Monitor.
- WordPress findings are categorized in collapsible sections.

## 0.7.23 — 2026-12-17

- WordPress review now displays all available read-only checksum, security-measure, startup/uploads, and core-integrity findings from the customer API.

## 0.7.22 — 2026-12-17

- Uptime Monitor now refreshes automatically every 2.5 minutes and provides 15m, 30m, 1h, 3h, 6h, 24h, 48h, 1wk, 1mo and LIVE timeline controls with client-side zooming.

## 0.7.21 — 2026-12-17

- Database storage chart segments and legend rows now interact on hover: the matching category is highlighted, slightly pulled outward, and given a soft shadow while other segments are dimmed.

## 0.7.20 — 2026-12-17

- Database storage chart percentages are rounded to whole values and its labeled callouts stay within the panel boundaries.

## 0.7.19 — 2026-12-17

- Administrator Security now renders bounded pwned-administrator results and recent administrator changes when supplied by the customer API, while retaining safe unavailable states otherwise.

## 0.7.18 — 2026-12-17

- Added a WordPress file review dashboard matching the supplied reference: plugin checksums, security measures, startup/uploads checks, and core integrity.

## 0.7.17 — 2026-12-17

- The storage breakdown now matches the supplied reference more closely: labeled donut callouts, centered total, and detailed rows for online/offline comments, cleanable comments, metadata, plugin data, logs, other data, and cleanable revisions/drafts/trash.

## 0.7.16 — 2026-12-17

- The “How the data is stored” panel now consistently renders its Storage breakdown chart and legend when storage data is nested under the stored database analysis.

## 0.7.15 — 2026-12-17

- Database information now explains the circular storage chart with safe application, scan, size, and row metrics alongside the category legend.

## 0.7.14 — 2026-12-17

- Database storage analysis now shows byte amounts and percentages for pages, posts, comments, settings, cleanable metadata and caches, plugin data, logs and statistics, and other data when supplied by the customer API.

## 0.7.13 — 2026-12-17

- Database page now supports the full safe analysis summary: scan state, indicator counts, checked-row totals, scan duration and estimated cleanup, alongside the circular graphs and cleanup options.
- Database identifiers and other sensitive internals remain excluded; the customer API request is documented for the safe fields.

## 0.7.12 — 2026-12-17

- Database analysis and storage-breakdown circular graphs now appear at the top of the Database page, above scan and cleanup panels.

## 0.7.11 — 2026-12-17

- Database information now includes a circular analysis graph that supports safe storage categories when supplied by the customer API and shows a clear unavailable state otherwise.

## 0.7.10 — 2026-12-17

- Administration Security now has dedicated Pwned administrators and Recent administrator changes panels.
- The current pending-change count remains visible; detail lists stay explicitly unavailable until the customer API exposes them.

## 0.7.9 — 2026-12-17

- Database page now uses a compact dashboard layout with colored severity tiles, a separate cleanup panel, and dedicated database information/storage panels.
- Database information and storage breakdown remain explicitly unavailable until safely exposed by the customer API.

## 0.7.8 — 2026-12-17

- Overview uptime now uses compact colored tiles for the primary period percentages.
- The Overview Malware Scanner widget now keeps only its primary colored tiles and link, removing the larger charts and scanner-status panel.

## 0.7.7 — 2026-12-17

- Malware Scanner is organized into dedicated WordPress core, Startup & plugins, and File scan results sections.
- Startup and plugin review is shown as unavailable until the customer API exposes those read-only fields.

## 0.7.6 — 2026-12-17

- Overview now uses a compact uptime widget with the current status, four uptime periods and a link to the full Uptime Monitor page; the full response-time and incident view remains on Uptime Monitor.
- Clean up the Overview description so it describes the complete summary page instead of the uptime detail page.

## 0.7.5 — 2026-12-17

- Malware Scanner shows each scanner's stored findings before the summary charts, so file paths and statuses are visible immediately when the page opens.

## 0.7.4 — 2026-12-16

- Malware Scanner is a board: open findings, severity ring, and bars for status, folder and scanner. ClamAV is last. Each scanner keeps its file list. Overview shows the same board without the file paths.

## 0.7.3 — 2026-12-16

- Malware Scanner lists the stored findings of each scanner (Malware File Scanner, ClamAV, Maldet, Heuristic Malware Detection): relative path, rule, severity, scan time and status, grouped by the first folder. A missing file list stays "not available". Overview keeps the short counts.

## 0.7.2 — 2026-12-16

- Show the plugin version in the wp-admin menu, on every RootPatrol page heading, and on the dashboard widget.

## 0.7.1 — 2026-12-16

- Remove the Bot Protection page and the Bot Protection card. Navigation is Overview, Uptime Monitor, Malware Scanner, WordPress, Website Reputation, Database scan, Administrator Security and Settings.
- WordPress is its own page and shows the stored core-file comparison. Overview keeps the short integrity counts. Malware Scanner and Database scan no longer repeat that comparison.

## 0.7.0 — 2026-12-15

- Uptime Monitor: the latest screenshot (outage or recovery) is a tile beside the uptime tiles: wider on wide screens, over two rows on mid-width screens and a row of its own on narrow ones. Click it for the large picture.
- Incident screenshots (when RootPatrol takes them: Settings → Uptime monitor → Screenshots), only in the incident graph: it runs from 20 minutes before to 20 minutes after the downtime, and the pictures stand in it as two monitors of the same size (dark bezel, low foot): over the top of the graph, the outage between the extension lines of the dimension and the recovery just after the website came back, so the graph keeps its height. Click a monitor for the large picture. Pictures come through this site (admin-ajax, the same capability and nonce as the report), only for this website.
- Click a picture for the large version; click it again for the actual size, so error text on the page can be read. The measured error, the incident time and the time the picture was taken are shown with it. When the website returned no page, a card with the measured error takes the picture's place; an earlier picture is only ever shown as "Before the outage". Simulated pictures are marked as such.
- Response-time graph: the downtime of each incident is a subtle band behind the line, and the line keeps a gap where successful checks are missing.
- Incident report: the Recorded downtime graph is gone; the line with the number of incidents and the recorded downtime stays.

## 0.6.0 — 2026-12-15

- Uptime Monitor detail: four period tiles (24 hours, 7 days, 30 days, 90 days) with the uptime to three decimals and the checks or measured days, each in its own colour, in one row on wide screens and two or one column on narrow ones. The dashboard widget keeps the compact line.
- Response time: one teal line with a light fill on a linear axis that starts at 0 and runs to at least 5 seconds; the top is the highest successful check plus 10%, rounded to a readable value. The original checks are drawn; when the width needs aggregation, each interval keeps its highest successful check at its real time. Failed checks and timeouts stay out of the line and the scale. Gaps stay visible. The speed colours, zones and their legend are gone.
- Availability strip under the graph on the same time axis: a teal line while checks succeed, a dark diamond per failed check (time and HTTP status or error in the tooltip) and recorded incidents as intervals that open the incident report.
- Light and dark: the colours follow the background the plugin is shown on.
- The stylesheet and script are versioned with their file date as well, so a corrected file reaches the browser at once.

## 0.5.0 — 2026-12-15

- Website Reputation: when the status is not clean, every flagging vendor gets its own block with its verdict, review state, a Request a review link (the vendor's form, pre-filled where the form allows it, or a ready e-mail), the advice and what the form needs (CAPTCHA, account, alert ID), and a copy button. The vendor knowledge comes from RootPatrol (vendors.json, the shared reputation core); the plugin keeps no copy. Only this website is shown.

## 0.4.7 — 2026-12-15

- Incident graph: status codes at the left or right edge stay inside the graph.

## 0.4.6 — 2026-12-15

- Response-time graph: smooth curve (weighted average, monotone curve), fixed y-scale 0–7000 ms, coloured by speed; failed checks shown as red dots with their HTTP status.
- Incident graph (latest incident on the page, and in the incident report popup): response times from one hour before to one hour after the downtime in green, the downtime in red with the HTTP status of each failed check, and a dimension line above it with the length of the downtime (live while ongoing). The x-axis follows the incident, up to 12 months. Days outside the loaded period are fetched from RootPatrol (at most 4 days).

## 0.4.4 — 2026-12-14

- Add a recorded downtime line graph (daily, hourly with the calendar picker), keeping missing observations as gaps. Color response lines teal up to 300 ms, amber up to 1000 ms and red above 1000 ms; show a legend and red incident shading. Keep the existing incident detail/zoom and day blocks.

## 0.4.3 — 2026-12-14

- Each day is a green or red block you can browse. A day with a failed check is red. Days with no measurements are grey.
- An incident report emphasizes the downtime. Its graph shows that outage with one hour on either side: downtime is red, the surrounding time is green, and the checks during the downtime list their status.

## 0.4.2 — 2026-12-14

- Each uptime incident is a report you can open. The report shows the short day name, the cause, and the time it started and recovered.

## 0.4.1 — 2026-12-14

- Distinguish unavailable API, revoked/changed authorization, disabled access, rate limiting and backend failures with sanitized messages and request references. Explain when no measurements have been collected. No change to capabilities, nonces, TLS or domain binding.

## 0.4.0 — 2026-12-14

- Expand Website Reputation with engine-result distribution, vendor warnings, review/confirmation timestamps and 90-day event history. Show active reputation warnings on Overview. Remain read-only and use existing RootPatrol scans.

## 0.3.0 — 2026-12-14

- Compact monitor layout informed by the existing RootPatrol monitor and public Uptime Kuma, UptimeRobot and Better Stack interface references.
- Add a native calendar picker and previous/next-day controls for actual retained per-check data, with a Last 24 hours reset.
- Keep one response graph, inline statistics and an incident report; move SSL, methodology and recent checks behind Monitor details.
- Preserve capability/nonce checks and website isolation for every selected day; no additional monitoring jobs.

## 0.2.0 — 2026-12-14

- Put expanded uptime information first on Overview and Uptime Monitor.
- Select 24 hours, 7, 30 or 90 days; show measurements, failed checks, coverage, recorded downtime and longest incident.
- Add response chart axes, tooltips, gaps for timeouts, daily-average views and 24-hour average/minimum/p95/maximum.
- Inspect 90 calendar days through the timeline or day selector, detailed incident causes/durations and the latest 50 individual checks.
- Show cached SSL validity, expiry, hostname match, stale-cache warnings and remaining days.
- Add refresh/retry controls, mobile chart layout and Dutch gettext translations. No additional monitoring or scanner jobs.

## 0.1.0 — 2026-12-14

- Initial independent read-only pilot: native WordPress dashboard widget and security/uptime screens.
- Website-bound server authentication, WordPress capability/nonces and TLS verification; no scans, monitoring jobs or customer write operations.
- Multisite disabled pending installation-level authorization work.
