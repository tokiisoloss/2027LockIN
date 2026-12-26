# Release status

GitHub contains the OpenCode version of Lock In with its updated chat, friends, training, meals, account recovery, and notification features. The responsive layout fixes cover narrow habit counters, conversation controls, inbox scrolling, and long messages.

Hosted registration requires the private squad signup code. Delegated account controls require explicit account IDs. The database upgrade preserves existing squad IDs and stops if it finds multiple squads.

The production build, local PostgreSQL upgrade from the older schema, gated registration, chat, avatar access, and Chromium layout checks at four viewport widths passed. Live rollout and physical notification delivery need verification in Vercel and on a phone.
