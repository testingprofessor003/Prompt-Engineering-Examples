# Source: specs/cricbuzz-live-scores.plan.md (TC06-TC10)
# Explored on 2026-12-21 against https://www.cricbuzz.com

Feature: Live Scores - Match State Tabs (Live / Recent / Upcoming)
  As a visitor to Cricbuzz
  I want the Live, Recent and Upcoming tabs to show the correct matches for their state
  So that I can trust each tab's content without cross-checking myself

  Background:
    Given I am a guest user with a fresh browser session
    And I am on "https://www.cricbuzz.com/cricket-match/live-scores"

  @happy
  Scenario: TC06 - Switch to the Recent tab
    When I click the "Recent" tab link
    Then the URL should be "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
    And the page title should contain "Recent Cricket Results"
    And every visible match card should show two team names with a score for both teams
    And every visible match card's status line should match /won by|Match drawn|Match tied|No result|abandoned/i
    And every visible match card should show the links "Live Score", "Scorecard", "Full Commentary" and "News"
    # Fail criterion: any card with no score, or showing only a future start time

  @happy
  Scenario: TC07 - Switch to the Upcoming tab
    When I click the "Upcoming" tab link
    Then the URL should be "https://www.cricbuzz.com/cricket-match/live-scores/upcoming-matches"
    And the page title should contain "Cricket Schedule"
    And every visible match card should show two team names with no score matching /\d+-\d+ \(/
    And every visible match card should show a start time with both a "(GMT)" and a "(LOCAL)" representation
    And every visible match card's action links should be "Match Facts" and "News" only
    And no "Scorecard" link should be present on the Upcoming tab
    # Product Team Review: confirm Upcoming should show only "Match Facts" and "News" links

  @regression
  Scenario: TC08 - Returning to the Live tab from Recent restores the Live list
    When I record the visible match card count as "N"
    And I click the "Recent" tab
    And I click the "Live" tab
    Then the URL should be "https://www.cricbuzz.com/cricket-match/live-scores"
    And the visible match card count should equal "N", allowing a difference of 1 if a match changed state during the run
    And the "All" category chip should be active with class "bg-cbGrnCyn"

  @equivalence
  Scenario: TC09 - Live tab cards fall into allowed match-state partitions
    When I classify every visible match card by its status line into "in-progress", "result" or "upcoming-only"
    Then no card should be classified as "upcoming-only"
    And every card should be classified as either "in-progress" or "result"
    # in-progress: status matches /opt to (bat|bowl)|need|trail|lead|require|Day \d|Stumps|Innings Break|CRR/i, or overs are incomplete
    # result: status matches /won by|drawn|tied|No result/i
    # upcoming-only: a future start time with no score
    # Product Team Review: on 2026-12-21, 23 cards were shown and only one was in-progress; the rest were today's
    # completed results. Confirm this is intended, or decide whether Live should show in-progress matches only.

  @negative
  Scenario: TC10 - Invalid sub-path under live-scores redirects to the Live tab
    Given I am a guest user with a fresh browser session
    When I navigate to "https://www.cricbuzz.com/cricket-match/live-scores/abc-invalid"
    Then no unhandled server error page should be shown
    And the final URL should be "https://www.cricbuzz.com/cricket-match/live-scores"
    And the "H1" heading should match /live cricket score/i
    # Product Team Review: decide whether a silent redirect or an explicit 404 is preferred for SEO
