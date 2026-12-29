# Source: specs/cricbuzz-live-scores.plan.md (TC22-TC26)
# Explored on 2026-12-21 against https://www.cricbuzz.com

Feature: Live Scores - Match Detail Navigation (E2E)
  As a visitor to Cricbuzz
  I want clicking through from a match card to lead me to a consistent, fully-featured detail page
  So that I can trust the deeper match information matches what I saw on the list

  Background:
    Given I am a guest user with a fresh browser session

  @e2e @smoke
  Scenario: TC22 - Clicking a match card opens the matching commentary page
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    When I record the first card's match ID, team names, score and status
    And I click that card
    Then the URL should be "/live-cricket-scores/{matchId}/{slug}" with the same match ID
    And the page title should start with "Cricket commentary |"
    And the "H1" heading should match "<Team> vs <Team>, ... - Commentary", comparing team names as an unordered set
    And a "Series:", "Venue:" and "Date & Time:" line should be visible, with the venue matching the card
    And the detail score should match the card score after normalising "-" to "/" and removing whitespace, allowing the detail score to be ahead for an in-progress match
    And the result or status text should be equal for completed matches
    # Product Team Review: team order was reversed between the card and the H1 for one match on 2026-12-21.
    # Decide whether team order should be made consistent.

  @e2e
  Scenario Outline: TC23 - Card action links open the correct pages
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
    And I record the first card's match ID
    When I click the "<link text>" action link on that card
    Then the URL should be "<expected url pattern>"
    And the page should load without error

    Examples:
      | link text        | expected url pattern                        |
      | Scorecard        | /live-cricket-scorecard/{matchId}/...       |
      | Full Commentary  | /live-cricket-full-commentary/{matchId}/... |
      | News             | /cricket-match-news/{matchId}/...           |
      | Live Score       | /live-cricket-scores/{matchId}/...          |

  @e2e
  Scenario: TC23b - Scorecard action link shows the batting tables
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
    And I record the first card's match ID
    When I click the "Scorecard" action link on that card
    Then the H1 should end with "- Scorecard"
    And the batting table headers "Batter R B 4s 6s SR" should be visible for each innings

  @e2e
  Scenario: TC23c - Live Score action link returns to the commentary page
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
    And I record the first card's match ID
    When I click the "Live Score" action link on that card
    Then the H1 should end with "- Commentary"

  @regression
  Scenario: TC24 - Match detail page tabs are present and route correctly
    Given I opened the first match card from the Live Scores page
    When I inspect the detail tab bar
    Then the tabs "Info", "Live", "Scorecard", "Squads", "Points Table", "Overs", "Graphs", "Highlights", "Full Commentary" and "News" should be visible
    # "Points Table" may be absent for bilateral series; log rather than fail in that case
    And each tab link should target the same match ID
    # Info -> /cricket-match-facts/{id}
    # Scorecard -> /live-cricket-scorecard/{id}
    # Squads -> /cricket-match-squads/{id}
    # Overs -> /live-cricket-over-by-over/{id}
    # Graphs -> /live-cricket-graphs/{id}
    # Highlights -> /cricket-match-highlights/{id}
    # Full Commentary -> /live-cricket-full-commentary/{id}
    # News -> /cricket-match-news/{id}
    # Points Table -> /cricket-series/{seriesId}/.../points-table

  @e2e
  Scenario: TC25 - In-progress match detail shows live context
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    And there is at least one card in the in-progress partition
    When I click that card
    Then the detail page should open
    And the score should show the current run rate in the format "CRR:<number>"
    And the batter table should have headers "Batter R B 4s 6s SR", with the current striker marked by "*"
    And the bowler table should have headers "Bowler O M R W ECO"
    And "Key Stats" should show "Partnership" and "Last Wkt"
    # If no in-progress match exists at run time, skip this scenario with reason "no live match"

  @e2e
  Scenario: TC26 - Series header link opens the series matches page
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    When I click the first series header
    Then the URL should match "/cricket-series/{id}/{slug}/matches"
    And at least one match link on that series page should share a match ID with a card under that header on Live Scores
