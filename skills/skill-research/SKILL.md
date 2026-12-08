---
name: skill-research
description: Use when the stack or a subsystem is new to the project, to find existing agent skills that fit it. Searches with find-skills, checks each candidate's source, recommends at most three, and installs only after the user says yes.
---

# Skill research

1. Name the stack and each subsystem from the repository (manifest files, imports) and the agreed spec.
2. Search per subsystem with the find-skills skill. It is installed on demand with `npx skills add https://github.com/vercel-labs/skills --skill find-skills`. Do not search for the whole stack at once.
3. For each candidate, read its SKILL.md before deciding. Note its source repository, what it covers, what it asks for (credentials, commands), and whether installing it runs code.
4. Recommend at most three. For each: one line on why it fits, and one line on its risk. Cite the source for each claim.
5. Install only after the user's yes, and only into this project, never globally. If a skill changes how the team works, record the decision in `docs/decisions/`.

## Rules

- Installing a skill downloads third-party code. Always ask first.
- Skip any skill that asks for credentials or runs commands you do not expect.
- A claim without a source is not a finding.
