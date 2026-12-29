# Source: specs/cricbuzz-live-scores.plan.md (TC27-TC32)
# Explored on 2026-12-21 against https://www.cricbuzz.com

Feature: Live Scores - Data Freshness, Edge Cases and Negative Paths
  As a visitor to Cricbuzz
  I want the Live Scores page to behave safely and predictably under unusual conditions
  So that stale data, empty results or bad URLs never break my experience

  Background:
    Given I am a guest user with a fresh browser session

  @regression
  Scenario: TC27 - In-progress score does not regress after reload
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    And there is an in-progress match card
    When I record that card's runs, wickets and overs
    And I wait 60 seconds and reload the page
    Then the same match ID card should still be present, either on Live or moved to a result state
    And the new overs should be greater than or equal to the recorded overs within the same innings
    And the new runs should be greater than or equal to the recorded runs within the same innings
    And the new wickets should be greater than or equal to the recorded wickets within the same innings
    # If no in-progress match exists at run time, skip this scenario with reason "no live match"
    # Product Team Review: no automatic list refresh or polling request was observed in 25 seconds.
    # Confirm whether the Live Scores list should auto-update without a manual reload.

  @edge
  Scenario: TC28 - Zero live matches state on the Live tab
    Given the Live Scores data source returns no matches
    When I open "https://www.cricbuzz.com/cricket-match/live-scores"
    Then the page should load without errors
    And the text "No Matches Available" should be visible
    And the "Recent" and "Upcoming" tabs and the sub-navigation should remain functional
    And the right rail "FEATURED VIDEOS" and "LATEST NEWS" sections should still render

  @edge
  Scenario: TC29 - Long list scrolling on the Recent tab
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
    And there are more than 50 match cards
    When I scroll to the bottom of the page step by step
    Then there should be no layout break, overlapping cards or blank gaps
    And the last card should be visible, clickable, and should open its detail page
    And the footer "© Cricbuzz" should be visible at the end
    # Product Team Review: decide whether pagination or lazy-load is needed for long Recent lists

  @negative
  Scenario: TC30 - Invalid match ID URL is handled gracefully
    When I navigate to "https://www.cricbuzz.com/live-cricket-scores/999999999/invalid-match"
    Then no 5xx error page or crash should occur
    And the page title should be the generic "Live Cricket Score, Schedule, Latest News, Stats & Videos"
    And the global header and MATCHES ticker should render
    And no match commentary "H1" should be shown
    # Product Team Review: no 404 or "match not found" message is shown. Decide whether an explicit
    # not-found page is required.

  @negative
  Scenario Outline: TC31 - Malformed match URLs return no server error
    When I navigate to "<malformed url>"
    Then no 5xx response should occur for that URL
    And a safe fallback page should be shown with no stack trace

    Examples:
      | malformed url                                          |
      | https://www.cricbuzz.com/live-cricket-scores/abc/xyz   |
      | https://www.cricbuzz.com/live-cricket-scores/          |

  @negative
  Scenario: TC31b - Valid match ID without a slug resolves safely
    When I navigate to "https://www.cricbuzz.com/live-cricket-scores/185804"
    Then no 5xx response should occur
    And it should redirect to the canonical slug URL, or render that match's page directly

  @edge
  Scenario: TC32 - Header MATCHES dropdown filters (All / Live Now / Today)
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    And the header ticker shows "ALL"
    When I open the "ALL" dropdown and click "Live Now"
    Then the list should show only in-progress matches, or an empty state
    When I click "Today"
    Then the list should show matches scheduled or played today, grouped as "INTERNATIONAL", "LEAGUE", "DOMESTIC" and "WOMEN"
    When I click any match link in the dropdown
    Then it should open "/live-cricket-scores/{id}/..."
    And the "Live Now" matches should be a subset of the in-progress partition identified on the Live tab (see TC09)
