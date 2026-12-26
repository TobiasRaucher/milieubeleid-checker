# Werken in een eigen worktree

Voor een grote wijziging naast andere chats. `.claude/` staat niet in git, dus een nieuwe worktree heeft geen `launch.json`.

1. `git fetch && git worktree add .claude/worktrees/<naam> -b <naam> origin/main`, en werk daarna alleen in die map.
2. Bekijken: voeg in `.claude/launch.json` van de hoofdmap een server toe naast `site`, met naam `site-<naam>`, een vrije poort (8766, 8767, ...) en
   `"runtimeArgs": ["-m", "http.server", "<poort>", "--directory", ".claude/worktrees/<naam>"]`; start hem met `preview_start`. Poort 8765 toont de hoofdmap, niet jouw wijziging.
   Zit de chat zelf in de worktree (`EnterWorktree`), maak dan daar een `.claude/launch.json` met een vrije poort.
3. Commit op de branch. Tussendoor bijblijven: `git fetch && git merge origin/main`.
4. Klaar (root `CLAUDE.md`, "Klaar is"): eerst `origin/main` in de branch, tests opnieuw, dan in de hoofdmap `git pull --rebase && git merge <naam> && git push`.
5. Opruimen: `git worktree remove .claude/worktrees/<naam>`, `git branch -d <naam>`, en de server uit `launch.json`. Weigert git, dan staat er nog werk in: kijk eerst.
