# Recent web/mobile parity updates

Implemented in mobile without new native dependencies or backend/security-rule changes:

- Monitoring notice reuses current shared assessments. Critical/warning findings
  are sorted critical-first, highlighted on metric cards and described beneath
  readings with existing configured limits. Invalid sensor samples are separate
  sensor checks; stale/offline data cannot retain water-warning findings.
- Check Recommendations opens `/tank/{id}/recommendations` for the same permitted
  aquarium, using the existing approved-rule RecommendationsPanel. Sensor-only
  failures link to the existing assessment page.
- Tank details offers the active organization's assigned aquarium choices. User
  data is hidden immediately when account/org/role changes and late old query
  callbacks are ignored. Details/report action state resets on scope changes.
- Dashboard and tank details distinguish organization name from the signed-in
  account and its owner/caretaker membership role.
- RememberView saves supported read-only paths in AsyncStorage per UID/org/role.
  Authenticated default startup restores the last supported view; explicit deep
  links and pending invites take precedence. Tank screens validate restored IDs
  against their authorized live list. No forms, actions, login/invite tokens or
  telemetry are stored. Reports remembers the selected report ID per tank and
  resolves it against fresh permitted reports; removed reports fall back safely.
  Pull-to-refresh keeps the current route. This does not restore scroll position,
  pagination, drafts, or every filter.
- Admin dashboard links to a read-only device inventory with owner, aquarium,
  physical sensor count, equipment list, and live per-channel statuses. Search,
  connection filters and indexed 10-item pagination are provided. The inventory
  policy and hardware metadata are byte-identical to the web. Status means
  Reporting/Fault/Unknown, not verified electrical power. Two temperature probes
  still share one reported channel; individual probe health is not invented.
  Inventory subscribes only to existing registry/directory/users and telemetry,
  never commands/history, and whitelists retained fields so claim secrets and
  readings are absent from admin display state. UI and service both require
  verified administrative access; Firebase rules remain authoritative.

Affected areas: tank/index, recommendations and reports routes; dashboard;
MonitoringNotice/MonitoringProblems; RememberView/root bootstrap; useMobileData;
device-inventory screen/service plus shared inventory utilities. Existing hardware
confirmation and invitation changes are preserved.

No deployment, APK generation, production data mutation or hardware tests are
included. Development builds load these JavaScript changes from Metro; standalone
APKs must be rebuilt. Verify signed-in two-account/org switching, cold restart,
report restoration and physical telemetry transitions on the phone. Missing or
invalid measurements are not repaired or synthesized by these UI changes.
