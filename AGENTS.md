# Fena: Orders module

This repository has no deployment: no Terraform, no deploy workflow, no `service.json`. Where the `platform` skill describes Cloud Run, Terraform, secrets in Secret Manager or the `mise run env`, `setup` and `platform` tasks, ignore that part; its rules for Dockerfiles, compose files, Compose Watch, `linux/amd64`, ports and mise tasks still apply.

Every mise command is run from the repository root (`mise run test`, `mise run db`, ...): the root `mise.toml` has short tasks that call the components' own (`mise run //src/api:<task>`). A new component task people run by hand gets such a root task too.

CI is `.github/workflows/checks.yml` only: `mise run install` and `mise run check` in every component that has a `check` task.
