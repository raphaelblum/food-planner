# Claude Code Agents Configuration

## Commit Strategy

**Preference:** One commit per feature/ticket.

- Each completed wayfinder ticket or feature should result in its own commit
- Commits should be atomic and self-contained
- Commit message should explain the **why**, not the **what**
- Format: Use conventional commits (feat:, fix:, chore:, etc.)

### Example

```
feat: implement meal plan generation algorithm

- Use 8-week rotation history to score recipe frequency
- Filter recipes by preparation time category
- Distribute selections across user preferences (breakfast/dinner counts)
```

## Wayfinder Sessions

This project uses wayfinder to chart the route to Food Planner MVP. See `WAYFINDER.md` for the map and ticket details.

- Tickets are in `wayfinder/` directory
- Each ticket resolution = 1 commit
- Map is updated after each ticket closes

## Notes

- Food Planner runs locally on Raspberry Pi + Home Assistant (no external APIs)
- Shared inventory for 2 people (Raphael + partner)
- MVP focuses on core rotation + planning logic
