# StoryBloom Project Guidelines

## Local checks

Run `npm run typecheck` for app changes and `npm run typecheck:convex` for Convex changes. Each project keeps its own incremental TypeScript state under `.next/cache`. The app check generates Next route types, including on a fresh checkout.

Run `npm run check` for both type checks, tests and lint. Delete `.next/cache/check-*.tsbuildinfo` to force a cold type check.

## Browser Automation

Use `agent-browser` for web automation. Run `agent-browser --help` for all commands.

Core workflow:
1. `agent-browser open <url>` - Navigate to page
2. `agent-browser snapshot -i` - Get interactive elements with refs (@e1, @e2)
3. `agent-browser click @e1` / `fill @e2 "text"` - Interact using refs
4. Re-snapshot after page changes
