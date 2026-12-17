# RootPatrol Connect for WordPress

Public source repository for the read-only RootPatrol Connect WordPress plugin.

## Contents

- `rootpatrol-connect/` - plugin source
- `tests/` - fixture leak checks and renderer checks

The plugin communicates only with the configured RootPatrol customer API. Credentials remain server-side in the WordPress option and are never exposed to the browser.

## Tests

```text
node tests/check_no_leaks.cjs
node tests/render_views.cjs
```

The customer API and the RootPatrol Plesk extension are maintained separately and are not part of this repository.
