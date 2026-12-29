# Source: specs/cricbuzz-live-scores.plan.md (TC01-TC05)
# Explored on 2026-12-21 against https://www.cricbuzz.com

Feature: Live Scores - Page Load and Navigation
  As a visitor to Cricbuzz
  I want to reach the Live Scores page through every normal entry point
  So that I can see current match information regardless of how I arrived

  Background:
    Given I am a guest user with a fresh browser session and no cookies

  @smoke @happy
  Scenario: TC01 - Navigate to Live Scores from homepage header nav
    When I open the Cricbuzz homepage "https://www.cricbuzz.com"
    Then the homepage title should contain "Cricbuzz"
    When I click the "Live Scores" link in the global header navigation
    Then the URL should be "https://www.cricbuzz.com/cricket-match/live-scores"
    And the page title should contain "Live Cricket Score" case-insensitively
    And the "H1" heading should match /live cricket score/i
    And the "Live", "Recent" and "Upcoming" tabs should be visible
    # Product Team Review: confirm the season keyword in the title (e.g. "IPL 2026") is expected to change each season

  @smoke @happy
  Scenario: TC02 - Direct URL load of the Live Scores page
    When I navigate directly to "https://www.cricbuzz.com/cricket-match/live-scores"
    Then the HTTP response status should be 200
    And the "H1" heading should match /live cricket score/i
    And the sub-navigation should show "Current Matches", "Current & Future Series", "Matches By Day", "Teams" and "Series Archive"
    And the category chips "All", "International", "League", "Domestic" and "Women" should be visible
    And at least one series header link matching "/cricket-series/*/matches" should be visible, or the text "No Matches Available" should be visible
    And no uncaught page error should block rendering
    # Product Team Review: decide the acceptable console-error budget (7 console errors were observed on the homepage)

  @happy
  Scenario: TC03 - Navigate to Live Scores via the header MATCHES ticker link
    When I open the Cricbuzz homepage "https://www.cricbuzz.com"
    Then the header ticker "MATCHES" should be visible with match chips in the form "<TeamA> vs <TeamB> - <status>"
    When I click the "MATCHES" link in the header ticker
    Then the URL should become "https://www.cricbuzz.com/cricket-match/live-scores"
    And the "H1" heading should match /live cricket score/i
    And the "Live" tab should be the current tab

  @regression
  Scenario Outline: TC04 - Sub-navigation links from Live Scores reach the correct pages
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    When I click the "<link text>" sub-navigation link
    Then the URL should contain "<expected url fragment>"
    When I press the browser Back button
    Then the URL should be "https://www.cricbuzz.com/cricket-match/live-scores"
    And the "H1" heading should be visible

    Examples:
      | link text               | expected url fragment              |
      | Current & Future Series | /cricket-schedule/series/all        |
      | Matches By Day          | /cricket-schedule/upcoming-series/international |
      | Teams                   | /cricket-team                       |
      | Series Archive          | /cricket-scorecard-archives         |

  @regression
  Scenario: TC05 - Browser back/forward between Live, Recent and Upcoming tabs
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    When I click the "Recent" tab
    Then the URL should contain "/recent-matches"
    When I click the "Upcoming" tab
    Then the URL should contain "/upcoming-matches"
    When I press the browser Back button
    Then the URL should contain "/recent-matches"
    When I press the browser Back button
    Then the URL should be "https://www.cricbuzz.com/cricket-match/live-scores"
    When I press the browser Forward button
    Then the URL should contain "/recent-matches"
    And Recent match cards should be rendered
