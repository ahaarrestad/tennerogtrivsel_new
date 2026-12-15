# Gjenoppta pågående oppgave

> Denne fila lastes av `todo`-skillen når brukeren vil **fortsette på en oppgave som
> allerede er i Pågående** (fra en tidligere sesjon).

**Mål:** arbeidet fortsetter i oppgavens eget worktree, og økten er entret med `EnterWorktree`,
slik at `ExitWorktree (keep)` i `/commit` 5c virker. Verifiser — anta aldri at oppsettet fra
forrige økt er på plass.

1. Finn ut hvor du står:
   ```bash
   git rev-parse --path-format=absolute --git-dir --git-common-dir   # ulike stier = i et worktree
   git worktree list
   git branch --show-current
   ```
2. Står du i hovedrepoet: entre oppgavens worktree med `EnterWorktree (path: <sti fra git
   worktree list>)`. Finnes branchen uten worktree, legg det til med
   `git worktree add .claude/worktrees/<navn> <branch>` og entre det. Finnes ingen av delene,
   opprett et nytt med `EnterWorktree`. Er worktreet nytt (de to siste tilfellene), kjør
   `npm ci` og `bash scripts/setup-worktree.sh`.
3. Bekreft hvilken branch/worktree som er aktiv, og at den tilhører oppgaven, før arbeidet
   begynner.
