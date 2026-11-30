# Prepare an HR Easy release

## 1. Prepare and merge the release PR

- [ ] Run `node devops/prepare-release.mjs X.Y.Z` from the repository root. Review and commit the version changes for Maven, Web and service metadata.
- [ ] Finalize [CHANGELOG.md](../changelogs/CHANGELOG.md). Use a heading in the form `## X.Y.Z (YYYY-MM-DD)`. Include upgrade steps and compatibility changes.
- [ ] Merge into `master` for the main release or into `release/X.Y` for a maintenance patch. Copy the full SHA from the successful push CI run on that branch. [CI workflow](../.github/workflows/main.yml)

## 2. Create the GitHub release

- [ ] Open **Actions → Draft release → Run workflow** on `master`. Enter the version without `v`, the full commit SHA and the source branch. [Release workflow](../.github/workflows/release.yml)
- [ ] Check the annotated tag and draft. The notes include the changelog, CI run and image digests for Platform, Notify MS, Web and legacy Telegram.
- [ ] Rehearse the upgrade with those images. Check startup migrations, login and the changed workflows. Smoke-test external API, notification delivery and legacy Telegram where enabled.
- [ ] Open **Releases**, review the draft and publish. Deploy the recorded digests through the environment's deployment process. [GitHub release instructions](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

## 3. Deploy

- [ ] Record the previous image digests. Back up the databases, Platform file storage and deployment configuration before startup migrations.
- [ ] Start Notify MS when used, then Platform and Web. Check health and repeat the staging smoke tests. Keep the separate Vue 2 fallback at `/old` where deployed.
- [ ] For rollback, stop writes and restore the previous images and configuration. Restore matching data and file backups if the migrated schema is incompatible.

## 4. Start the next development version

- [ ] Once the main release tag exists, open a PR to `master`. Run `node devops/prepare-release.mjs X.Y.Z-SNAPSHOT` with the next planned version and add its `Work in progress` changelog section.

## Maintenance patches

- [ ] At the first patch, create and push `release/X.Y` from the tag of the latest published release in that series. For a tag that predates this tooling, bring the version script and CI digest steps to the branch and adapt them to its layout before releasing.
- [ ] Open the fix PR against `release/X.Y`. Include the next patch version and its dated changelog entry. Forward-port the fix to `master` where applicable.
- [ ] Follow the release steps with `release/X.Y` as the source branch. Its CI publishes commit-tagged images while `master` owns `latest`. Keep a patch to an older series from becoming the latest GitHub release.
- [ ] Reuse the maintenance branch for subsequent patches. Set the next patch version when preparing that release.
