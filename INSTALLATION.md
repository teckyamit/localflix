# Installation guide for LocalFlix 1.2.0

**RELEASE CANDIDATE — NOT YET VERIFIED FOR DISTRIBUTION**

Use an isolated Windows x64 test machine with a fresh account. Leave existing LocalFlix installations and their data alone. The installer and portable application use the same production identity. Running either under an existing account can open or migrate its catalog.

## Verify the files

1. Compare the ZIP hash with the checksum delivered by a trusted channel. Extract the archive to a new folder.
2. In that folder open PowerShell and run `Get-FileHash -Algorithm SHA256 .\LocalFlix-Setup-1.2.0-x64.exe`. Compare the complete digest with the installer entry in SHA256SUMS.txt.
3. Stop if the checksums differ. This build is unsigned. Windows can show Unknown Publisher or SmartScreen warnings. Keep Windows security protections enabled. A matching checksum alone cannot establish the publisher.

## Install on a disposable test machine

1. Start the verified setup file only where local policy permits. Select a dedicated empty application directory. Leave personal videos in separate folders.
2. Complete setup for the test user. Start LocalFlix from the Start menu. No separate Node.js, Python, npm, database server or codec installation should be required.
3. Check that Study and Entertainment start empty. Choose a profile. Add a folder of expendable test videos from the library screen. Wait for the scan, play one item and test a restart.
4. Verify the separate profiles, settings, saved position and shortcuts. Record any issues before using real data.

The portable file is supplied separately. It still creates per-user data. The installer, upgrade and removal lifecycle needs independent verification on a clean machine.
