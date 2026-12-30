# LocalFlix 1.2.0 distribution checklist

**RELEASE CANDIDATE — NOT YET VERIFIED FOR DISTRIBUTION**

- [x] Back up committed history, staged and unstaged patches, source and database copies. Verify the backup.
- [x] Publish a reviewed checkpoint to the existing feature branch. Preserve main and the private local branch.
- [x] Review Electron configuration, IPC ownership, schema changes, license inventory and dependency advisories.
- [x] Confirm original library hashes and retained unavailable entries. Verify playback and restart on disposable data.
- [x] Verify compilation, type checking, lint, regression suite and Windows x64 packages.
- [x] Inspect ASAR, runtime resources, candidate checksums and extracted ZIP contents.
- [ ] Validate a complete Windows install, shortcuts, upgrade, uninstall, reinstall and second user on a disposable machine.
- [ ] Resolve native media tool security, source distribution and artwork licensing review.
- [ ] Close remaining toolchain security findings or document an accepted maintenance plan.
- [ ] Confirm smooth frame pacing under playback and finish the unverified manual test cases.
- [ ] Obtain approval before any public distribution. Keep tags and releases on hold until all gates pass.
