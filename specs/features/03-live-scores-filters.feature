# Source: specs/cricbuzz-live-scores.plan.md (TC11-TC16)
# Explored on 2026-12-21 against https://www.cricbuzz.com
# Baseline counts observed on 2026-12-21: All=23, International=1, League=1, Domestic=21, Women=0

Feature: Live Scores - Category Filter Chips
  As a visitor to Cricbuzz
  I want to filter the match list by category
  So that I can see only the matches relevant to me

  Background:
    Given I am a guest user with a fresh browser session
    And I am on "https://www.cricbuzz.com/cricket-match/live-scores"

  @happy
  Scenario: TC11 - Default chip is All and is visually active
    Then the "All" chip should be the active chip with class "bg-cbGrnCyn"
    And the "International", "League", "Domestic" and "Women" chips should not have class "bg-cbGrnCyn"

  @happy @equivalence
  Scenario Outline: TC12 - Filter by each category
    When I click the "<category>" chip
    Then the "<category>" chip should gain class "bg-cbGrnCyn"
    And the previously active chip should lose class "bg-cbGrnCyn"
    And the URL should remain "https://www.cricbuzz.com/cricket-match/live-scores"
    And the visible series headers should be a subset of the headers shown under "All"
    And each visible match card should still show teams, a venue line and a status
    # For International: series headers should match the INTERNATIONAL group of the header ALL dropdown
    # For Women: series or team names should contain "Women", or "No Matches Available" should be shown

    Examples:
      | category      |
      | International |
      | League        |
      | Domestic      |
      | Women         |

  @regression
  Scenario: TC13 - Category counts add up to All (partition check)
    When I record the visible card count and series header set for each of "All", "International", "League", "Domestic" and "Women" by clicking each chip in turn
    Then the sum of the counts for International, League, Domestic and Women should equal the count for All
    And no series header should appear under more than one category
    And every series header under All should appear in exactly one category
    # Baseline on 2026-12-21: 1 + 1 + 21 + 0 = 23
    # Fail criterion: a missing, duplicated or orphaned match

  @edge
  Scenario: TC14 - Empty category shows "No Matches Available"
    When I click a category chip that currently has zero matches
    Then that chip should become active
    And the text "No Matches Available" should be visible
    And no match cards or series headers should be visible
    When I click the "All" chip
    Then the match cards should be restored
    # If no category is empty at run time, mark this scenario as skipped, not failed

  @regression
  Scenario Outline: TC15 - Category filters work on the Recent and Upcoming tabs
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores/<tab path>"
    Then the "All" chip should be active by default
    When I click the "<category>" chip
    Then only "<category>" series headers should be shown, or "No Matches Available" should be shown
    And the URL should remain unchanged
    # Product Team Review: decide whether chip selection should persist across tab navigation

    Examples:
      | tab path          | category      |
      | recent-matches     | Domestic      |
      | upcoming-matches   | International |

  @edge
  Scenario: TC16 - Rapid repeated chip toggling keeps the list stable
    When I record the "All" chip's visible card count as "N"
    And I click "International", "League", "Domestic", "Women" and "All" in quick succession, three times in a row
    Then no console errors should be thrown by the click handlers
    And the "All" chip should end active
    And the visible card count should equal "N"
    And the unique match IDs from the card hrefs should equal the card count, with no duplicates
