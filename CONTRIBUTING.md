# Contributing — library-management-system

This document defines how our team works together on the capstone: roles, task ownership, and the branch/PR workflow. Read this before your first commit.

## Team Roles

| Role | Person | Responsibilities |
| --- | --- | --- |
| Team Lead / PM | (you) | Repo setup, branch protection, task board, merge checklist, release coordination |
| Backend Lead | TBD | Auth + admin routes (api + client admin pages) |
| Frontend Lead | TBD | Catalog/search, book detail, reading list |
| QA & Deployment Lead | TBD | Borrow request tracking, test suite, CI, deployment, Day 5 regression pass |

Fill in names once assigned. Roles can overlap in a 3-person team.

## Feature Ownership

Work is split by feature vertical (API + UI together) so each person stays mostly in their own folder and merge conflicts stay rare.

| Owner | Feature area | Primary folders |
| --- | --- | --- |
| Backend Lead | Auth + admin routes | `api/src/auth/`, `client/src/pages/admin/` |
| Frontend Lead | Catalog/search + book detail + reading list | `api/src/books/`, `client/src/pages/HomePage.jsx`, `BookDetail.jsx`, `ReadingListPage.jsx` |
| QA/Deploy Lead | Borrow request tracking + testing/CI | `api/src/borrow-requests/`, `api/test/` |
| Team Lead | Space booking + advanced feature | `api/src/spaces/`, `api/src/bookings/`, `client/src/pages/SpaceBookingPage.jsx` |

## Branch & PR Rules

1. `main` is protected. You cannot push to it directly — only via an approved pull request.
2. Branch off `main` for any work:

   ```bash
   git checkout main
   git pull
   git checkout -b feature/<short-name>
   ```

   Examples: `feature/auth-roles`, `feature/reading-list-ui`, `feature/booking-conflict-check`.

3. Commit often with clear messages describing what and why.
4. Push your branch and open a PR into `main` as soon as it's ready for review:

   ```bash
   git push -u origin feature/<short-name>
   ```

   In the PR description, include: what changed, how to test it, and any screenshots for UI work.

5. At least one teammate must review and approve before merge. Do not self-approve or merge your own unreviewed PR.
6. If `main` has moved since you branched, merge it into your branch and resolve conflicts locally before requesting re-review:

   ```bash
   git checkout feature/<short-name>
   git merge main
   ```

7. After your PR merges, switch back to `main` and pull before starting new work:

   ```bash
   git checkout main
   git pull
   ```

8. Delete your feature branch after merge (GitHub can do this automatically).

## Commit Message Style

Keep messages short and specific:

```text
feat: add overlap check for space bookings
fix: CORS blocking frontend on deployed API
test: e2e coverage for borrow request status transitions
```

## Before Opening a PR — Checklist

- [ ] Code builds locally (`api/` and/or `client/`)
- [ ] No `.env` files or secrets committed
- [ ] Relevant tests added or updated (QA Lead can help)
- [ ] Branch is up to date with `main`
- [ ] PR description explains what changed and how to test

## Questions / Blockers

Post in the team channel immediately rather than sitting on a blocker — see Appendix B (Troubleshooting Quick Reference) in the project brief first; most issues are one-line fixes.
