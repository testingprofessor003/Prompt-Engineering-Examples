# Source: specs/cricbuzz-live-scores.plan.md (TC17-TC21)
# Explored on 2026-12-21 against https://www.cricbuzz.com

Feature: Live Scores - Match Card Content
  As a visitor to Cricbuzz
  I want each match card to show correct, well-formed data
  So that I can understand a match's state without opening it

  Background:
    Given I am a guest user with a fresh browser session

  @happy
  Scenario: TC17 - Match card shows all required fields
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    When I inspect every visible match card
    Then each card should be a link with an href matching "/live-cricket-scores/{matchId}/{slug}"
    And each card should show a description line in the format "<match desc> • <city>, <venue>"
    And each card should show two team rows, each with a flag image having a non-empty alt attribute and a team name
    And each card should show at least one score in a recognised format, or no score if the match has not started
    And each card should show a non-empty status line
    And each card should show the action links "Live Score", "Scorecard", "Full Commentary" and "News", all sharing the card's match ID
    # Recognised score formats: "<runs>-<wkts> (<overs>)", "<runs>-<wkts> d (<overs>)" (declared), or Test innings joined with "&"

  @regression
  Scenario: TC18 - Matches are grouped under series headers
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    When I inspect each series header and the cards beneath it
    Then each series header should be a link to "/cricket-series/{id}/{slug}/matches"
    And each series group should contain one or more cards
    And each card's slug should end with its series' slug
    And no series header should be repeated

  @equivalence
  Scenario Outline: TC19 - Score format matches the match format
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
    When I pick one card whose description contains "<format>"
    Then the score should conform to the "<format>" rule
    And the overs decimal part should be between 0 and 5

    Examples:
      | format                    | rule                                                           |
      | Test                      | may show two innings joined with "&" and a declaration marker "d" |
      | ODI / List A (50 overs)   | overs shown are 50 or fewer                                    |
      | T20 (20 overs)            | overs shown are 20 or fewer                                     |
      | Short format (<=10 overs) | overs shown are 10 or fewer                                     |

    # All out: score shows runs without a wickets count, e.g. "214 (45)"

  @equivalence
  Scenario: TC20 - Status line partitions are rendered correctly
    Given I am on the "Live" tab and then the "Recent" tab
    When I collect the status lines across all visible cards
    Then each status line should be non-empty
    And each status line should match exactly one known partition
    # Won by runs: /won by \d+ runs?/
    # Won by wickets: /won by \d+ wkts?/
    # Drawn: /Match drawn/
    # In progress: /opt to (bat|bowl)|need \d+|lead by|trail by/
    # Fail criterion: an unrecognised status line, logged for review
    # Product Team Review: request the complete list of status strings (tied, no result, abandoned, DLS)

  @regression
  Scenario: TC21 - Winning team score consistency on result cards
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
    When I select a non-Test result card whose status is "<Team> won by N runs" or "<Team> won by N wkts"
    Then the team named in the status should be one of the two teams shown on the card
    And if the status is "won by N runs", the winner's runs minus the loser's runs should equal N, skipping matches where DLS is mentioned
    And if the status is "won by N wkts", the winner should have batted second, scored more runs than the opponent, and 10 minus the winner's wickets lost should equal N
    # Product Team Review: decide how DLS or softball variants should be handled
