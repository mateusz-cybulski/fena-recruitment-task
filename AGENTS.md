# Fena: Orders module

This repository has no deployment: no Terraform, no deploy workflow, no `service.json`. Where the `platform` skill describes Cloud Run, Terraform, secrets in Secret Manager or the `mise run env`, `setup` and `platform` tasks, ignore that part; its rules for Dockerfiles, compose files, Compose Watch, `linux/amd64`, ports and mise tasks still apply.

CI is `.github/workflows/checks.yml` only: `mise run install` and `mise run check` in every component that has a `check` task.
