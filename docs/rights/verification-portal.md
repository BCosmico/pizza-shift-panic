# Rights verification: CrazyGames and title (C7 input)

Review date: 2026-12-15. Research only, not legal advice, not trademark clearance.

## 1. CrazyGames terms and requirements

Most developer-portal pages (`developer.crazygames.com/requirements/*`, `/sdk/*`, `/faq/`) returned only the page title to the fetch tool, so their body text is **UNVERIFIED**. The developer terms PDF was binary and could not be read.

- Requirements, technical limits, build size, iframe, fullscreen, loading time, audio autoplay: **UNVERIFIED**. Pages: https://developer.crazygames.com/requirements/technical/ and https://developer.crazygames.com/requirements/intro/
- Ads (own ads, third-party ad scripts, midgame and rewarded rules, SDK requirement): **UNVERIFIED**. https://developer.crazygames.com/requirements/ads/ and https://developer.crazygames.com/sdk/intro/
- Data and localStorage: **UNVERIFIED**. https://developer.crazygames.com/sdk/data/
- AI-generated content: **no CrazyGames rule found**. A secondary source (Playgama) says CrazyGames documents no specific AI rule: https://playgama.com/blog/business-faqs/what-is-the-crazygames-policy-on-publishing-ai-generated-gam/ (secondary, unverified against CrazyGames).
- Developer terms (2025 version, via search snippet): the grant is "non-exclusive, but the Developer may choose to make the Game(s) exclusively available to the Publisher, in which case Developer will be entitled to a higher compensation." Source: https://files.crazygames.com/documents/developer_terms_20250818.pdf (snippet only). In-game purchases: "only upon approval of Publisher." IP warranty and revenue-share figure: **UNVERIFIED**.
- Earlier terms (2024 snippet) say no ownership transfer and that the publisher may use the game for promotion. Source: https://files.crazygames.com/documents/developer_terms_20240802.pdf (snippet only).

## 2. Conflicts with LICENSE, [the advertising plan](../../plans/003-advertising.md) and portal.md

- **Committed LICENSE has no portal grant.** `git show HEAD:LICENSE` contains no "portal" or "CrazyGames" text. The working-tree LICENSE (uncommitted, `M`) adds "Portal distribution: BCosmico grants permission to host and distribute the unmodified, officially published build ... on web game portals, including CrazyGames." inventory.md flag 1 says the notice grants no portal right. That is true of HEAD only. Commit the LICENSE change deliberately, or the flag stays open.
- **Scope of the grant.** It covers the "unmodified, officially published build." An SDK-integrated build (C7 adapter, gameplay start/stop hooks, portal fullscreen changes per portal.md) is a modified build. It needs a fresh decision or a LICENSE amendment.
- **Ads.** LICENSE allows ads "as the platform requires." [the advertising plan](../../plans/003-advertising.md) plans its own rewarded tip boost and a `results-interstitial` (later decided: rewarded only, flag off). If CrazyGames requires its SDK for ads, the custom ad hooks must route through it, and third-party scripts are **UNVERIFIED** as to whether they are allowed.
- **Third-party materials.** Freesound CC0 (repo claim, not checked), ACE-Step music and Comfy-generated art with unverified output terms (inventory.md flags 3 and 4). The developer IP warranty may require these to be cleared first.

## 3. Title availability (search only, not clearance)

- **"Pizza Panic" (word mark):** Justia lists PIZZA PANIC, serial 74209255, as "Abandoned - No Statement Of Use Filed," status date 1993: https://trademark.justia.com/742/09/pizza-panic-74209255.html
- **Existing products:** "Pizza Panic!" 1-4 player co-op cooking game (Discord and VG Times: https://discord.com/game/pizza-panic-1482214567260983429, https://vgtimes.com/games/pizza-panic/); classic Mac platformer "Pizza Panic" (https://retro-replay.com/db/macintosh/pizza-panic).
- **"Pizza Panic Shift":** no hits found.
- **Not checked:** USPTO TESS/Trademark Search, EUIPO, Steam, itch.io, CrazyGames catalogue. Pages were not fetched.
- **Confidence:** high that similarly named games exist, so the name is crowded. Low on whether any live trademark covers "Pizza Panic" for games. Recommend a USPTO and EUIPO search by counsel before submission.

## Open items

1. Fetch the CrazyGames developer pages in a browser, or get the terms PDF text, to verify all UNVERIFIED items.
2. Decide whether the LICENSE portal grant is committed, and whether it covers the SDK-integrated build.
3. Run a formal trademark search on the title.
