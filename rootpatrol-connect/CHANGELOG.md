# Changes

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
