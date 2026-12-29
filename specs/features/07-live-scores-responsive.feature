# Source: specs/cricbuzz-live-scores.plan.md (TC33-TC35)
# Explored on 2026-12-21 against https://www.cricbuzz.com

Feature: Live Scores - Responsive and UI
  As a visitor to Cricbuzz on any device
  I want the Live Scores page to be usable, legible and accessible
  So that I can browse matches on mobile and by keyboard

  Background:
    Given I am a guest user with a fresh browser session

  @regression
  Scenario: TC33 - Mobile viewport layout (390x844)
    Given I set the viewport to 390x844
    When I open "https://www.cricbuzz.com/cricket-match/live-scores"
    Then the page should load
    And the document scroll width should be 390 pixels or less, with no horizontal scroll
    And the "H1" heading and the "Live", "Recent" and "Upcoming" tabs should be visible
    And the card count should equal the desktop card count for the same moment
    And the category chips should be visible and tappable, updating the active state when tapped

  @regression
  Scenario: TC34 - Right rail Featured Videos and Latest News links
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores" at desktop viewport
    Then the headings "FEATURED VIDEOS" and "LATEST NEWS" should be visible
    When I click "More Videos"
    Then the URL should be "/cricket-videos"
    When I go back and click "More News"
    Then the URL should be "/cricket-news"
    And each news item in the rail should show a relative timestamp matching /\d+[mhd] ago/

  @regression
  Scenario: TC35 - Images and accessibility basics on match cards
    Given I am on "https://www.cricbuzz.com/cricket-match/live-scores"
    When I inspect every team flag image and interactive element
    Then every flag image should have a non-empty alt attribute and a natural width greater than 0
    When I press Tab repeatedly from the top of the page
    Then focus should reach the "Live", "Recent" and "Upcoming" tabs and the match card links
    When I press Enter on a focused match card
    Then its detail page should open
    # Product Team Review: the category chips are plain divs with no role or aria-pressed and are
    # not keyboard-focusable. Decide whether to make them accessible buttons (see TC14/TC16).
