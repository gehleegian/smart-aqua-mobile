# Fixed-mount profile water level (2026-11-10)

## Current: fixed calibration restored

Both aquarium sketches use 27.0cm empty / 20.2cm chosen full again. The mobile
client accepts their percentage without dimension/volume or target metadata.
Editing dimensions or litres no longer changes or hides valid water-level
readings. Old profile-mode payloads carrying target metadata remain unavailable
until the fixed-mode sketch is uploaded, and old profile summaries are ignored.
Missing/invalid echoes remain unavailable; limits and authorization are unchanged.
An updated mobile bundle/APK is required. This is chosen water-height percentage,
not percentage of the operational litres. The account's geometry is retained
for other aquarium features. No equipment command is part of this change.

Fixed-mode verification: all 61 mobile tests and TypeScript passed, including
valid fixed readings without geometry, invalid echoes and rejection of old
profile-mode metadata. Web/shared checks passed (234 unit and 89 emulator tests).
The installed native app was not rebuilt or updated by this source change.
Only the live telemetry-ingestion function was redeployed after approval to
accept fixed-mode readings. No database geometry, rules or equipment commands
were changed. Updated mobile and firmware builds are still required.

## Previous profile-mode implementation (superseded)

The mobile/web/ingest contract now separates valid tank geometry from actual
ultrasonic echo validity. Both registered SmartAqua aquariums use their own saved
internal dimensions and operational litres, with the existing firmware 27cm
mounting reference. A valid current reading is not hidden merely because full
target lies outside the configured range. At the owner's request, valid readings
use the standard live status without the full-target range warning. Invalid
readings still show their unavailable reason; measurement limits are unchanged.

No echo, configured blind-zone echoes, missing geometry and mismatched device
targets remain unavailable. Old legacy full-reference percentages cannot appear
as volume-based values. All authorization and owner/caretaker checks are retained;
only geometry is synchronized on an authorized profile save, with no relay/servo
command or schedule changes. Existing profiles and historical records are not
rewritten by this source change.

Activation needs the matching RTDB validators and ingest function, updated clients,
an authorized profile/control save, and the updated sketch with all headers. No
deployment, upload, test push or physical accuracy verification is implied by
editing these files. Exact sensor revision and usable physical range still need
verification; code does not remove the sensor's blind zone.

Verification: all 61 mobile tests and the mobile TypeScript check passed, along
with web/shared/emulator checks recorded in the web repo's profile-water-level
report. The live database validators and telemetry-ingest function were deployed
after approval, and existing geometry was synchronized without commands. Device
upload and an updated mobile bundle/APK are still required; no native app build
was installed and no physical water-level accuracy was verified in this task.
