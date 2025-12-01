---
name: testing
description: "Testing patterns and quality assurance guidelines"
tags:
  - quality
globs:
  - src/**/*.test.*
  - src/**/*.spec.*
  - tests/**
---

## Constraints
!NEVER: skip-assertions → Write tests without meaningful assertions
!ALWAYS: isolate-tests → Each test must be independent and repeatable
!ALWAYS: clear-naming → Test names describe behavior: "should X when Y"

## Patterns
@USE: arrange-act-assert → Structure tests with clear setup, action, verification
@USE: test-doubles → Prefer stubs over mocks; mock only external boundaries
@AVOID: implementation-testing → Test behavior, not internal implementation

## Playbooks
- **New feature**: Write failing test first, implement, verify green
- **Bug fix**: Add regression test that fails, fix bug, verify test passes

## L2
(Implementation details go here)
