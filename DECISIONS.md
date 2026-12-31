# ShotCard decisions
- React + TypeScript + Vite PWA, hosted on GitHub Pages under /ShotCard/.
- Data lives only on the phone (IndexedDB via Dexie). No personal data or secrets in this repo.
- Tables: players, courses, tees, holes, clubs, rounds, roundPlayers, holeScores, shots, settings.
- Every record: UUID id, updatedAt, deletedAt, syncStatus.
- Rounds keep a copy of course and handicap data, so later edits do not change history.
- Players store Handicap Index (optional) and manual Playing Handicap.
- Backup export comes in Phase 2; Google Sheets sync in Phase 5.
- Course totals in the brief checked against hole data: all match.
