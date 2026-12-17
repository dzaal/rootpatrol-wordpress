# RootPatrol Connect 0.7.5

Independent WordPress plugin by Microscience. GPL-2.0-or-later. No Imunify code or assets.

Read-only pilot for displaying the current website's existing RootPatrol uptime and security summaries. Includes a dashboard widget and Overview, Uptime Monitor, Malware Scanner, WordPress, Website Reputation, Database scan, Administrator Security and Settings screens. Bot Protection is not shown. No malware scanning, uptime measurements, public REST route or scheduled jobs run in WordPress. Summaries are limited; reviewed cleanup and management actions are not implemented or granted in this version. Multisite is refused explicitly.

A hosting administrator provisions `rootpatrol_connect_connection` as a non-autoloaded WordPress option with the exact HTTPS endpoint, a website-bound revocable token and canonical `website_url`. No connection credentials are printed by the UI. Administrator Plesk credentials/API keys are never stored. API calls are PHP-side, certificate verification enabled, redirects disabled, bounded in size/time and only after manage_options + nonce checks. Changing the website URL invalidates local use of this binding.

Installation: install the independently built rootpatrol-connect.zip and activate as the subscription system user. The server-side customer-interface service must be deployed and its global WordPress switch plus this website's binding enabled. All other websites remain disabled. A ZIP install alone does not provision access. Uninstall deletes only the plugin's own connection option; revoke the server credential when removing an installation.

Distribution: `bash wordpress/build-connect.sh` from the RootPatrol source root creates `wordpress/dist/rootpatrol-connect-0.4.1.zip` and `rootpatrol-connect.zip`. Plugin updates are separately packaged; no public update source is configured in this pilot.


Uptime detail in 0.2.0: the Overview and Uptime Monitor show selectable 24h/7d/30d/90d statistics. The last 24 hours use retained individual checks; long periods use the existing daily totals including today. Missing days are grey, and coverage is displayed without assuming missing checks succeeded. Daily response averages are explicitly distinguished from individual measurements. Incident durations are sampled estimates bounded by recorded checks. A timeout is a gap in the response chart, not a zero-millisecond answer. Last successful check is derived from the retained last 24 hours. SSL data remains cache-only. The server's reporting timezone is shown and used for timestamps.

Dutch translations are shipped as a WordPress gettext catalog under languages/. Rebuild the MO file with `msgfmt --check languages/rootpatrol-connect-nl_NL.po -o languages/rootpatrol-connect-nl_NL.mo` inside this plugin directory. Other locales fall back to English.


Compact interface in 0.4.4: the main view is a short status/uptime row, a green and red day bar, a native date picker, one response graph with inline statistics, and an incident report you can open. Each report shows the short day name, the cause, and when the incident started and recovered, plus a zoom of the downtime with one hour on either side. Downtime is red and the surrounding time is green. Pick a retained calendar day to view its actual existing measurements, or reset to the last 24 hours. The incident report follows the selected day, or covers the last 30 days by default. The date range is supplied by the server; dates never select or authorize a website. Extra SSL information, methodology and recent individual checks are collapsed under Monitor details.
