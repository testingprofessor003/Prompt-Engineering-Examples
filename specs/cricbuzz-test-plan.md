# Cricbuzz.com - Functional UI Test Plan (Gherkin-style)

## Application Overview

Cricbuzz (https://www.cricbuzz.com) is a cricket news and live-score website. This plan was produced by exploring the live site on 2026-12-18 (desktop 1280x720 and mobile 390x844). Areas covered: global header navigation (Live Scores, Schedule, Archives, News, Series, Teams, Videos, Rankings, More menu incl. World Test Championship / Auction Tracker / Photos, Go Premium), home page (match carousel, MATCHES ribbon + ALL panel with All/Live Now/Today filters, Quick Access, Caution banner, Latest News, Latest Photos, Schedule widget, Featured Videos, footer), Live Scores (Live/Recent/Upcoming tabs), match centre (Info/Live/Scorecard/Squads/Overs/Graphs/Highlights/Full Commentary/News tabs), scorecard (innings tabs, Batter/R/B/4s/6s/SR columns), schedule (International/T20 Leagues/Domestic/Women/All Matches, date-grouped), series list and series pages (Home/Matches/Stats/Squads/News/Venues/Videos/Photos), news list and article pages, ICC rankings (men/women x Batting/Bowling/All Rounder/Teams with TEST/ODI/T20 toggles), teams list/team pages (Home/Schedule/Results/News/Videos/Photos/Stats/Players), player profiles, videos, archives, and error handling.

FORMAT: Every step is written as reusable Gherkin (Given/When/And for actions, Then/And for expectations) so steps can be mapped 1:1 to step definitions. Every scenario starts from a fresh browser session (no cookies/storage) and is independent. The final expectation of each scenario states the PASS/FAIL criteria; the last step records a Product Team Review note.

STABILITY RULES for the generator/healer agents: (1) Never assert exact scores, overs, ranks, points or headlines - assert structure, non-empty text, patterns (e.g. score regex /\d+(-\d+)?/), and navigation. (2) Third-party Taboola ads are injected in the home match carousel and article lists - when picking a match card always target links whose href contains '/live-cricket-scores/'; exclude 'Sponsored' and off-domain links from counts. (3) Live match IDs go stale - reach live matches by navigation; only hardcode COMPLETED matches (e.g. match 151217 'aus-vs-nz-1st-test-new-zealand-tour-of-australia-2026-27', result 'Match drawn'). (4) Dismiss/ignore the Caution banner and any consent overlays. (5) Prefer role/text locators: header links are role=link with exact names.

KEY FINDINGS FOR PRODUCT TEAM: (a) NO site search control exists on desktop or mobile (no input/search element found) - search scenarios were replaced by discovery via Teams > Players and Rankings > Profile; please confirm search is intentionally absent. (b) An invalid match ID URL (/live-cricket-scores/999999999/invalid-match) returns HTTP 200 with a generic shell (soft 404) rather than a 404 - SEO/UX concern. (c) Unknown URLs return a proper HTTP 404 'Nothing to show' page with 6 recovery links. (d) Rankings TEST/ODI/T20 toggles are client-side (URL does not change), so a format cannot be deep-linked/shared. (e) Live Scores page title still references 'IPL 2026' out of season.

## Test Scenarios

### 1. Feature: Global Header Navigation

**Seed:** `seed.spec.ts`

#### 1.1. Scenario: Header displays all primary navigation links on the home page

**File:** `tests/navigation/header-links-visible.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page 'https://www.cricbuzz.com'
    - expect: Then the page title contains 'Cricbuzz'
    - expect: And the page loads with HTTP 200
  3. Then I verify the header navigation links
    - expect: Then links 'Live Scores', 'Schedule', 'Archives', 'News', 'Series', 'Teams', 'Videos', 'Rankings', 'More' and 'Go Premium' are visible
    - expect: PASS if all 10 links are visible; FAIL if any is missing
  4. And Product Team Review
    - expect: Confirm this is the agreed primary navigation set for desktop

#### 1.2. Scenario Outline: Each header link navigates to the correct section

**File:** `tests/navigation/header-link-routing.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the header is visible
  3. And I click the header link '<link>' (Examples: Live Scores | Schedule | Archives | News | Series | Teams | Videos | Rankings)
    - expect: Then the URL contains '<path>' (Examples respectively: /cricket-match/live-scores | /cricket-schedule/upcoming-series/international | /cricket-scorecard-archives | /cricket-news | /cricket-schedule/series/all | /cricket-team | /cricket-videos | /cricket-stats/icc-rankings/men/batting)
    - expect: And the page heading is visible (e.g. 'Live Cricket Score', 'Cricket Schedule', 'Cricket Match Archives', 'Cricket News And Editorials', 'Cricket Teams', 'ICC men's Cricket Rankings')
    - expect: PASS if every example lands on the expected path with a visible heading; FAIL otherwise
  4. And Product Team Review
    - expect: Confirm expected landing page for 'Schedule' (International by default) and 'Rankings' (Men Batting by default)

#### 1.3. Scenario: More menu reveals secondary links

**File:** `tests/navigation/more-menu.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the 'More' link is visible
  3. And I click the header link 'More'
    - expect: Then links 'World Test Championship', 'Auction Tracker' and 'Photos' become visible
  4. And I click 'World Test Championship'
    - expect: Then the URL contains '/cricket-stats/points-table/test/icc-world-test-championship'
    - expect: PASS if menu opens and WTC page loads; FAIL otherwise
  5. And Product Team Review
    - expect: Confirm More menu content (WTC, Auction Tracker, Photos) is still current

#### 1.4. Scenario: Clicking the Cricbuzz logo returns to the home page

**File:** `tests/navigation/logo-home.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-news'
    - expect: Then the heading 'Cricket News And Editorials' is visible
  3. And I click the Cricbuzz logo (first header link)
    - expect: Then the URL is 'https://www.cricbuzz.com/'
    - expect: And the 'LATEST NEWS' heading is visible
    - expect: PASS if the home page loads; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 1.5. Scenario: Go Premium link opens the subscription plan page

**File:** `tests/navigation/go-premium.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the 'Go Premium' link is visible
  3. And I click the header link 'Go Premium'
    - expect: Then the URL contains '/premium-subscription/user/select-plan'
    - expect: PASS if subscription page loads; FAIL otherwise (do not attempt purchase)
  4. And Product Team Review
    - expect: Confirm whether login/subscription flows are in scope for automation (test accounts needed)

#### 1.6. Scenario: Header navigation is consistent across sections (regression)

**File:** `tests/navigation/header-consistency.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open each of the pages: home, /cricket-match/live-scores, /cricket-news, /cricket-stats/icc-rankings/men/batting, /cricket-team
    - expect: Then on every page the header links 'Live Scores', 'Schedule', 'News', 'Series', 'Teams', 'Videos', 'Rankings' are visible
    - expect: And the footer containing '© ' and 'Cricbuzz.com' is present
    - expect: PASS if header and footer are present on all pages; FAIL otherwise
  3. And Product Team Review
    - expect: No open questions

### 2. Feature: Home Page

**Seed:** `seed.spec.ts`

#### 2.1. Scenario: Home page renders the key content sections

**File:** `tests/home/home-sections.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then headings 'LATEST NEWS', 'LATEST PHOTOS', 'SCHEDULE', 'FEATURED VIDEOS' and 'SPECIALS' are visible
    - expect: And the 'Quick Access' section with 'India - Men' and 'India - Women' is visible
    - expect: And buttons/links 'More News', 'More Photos', 'More Matches', 'More Videos' are present
    - expect: PASS if all sections are present; FAIL if any section is missing
  3. And Product Team Review
    - expect: Confirm which home sections are business-critical vs optional

#### 2.2. Scenario: Match carousel shows match cards with structural data

**File:** `tests/home/match-carousel.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then at least 1 match card link with href containing '/live-cricket-scores/' is visible in the main area
  3. And I inspect the first match card (ignore any Taboola ad tile)
    - expect: Then it shows a non-empty match title containing '•' (e.g. '<match no> • <series>')
    - expect: And it shows a format badge matching one of 'Test', 'ODI', 'T20', 'T20I'
    - expect: And it shows a non-empty status line (result, stumps, need X runs, or start time)
    - expect: And it has at least one of the links 'Schedule', 'Points Table' or 'Forecast'
    - expect: PASS if structure is present; FAIL if card is empty or missing; do NOT assert score values
  4. And Product Team Review
    - expect: Ads are injected inside the carousel - confirm this is expected

#### 2.3. Scenario: Clicking a match card opens its match centre

**File:** `tests/home/match-card-navigation.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then a match card link with href containing '/live-cricket-scores/' is visible
  3. And I click the first match card whose href contains '/live-cricket-scores/'
    - expect: Then the URL contains '/live-cricket-scores/'
    - expect: And an h1 containing ' vs ' is visible
    - expect: And the match tabs 'Info', 'Live', 'Scorecard' are visible
    - expect: PASS if match centre loads; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 2.4. Scenario: MATCHES ribbon ALL panel lists matches grouped by category

**File:** `tests/home/matches-all-panel.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the 'MATCHES' ribbon shows at least 1 short match link (e.g. 'XXX vs YYY - <status>') with href containing '/live-cricket-scores/'
  3. And I click 'ALL' in the MATCHES ribbon
    - expect: Then the panel shows filter buttons 'All', 'Live Now', 'Today'
    - expect: And at least one category heading from 'INTERNATIONAL', 'LEAGUE', 'DOMESTIC', 'WOMEN' is present
    - expect: And the panel contains series links (href '/cricket-series/') and match links (href '/live-cricket-scores/')
  4. And I click the 'Today' filter button
    - expect: Then the panel still contains at least one category heading or an empty-state, without errors
    - expect: PASS if headings and links render for 'All'; FAIL if panel is empty or broken. Do not rely on button visibility toggling alone (buttons are present in DOM before the click)
  5. And Product Team Review
    - expect: Clarify intended open/close behaviour of the ALL panel (hover vs click)

#### 2.5. Scenario: Caution banner can be closed

**File:** `tests/home/caution-banner.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the heading 'Caution' is visible with text mentioning 'not associated with any betting or gambling platforms'
  3. And I click the button 'Close caution'
    - expect: Then the 'Caution' heading is no longer visible
    - expect: PASS if banner hides; FAIL if it persists
  4. And Product Team Review
    - expect: Should dismissal persist across reloads? Currently not asserted

#### 2.6. Scenario: Latest News widget links open articles

**File:** `tests/home/latest-news-widget.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the 'LATEST NEWS' section shows at least 5 links with href containing '/cricket-news/' each with a relative time like '42m ago' or '2h ago' (regex /\d+[mhd] ago/)
  3. And I click the first headline in 'LATEST NEWS' and remember its text
    - expect: Then the URL contains '/cricket-news/'
    - expect: And the article h1 equals the remembered headline text
    - expect: PASS if headline and h1 match; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 2.7. Scenario: Quick Access tiles navigate to team pages

**File:** `tests/home/quick-access.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the 'Quick Access' section is visible
  3. And I click 'India - Men'
    - expect: Then the URL contains '/cricket-team/india/2'
    - expect: And the heading 'India' is visible
  4. And I go back and click 'India - Women'
    - expect: Then the URL contains '/cricket-team/indw/97'
    - expect: PASS if both tiles route correctly; FAIL otherwise
  5. And Product Team Review
    - expect: Quick Access is India-centric - confirm if geo-personalised

#### 2.8. Scenario: Footer contains app, social and company links

**File:** `tests/home/footer-links.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page and scroll to the footer
    - expect: Then 'APPS' links 'Android' (href contains 'play.google.com') and 'iOS' (href contains 'apple.com') are present
    - expect: And 'FOLLOW US ON' links Facebook, Twitter, Youtube, Pinterest are present
    - expect: And 'COMPANY' links Careers, Advertise, Cricbuzz TV Ads, About Us, Privacy Notice, Terms of Service are present
    - expect: And copyright text contains 'Cricbuzz.com'
  3. And I click 'Privacy Notice'
    - expect: Then the URL contains '/info/privacy'
    - expect: PASS if all footer links exist and Privacy page loads; FAIL otherwise
  4. And Product Team Review
    - expect: Twitter link still points to twitter.com - confirm whether x.com is preferred

### 3. Feature: Live Scores

**Seed:** `seed.spec.ts`

#### 3.1. Scenario: Live Scores page shows Live/Recent/Upcoming tabs and match listings

**File:** `tests/live-scores/live-scores-page.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-match/live-scores'
    - expect: Then the h1 'Live Cricket Score' is visible
    - expect: And tabs 'Live', 'Recent', 'Upcoming' are visible
    - expect: And sub-nav links 'Current Matches', 'Current & Future Series', 'Matches By Day', 'Teams', 'Series Archive' are visible
  3. Then I verify the match listing
    - expect: Then at least one series heading link (href '/cricket-series/') is visible OR a no-live-matches empty state is shown
    - expect: And each listed match exposes links 'Live Score', 'Scorecard', 'Full Commentary', 'News'
    - expect: PASS if structure present; FAIL if listing broken
  4. And Product Team Review
    - expect: Page title references 'IPL 2026' out of season - SEO review

#### 3.2. Scenario Outline: Switching Live Scores tabs

**File:** `tests/live-scores/live-scores-tabs.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-match/live-scores'
    - expect: Then the 'Live' tab is visible
  3. And I click the tab '<tab>' (Examples: Recent | Upcoming)
    - expect: Then the URL contains '<path>' (Recent: '/live-scores/recent-matches'; Upcoming: '/live-scores/upcoming-matches')
    - expect: And at least one match link with href '/live-cricket-scores/' is listed
    - expect: PASS if tab routes and lists matches; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 3.3. Scenario: Recent match shows a completed result

**File:** `tests/live-scores/recent-match-result.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-match/live-scores/recent-matches'
    - expect: Then at least one match card is listed
  3. And I read the first match card text
    - expect: Then it contains a venue (text after '•') and two team names
    - expect: And it contains a result line matching /won by|Match drawn|Match tied|No result|abandoned/i
    - expect: PASS if result pattern found; FAIL otherwise
  4. And Product Team Review
    - expect: Equivalence partition: completed-match state

#### 3.4. Scenario: Scorecard quick link from listing opens the scorecard

**File:** `tests/live-scores/listing-scorecard-link.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-match/live-scores/recent-matches'
    - expect: Then a 'Scorecard' link is visible for the first match
  3. And I click the first 'Scorecard' link
    - expect: Then the URL contains '/live-cricket-scorecard/'
    - expect: And column headers 'Batter', 'R', 'B', '4s', '6s', 'SR' are visible
    - expect: PASS if scorecard renders; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

### 4. Feature: Match Centre and Scorecard

**Seed:** `seed.spec.ts`

#### 4.1. Scenario: Match centre header and tabs are displayed (completed match)

**File:** `tests/match/match-centre-header.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/live-cricket-scores/151217/aus-vs-nz-1st-test-new-zealand-tour-of-australia-2026-27'
    - expect: Then the h1 contains 'Australia vs New Zealand, 1st Test'
    - expect: And a series link 'New Zealand tour of Australia, 2026-27' and a venue link containing 'Perth' are visible
  3. Then I verify the match tabs
    - expect: Then tabs 'Info', 'Live', 'Scorecard', 'Squads', 'Overs', 'Graphs', 'Highlights', 'Full Commentary', 'News' are visible
    - expect: And the result text 'Match drawn' is visible
    - expect: PASS if header, tabs and result are present; FAIL otherwise
  4. And Product Team Review
    - expect: Hardcoded completed match chosen for determinism; refresh ID if archived URLs change

#### 4.2. Scenario Outline: Each match centre tab loads its page

**File:** `tests/match/match-tabs-routing.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the completed match 151217 live page
    - expect: Then the match tabs are visible
  3. And I click the tab '<tab>' (Examples: Info | Scorecard | Squads | Overs | Graphs | Highlights | Full Commentary | News)
    - expect: Then the URL contains '<path>' (respectively: /cricket-match-facts/ | /live-cricket-scorecard/ | /cricket-match-squads/ | /live-cricket-over-by-over/ | /live-cricket-graphs/ | /cricket-match-highlights/ | /live-cricket-full-commentary/ | /cricket-match-news/)
    - expect: And the URL contains match id '151217'
    - expect: And the h1 still contains 'Australia vs New Zealand'
    - expect: PASS if every tab routes with the same match id; FAIL otherwise
  4. And Product Team Review
    - expect: Confirm whether Graphs/Highlights are expected for all formats

#### 4.3. Scenario: Scorecard shows innings tabs and batting table

**File:** `tests/match/scorecard-structure.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/live-cricket-scorecard/151217/aus-vs-nz-1st-test-new-zealand-tour-of-australia-2026-27'
    - expect: Then innings tabs 'AUS (1st Inn)', 'NZ (1st Inn)', 'AUS (2nd Inn)' are visible
    - expect: And the label 'Australia 1st Innings' with a total matching /\d+-\d+ \(\d+(\.\d)? Ov\)/ is visible
  3. Then I verify the batting table
    - expect: Then headers 'Batter', 'R', 'B', '4s', '6s', 'SR' are visible
    - expect: And at least 11 batter rows are listed for a completed innings (or at least 1 row for in-progress)
    - expect: And each batter name is a link to '/profiles/'
    - expect: And each SR cell matches /\d+\.\d{2}/
  4. And I click the innings tab 'NZ (1st Inn)'
    - expect: Then the label 'New Zealand 1st Innings' is visible
    - expect: PASS if innings switch updates the table; FAIL otherwise
  5. And Product Team Review
    - expect: No open questions

#### 4.4. Scenario: Player link in scorecard opens the player profile

**File:** `tests/match/scorecard-player-link.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the scorecard of completed match 151217
    - expect: Then the batter 'Travis Head' is listed
  3. And I click the first batter name link (href contains '/profiles/')
    - expect: Then the URL contains '/profiles/'
    - expect: And the profile page shows a rankings table with headers 'Format', 'Current Rank', 'Best Rank'
    - expect: PASS if profile loads; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 4.5. Scenario: Live/in-progress match shows dynamic state without errors

**File:** `tests/match/live-match-state.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-match/live-scores'
    - expect: Then if no live match is listed, mark the test as skipped (test.skip) - not failed
  3. And I click the first match link with href '/live-cricket-scores/'
    - expect: Then the h1 contains ' vs '
    - expect: And a non-empty status line is visible (e.g. 'Stumps', 'need', 'trail', 'lead', 'opt to')
    - expect: And at least one score matching /\d+(-\d+)?/ is visible
    - expect: PASS if structural live state is present; FAIL if page errors or is blank. Never assert exact values
  4. And Product Team Review
    - expect: Equivalence partition: live-match state. Confirm auto-refresh interval expectations if needed

#### 4.6. Scenario: Upcoming match shows preview state instead of scores

**File:** `tests/match/upcoming-match-state.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-match/live-scores/upcoming-matches'
    - expect: Then at least one upcoming match is listed
  3. And I read the first upcoming match card
    - expect: Then it shows two team names and a venue
    - expect: And it shows a start date/time (not a run score)
    - expect: PASS if preview state is shown; FAIL if a result is displayed for a future match
  4. And Product Team Review
    - expect: Equivalence partition: upcoming-match state. Home cards for upcoming matches also expose a 'Forecast' link

### 5. Feature: Schedule

**Seed:** `seed.spec.ts`

#### 5.1. Scenario: Schedule page shows category tabs and date-grouped matches

**File:** `tests/schedule/schedule-page.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-schedule/upcoming-series/international'
    - expect: Then the h1 'Cricket Schedule' is visible
    - expect: And tabs 'International', 'T20 Leagues', 'Domestic', 'Women', 'All Matches' are visible
  3. Then I verify the date groups
    - expect: Then at least one date heading matching /^(MON|TUE|WED|THU|FRI|SAT|SUN), [A-Z]{3} \d{1,2} \d{4}$/ is visible
    - expect: And date headings are in ascending chronological order
    - expect: And each match row has text containing ' vs ' and a venue
    - expect: PASS if structure and ordering hold; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 5.2. Scenario Outline: Schedule category tabs filter the schedule

**File:** `tests/schedule/schedule-tabs.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the schedule page
    - expect: Then the category tabs are visible
  3. And I click '<tab>' (Examples: T20 Leagues | Domestic | Women | All Matches)
    - expect: Then the URL ends with '<path>' (league | domestic | women | all) under '/cricket-schedule/upcoming-series/'
    - expect: And either at least one match row or an empty-state message is displayed (no error)
    - expect: PASS if every tab routes correctly; FAIL otherwise
  4. And Product Team Review
    - expect: Confirm desired empty-state wording when a category has no fixtures

#### 5.3. Scenario: Home Schedule widget 'More Matches' opens the schedule

**File:** `tests/schedule/home-more-matches.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the 'SCHEDULE' widget lists at least one fixture containing ' vs '
  3. And I click 'More Matches'
    - expect: Then the URL contains '/cricket-schedule/upcoming-series/international'
    - expect: PASS if navigation works; FAIL otherwise
  4. And Product Team Review
    - expect: Widget shows times in GMT - confirm timezone expectations for users

### 6. Feature: Series

**Seed:** `seed.spec.ts`

#### 6.1. Scenario: Series list shows series with date ranges and filters

**File:** `tests/series/series-list.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-schedule/series/all'
    - expect: Then filters 'All', 'International', 'Domestic', 'T20 Leagues', 'Women' are visible
    - expect: And at least 5 series links with href '/cricket-series/' are listed
    - expect: And each series entry contains a date range matching /[A-Z][a-z]{2} \d{2} - /
  3. And I click the 'International' filter
    - expect: Then the URL contains '/cricket-schedule/series/international'
    - expect: PASS if list and filter work; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 6.2. Scenario: Series page displays tabs and matches

**File:** `tests/series/series-page.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the series list and click the first series link
    - expect: Then the URL contains '/cricket-series/' and the h1 equals the clicked series name
  3. Then I verify series tabs
    - expect: Then tabs 'Home', 'Matches', 'Stats', 'Squads', 'News', 'Venues', 'Videos', 'Photos' are visible
    - expect: And the Matches view lists at least one match link with href '/live-cricket-scores/' grouped under a date heading
  4. And I click the 'Squads' tab
    - expect: Then the URL ends with '/squads'
    - expect: PASS if tabs route; FAIL otherwise
  5. And Product Team Review
    - expect: No open questions

#### 6.3. Scenario: Points Table link from home card opens series points table

**File:** `tests/series/points-table.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then if no 'Points Table' link is present on any match card, skip the test
  3. And I click the first 'Points Table' link
    - expect: Then the URL contains '/points-table'
    - expect: And a table with team rows is visible
    - expect: PASS if points table renders; FAIL otherwise
  4. And Product Team Review
    - expect: Points Table only exists for league/tournament formats

### 7. Feature: News and Articles

**Seed:** `seed.spec.ts`

#### 7.1. Scenario: News landing page shows categories and article list

**File:** `tests/news/news-landing.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-news'
    - expect: Then the h1 'Cricket News And Editorials' is visible
    - expect: And category links 'All Stories', 'Premium Editorials', 'News', 'Topics', 'Spotlight', 'Opinions', 'Special', 'Stats', 'Interviews', 'Live Blogs' are visible
    - expect: And at least 5 article headline links with href '/cricket-news/<id>/' are listed, each with a tag such as 'REPORTS', 'PREVIEWS' or 'NEWS'
    - expect: PASS if structure present; FAIL otherwise
  3. And Product Team Review
    - expect: No open questions

#### 7.2. Scenario Outline: News category tabs route correctly

**File:** `tests/news/news-categories.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the news landing page
    - expect: Then category links are visible
  3. And I click '<category>' (Examples: News | Spotlight | Opinions | Interviews)
    - expect: Then the URL contains '<path>' (respectively '/cricket-news/latest-news', '/editorial/spotlight', '/editorial/editorial-list', '/editorial/interviews')
    - expect: And at least one article link is listed
    - expect: PASS if each category routes and lists articles; FAIL otherwise
  4. And Product Team Review
    - expect: Premium Editorials may be paywalled - confirm expected behaviour for anonymous users

#### 7.3. Scenario: Article page shows headline, author, share buttons, tags and related stories

**File:** `tests/news/article-page.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the news landing page and click the first article headline
    - expect: Then the URL matches /\/cricket-news\/\d+\//
    - expect: And the h1 equals the clicked headline
  3. Then I verify article structure
    - expect: Then an author link with href '/cricket-news/author/' is visible
    - expect: And 'Share' (facebook sharer) and 'Tweet' (twitter intent) links are present, with href containing the article URL
    - expect: And a 'TAGS' section and 'RELATED STORIES' section are visible (if tags exist)
    - expect: And the article body has non-empty paragraphs
    - expect: PASS if all present; FAIL otherwise
  4. And Product Team Review
    - expect: Sponsored Taboola blocks appear inside articles - exclude from assertions

#### 7.4. Scenario: Article tag navigates to related team or series

**File:** `tests/news/article-tags.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open an article from the news list that has a 'TAGS' section
    - expect: Then at least one tag link is visible
  3. And I click the first tag link pointing to '/cricket-team/' or '/cricket-series/'
    - expect: Then the destination page loads with a visible h1
    - expect: PASS if tag navigation works; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

### 8. Feature: ICC Rankings

**Seed:** `seed.spec.ts`

#### 8.1. Scenario: Men's batting rankings table renders

**File:** `tests/rankings/men-batting.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-stats/icc-rankings/men/batting'
    - expect: Then the h1 "ICC men's Cricket Rankings" is visible
    - expect: And tabs 'Batting', 'Bowling', 'All Rounder', 'Teams' are visible
    - expect: And format toggles 'TEST', 'ODI', 'T20' are visible
    - expect: And column headers 'Rank', 'Player', 'Points' are visible
  3. Then I verify table rows
    - expect: Then rank '1' is the first row
    - expect: And player rows link to '/profiles/' and show a country name
    - expect: And points values are numeric
    - expect: PASS if table populated; FAIL if empty. Do not assert specific player names
  4. And Product Team Review
    - expect: Page title says 'Top 100' - confirm expected row count

#### 8.2. Scenario: Format toggle changes ranking list without URL change

**File:** `tests/rankings/format-toggle.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the men's batting rankings page and note the rank-1 player name under TEST
    - expect: Then a rank-1 player name is captured
  3. And I click the 'ODI' toggle
    - expect: Then the rank-1 player name differs from the TEST rank-1 name OR the list re-renders (rows updated)
    - expect: And the URL remains '/cricket-stats/icc-rankings/men/batting'
  4. And I click the 'T20' toggle
    - expect: Then the table still shows rank 1 and non-empty rows
    - expect: PASS if lists change per format; FAIL if the list is unchanged across all formats
  5. And Product Team Review
    - expect: Format is not deep-linkable (URL unchanged) - consider adding URL state

#### 8.3. Scenario Outline: Rankings category and gender routes

**File:** `tests/rankings/rankings-categories.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open '/cricket-stats/icc-rankings/<gender>/<category>' (Examples: gender men|women x category batting|bowling|all-rounder|teams)
    - expect: Then the h1 contains "ICC <gender>'s Cricket Rankings"
    - expect: And the active category tab corresponds to <category>
    - expect: And at least one ranking row is listed
    - expect: PASS for all 8 combinations; FAIL otherwise
  3. And Product Team Review
    - expect: No open questions

#### 8.4. Scenario: Clicking a ranked player opens profile

**File:** `tests/rankings/ranking-player-profile.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the men's batting rankings page and click the rank-1 player
    - expect: Then the URL contains '/profiles/'
    - expect: And the profile shows a rankings table with headers 'Format', 'Current Rank', 'Best Rank' and tabs 'Batting', 'Bowling', 'All-Rounder'
    - expect: And 'View all Matches' links are present
    - expect: PASS if profile loads; FAIL otherwise
  3. And Product Team Review
    - expect: This is the substitute flow for 'search for a player' since site search is absent

### 9. Feature: Teams and Player Discovery

**Seed:** `seed.spec.ts`

#### 9.1. Scenario: Teams page lists Test and Associate teams

**File:** `tests/teams/teams-list.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-team'
    - expect: Then the h1 'Cricket Teams' is visible
    - expect: And sections 'TEST TEAMS' and 'ASSOCIATE TEAMS' are visible
    - expect: And 'TEST TEAMS' contains India, Australia, England, South Africa, New Zealand, Pakistan, Sri Lanka, West Indies, Bangladesh, Afghanistan, Ireland, Zimbabwe (12 teams)
    - expect: PASS if all present; FAIL otherwise
  3. And Product Team Review
    - expect: Teams page has generic title 'Live Cricket Score, Schedule, Latest News, Stats & Videos' - SEO review

#### 9.2. Scenario: Team page tabs and content

**File:** `tests/teams/team-page.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the teams page and click 'India'
    - expect: Then the URL contains '/cricket-team/india/2'
    - expect: And the heading 'India' is visible
  3. Then I verify team tabs
    - expect: Then tabs 'Home', 'Schedule', 'Results', 'News', 'Videos', 'Photos', 'Stats', 'Players' are visible
    - expect: And headings 'Top Stories' and 'Latest Videos' are visible with at least one item each
  4. And I click the 'Results' tab
    - expect: Then the URL ends with '/results' and at least one result entry is listed
    - expect: PASS if tabs route and content renders; FAIL otherwise
  5. And Product Team Review
    - expect: No open questions

#### 9.3. Scenario: Find a player via Teams > Players (search substitute)

**File:** `tests/teams/find-player-via-team.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open '/cricket-team/australia/4' and click the 'Players' tab
    - expect: Then the URL ends with '/players'
    - expect: And a list of player links with href '/profiles/' is visible
  3. And I click the first player
    - expect: Then the profile page loads with the player's name visible
    - expect: PASS if player profile reachable in <= 3 clicks; FAIL otherwise
  4. And Product Team Review
    - expect: Site search is absent - confirm this discovery path is the accepted alternative

### 10. Feature: Videos, Photos and Archives

**Seed:** `seed.spec.ts`

#### 10.1. Scenario: Videos page shows categories and video list

**File:** `tests/media/videos-page.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-videos'
    - expect: Then links 'All Videos', 'Categories', 'Playlists', 'Series' are visible
    - expect: And a 'Latest Videos' heading with a 'View All' link is visible
    - expect: And at least one video link with href '/cricket-videos/<id>/' shows a duration matching /\d+:\d{2}/
  3. And I click the first video
    - expect: Then the URL contains '/cricket-videos/' and a video title heading is visible
    - expect: PASS if video page loads; FAIL otherwise (do not assert playback)
  4. And Product Team Review
    - expect: Confirm whether video playback should be tested (DRM/ads make it flaky)

#### 10.2. Scenario: Photos gallery opens from home 'More Photos'

**File:** `tests/media/photos.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page and click 'More Photos'
    - expect: Then the URL contains '/cricket-photo-gallery'
    - expect: And at least one gallery link with href '/cricket-gallery/' is visible
  3. And I click the first gallery
    - expect: Then a gallery page with at least one image loads
    - expect: PASS if gallery reachable; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

#### 10.3. Scenario: Archives page lists past series by year

**File:** `tests/media/archives.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/cricket-scorecard-archives'
    - expect: Then the h1 'Cricket Match Archives' is visible
    - expect: And a year heading (4 digits) is visible
    - expect: And at least 5 series links with href '/cricket-series/' and a date range are listed
  3. And I click the first archived series
    - expect: Then the series page loads with an h1
    - expect: PASS if archive navigation works; FAIL otherwise
  4. And Product Team Review
    - expect: No open questions

### 11. Feature: Error Handling and Negative Scenarios

**Seed:** `seed.spec.ts`

#### 11.1. Scenario: Unknown URL shows 404 page with recovery links

**File:** `tests/negative/unknown-url-404.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/this-page-does-not-exist-xyz'
    - expect: Then the HTTP response status is 404
    - expect: And the heading 'Nothing to show' is visible
    - expect: And recovery links 'Cricbuzz Home', 'Live Cricket Score', 'Cricket Schedule', 'Cricket Match Archives', 'Latest Cricket News', 'Cricket Photo Gallery' are visible
  3. And I click 'Cricbuzz Home'
    - expect: Then the URL is 'https://www.cricbuzz.com/'
    - expect: PASS if 404 handled gracefully; FAIL if a server error or blank page appears
  4. And Product Team Review
    - expect: No open questions

#### 11.2. Scenario: Invalid match ID does not crash the site (soft 404)

**File:** `tests/negative/invalid-match-id.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open 'https://www.cricbuzz.com/live-cricket-scores/999999999/invalid-match'
    - expect: Then the page loads without a 5xx error
    - expect: And the global header link 'Live Scores' is visible
    - expect: And no match header h1 containing ' vs ' is displayed
    - expect: PASS if the shell renders without a match header; FAIL if a 5xx/blank page or fabricated match appears
  3. And Product Team Review
    - expect: DEFECT CANDIDATE: currently returns HTTP 200 with a generic shell instead of 404 - decide expected status

#### 11.3. Scenario Outline: Malformed IDs in other entity URLs

**File:** `tests/negative/malformed-entity-ids.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open '<url>' (Examples: /cricket-news/0/invalid | /profiles/0/nobody | /cricket-series/0/invalid/matches | /cricket-team/invalid/0 | /live-cricket-scorecard/abc/invalid)
    - expect: Then the response status is not 5xx
    - expect: And either the 404 'Nothing to show' page or the site shell with header is displayed
    - expect: PASS if handled gracefully; FAIL on 5xx, stack traces or blank page
  3. And Product Team Review
    - expect: Record actual status per URL and align on 404 vs soft-404 policy

#### 11.4. Scenario: Page loads without critical console errors from first-party scripts

**File:** `tests/negative/console-errors.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page while capturing console errors
    - expect: Then console errors originating from 'cricbuzz.com' scripts are 0 (third-party ad/analytics errors are ignored)
    - expect: PASS if no first-party errors; FAIL otherwise
  3. And Product Team Review
    - expect: Exploration observed 1-5 console errors per page (mostly third-party) - triage needed

### 12. Feature: Responsive / Mobile Layout

**Seed:** `seed.spec.ts`

#### 12.1. Scenario: Mobile home page renders mobile header and match cards

**File:** `tests/responsive/mobile-home.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies and viewport 390x844 (mobile)
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page
    - expect: Then the mobile header shows 'Browse Series', 'Browse Team' and 'Log In' links
    - expect: And at least one match card with href '/live-cricket-scores/' is visible
    - expect: And there is no horizontal page overflow (document.scrollWidth <= viewport width)
  3. And I click 'Browse Series'
    - expect: Then the URL contains '/cricket-schedule/series/all'
    - expect: PASS if mobile layout and navigation work; FAIL otherwise
  4. And Product Team Review
    - expect: Desktop nav links (News, Rankings, Videos) are not in the mobile header - confirm the mobile path to these sections

#### 12.2. Scenario: Mobile scorecard table is readable

**File:** `tests/responsive/mobile-scorecard.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies and viewport 390x844
    - expect: Browser context has no stored state
  2. When I open the scorecard of completed match 151217
    - expect: Then headers 'Batter', 'R', 'B', '4s', '6s', 'SR' are visible within the viewport width
    - expect: PASS if the table fits or scrolls within its own container; FAIL if the page overflows horizontally
  3. And Product Team Review
    - expect: No open questions

### 13. Feature: End-to-End User Journeys

**Seed:** `seed.spec.ts`

#### 13.1. Scenario: Fan follows a match from home to scorecard to player profile

**File:** `tests/e2e/home-to-player.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the Cricbuzz home page and click the first match card with href '/live-cricket-scores/'
    - expect: Then the match centre loads with an h1 containing ' vs '
  3. And I click the 'Scorecard' tab
    - expect: Then the URL contains '/live-cricket-scorecard/' (or a 'match not started' state is shown for upcoming matches - then skip remaining steps)
  4. And I click the first batter link
    - expect: Then a player profile page loads with a 'Format' / 'Current Rank' table
  5. And I use browser Back twice
    - expect: Then I return to the match centre with the same match id in the URL
    - expect: PASS if the full chain works; FAIL if any hop breaks
  6. And Product Team Review
    - expect: Primary fan journey - business critical

#### 13.2. Scenario: Fan checks a series schedule and opens a fixture

**File:** `tests/e2e/series-to-fixture.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I click header 'Series', then click the first series in the list
    - expect: Then the series page with 8 tabs loads
  3. And I click the 'Matches' tab and then the first fixture
    - expect: Then the match centre for that fixture loads with tabs 'Info' and 'Squads'
  4. And I click the 'Squads' tab
    - expect: Then two team squads with player links are displayed (or a 'squads not announced' state)
    - expect: PASS if journey completes; FAIL otherwise
  5. And Product Team Review
    - expect: No open questions

#### 13.3. Scenario: Reader goes from home news to related story and back

**File:** `tests/e2e/news-journey.spec.ts`

**Steps:**
  1. Given a fresh browser session with no cookies
    - expect: Browser context has no stored state
  2. When I open the home page and click 'More News'
    - expect: Then the news landing page loads
  3. And I open the first article and then click the first 'RELATED STORIES' link that differs from the current article
    - expect: Then a different article loads with a different h1
  4. And I click the header 'Live Scores' link
    - expect: Then the Live Scores page loads
    - expect: PASS if journey completes; FAIL otherwise
  5. And Product Team Review
    - expect: Related Stories list includes the current article itself - possible UX defect
