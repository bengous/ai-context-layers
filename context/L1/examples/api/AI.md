---
name: api
description: "API endpoint design and request handling patterns"
tags:
  - backend
globs:
  - src/**/api/**
  - src/**/routes/**
---

## Constraints
!NEVER: expose-internals → Leak internal errors or stack traces to clients
!ALWAYS: validate-input → Validate and sanitize all incoming data
!ALWAYS: consistent-responses → Use standard response format with status codes

## Patterns
@USE: error-boundaries → Catch errors at route level, return typed responses
@CRITICAL: rate-limiting → Apply rate limits to all public endpoints
@AVOID: n-plus-one → Batch database queries, avoid loops with DB calls

## Playbooks
- **New endpoint**: Define schema, add validation, document in OpenAPI
- **Error handling**: Log full error internally, return safe message to client

## L2
(Implementation details go here)
