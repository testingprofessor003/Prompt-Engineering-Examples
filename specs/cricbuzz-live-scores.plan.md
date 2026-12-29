# Cricbuzz Live Scores - Test Plan (Gherkin-ready)

## Application Overview

Feature: Cricbuzz Live Scores section (https://www.cricbuzz.com/cricket-match/live-scores)

The plan is based on the live site as explored on 2026-12-21.

Observed structure:
- Global header nav link "Live Scores" points to /cricket-match/live-scores. A header "MATCHES" ticker has an "ALL" dropdown with buttons All / Live Now / Today.
- Sub-nav (navigation, main): Current Matches | Current & Future Series | Matches By Day | Teams | Series Archive.
- H1 "Live Cricket Score". The accessibility snapshot shows it in lowercase, so assert it case-insensitively.
- Match-state tabs (navigation links): Live (/cricket-match/live-scores), Recent (/cricket-match/live-scores/recent-matches), Upcoming (/cricket-match/live-scores/upcoming-matches).
- Category chips (div elements with no ARIA state): All | International | League | Domestic | Women. The active chip carries the class "bg-cbGrnCyn". Filtering is client-side and the URL does not change.
- Series group headers are links to /cricket-series/{id}/{slug}/matches, rendered in uppercase.
- Each match card is a link to /live-cricket-scores/{matchId}/{slug}. It contains:
  - "{match desc} • {city}, {venue}"
  - team flag images and team names
  - scores in the format R-W (overs), e.g. 152-7 (20). Tests use "&" and "d", e.g. 446 & 189-6 d.
  - a status line, e.g. "X won by N runs/wkts", "Match drawn" or "X opt to bowl"
- Card action links on Live and Recent: Live Score | Scorecard | Full Commentary | News. On Upcoming: Match Facts | News plus a start time in "local / GMT / LOCAL" format.
- Match detail page:
  - title "Cricket commentary | ..."
  - H1 "{Team A} vs {Team B}, {desc}, {series} - Commentary"
  - Series / Venue / Date & Time line
  - tabs: Info, Live, Scorecard, Squads, Points Table, Overs, Graphs, Highlights, Full Commentary, News
  - score format "THAI 152/7(20)"; in-progress matches also show CRR and batter/bowler tables.
- Right rail: FEATURED VIDEOS (More Videos) and LATEST NEWS (More News).

Observations that shape these tests:
1. The Live tab mixes in-progress matches with today's completed results: 23 cards, only one in progress. So the tests do not assert "live only".
2. No auto-refresh or polling was seen within 25 seconds.
3. Team order and score format can differ between the card and the detail page. Compare team names as a set and normalise "-" to "/" and whitespace.
4. An invalid match ID returns a soft fallback (generic page, no 404). An invalid live-scores sub-path redirects to /cricket-match/live-scores.
5. Category counts add up: Intl 1 + League 1 + Domestic 21 + Women 0 = All 23. Women showed "No Matches Available".
6. At 390px wide there is no horizontal overflow.

Rules for all scenarios:
- Every scenario starts from a fresh browser context: no cookies, no login, desktop 1280x720 unless stated.
- Every scenario is independent.
- Never hard-code match or team names. Choose cards at runtime: the first card, or the first card matching a state.
- Steps use Given/When/Then wording so they map to reusable Gherkin step definitions.

Tags: @happy @negative @edge @regression @e2e @equivalence @smoke

## Test Scenarios

### 1. Feature: Live Scores - Page Load and Navigation

**Seed:** `seed.spec.ts`

#### 1.1. TC01 @smoke @happy - Navigate to Live Scores from homepage header nav

**File:** `tests/live-scores/navigation/nav-from-homepage.spec.ts`

**Steps:**
  1. Given I am a guest user with a fresh browser session
    - expect: No cookies or session state exist
  2. When I open the Cricbuzz homepage "https://www.cricbuzz.com"
    - expect: The homepage loads and the page title contains "Cricbuzz"
  3. And I click the "Live Scores" link in the global header navigation
    - expect: The URL is "https://www.cricbuzz.com/cricket-match/live-scores"
  4. Then I should see the Live Scores page
    - expect: The page title contains "Live Cricket Score" (case-insensitive; do not assert the season text such as "IPL 2026")
    - expect: The H1 heading matches /live cricket score/i
    - expect: The tabs "Live", "Recent" and "Upcoming" are visible
    - expect: Pass criterion: all of the above hold
    - expect: Fail criterion: a 404/5xx response, a missing H1 or missing tabs
    - expect: Product Team Review: confirm that the season keyword in the title is intended to change each season

#### 1.2. TC02 @smoke @happy - Direct URL load of Live Scores page

**File:** `tests/live-scores/navigation/direct-url-load.spec.ts`

**Steps:**
  1. Given I am a guest user with a fresh browser session
    - expect: Clean state
  2. When I navigate directly to "https://www.cricbuzz.com/cricket-match/live-scores"
    - expect: The HTTP response status is 200
  3. Then the Live Scores page should render its key regions
    - expect: The H1 matches /live cricket score/i
    - expect: The sub-nav shows "Current Matches", "Current & Future Series", "Matches By Day", "Teams" and "Series Archive"
    - expect: The category chips "All", "International", "League", "Domestic" and "Women" are visible
    - expect: At least one series header link (href matching /cricket-series/.*/matches) OR the text "No Matches Available" is visible
    - expect: No uncaught page error blocks rendering
    - expect: Product Team Review: decide the acceptable console-error budget (7 console errors were seen on the homepage)

#### 1.3. TC03 @happy - Navigate to Live Scores via header MATCHES ticker link

**File:** `tests/live-scores/navigation/matches-ticker-link.spec.ts`

**Steps:**
  1. Given I am on the Cricbuzz homepage with a fresh session
    - expect: The header ticker "MATCHES" is visible with match chips such as "XXX vs YYY - status"
  2. When I click the "MATCHES" link in the header ticker
    - expect: The URL becomes /cricket-match/live-scores
  3. Then the Live tab content is shown
    - expect: The H1 matches /live cricket score/i
    - expect: The "Live" tab is the current tab

#### 1.4. TC04 @regression - Sub-navigation links from Live Scores reach the correct pages

**File:** `tests/live-scores/navigation/sub-nav-links.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The sub-nav is visible
  2. When I click "Current & Future Series"
    - expect: The URL contains "/cricket-schedule/series/all"
  3. And I navigate back and click "Matches By Day"
    - expect: The URL contains "/cricket-schedule/upcoming-series/international"
  4. And I navigate back and click "Teams"
    - expect: The URL contains "/cricket-team"
  5. And I navigate back and click "Series Archive"
    - expect: The URL contains "/cricket-scorecard-archives"
  6. Then each browser Back action returns to Live Scores
    - expect: After each Back, the URL is /cricket-match/live-scores and the H1 is visible

#### 1.5. TC05 @regression - Browser back/forward between Live, Recent and Upcoming tabs

**File:** `tests/live-scores/navigation/back-forward.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The Live tab is shown
  2. When I click the "Recent" tab and then the "Upcoming" tab
    - expect: The URL is first /recent-matches and then /upcoming-matches
  3. And I press browser Back twice
    - expect: The URL is first /recent-matches and then /cricket-match/live-scores
  4. And I press browser Forward once
    - expect: The URL is /recent-matches and Recent cards are rendered

### 2. Feature: Live Scores - Match State Tabs (Live / Recent / Upcoming)

**Seed:** `seed.spec.ts`

#### 2.1. TC06 @happy - Switch to Recent tab

**File:** `tests/live-scores/tabs/recent-tab.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The Live tab content is shown
  2. When I click the "Recent" tab link
    - expect: The URL is "/cricket-match/live-scores/recent-matches"
    - expect: The page title contains "Recent Cricket Results"
  3. Then every visible match card shows a completed result
    - expect: Each card shows two team names with a score for both teams
    - expect: Each card has a status line matching /won by|Match drawn|Match tied|No result|abandoned/i
    - expect: Each card shows the links "Live Score", "Scorecard", "Full Commentary" and "News"
    - expect: Fail criterion: any card has no score or shows only a future start time

#### 2.2. TC07 @happy - Switch to Upcoming tab

**File:** `tests/live-scores/tabs/upcoming-tab.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The Live tab content is shown
  2. When I click the "Upcoming" tab link
    - expect: The URL is "/cricket-match/live-scores/upcoming-matches"
    - expect: The page title contains "Cricket Schedule"
  3. Then every visible match card represents a future match
    - expect: Each card shows two team names and NO score in the pattern /\d+-\d+ \(/
    - expect: Each card shows a start time with a "(GMT)" and "(LOCAL)" representation, e.g. "Tomorrow 7:00 PM / 1:30 PM (GMT) / 7:00 PM (LOCAL)"
    - expect: Card action links are "Match Facts" and "News"; no "Scorecard" link is present
    - expect: Product Team Review: confirm that Upcoming should show only "Match Facts" and "News" links

#### 2.3. TC08 @regression - Return to Live tab from Recent restores the Live list

**File:** `tests/live-scores/tabs/return-to-live.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" and I record the count of visible match cards as N
    - expect: N is 0 or more
  2. When I click "Recent" and then click "Live"
    - expect: The URL is /cricket-match/live-scores
  3. Then the Live list is restored
    - expect: The visible match card count equals N (allow a difference of 1 if a match changed state during the run)
    - expect: The "All" category chip is active (has class bg-cbGrnCyn)

#### 2.4. TC09 @equivalence - Live tab cards fall into allowed match-state partitions

**File:** `tests/live-scores/tabs/live-tab-state-partitions.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: Cards are rendered, or "No Matches Available" is shown
  2. When I classify each visible card by its status line
    - expect: In-progress partition: the status matches /opt to (bat|bowl)|need|trail|lead|require|Day \d|Stumps|Innings Break|CRR/i, or a score has incomplete overs
    - expect: Result partition: /won by|drawn|tied|No result/i
    - expect: Upcoming-only partition: a start time with (GMT) and no score
  3. Then no Live tab card belongs to the upcoming-only partition
    - expect: Every card is either in-progress or a result from the current match window
    - expect: Fail criterion: a card that only shows a future start time appears under Live
    - expect: Product Team Review: completed results (most of the 23 cards on 2026-12-21) appear under the "Live" tab. Confirm this is intended, or decide whether Live should show in-progress matches only.

#### 2.5. TC10 @negative - Invalid sub-path under live-scores redirects to Live tab

**File:** `tests/live-scores/tabs/invalid-subpath.spec.ts`

**Steps:**
  1. Given I am a guest user with a fresh session
    - expect: Clean state
  2. When I navigate to "https://www.cricbuzz.com/cricket-match/live-scores/abc-invalid"
    - expect: No unhandled server error page is shown
  3. Then I am redirected to the Live Scores page
    - expect: The final URL is "https://www.cricbuzz.com/cricket-match/live-scores"
    - expect: The H1 matches /live cricket score/i
    - expect: Product Team Review: decide whether a silent redirect or a 404 is preferred for SEO

### 3. Feature: Live Scores - Category Filter Chips

**Seed:** `seed.spec.ts`

#### 3.1. TC11 @happy - Default chip is All and is visually active

**File:** `tests/live-scores/filters/default-all-chip.spec.ts`

**Steps:**
  1. Given I navigate to "/cricket-match/live-scores" with a fresh session
    - expect: The category chips are visible
  2. Then the "All" chip is the active chip
    - expect: The "All" chip element has class "bg-cbGrnCyn"
    - expect: The "International", "League", "Domestic" and "Women" chips do NOT have class "bg-cbGrnCyn"

#### 3.2. TC12 @happy @equivalence - Filter by each category (International, League, Domestic, Women)

**File:** `tests/live-scores/filters/filter-each-category.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The "All" chip is active
  2. When I click the "<category>" chip (Examples: International | League | Domestic | Women)
    - expect: The clicked chip gains class "bg-cbGrnCyn" and the previously active chip loses it
    - expect: The URL stays "/cricket-match/live-scores" (client-side filter)
  3. Then only series belonging to <category> are listed
    - expect: The visible series headers are a subset of the headers shown under "All"
    - expect: For International: the series headers match the INTERNATIONAL group of the header ALL dropdown
    - expect: For Women: the series or team names contain "Women", OR the text "No Matches Available" is shown
    - expect: Each visible card still shows teams, venue line and status

#### 3.3. TC13 @regression - Category counts add up to All (partition check)

**File:** `tests/live-scores/filters/category-partition-sum.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The "All" chip is active
  2. When I record the visible card count and series header set for All, International, League, Domestic and Women by clicking each chip in turn
    - expect: Each count is 0 or more
  3. Then the category partitions add up to All
    - expect: count(International) + count(League) + count(Domestic) + count(Women) == count(All). The baseline on 2026-12-21 was 1 + 1 + 21 + 0 = 23.
    - expect: No series header appears under more than one category
    - expect: Every series header under All appears in exactly one category
    - expect: Fail criterion: a missing, duplicated or orphaned match

#### 3.4. TC14 @edge - Empty category shows 'No Matches Available'

**File:** `tests/live-scores/filters/empty-category.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The chips are visible
  2. When I click a category chip that has zero matches (determine at runtime; on 2026-12-21 this was "Women")
    - expect: The chip becomes active
  3. Then an empty-state message is displayed
    - expect: The text "No Matches Available" is visible
    - expect: No match cards or series headers are visible
    - expect: The tabs and the other chips remain usable; clicking "All" restores the cards
    - expect: If no category is empty at run time, mark the test as skipped (not failed)

#### 3.5. TC15 @regression - Category filters work on Recent and Upcoming tabs

**File:** `tests/live-scores/filters/filters-on-other-tabs.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores/recent-matches" with a fresh session
    - expect: The chips All | International | League | Domestic | Women are visible
  2. When I click "Domestic"
    - expect: Only domestic series headers are shown, and the URL is unchanged
  3. And I navigate to "/cricket-match/live-scores/upcoming-matches" and click "International"
    - expect: Only international upcoming series are shown, or "No Matches Available"
  4. Then the active-chip state resets per page load
    - expect: On fresh navigation to each tab, "All" is active by default
    - expect: Product Team Review: decide whether the chip selection should persist across tabs

#### 3.6. TC16 @edge - Rapid repeated chip toggling keeps list stable

**File:** `tests/live-scores/filters/rapid-toggle.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" and I record the All count as N
    - expect: N is 0 or more
  2. When I click International, League, Domestic, Women and All in quick succession, three times
    - expect: No console errors are thrown by the click handlers
  3. Then the final state matches All
    - expect: The "All" chip is active and the visible card count equals N
    - expect: No duplicated cards (unique match IDs from the hrefs equal the card count)

### 4. Feature: Live Scores - Match Card Content

**Seed:** `seed.spec.ts`

#### 4.1. TC17 @happy - Match card shows required fields

**File:** `tests/live-scores/cards/card-fields.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: At least one card exists (otherwise skip; this is covered by TC14 and TC28)
  2. When I inspect every visible match card
    - expect: The card is a link with href matching /^\/live-cricket-scores\/\d+\/[a-z0-9-]+$/
  3. Then each card contains the required fields
    - expect: A description line in the format "<match desc> • <city>, <venue>"
    - expect: Two team rows, each with a flag image (img alt = team slug) and a team name
    - expect: At least one score in the format /\d+(-\d+)?( d)? \(\d+(\.\d)?\)/ or a Test format with "&", unless the match has not started
    - expect: A non-empty status line
    - expect: Action links "Live Score", "Scorecard", "Full Commentary" and "News" that share the card's match ID

#### 4.2. TC18 @regression - Matches are grouped under series headers

**File:** `tests/live-scores/cards/series-grouping.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: Series headers are visible
  2. When I inspect each series header and the cards beneath it
    - expect: Each header is a link to /cricket-series/{id}/{slug}/matches
  3. Then the grouping is consistent
    - expect: Each series group contains one or more cards
    - expect: Each card's slug ends with the series slug (e.g. a card slug ending "-big-bash-league-2026-27" sits under "Big Bash League 2026-27")
    - expect: No series header is repeated

#### 4.3. TC19 @equivalence - Score format partitions by match format

**File:** `tests/live-scores/cards/score-format-partitions.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores/recent-matches" with a fresh session
    - expect: Many cards are listed (about 164 on 2026-12-21)
  2. When I pick one card from each available format partition: Test/first-class (desc contains "Test"), ODI/List-A (50 overs), T20 (20 overs) and short-format (10 overs or fewer, e.g. softball)
    - expect: At least two partitions are available
  3. Then the score text conforms to the format
    - expect: Test: scores may show two innings joined with "&" and a declaration marker "d" (e.g. "446 & 189-6 d")
    - expect: ODI: overs are 50 or fewer
    - expect: T20: overs are 20 or fewer
    - expect: Short format: overs are 10 or fewer
    - expect: All out: score shows runs without wickets (e.g. "214 (45)")
    - expect: The overs decimal part is between 0 and 5

#### 4.4. TC20 @equivalence - Status line partitions are rendered correctly

**File:** `tests/live-scores/cards/status-partitions.spec.ts`

**Steps:**
  1. Given I am on the Live tab and then the Recent tab with a fresh session
    - expect: Cards are rendered
  2. When I collect the status lines across cards
    - expect: Each status line is non-empty
  3. Then each status line matches exactly one known partition
    - expect: Won by runs: /won by \d+ runs?/
    - expect: Won by wickets: /won by \d+ wkts?/
    - expect: Drawn: /Match drawn/
    - expect: In progress: /opt to (bat|bowl)|need \d+|lead by|trail by/
    - expect: Fail criterion: an unrecognised status, logged for review
    - expect: Product Team Review: share the complete list of status strings (tied, no result, abandoned, DLS)

#### 4.5. TC21 @regression - Winning team score consistency on result cards

**File:** `tests/live-scores/cards/result-consistency.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores/recent-matches" with a fresh session
    - expect: Result cards are listed
  2. When I select non-Test result cards whose status is "<Team> won by N runs" or "<Team> won by N wkts"
    - expect: The team in the status is one of the two teams on the card
  3. Then the numbers are consistent
    - expect: Won by N runs: the winner's runs minus the loser's runs equals N (skip if DLS is mentioned)
    - expect: Won by N wkts: the winner batted second, its runs are greater than the opponent's, and 10 minus the winner's wickets equals N
    - expect: Product Team Review: decide how DLS or softball variants should be handled

### 5. Feature: Live Scores - Match Detail Navigation (E2E)

**Seed:** `seed.spec.ts`

#### 5.1. TC22 @e2e @smoke - Click a match card opens the match commentary page with matching data

**File:** `tests/live-scores/detail/card-to-detail.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: At least one card exists (otherwise use the Recent tab)
  2. When I record the first card's match ID (from its href), team names, score and status, and then click the card
    - expect: The URL is /live-cricket-scores/{matchId}/{slug} with the same match ID
  3. Then the detail page shows the same match
    - expect: The page title starts with "Cricket commentary |"
    - expect: The H1 matches "<Team> vs <Team>, ... - Commentary". Compare team names as an unordered set, because the detail page may reverse the order.
    - expect: The "Series:", "Venue:" and "Date & Time:" line is visible, and the venue matches the card
    - expect: After normalising "-" to "/" and removing spaces, the card score (e.g. "152-7 (20)") matches the detail score (e.g. "152/7(20)") for each team. For in-progress matches, the detail score may be ahead.
    - expect: The result or status text is equal for completed matches
    - expect: Product Team Review: should team order be consistent between the card and the detail H1? (Order was reversed on one match on 2026-12-21.)

#### 5.2. TC23 @e2e - Card action links (Live Score, Scorecard, Full Commentary, News) open the correct pages

**File:** `tests/live-scores/detail/card-action-links.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores/recent-matches" with a fresh session and I record the first card's match ID
    - expect: The card's action links are visible
  2. When I click "Scorecard"
    - expect: The URL is /live-cricket-scorecard/{matchId}/...
    - expect: The H1 ends with "- Scorecard"
    - expect: The batting table headers "Batter R B 4s 6s SR" are visible for each innings
  3. And I go back and click "Full Commentary"
    - expect: The URL is /live-cricket-full-commentary/{matchId}/...
  4. And I go back and click "News"
    - expect: The URL is /cricket-match-news/{matchId}/...
  5. And I go back and click "Live Score"
    - expect: The URL is /live-cricket-scores/{matchId}/... and the H1 ends with "- Commentary"

#### 5.3. TC24 @regression - Match detail page tabs are present and route correctly

**File:** `tests/live-scores/detail/detail-tabs.spec.ts`

**Steps:**
  1. Given I opened the first match card from the Live Scores page with a fresh session
    - expect: The detail page is loaded
  2. When I inspect the detail tab bar
    - expect: The tabs Info, Live, Scorecard, Squads, Points Table, Overs, Graphs, Highlights, Full Commentary and News are visible. Points Table may be absent for bilateral series, so log it rather than fail.
  3. Then each tab link targets the same match ID
    - expect: Info goes to /cricket-match-facts/{id}; Scorecard to /live-cricket-scorecard/{id}; Squads to /cricket-match-squads/{id}; Overs to /live-cricket-over-by-over/{id}; Graphs to /live-cricket-graphs/{id}; Highlights to /cricket-match-highlights/{id}; Full Commentary to /live-cricket-full-commentary/{id}; News to /cricket-match-news/{id}
    - expect: Points Table goes to /cricket-series/{seriesId}/.../points-table

#### 5.4. TC25 @e2e - In-progress match detail shows live context

**File:** `tests/live-scores/detail/in-progress-detail.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: Find the first card in the in-progress partition (see TC09). If none exists, skip with the reason "no live match".
  2. When I click that card
    - expect: The detail page opens
  3. Then live-only widgets are shown
    - expect: The score shows the current run rate in the format "CRR:<number>"
    - expect: The batter table has the headers "Batter R B 4s 6s SR", and the current striker is marked with "*"
    - expect: The bowler table has the headers "Bowler O M R W ECO"
    - expect: "Key Stats" shows Partnership and Last Wkt

#### 5.5. TC26 @e2e - Series header link opens series matches page

**File:** `tests/live-scores/detail/series-link.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: Series headers are visible
  2. When I click the first series header
    - expect: The URL matches /cricket-series/{id}/{slug}/matches
  3. Then the series matches page lists the match seen on Live Scores
    - expect: At least one match link on the series page has the same match ID as a card under that header

### 6. Feature: Live Scores - Data Freshness, Edge Cases and Negative Paths

**Seed:** `seed.spec.ts`

#### 6.1. TC27 @regression - In-progress score does not regress after reload

**File:** `tests/live-scores/edge/score-freshness.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with an in-progress card (skip if none)
    - expect: I record the card's runs, wickets and overs
  2. When I wait 60 seconds and reload the page
    - expect: The same match ID card is still present, either on Live or moved to a result state
  3. Then the score is monotonic
    - expect: New overs are greater than or equal to the recorded overs, and new runs are greater than or equal to the recorded runs (wickets also greater than or equal) within the same innings
    - expect: Product Team Review: no automatic list refresh or polling request was seen in 25 seconds. Confirm whether the Live Scores list should auto-update without a reload.

#### 6.2. TC28 @edge - Zero live matches state on Live tab

**File:** `tests/live-scores/edge/zero-live-matches.spec.ts`

**Steps:**
  1. Given the Live Scores API returns no matches (stub the response with page.route if the list is rendered from XHR, or wait for a quiet period)
    - expect: The precondition holds
  2. When I open "/cricket-match/live-scores"
    - expect: The page loads without errors
  3. Then an empty state is shown gracefully
    - expect: "No Matches Available" is visible
    - expect: The tabs Recent and Upcoming and the sub-nav remain functional
    - expect: The right rail (FEATURED VIDEOS and LATEST NEWS) still renders

#### 6.3. TC29 @edge - Long list scrolling on Recent tab

**File:** `tests/live-scores/edge/long-list-scroll.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores/recent-matches" with a fresh session
    - expect: There are more than 50 cards (about 164 observed)
  2. When I scroll to the bottom of the page step by step
    - expect: No layout break, overlapping cards or blank gaps
  3. Then all cards are reachable
    - expect: The last card is visible and clickable and opens its detail page
    - expect: The footer (© Cricbuzz) is visible at the end
    - expect: Product Team Review: decide whether pagination or lazy-load is needed for long Recent lists

#### 6.4. TC30 @negative - Invalid match ID URL handled gracefully

**File:** `tests/live-scores/edge/invalid-match-id.spec.ts`

**Steps:**
  1. Given I am a guest user with a fresh session
    - expect: Clean state
  2. When I navigate to "https://www.cricbuzz.com/live-cricket-scores/999999999/invalid-match"
    - expect: No 5xx page or crash
  3. Then a soft fallback is displayed
    - expect: The page title is the generic "Live Cricket Score, Schedule, Latest News, Stats & Videos"
    - expect: The global header and MATCHES ticker render
    - expect: No commentary H1 for a match is shown
    - expect: Product Team Review: no 404 or "match not found" message is shown. Decide whether an explicit not-found page is required.

#### 6.5. TC31 @negative - Malformed match URLs (non-numeric ID, missing slug)

**File:** `tests/live-scores/edge/malformed-match-url.spec.ts`

**Steps:**
  1. Given I am a guest user with a fresh session
    - expect: Clean state
  2. When I navigate in turn to "/live-cricket-scores/abc/xyz", "/live-cricket-scores/" and "/live-cricket-scores/185804" (valid ID without slug)
    - expect: No 5xx response for any URL
  3. Then each URL resolves safely
    - expect: Invalid inputs show a fallback page or redirect, with no stack trace
    - expect: A valid ID without a slug either redirects to the canonical slug URL or renders that match's page

#### 6.6. TC32 @edge - Header MATCHES dropdown filters (All / Live Now / Today)

**File:** `tests/live-scores/edge/header-dropdown-filters.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: The header ticker shows "ALL"
  2. When I open the "ALL" dropdown and click "Live Now"
    - expect: The list shows only matches that are in progress, or an empty state
  3. And I click "Today"
    - expect: The list shows matches scheduled or played today, grouped as INTERNATIONAL / LEAGUE / DOMESTIC / WOMEN
  4. Then the dropdown match links open detail pages
    - expect: Clicking any dropdown match opens /live-cricket-scores/{id}/...
    - expect: The "Live Now" matches are a subset of the in-progress partition on the Live tab (TC09)

### 7. Feature: Live Scores - Responsive and UI

**Seed:** `seed.spec.ts`

#### 7.1. TC33 @regression - Mobile viewport layout (390x844)

**File:** `tests/live-scores/responsive/mobile-layout.spec.ts`

**Steps:**
  1. Given I set the viewport to 390x844 and start a fresh session
    - expect: Mobile viewport
  2. When I open "/cricket-match/live-scores"
    - expect: The page loads
  3. Then the layout adapts without overflow
    - expect: document.documentElement.scrollWidth is 390 or less (no horizontal scroll)
    - expect: The H1 and the tabs Live, Recent and Upcoming are visible
    - expect: The card count equals the desktop card count for the same moment
    - expect: The category chips are visible and tappable, and tapping one updates the active state

#### 7.2. TC34 @regression - Right rail Featured Videos and Latest News links

**File:** `tests/live-scores/responsive/right-rail.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" at desktop viewport with a fresh session
    - expect: The headings "FEATURED VIDEOS" and "LATEST NEWS" are visible
  2. When I click "More Videos"
    - expect: The URL is /cricket-videos
  3. And I go back and click "More News"
    - expect: The URL is /cricket-news
  4. Then the news items in the rail show relative timestamps
    - expect: Each news item shows a timestamp matching /\d+[mhd] ago/

#### 7.3. TC35 @regression - Images and accessibility basics on match cards

**File:** `tests/live-scores/responsive/a11y-basics.spec.ts`

**Steps:**
  1. Given I am on "/cricket-match/live-scores" with a fresh session
    - expect: Cards are rendered
  2. When I inspect the team flag images and interactive elements
    - expect: Every flag img has a non-empty alt attribute and naturalWidth greater than 0 (no broken images)
  3. Then keyboard navigation works
    - expect: Tab focus reaches the Live, Recent and Upcoming tabs and the match card links
    - expect: Pressing Enter on a focused card opens its detail page
    - expect: Product Team Review: the category chips are plain divs with no role or aria-pressed and are not keyboard-focusable. Decide whether to make them accessible buttons.
