# 0185 — New files go to a folder no system protects, and a folder that doesn't answer stops nothing

**Status:** Accepted (by the author merging CC-725's PR)
**Date:** 2026-12-26
**Release:** 0.24.0 (CC-725, #878)
**Amends:** [0078](0078-onboarding-and-early-access-in-0-14-0.md) §2, as its spec sets it (setup.md §7, item 4: the default drop folder)
**Keeps:** [0037](0037-intake-experience.md) (what the folder is, `processed/`, `skipped/`), [0051](0051-unattended-catch-up-and-schedules.md) and [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) (the schedule), one drop folder per brain (CC-259)

## Context
The author agreed to #878's fix in 0.24.0 with its three parts, §2 to §4, on 2026-12-26 ("yes").

Setup proposed `~/Documents/brain-dropbox/`. On macOS a program needs the user's consent to read Documents, and a run that launchd starts is `node`'s, not the terminal's. macOS opens a window and holds the read until someone answers it. At 07:00 nobody does, so the catch-up never got past its listing (#878).

## Decision
1. **The default is `~/brain-dropbox/`, on every system.** One path in every guide, in no place that asks for a permission. A second brain gets `~/<brain folder>-dropbox/`. A brain with a `Drop folder:` line keeps its folder.
2. **The move is offered, never made.** On a Mac with this brain's schedule installed and the folder in a protected place, `brain status` says so once, until the user moves it or lets it go. The user drags the files; the agent makes the new folder and changes the line. The program moves nothing.
3. **The schedule's test reads the folder,** from where the schedule runs, with a time limit.
4. **A folder that doesn't answer is a place that couldn't be read.** Every read of the drop folder, and the first read of a linked repo or a Factory's folder, is made by a separate process that is ended after 20 seconds of silence in a scheduled run, 60 in a session. The run goes on with the rest.
5. **Full Disk Access for `node` is not offered.** It opens every file to every program Node runs, and an updated Node may lose it.

## Consequences
- A timer or a worker thread in the same process isn't enough: the timer fires, and the process still can't end while its own read is held. Measured below.
- **A brain folder that is itself in a protected place still hangs a scheduled run:** `brain` can't start without reading it. A linked repo there is named and passed over, with no offer to move it.
- Protected places: Documents, Desktop, Downloads, iCloud Drive, network and removable disks. Apps' cloud folders (`~/Library/CloudStorage`) are counted with them, since a file there may not be on the computer. A second internal disk can't be told from an external one, so it is offered too.

## Evidence
- Apple, [Controlling app access to files in macOS](https://support.apple.com/guide/security/controlling-app-access-to-files-secddd1d86a6/web): consent is asked "before accessing files in Documents, Downloads, Desktop, iCloud Drive, and network volumes". Apple's [list of privacy services](https://developer.apple.com/documentation/devicemanagement/privacypreferencespolicycontrol/services-data.dictionary) adds `SystemPolicyRemovableVolumes`.
- #878: the system log's `AUTHREQ_PROMPTING` for the Documents folder, in the second the listing started.
- Node 26.5, a read held on a FIFO: with the read in the process, and in a worker, `process.exit(0)` never returned; with a child process ended by `SIGKILL`, the process ended at once.
- Not seen: what macOS does with its window when the reader is ended. CC-725's row has the live check.
