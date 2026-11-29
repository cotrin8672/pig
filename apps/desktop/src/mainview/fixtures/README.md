# UI reference outputs

These are immutable outputs captured from the pre-migration libraries / independent
checkout at `5954d5fe5594fc7c1d1d87c4537f29d1cf2fbcb0`, not another runtime.
No React code or dependency is needed to run the tests.

- Provider icons: all 30 icons at 14px and 24px.
- Markdown: every existing parser sample and all five original browser samples.
- Answer blocks: every original prefix, append and edit sample.
- Notifications: 18 states at each of three viewports, plus all 18 race states.
  The independent reference included the approved picker motion/inert changes
  (temporary overlay SHA-256 `ca68aa7e81c98908203ba105463044e2dc8a3bf616ea7b0b6d5ad59261424128`).
  Browser date rendering is pinned to `Asia/Tokyo`.
  Notification JSON is stored as gzip to avoid hundreds of thousands of repeated
  DOM snapshot lines; decompression preserves all states and pixels verbatim.

Do not regenerate these from the current implementation to make a failing test pass.
Appearance and user-observable behavior are the contract, not renderer markers,
attribute order or identical framework internals. Performance comparison is a
separate task; the original checkout remains available from Git.
