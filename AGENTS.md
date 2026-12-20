<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

**IMPORTANT: This project has a knowledge graph. ALWAYS use the
code-review-graph MCP tools BEFORE using Grep/Glob/Read to explore
the codebase.** The graph is faster, cheaper (fewer tokens), and gives
you structural context (callers, dependents, test coverage) that file
scanning cannot.

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes` or `query_graph` instead of Grep
- **Understanding impact**: `get_impact_radius` instead of manually tracing imports
- **Code review**: `detect_changes` + `get_review_context` instead of reading entire files
- **Finding relationships**: `query_graph` with callers_of/callees_of/imports_of/tests_for
- **Architecture questions**: `get_architecture_overview` + `list_communities`

Fall back to Grep/Glob/Read **only** when the graph doesn't cover what you need.

### Key Tools

| Tool | Use when |
| ------ | ---------- |
| `detect_changes` | Reviewing code changes — gives risk-scored analysis |
| `get_review_context` | Need source snippets for review — token-efficient |
| `get_impact_radius` | Understanding blast radius of a change |
| `get_affected_flows` | Finding which execution paths are impacted |
| `query_graph` | Tracing callers, callees, imports, tests, dependencies |
| `semantic_search_nodes` | Finding functions/classes by name or keyword |
| `get_architecture_overview` | Understanding high-level codebase structure |
| `refactor_tool` | Planning renames, finding dead code |

### Workflow

1. The graph auto-updates on file changes (via hooks).
2. Use `detect_changes` for code review.
3. Use `get_affected_flows` to understand impact.
4. Use `query_graph` pattern="tests_for" to check coverage.

## Production infrastructure (2026-12-20) — read before touching deploys/DB

Full detail: `docs/DB_ROTATION_RUNBOOK.md` + `docs/project-memory/CURRENT.md` (top section).

- **DB rotation is routine:** this Neon account cannot set suspend timeout (412), so every free project exhausts quota in ~17 days. Live project: `fabrything-prod` (`long-art-69533785`). December data waits in snapshot `snap-lucky-rain-bi69fcx5` — merge on 2027-01-01. Rotate with `backend/scripts/db_switch.py`; verify counts before switching env.
- **Django reads only discrete `DATABASE_HOST/USER/PASSWORD/NAME`** on Vercel `fabrythingapi`. Marketplace `DATABASE_URL`/`POSTGRES_*` vars are unused by Django — do not trust them.
- **Never deploy the dirty working tree:** the production build auto-runs `migrate` (`backend/scripts/vercel_release.sh`, must stay LF). Deploy committed code from repo root (project rootDirectory=`backend`); deploying inside `backend/` targets the wrong project.
- **Public catalog GETs are edge-cached** (`PublicCacheMixin` in `core/helpers.py`, `s-maxage=300`). Any new public AllowAny GET view must also set `authentication_classes = []`, or `Vary: Cookie` silently disables shared caching.
- **Product descriptions** go through `catalog/description_cleaning.py` (enforced in `Products.save()` + `services_import` + migration 0022). Do not bypass it when adding import paths.
- Uncommitted work in the tree is inventoried in the 2026-12-20 session report; confirm with the owner before committing/deploying any of it. The cache patch listed there is already live via a clean-worktree deploy and must be committed before the next git-based deploy.
